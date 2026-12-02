// Рендер эскизов «Как образуется».
//   node tools/render.mjs stills <сцена> 1,5,9.5   — отдельные кадры в «кадры/» (для проверки)
//   node tools/render.mjs video  <сцена>           — ролик MP4 (H.264) в «видео/»
// Переменные среды: THEME=light|dark, SCALE=1.5 (1280×720 × SCALE), FPS=30.
import { createRequire } from 'node:module'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const require = createRequire('C:/Users/Первый/Desktop/химия/package.json')
const { chromium } = require('playwright')
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ENGINE = path.join(ROOT, 'engine')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf' }
const [mode = 'stills', scene = 'nacl', arg3 = ''] = process.argv.slice(2)
const THEME = process.env.THEME || 'light', SCALE = +(process.env.SCALE || 1.5), FPS = +(process.env.FPS || 30)

const server = http.createServer((req, res) => {
  const p = path.join(ENGINE, decodeURIComponent(new URL(req.url, 'http://x').pathname))
  if (!p.startsWith(ENGINE) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' })
  fs.createReadStream(p).pipe(res)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}`

function ffmpegPath() {
  const dir = 'C:/Users/Первый/AppData/Local/Python/pythoncore-3.14-64/Lib/site-packages/imageio_ffmpeg/binaries'
  const f = fs.readdirSync(dir).find((n) => /^ffmpeg.*\.exe$/i.test(n))
  if (!f) throw new Error('ffmpeg не найден')
  return path.join(dir, f)
}

const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: SCALE })
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) console.log('console:', m.text()) })
  page.on('pageerror', (e) => console.log('pageerror:', e.message))
  await page.goto(`${base}/stage.html?s=${scene}&theme=${THEME}`)
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 })
  const dur = await page.evaluate(() => window.__duration)
  const draw = (t) => page.evaluate((tt) => new Promise((res) => { window.__renderAt(tt); requestAnimationFrame(() => requestAnimationFrame(() => res())) }), t)
  const suffix = THEME === 'dark' ? '-dark' : ''

  if (mode === 'stills') {
    const times = arg3 ? arg3.split(',').map(Number) : [1, dur * 0.25, dur * 0.5, dur * 0.75, dur - 0.5]
    fs.mkdirSync(path.join(ROOT, 'кадры'), { recursive: true })
    for (const t of times) {
      await draw(t)
      await page.screenshot({ path: path.join(ROOT, 'кадры', `${scene}${suffix}_${String(t.toFixed(1)).padStart(5, '0')}.png`) })
    }
    console.log('stills', scene, times.length, 'dur', dur)
  } else {
    const names = { nacl: '5 Соль — хлорид натрия NaCl', co2: '2 Оксид — углекислый газ CO2', cl2: '1 Простое вещество — хлор Cl2', nh3: '6 Бинарное соединение — аммиак NH3', h2so4: '3 Кислота — серная кислота H2SO4', caoh2: '4 Основание — гидроксид кальция Ca(OH)2' }
    fs.mkdirSync(path.join(ROOT, 'видео'), { recursive: true })
    const out = path.join(ROOT, 'видео', `${names[scene] || scene}${THEME === 'dark' ? ' (тёмная тема)' : ''}.mp4`)
    const ff = spawn(ffmpegPath(), ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
    const n = Math.round(dur * FPS), t0 = Date.now()
    for (let f = 0; f < n; f++) {
      await draw(f / FPS)
      const buf = await page.screenshot({ type: 'jpeg', quality: 97 })
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r))
      if (f % 150 === 0) console.log(scene, `${f}/${n}`, ((Date.now() - t0) / 1000).toFixed(0) + ' c')
    }
    ff.stdin.end()
    await new Promise((r) => ff.on('close', r))
    console.log('video', out, (fs.statSync(out).size / 1e6).toFixed(1) + ' МБ', ((Date.now() - t0) / 1000).toFixed(0) + ' c')
  }
} finally {
  await browser.close()
  server.close()
}
