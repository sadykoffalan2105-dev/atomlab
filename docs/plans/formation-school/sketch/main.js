import { Stage } from './engine.js'

const qs = new URLSearchParams(location.search)
const mod = await import(`./scenes/${qs.get('s') || 'nacl'}.js`)
await Promise.all([document.fonts.load('800 24px Onest'), document.fonts.load('500 20px Onest'), document.fonts.load('300 40px Onest')])
await document.fonts.ready

const S = new Stage()
const sc = mod.default(S)
S.setScene(sc)
window.__duration = sc.duration
window.__renderAt = (t) => { S.renderAt(t); return true }
S.renderAt(+(qs.get('t') || 0))
if (qs.get('play')) {
  const t0 = performance.now()
  const loop = () => { S.renderAt(((performance.now() - t0) / 1000) % sc.duration); requestAnimationFrame(loop) }
  loop()
}
window.__ready = true
