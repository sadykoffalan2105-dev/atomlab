// Рендер сцен «Как образуется» по-школьному: esbuild собирает harness в свою временную папку → свой http-сервер на
// случайном порту → Edge (Playwright). Параллельные запуски разных агентов друг другу не мешают.
//   node scripts/formation-school/render.mjs stills <id> 1,5.5,12 [--theme dark] [--locale uz] [--w 1280 --h 720] [--scale 1]
//   node scripts/formation-school/render.mjs sheet <id> [--theme dark] [--locale uz] [--cols 3]
//   node scripts/formation-school/render.mjs sheets <id1,id2,...|--all> [--theme dark]
//   node scripts/formation-school/render.mjs video <id> [--theme dark] [--locale uz] [--fps 30] [--scale 1.5]
//   node scripts/formation-school/render.mjs selftest <id>   — тема/язык на лету, узкий кадр, часы, dispose
//   node scripts/formation-school/render.mjs check <id1,id2,...|--all|--group G03,G04> [--step 0.25] [--theme dark] [--locale uz]
//     — автопроверка кадров (шаг ~0,25 с + начало, середина и конец каждого шага): подписи сцены не налезают друг на
//     друга, на уравнение, ярлыки, шапку, подпись шага и сноску; подписи и атомы (с кольцами) — в безопасной зоне 46 px;
//     подписи не лежат на чужих шариках и электронах; сноска не наезжает на полоску шагов и подпись шага; уравнение не подходит к названию; провалы
//     console.assert и ошибки страницы. Сводка — в консоль,
//     подробно — .tmp/fs/check/<id>.json.
// Флаги: --compact (узкий кадр с подписью шага под ним), --keep (не удалять сборку). Провалы console.assert и ошибки
// страницы → список и код выхода 1. Результаты — в .tmp/fs/{stills,sheets,video,check}/.
import { createRequire } from 'node:module'
import crypto from 'node:crypto'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const require = createRequire(path.join(ROOT, 'package.json'))
const esbuild = require('esbuild')
const { chromium } = require('playwright')
const sharp = require('sharp')
const MOD = path.join(ROOT, 'src/lab/formationSchool')
const OUT = path.join(ROOT, '.tmp', 'fs')

// ---------------------------------------------------------------- аргументы
const argv = process.argv.slice(2)
const flags = {}, pos = []
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  if (a.startsWith('--')) {
    const k = a.slice(2), v = argv[i + 1]
    if (['all', 'keep', 'compact'].includes(k) || v === undefined || v.startsWith('--')) flags[k] = true
    else { flags[k] = v; i++ }
  } else pos.push(a)
}
const [mode = 'sheet', idArg = '', timesArg = ''] = pos
const THEME = flags.theme === 'dark' ? 'dark' : 'light'
const LOCALE = ['uz', 'en'].includes(flags.locale) ? flags.locale : 'ru'
const COMPACT = !!flags.compact
const VW = Number(flags.w || (COMPACT ? 390 : 1280)), VH = Number(flags.h || Math.round((VW * 9) / 16))
const FPS = Number(flags.fps || 30)
const SCALE = Number(flags.scale || (mode === 'video' ? 1.5 : 1))
const COLS = Number(flags.cols || 3)
const STEP = Math.max(0.05, Number(flags.step || 0.25))
if (!['stills', 'sheet', 'sheets', 'video', 'selftest', 'check'].includes(mode)) {
  console.log('режимы: stills <id> <t1,t2,…> | sheet <id> | sheets <id1,id2|--all> | video <id> | selftest <id> | check <id1,id2|--all|--group G03>')
  process.exit(2)
}
const sfx = (THEME === 'dark' ? '-dark' : '') + (LOCALE !== 'ru' ? '-' + LOCALE : '') + (COMPACT ? '-compact' : '') + (VW !== 1280 && !COMPACT ? `-${VW}` : '')

function allIds() {
  const txt = fs.readFileSync(path.join(MOD, 'registry.gen.ts'), 'utf8')
  const m = /SCHOOL_SCENARIO_IDS[^=]*=\s*\[([^\]]*)\]/.exec(txt)
  return m ? [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]) : []
}
/** id веществ групп плана (поле group в plan.json начинается с «G03 …»), у которых уже есть генератор */
function groupIds(groups) {
  const plan = JSON.parse(fs.readFileSync(path.join(MOD, 'plan', 'plan.json'), 'utf8'))
  const ready = new Set(allIds())
  return plan.filter((x) => groups.some((g) => String(x.group || '').startsWith(g))).map((x) => x.id).filter((id) => ready.has(id))
}
const many = mode === 'sheets' || mode === 'check'
const ids = many && (flags.all || idArg === '--all') ? allIds()
  : many && typeof flags.group === 'string' ? groupIds(flags.group.split(',').map((s) => s.trim()).filter(Boolean))
    : idArg.split(',').map((s) => s.trim()).filter(Boolean)
if (!ids.length) { console.log('нет id'); process.exit(2) }

// ---------------------------------------------------------------- сборка harness (esbuild)
const ENV = { DEV: false, PROD: true, MODE: 'production', BASE_URL: '/', SSR: false }
/** импорты в духе Vite: «файл?url», «файл?raw» */
const viteQuery = {
  name: 'vite-query',
  setup(b) {
    b.onResolve({ filter: /\?(url|raw|inline)$/ }, (a) => ({
      path: path.resolve(a.resolveDir, a.path.replace(/\?.*$/, '')), namespace: 'vq', pluginData: a.path.endsWith('?raw') ? 'text' : 'file',
    }))
    b.onLoad({ filter: /.*/, namespace: 'vq' }, (a) => ({ contents: fs.readFileSync(a.path), loader: a.pluginData, resolveDir: path.dirname(a.path) }))
  },
}
/** только для сборки harness: последняя Stage, у которой вызывался reset() (кадр), — в globalThis.__fsStage (режим check
 *  читает из неё атомы, электроны и их подписи; код приложения не меняется) */
const stageHook = {
  name: 'fs-stage-hook',
  setup(b) {
    b.onLoad({ filter: /formationSchool[\\/]engine[\\/]stage\.ts$/ }, (a) => ({
      contents: fs.readFileSync(a.path, 'utf8') +
        '\n;(() => { const r = Stage.prototype.reset; Stage.prototype.reset = function () { (globalThis as unknown as { __fsStage: Stage }).__fsStage = this; return r.call(this) } })()\n',
      loader: 'ts', resolveDir: path.dirname(a.path),
    }))
  },
}
async function build() {
  const outdir = path.join(ROOT, '.tmp', 'fs-harness', `${process.pid}-${crypto.randomBytes(4).toString('hex')}`)
  fs.mkdirSync(outdir, { recursive: true })
  await esbuild.build({
    absWorkingDir: ROOT,
    entryPoints: { entry: path.join(MOD, 'harness', 'entry.ts') },
    bundle: true, format: 'esm', splitting: true, outdir, platform: 'browser', target: ['es2022'],
    loader: {
      '.json': 'json', '.ttf': 'file', '.woff': 'file', '.woff2': 'file', '.otf': 'file', '.png': 'file', '.jpg': 'file', '.jpeg': 'file',
      '.webp': 'file', '.svg': 'file', '.glb': 'file', '.mp3': 'file', '.wav': 'file',
    },
    assetNames: 'assets/[name]-[hash]', chunkNames: 'chunks/[name]-[hash]', publicPath: '/',
    define: {
      'import.meta.env': JSON.stringify(ENV), 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'import.meta.env.SSR': 'false',
      'import.meta.env.MODE': '"production"', 'import.meta.env.BASE_URL': '"/"', 'process.env.NODE_ENV': '"production"',
    },
    jsx: 'automatic', logLevel: 'error', tsconfig: path.join(ROOT, 'tsconfig.app.json'), plugins: [viteQuery, stageHook],
  })
  fs.writeFileSync(path.join(outdir, 'index.html'), `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>formation-school harness</title>
<style>html,body{margin:0;padding:0;overflow:hidden;background:${THEME === 'dark' ? '#0c1226' : '#ffffff'}}#app{position:relative}</style></head>
<body><div id="app"></div><div id="slot"></div><script type="module" src="/entry.js"></script></body></html>`)
  return outdir
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf': 'font/ttf',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.otf': 'font/otf', '.map': 'application/json', '.glb': 'model/gltf-binary',
}
function serve(dir) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    if (p === '/') p = '/index.html'
    const f = path.join(dir, p)
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' })
    fs.createReadStream(f).pipe(res)
  })
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)))
}

function ffmpegPath() {
  const dir = 'C:/Users/Первый/AppData/Local/Python/pythoncore-3.14-64/Lib/site-packages/imageio_ffmpeg/binaries'
  const f = fs.existsSync(dir) ? fs.readdirSync(dir).find((n) => /^ffmpeg.*\.exe$/i.test(n)) : null
  if (!f) throw new Error('ffmpeg не найден (pip-пакет imageio-ffmpeg)')
  return path.join(dir, f)
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const plain = (s) => String(s).replace(/<[^>]+>/g, '')

// ---------------------------------------------------------------- страница
async function openScene(browser, base, id, theme = THEME) {
  const errors = []
  const page = await browser.newPage({ viewport: { width: VW, height: VH + (COMPACT || mode === 'selftest' ? 150 : 0) }, deviceScaleFactor: SCALE })
  page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message)))
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`HTTP ${r.status()}: ${r.url()}`) })
  page.on('requestfailed', (r) => { if (!/favicon/.test(r.url())) errors.push(`запрос не прошёл: ${r.url()}`) })
  page.on('console', (m) => { if (/too many active webgl|context lost|CONTEXT_LOST/i.test(m.text())) errors.push(`console.${m.type()}: ${m.text()}`) })
  const q = new URLSearchParams({ id, theme, locale: LOCALE, w: String(VW), h: String(VH), ...(COMPACT ? { compact: '1' } : {}) })
  await page.goto(`${base}/index.html?${q}`)
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 90000 })
  const info = await page.evaluate(() => (window.__fs ? { duration: window.__fs.duration, steps: window.__fs.steps } : null))
  const draw = (t) => page.evaluate((tt) => new Promise((res) => { window.__fs.renderAt(tt); requestAnimationFrame(() => requestAnimationFrame(() => res())) }), t)
  const pageErrors = async () => [...errors, ...(await page.evaluate(() => window.__fsErrors || []))]
  const shot = async (opts = {}) => {
    if (COMPACT) {
      const h = await page.evaluate(() => document.body.scrollHeight)
      return page.screenshot({ ...opts, clip: { x: 0, y: 0, width: VW, height: Math.min(h, VH + 150) } })
    }
    return page.screenshot({ ...opts, clip: { x: 0, y: 0, width: VW, height: VH } })
  }
  return { page, info, draw, shot, pageErrors }
}

/** число пикселей, где каналы отличаются больше чем на 40 */
async function diffCount(b1, b2) {
  const [x, y] = await Promise.all([sharp(b1).raw().toBuffer({ resolveWithObject: true }), sharp(b2).raw().toBuffer({ resolveWithObject: true })])
  if (x.info.width !== y.info.width || x.info.height !== y.info.height) return Infinity
  let n = 0
  const c = x.info.channels
  for (let i = 0; i < x.data.length; i += c) {
    if (Math.max(Math.abs(x.data[i] - y.data[i]), Math.abs(x.data[i + 1] - y.data[i + 1]), Math.abs(x.data[i + 2] - y.data[i + 2])) > 40) n++
  }
  return n
}

/** самопроверка плеера: тема и язык на лету, узкий кадр, часы, переход к шагу, dispose и повторный монтаж */
async function selftest(browser, base, id, sc) {
  const lines = [], fail = []
  const ok = (cond, msg) => { lines.push(`  ${cond ? '✓' : '✗'} ${msg}`); if (!cond) fail.push(msg) }
  const { page, info, draw } = sc
  const raf2 = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const grab = (p) => p.screenshot({ type: 'png', clip: { x: 0, y: 0, width: VW, height: VH } })
  const st = info.steps[Math.min(2, info.steps.length - 1)], tm = (st.t0 + st.t1) / 2
  const lim = VW * VH * 0.002
  await draw(tm)
  const light = await grab(page)
  await page.evaluate(() => window.__fs.setTheme('dark')); await raf2(page)
  const switched = await grab(page)
  const p2 = await openScene(browser, base, id, 'dark')
  await p2.draw(tm)
  const fresh = await grab(p2.page)
  await p2.page.close()
  const dDark = await diffCount(switched, fresh)
  ok(dDark <= lim, `тема на лету = тёмная со старта (отличий ${dDark} px)`)
  await page.evaluate(() => window.__fs.setTheme('light')); await raf2(page)
  const back = await diffCount(light, await grab(page))
  ok(back <= lim, `обратно светлая = исходной (отличий ${back} px)`)
  await page.evaluate(() => window.__fs.setLocale('uz')); await raf2(page)
  const uzShot = await grab(page)
  const capUz = await page.evaluate(() => document.querySelector('.fs-hud .cap .t')?.textContent || '')
  ok((await diffCount(light, uzShot)) > 50 && capUz.length > 0, `язык uz на лету: «${capUz}»`)
  await page.evaluate(() => window.__fs.setLocale('ru')); await raf2(page)
  const ruBack = await diffCount(light, await grab(page))
  ok(ruBack <= lim, `обратно ru = исходному (отличий ${ruBack} px)`)
  // узкий кадр 390 px: компактный режим, подпись шага — во внешнем слоте
  await page.evaluate(() => { const a = document.getElementById('app'); a.style.width = '390px'; a.style.height = '219px'; document.getElementById('slot').style.width = '390px' })
  await page.waitForTimeout(250); await raf2(page)
  const cmp = await page.evaluate(() => ({
    compact: document.querySelector('.fs-root')?.classList.contains('fs-compact'), slot: document.querySelector('#slot .fs-capslot .t')?.textContent || '',
    canvasW: document.querySelector('.fs-gl')?.width, state: window.__fs.ctl.state.compact,
  }))
  ok(cmp.compact && cmp.state && cmp.slot.length > 0, `узкий кадр 390 px: компактный режим, подпись в слоте «${cmp.slot}», холст ${cmp.canvasW} px`)
  fs.mkdirSync(path.join(OUT, 'stills'), { recursive: true })
  const fNarrow = path.join(OUT, 'stills', `${id}-selftest-390.png`)
  fs.writeFileSync(fNarrow, await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 390, height: 219 + 120 } }))
  lines.push(`    ${fNarrow}`)
  await page.evaluate(() => { const a = document.getElementById('app'); a.style.width = '1280px'; a.style.height = '720px'; document.getElementById('slot').style.width = '1280px' })
  await page.waitForTimeout(250); await raf2(page)
  const wide = await page.evaluate(() => ({ compact: document.querySelector('.fs-root')?.classList.contains('fs-compact'), slot: !!document.querySelector('#slot .fs-capslot') }))
  ok(!wide.compact && !wide.slot, 'обратно 1280 px: обычный режим, слот пуст')
  // часы: play → время идёт, pause → стоит; переход к шагу
  const s0 = await page.evaluate(() => { const c = window.__fs.ctl; c.seek(3); c.play(); return c.state })
  await page.waitForTimeout(1200)
  const s1 = await page.evaluate(() => { const c = window.__fs.ctl; const s = c.state; c.pause(); return s })
  ok(s1.playing && s1.t - s0.t > 0.7 && s1.t - s0.t < 1.8, `play: время идёт (${s0.t.toFixed(2)} → ${s1.t.toFixed(2)} c)`)
  const s2 = await page.evaluate(() => { const c = window.__fs.ctl; c.setSpeed(1.25); c.seekStep(3); return c.state })
  ok(!s2.playing && s2.step === 3 && Math.abs(s2.t - info.steps[3].t0) < 0.01 && s2.speed === 1.25, `seekStep(3) → шаг ${s2.step}, t = ${s2.t.toFixed(2)}, скорость ${s2.speed}`)
  // dispose и повторный монтаж ×3 — без утечки контекстов WebGL
  for (let i = 0; i < 3; i++) await page.evaluate(() => window.__fs.remount())
  const nRoots = await page.evaluate(() => ({ roots: document.querySelectorAll('.fs-root').length, canvases: document.querySelectorAll('canvas').length }))
  ok(nRoots.roots === 1 && nRoots.canvases === 1, `3 раза dispose + монтаж: кадров ${nRoots.roots}, холстов ${nRoots.canvases}`)
  await page.evaluate(() => window.__fs.ctl.dispose())
  const gone = await page.evaluate(() => document.querySelectorAll('.fs-root, canvas').length)
  ok(gone === 0, 'dispose: DOM и холст убраны')
  return { lines, fail }
}

async function makeSheet(sc, id) {
  const { info, draw, shot } = sc
  const marks = info.steps.map((s) => ({ t: (s.t0 + s.t1) / 2, label: `${s.i + 1}. ${plain(s.title)}` }))
  marks.push({ t: Math.max(0, info.duration - 0.05), label: 'конец' })
  const tw = COLS >= 3 ? 640 : 800, th = Math.round((tw * (COMPACT ? VH + 150 : VH)) / VW), lh = 30, gap = 8
  const tiles = []
  for (const m of marks) {
    await draw(m.t)
    const png = await shot({ type: 'png' })
    const img = await sharp(png).resize(tw, th).toBuffer()
    const cap = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${lh}"><rect width="100%" height="100%" fill="#1f2430"/>` +
      `<text x="10" y="20" font-family="Segoe UI, Arial" font-size="15" fill="#e8ecf4">${esc(m.label)} · t = ${m.t.toFixed(2)} c</text></svg>`)
    tiles.push({ img, cap })
  }
  const rows = Math.ceil(tiles.length / COLS)
  const W = COLS * tw + (COLS + 1) * gap, H = rows * (th + lh) + (rows + 1) * gap + 34
  const head = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="34"><text x="${gap}" y="24" font-family="Segoe UI, Arial" font-size="18" font-weight="700" fill="#ffffff">${esc(id)} · ${THEME} · ${LOCALE} · ${info.duration.toFixed(1)} c · ${info.steps.length} шагов</text></svg>`)
  const comp = [{ input: head, left: 0, top: 0 }]
  tiles.forEach((t, i) => {
    const x = gap + (i % COLS) * (tw + gap), y = 34 + gap + Math.floor(i / COLS) * (th + lh + gap)
    comp.push({ input: t.img, left: x, top: y }, { input: t.cap, left: x, top: y + th })
  })
  fs.mkdirSync(path.join(OUT, 'sheets'), { recursive: true })
  const out = path.join(OUT, 'sheets', `${id}${sfx}.jpg`)
  await sharp({ create: { width: W, height: H, channels: 3, background: '#3a3f4b' } }).composite(comp).jpeg({ quality: 86 }).toFile(out)
  return out
}

// ---------------------------------------------------------------- автопроверка кадров (check)
/**
 * Выполняется в странице: для каждого момента times — кадр (renderAt синхронно обновляет холст и DOM), затем замеры:
 * подписи сцены (.fs-labels .lab: символы атомов, подписи слоёв, чипы, свободные подписи, доска), HUD (шапка, уравнение
 * и условие над стрелкой, ярлыки, строки подписи шага, сноска, полоска шагов), шарики и кольца атомов, электроны (из
 * Stage, которую выставил stageHook). Возвращает проблемы по кадрам.
 */
function probeFrames(times) {
  const out = []
  for (const t of times) {
    window.__fs.renderAt(t)
    const S = globalThis.__fsStage, root = document.querySelector('.fs-root')
    if (!S || !root) { out.push({ t, p: [{ type: 'error', a: 'нет сцены (Stage) в кадре', b: '' }] }); continue }
    const R0 = root.getBoundingClientRect(), W = R0.width, H = R0.height, kk = W / 1280, SAFE = 46 * kk, TOL = 2 * kk
    const opOf = (el) => {
      let o = 1
      for (let e = el; e && e !== root.parentElement; e = e.parentElement) {
        const cs = getComputedStyle(e)
        if (cs.display === 'none' || cs.visibility === 'hidden') return 0
        o *= parseFloat(cs.opacity)
        if (!(o > 0)) return 0
      }
      return o
    }
    const rel = (r) => ({ x0: r.left - R0.left, y0: r.top - R0.top, x1: r.right - R0.left, y1: r.bottom - R0.top })
    const text = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 44)
    /** строки текста элемента (Range), слитые по строке: у подписи шага блок шире текста */
    const lines = (el) => {
      const rg = document.createRange(); rg.selectNodeContents(el)
      const res = []
      for (const r of [...rg.getClientRects()].filter((x) => x.width > 0.5 && x.height > 0.5).map(rel).sort((a, b) => a.y0 - b.y0)) {
        const L = res.find((o) => Math.min(o.y1, r.y1) - Math.max(o.y0, r.y0) > 0.5 * Math.min(o.y1 - o.y0, r.y1 - r.y0))
        if (L) { L.x0 = Math.min(L.x0, r.x0); L.x1 = Math.max(L.x1, r.x1); L.y0 = Math.min(L.y0, r.y0); L.y1 = Math.max(L.y1, r.y1) } else res.push({ ...r })
      }
      return res
    }
    // --- HUD
    const hud = []
    const addHud = (sel, name, byLines, minOp = 0.15) => document.querySelectorAll(sel).forEach((el) => {
      if (opOf(el) > minOp) for (const b of byLines ? lines(el) : [rel(el.getBoundingClientRect())]) if (b.x1 - b.x0 > 1) hud.push({ ...b, name: `${name}: ${text(el)}` })
    })
    addHud('.fs-hud .hdr .k', 'шапка', true); addHud('.fs-hud .hdr .n > *', 'шапка', false)
    addHud('.fs-hud .eq', 'уравнение', false, 0.1); addHud('.fs-hud .eq em', 'условие', false, 0.1)
    addHud('.fs-hud .chips > div', 'ярлык', false); addHud('.fs-hud .cap .t', 'подпись шага', true); addHud('.fs-hud .cap .x', 'подпись шага', true)
    addHud('.fs-hud .note', 'сноска', true); addHud('.fs-hud .prog', 'полоска шагов', false)
    // --- подписи сцены: чьи (атом) — по элементам подписей атомов
    const owner = new Map()
    S.atoms.forEach((A, i) => {
      for (const k of ['dSym', 'dDq', 'dOx', 'dCore']) if (A[k]) owner.set(A[k].d, i)
      for (const l of A.dSub || []) owner.set(l.d, i)
    })
    const labs = []
    document.querySelectorAll('.fs-labels .lab').forEach((el) => {
      if (opOf(el) < 0.35) return
      const c = ' ' + el.className + ' '
      const kind = c.includes(' sym ') ? 'sym' : c.includes(' core ') ? 'core' : c.includes(' sub ') ? 'sub' : c.includes(' ox ') ? 'ox' : c.includes(' free ') ? 'free' : 'q'
      const r = rel(el.getBoundingClientRect())
      if (r.x1 - r.x0 < 1 || r.y1 - r.y0 < 1) return
      labs.push({ ...r, kind, who: owner.has(el) ? owner.get(el) : -1, name: `${kind}${owner.has(el) ? '@' + S.atoms[owner.get(el)].el + '#' + owner.get(el) : ''}: ${text(el)}` })
    })
    // --- атомы (шарик и видимые кольца) и электроны
    const PXZ = S.PX * S.view.zoom, discs = [], es = []
    S.atoms.forEach((A, i) => {
      if (!(A.a > 0.85)) return // влетающие при росте решётки частицы (прозрачнее) не считаем
      const [x, y] = S.px(A.x, A.y)
      discs.push({ i, x, y, r: A.r * PXZ, R: A.extent(true) * PXZ, name: `атом ${A.el}#${i}` })
    })
    for (const e of S.es) if (e.a > 0.5) { const [x, y] = S.px(e.x, e.y); es.push({ x, y, r: 0.105 * e.s * PXZ }) }
    const P = []
    const inter = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > TOL && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > TOL
    const circ = (c, R, b) => { const dx = Math.max(b.x0 - c.x, 0, c.x - b.x1), dy = Math.max(b.y0 - c.y, 0, c.y - b.y1); return R > TOL && dx * dx + dy * dy < (R - TOL) * (R - TOL) }
    const outside = (b) => b.x0 < SAFE - 1 || b.y0 < SAFE - 1 || b.x1 > W - SAFE + 1 || b.y1 > H - SAFE + 1
    const bx = (b) => `${Math.round(b.x0)},${Math.round(b.y0)}–${Math.round(b.x1)},${Math.round(b.y1)}`
    const own = labs.filter((l) => l.kind !== 'sym' && l.kind !== 'core')
    // 0. название в шапке не обрезано (B1: «меди(I…»): ширина текста больше блока — значит, его срезало
    document.querySelectorAll('.fs-hud .hdr .n b').forEach((b) => {
      if (opOf(b) > 0.15 && b.scrollWidth > b.clientWidth + 1) P.push({ type: 'hdrClip', a: `название: ${text(b)}`, b: `${b.scrollWidth} > ${b.clientWidth} px` })
    })
    // 1. подписи сцены друг с другом
    for (let i = 0; i < own.length; i++) for (let j = i + 1; j < own.length; j++) if (inter(own[i], own[j])) P.push({ type: 'overlap', a: own[i].name, b: own[j].name })
    // 2. подписи и атомы — против уравнения, ярлыков, шапки, подписи шага, сноски
    for (const l of own) for (const h of hud) if (inter(l, h)) P.push({ type: 'hud', a: l.name, b: h.name })
    for (const d of discs) for (const h of hud) if (circ(d, d.R, h)) P.push({ type: 'hud', a: d.name, b: h.name })
    // 2а. сноска внизу слева не наезжает на полоску шагов и на строки подписи шага (длинные сноски переносятся)
    for (const n of hud.filter((h) => h.name.startsWith('сноска'))) {
      for (const h of hud) if ((h.name.startsWith('полоска шагов') || h.name.startsWith('подпись шага')) && inter(n, h)) P.push({ type: 'note', a: n.name, b: h.name })
    }
    // 2б. длинное уравнение справа не подходит к названию слева ближе 12 px (tb_cuoh2co3)
    for (const q of hud.filter((h) => h.name.startsWith('уравнение'))) {
      for (const h of hud) if (h.name.startsWith('шапка') && inter({ ...q, x0: q.x0 - 12 }, h)) P.push({ type: 'eqHead', a: q.name, b: h.name })
    }
    // 3. безопасная зона 46 px
    for (const l of own) if (outside(l)) P.push({ type: 'safe', a: l.name, b: bx(l) })
    for (const d of discs) { const b = { x0: d.x - d.R, y0: d.y - d.R, x1: d.x + d.R, y1: d.y + d.R }; if (outside(b)) P.push({ type: 'safe', a: d.name, b: bx(b) }) }
    // 4. подпись на чужом шарике или на электроне
    for (const l of own) {
      for (const d of discs) if (d.i !== l.who && circ(d, d.r, l)) P.push({ type: 'onAtom', a: l.name, b: d.name })
      if (es.some((e) => circ(e, e.r + TOL, l))) P.push({ type: 'onAtom', a: l.name, b: 'электрон' })
    }
    // 5. 3D-объекты сцены (все видимые меши: шарики, палочки, реквизит — кроме свечений и подложек) по проекции
    //    bbox: за краем кадра и на ярлыках HUD справа вверху (плавающий газ у чипов — polish «Gas у HUD-чипов»)
    //    (камера ортографическая: место — S.px по мировым x, y; шарики, электроны и реквизит — сферы и кубики; палочки
    //    и кольца не берём — их концы и так атомы)
    const objs = []
    if (S.scene) {
      S.scene.traverseVisible((o) => {
        const gt = o.isMesh && o.geometry ? o.geometry.type : ''
        if (gt !== 'SphereGeometry' && gt !== 'BoxGeometry') return
        const m = Array.isArray(o.material) ? o.material[0] : o.material
        if (!m || !(m.opacity >= 0.5) || m.depthTest === false) return
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
        const e = o.matrixWorld.elements, r = (o.geometry.boundingSphere?.radius ?? 1) * o.matrixWorld.getMaxScaleOnAxis() * (gt === 'BoxGeometry' ? 0.75 : 1)
        if (!(r > 0) || r > 40) return
        const [x, y] = S.px(e[12], e[13]), rp = r * PXZ
        if (rp > 1.5) objs.push({ x, y, r: rp, name: gt === 'BoxGeometry' ? 'кубик' : rp < 8 ? 'точка' : 'шарик' })
      })
    }
    const chipsHud = hud.filter((h) => h.name.startsWith('ярлык') || h.name.startsWith('уравнение'))
    for (const o of objs) {
      // за кадром: центр объекта — внутри кадра, но край выходит больше чем на четверть радиуса (частично обрезан)
      const cut = Math.max(-(o.x - o.r), o.x + o.r - W, -(o.y - o.r), o.y + o.r - H)
      if (cut > Math.max(2, o.r * 0.25) && o.x > 0 && o.x < W && o.y > 0 && o.y < H) P.push({ type: 'offFrame', a: `3D ${o.name}`, b: `${Math.round(o.x)},${Math.round(o.y)} r${Math.round(o.r)}` })
      for (const h of chipsHud) if (circ(o, o.r * 0.85, h)) P.push({ type: 'onChip', a: `3D ${o.name}`, b: h.name })
    }
    // 6. образец вещества (acts/props Sample) отличим от фона темы: контраст заливки с фоном ≥ 1,6 или виден контур (О1)
    if (S.scene) {
      // цвет материала three.js уже линейный (ColorManagement): относительная яркость — без перевода из sRGB
      const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
      const bgL = S.theme === 'dark' ? 0.009 : 0.93
      let low = null, rim = false
      S.scene.traverseVisible((o) => {
        if (o.name === 'sampleRim' && o.material.opacity > 0.25) rim = true
        if (o.name !== 'sample' || !(o.material.opacity >= 0.6)) return
        const L = lum(o.material.color), cr = (Math.max(L, bgL) + 0.05) / (Math.min(L, bgL) + 0.05)
        if (cr < 1.6 && (low === null || cr < low)) low = cr
      })
      if (low !== null && !rim) P.push({ type: 'sample', a: 'образец сливается с фоном', b: `контраст ${low.toFixed(2)} (нужно ≥ 1,6 или контур)` })
    }
    // 6. счётчик «отдано n = принято n» (доска / счётчик переноса): число на кадре — для проверки темпа (О8)
    let cnt = null
    document.querySelectorAll('.fs-labels .lab').forEach((el) => {
      if (cnt !== null || opOf(el) < 0.35) return
      const m = /(?:отдано|berildi|lost)\s*(\d+)\s*=/.exec(el.textContent || '')
      if (m) cnt = Number(m[1])
    })
    out.push({ t, p: P, cnt })
  }
  return out
}

async function checkScene(sc, id) {
  const { page, info } = sc
  const T0 = info.steps.length ? info.steps[0].t0 : 0, set = new Set()
  for (let t = T0; t < info.duration; t += STEP) set.add(Math.round(t * 100) / 100)
  for (const s of info.steps) for (const t of [s.t0 + 0.06, (s.t0 + s.t1) / 2, s.t1 - 0.06]) set.add(Math.round(t * 100) / 100)
  set.add(Math.round((info.duration - 0.02) * 100) / 100)
  const times = [...set].filter((t) => t >= T0 && t <= info.duration).sort((a, b) => a - b)
  const frames = []
  for (let i = 0; i < times.length; i += 24) frames.push(...await page.evaluate(probeFrames, times.slice(i, i + 24)))
  // одна и та же проблема на соседних кадрах — один отрезок времени
  const byKey = new Map()
  for (const f of frames) for (const p of f.p) {
    const key = `${p.type}|${p.a}|${p.b}`
    const g = byKey.get(key) ?? { type: p.type, a: p.a, b: p.b, spans: [] }
    const last = g.spans[g.spans.length - 1]
    if (last && f.t - last[1] <= STEP + 0.31) last[1] = f.t; else g.spans.push([f.t, f.t])
    byKey.set(key, g)
  }
  // 3D за кадром / на ярлыках HUD: мелькание короче 0,45 с (камера отъезжает на смене шага, частица раствора проплывает
  // у края) не считаем — глаз его не замечает; держится дольше — проблема
  const brief = (g) => (g.type === 'offFrame' || g.type === 'onChip') && g.spans.every(([a, b]) => b - a < 0.45)
  const problems = [...byKey.values()].filter((g) => !brief(g)).map((g) => ({ ...g, spans: g.spans.map(([a, b]) => [Number(a.toFixed(2)), Number(b.toFixed(2))]) }))
  const stepAt = (t) => { const s = [...info.steps].reverse().find((x) => t >= x.t0); return s ? s.id : 'intro' }
  for (const p of problems) p.steps = [...new Set(p.spans.map(([a]) => stepAt(a)))]
  // О8: итог счётчика «отдано n = принято n» держится на экране ≥ 1,5 с до смены шага (fe3o4: 8 = 8 — на 1,6 с позже)
  {
    const fr = [...frames].sort((x, y) => x.t - y.t), runs = []
    for (const f of fr) { if (f.cnt === null) { runs.push(null); continue } if (!runs.length || runs.at(-1) === null) runs.push([]); runs.at(-1).push(f) }
    for (const run of runs) {
      if (!run || run.length < 2) continue
      const nMax = Math.max(...run.map((f) => f.cnt))
      if (!(nMax > 0)) continue
      const reach = run.find((f) => f.cnt === nMax).t, lastT = Math.max(...run.filter((f) => f.cnt === nMax).map((f) => f.t))
      const hold = lastT - reach + (run.at(-1).t - run.at(-2).t)
      if (hold < 1.5 - 0.06) problems.push({ type: 'tempo', a: `счётчик ${nMax} = ${nMax} держится ${hold.toFixed(2)} c`, b: 'нужно ≥ 1,5 c', spans: [[Number(reach.toFixed(2)), Number(lastT.toFixed(2))]], steps: [stepAt(reach)] })
    }
  }

  return { frames: times.length, problems }
}

// ---------------------------------------------------------------- запуск
const t0 = Date.now()
const checkSummary = []
const outdir = await build()
const server = await serve(outdir)
const base = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const failures = []
try {
  for (const id of ids) {
    const sc = await openScene(browser, base, id)
    if (!sc.info) {
      failures.push({ id, errors: await sc.pageErrors() })
      await sc.page.close()
      continue
    }
    const { info, draw, shot } = sc
    if (mode === 'stills') {
      const times = timesArg ? timesArg.split(',').map(Number) : info.steps.map((s) => (s.t0 + s.t1) / 2)
      fs.mkdirSync(path.join(OUT, 'stills'), { recursive: true })
      for (const t of times) {
        await draw(t)
        const f = path.join(OUT, 'stills', `${id}${sfx}_${t.toFixed(2).padStart(5, '0')}.png`)
        fs.writeFileSync(f, await shot({ type: 'png' }))
        console.log(f)
      }
    } else if (mode === 'sheet' || mode === 'sheets') {
      console.log(await makeSheet(sc, id))
    } else if (mode === 'selftest') {
      console.log(`selftest ${id}`)
      const r = await selftest(browser, base, id, sc)
      for (const l of r.lines) console.log(l)
      if (r.fail.length) failures.push({ id, errors: r.fail })
    } else if (mode === 'video') {
      fs.mkdirSync(path.join(OUT, 'video'), { recursive: true })
      const out = path.join(OUT, 'video', `${id}${sfx}.mp4`)
      const ff = spawn(ffmpegPath(), ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2:in_range=pc:out_range=tv,format=yuv420p', '-color_range', 'tv',
        '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
      const n = Math.round(info.duration * FPS), tv = Date.now()
      for (let f = 0; f < n; f++) {
        await draw(f / FPS)
        const buf = await shot({ type: 'jpeg', quality: 95 })
        if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r))
        if (f % 150 === 0) console.log(id, `${f}/${n}`, ((Date.now() - tv) / 1000).toFixed(0) + ' c')
      }
      ff.stdin.end()
      await new Promise((r) => ff.on('close', r))
      console.log(out, (fs.statSync(out).size / 1e6).toFixed(1) + ' МБ')
    } else if (mode === 'check') {
      const r = await checkScene(sc, id)
      const errors = [...new Set(await sc.pageErrors())]
      fs.mkdirSync(path.join(OUT, 'check'), { recursive: true })
      fs.writeFileSync(path.join(OUT, 'check', `${id}${sfx}.json`), JSON.stringify({ id, theme: THEME, locale: LOCALE, duration: info.duration, frames: r.frames, problems: r.problems, errors }, null, 1))
      checkSummary.push({ id, n: r.problems.length, errors: errors.length })
      const cnt = {}
      for (const p of r.problems) cnt[p.type] = (cnt[p.type] || 0) + 1
      console.log(`check ${id}${sfx}: кадров ${r.frames}, проблем ${r.problems.length}${r.problems.length ? ' (' + Object.entries(cnt).map(([k, v]) => `${k} ${v}`).join(', ') + ')' : ''}${errors.length ? `, ошибок страницы ${errors.length}` : ''}`)
      for (const p of r.problems.slice(0, Number(flags.top || 8))) console.log(`  ${p.type} [${p.spans.map(([a, b]) => a === b ? a : `${a}–${b}`).join(', ')}] ${p.a}  ×  ${p.b}`)
      if (r.problems.length > Number(flags.top || 8)) console.log(`  … ещё ${r.problems.length - Number(flags.top || 8)} — .tmp/fs/check/${id}${sfx}.json`)
      if (errors.length) failures.push({ id, errors })
      else if (r.problems.length) failures.push({ id, errors: [`кадры: проблем ${r.problems.length}`] })
      await sc.page.close()
      continue
    }
    const errs = await sc.pageErrors()
    if (errs.length) failures.push({ id, errors: errs })
    await sc.page.close()
  }
} finally {
  await browser.close()
  server.close()
  if (!flags.keep) fs.rmSync(outdir, { recursive: true, force: true })
}
if (mode === 'check' && checkSummary.length > 1) {
  const bad = checkSummary.filter((x) => x.n || x.errors)
  console.log(`\ncheck: веществ ${checkSummary.length}, чистых ${checkSummary.length - bad.length}${bad.length ? '; с проблемами: ' + bad.map((x) => `${x.id} (${x.n}${x.errors ? ` + ош. ${x.errors}` : ''})`).join(', ') : ''}`)
}
console.log(`готово за ${((Date.now() - t0) / 1000).toFixed(1)} c`)
if (failures.length) {
  console.log('\nПРОВАЛЫ:')
  for (const f of failures) for (const e of [...new Set(f.errors)]) console.log(`  ${f.id}: ${e}`)
  process.exit(1)
}
