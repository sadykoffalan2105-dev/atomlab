// Рендер сцен «Как образуется» по-школьному: esbuild собирает harness в свою временную папку → свой http-сервер на
// случайном порту → Edge (Playwright). Параллельные запуски разных агентов друг другу не мешают.
//   node scripts/formation-school/render.mjs stills <id> 1,5.5,12 [--theme dark] [--locale uz] [--w 1280 --h 720] [--scale 1]
//   node scripts/formation-school/render.mjs sheet <id> [--theme dark] [--locale uz] [--cols 3]
//   node scripts/formation-school/render.mjs sheets <id1,id2,...|--all> [--theme dark]
//   node scripts/formation-school/render.mjs video <id> [--theme dark] [--locale uz] [--fps 30] [--scale 1.5]
//   node scripts/formation-school/render.mjs selftest <id>   — тема/язык на лету, узкий кадр, часы, dispose
// Флаги: --compact (узкий кадр с подписью шага под ним), --keep (не удалять сборку). Провалы console.assert и ошибки
// страницы → список и код выхода 1. Результаты — в .tmp/fs/{stills,sheets,video}/.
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
if (!['stills', 'sheet', 'sheets', 'video', 'selftest'].includes(mode)) {
  console.log('режимы: stills <id> <t1,t2,…> | sheet <id> | sheets <id1,id2|--all> | video <id> | selftest <id>')
  process.exit(2)
}
const sfx = (THEME === 'dark' ? '-dark' : '') + (LOCALE !== 'ru' ? '-' + LOCALE : '') + (COMPACT ? '-compact' : '') + (VW !== 1280 && !COMPACT ? `-${VW}` : '')

function allIds() {
  const txt = fs.readFileSync(path.join(MOD, 'registry.gen.ts'), 'utf8')
  const m = /SCHOOL_SCENARIO_IDS[^=]*=\s*\[([^\]]*)\]/.exec(txt)
  return m ? [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]) : []
}
const ids = mode === 'sheets' && (flags.all || idArg === '--all') ? allIds() : idArg.split(',').map((s) => s.trim()).filter(Boolean)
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
    jsx: 'automatic', logLevel: 'error', tsconfig: path.join(ROOT, 'tsconfig.app.json'), plugins: [viteQuery],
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

// ---------------------------------------------------------------- запуск
const t0 = Date.now()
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
console.log(`готово за ${((Date.now() - t0) / 1000).toFixed(1)} c`)
if (failures.length) {
  console.log('\nПРОВАЛЫ:')
  for (const f of failures) for (const e of [...new Set(f.errors)]) console.log(`  ${f.id}: ${e}`)
  process.exit(1)
}
