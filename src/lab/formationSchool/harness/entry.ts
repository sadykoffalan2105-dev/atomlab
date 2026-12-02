// Точка входа harness: сцена «Как образуется» без React — для scripts/formation-school/render.mjs (esbuild → Edge).
// Параметры адреса: ?id=nacl&theme=dark&locale=uz&w=1280&h=720&compact=1
// Наружу: window.__fs (длина, шаги, renderAt(t) — кадр синхронно), window.__fsErrors (провалы console.assert, ошибки).
import { mountFormationSchool, mountSchoolScene } from '../mount'
import type { Controller, Locale, MountOptions, Scenario, SceneGenerator, Theme } from '../engine/types'
import { atomModesScenario, atomModesScene } from './atomModes'

/** витрины движка (id с «@»): не вещества каталога, только для проверки */
const DEMOS: Record<string, { scenario: Scenario; generator: SceneGenerator }> = {
  '@atoms': { scenario: atomModesScenario, generator: atomModesScene },
}

type FsApi = {
  id: string
  duration: number
  steps: Array<{ id: string; i: number; t0: number; t1: number; title: string }>
  renderAt(t: number): void
  setTheme(th: Theme): void
  setLocale(l: Locale): void
  remount(): Promise<void>
  ctl: Controller
}

declare global {
  interface Window {
    __fs?: FsApi
    __fsErrors: string[]
    __ready?: boolean
  }
}

window.__fsErrors = []
const push = (s: string): void => { window.__fsErrors.push(s) }
const origAssert = console.assert.bind(console)
console.assert = (cond?: boolean, ...data: unknown[]): void => {
  if (!cond) push('assert: ' + (data.length ? data.map((d) => String(d)).join(' ') : '(без текста)'))
  origAssert(cond, ...data)
}
const origError = console.error.bind(console)
console.error = (...data: unknown[]): void => {
  push('console.error: ' + data.map((d) => (d instanceof Error ? d.stack || d.message : String(d))).join(' '))
  origError(...data)
}
window.addEventListener('error', (e) => push('error: ' + (e.error?.stack || e.message)))
window.addEventListener('unhandledrejection', (e) => push('rejection: ' + String((e.reason as Error)?.stack || e.reason)))

async function main(): Promise<void> {
  const qs = new URLSearchParams(location.search)
  const id = qs.get('id') || 'nacl'
  const theme: Theme = qs.get('theme') === 'dark' ? 'dark' : 'light'
  const lq = qs.get('locale')
  const locale: Locale = lq === 'uz' || lq === 'en' ? lq : 'ru'
  const w = Number(qs.get('w') || 1280), h = Number(qs.get('h') || 720)
  const host = document.getElementById('app') as HTMLElement
  host.style.width = w + 'px'; host.style.height = h + 'px'
  const slot = document.getElementById('slot') as HTMLElement | null
  // слот подписи — под кадром и той же ширины (как у плеера на телефоне)
  if (slot) slot.style.width = w + 'px'
  const opts: MountOptions = {
    theme, locale, autoplay: false, preserveDrawingBuffer: true,
    compact: qs.get('compact') === '1' ? true : 'auto', captionSlot: slot,
  }
  const mount = (): Promise<Controller> => (DEMOS[id] ? mountSchoolScene(host, DEMOS[id], opts) : mountFormationSchool(host, id, opts))
  const ctl = await mount()
  await document.fonts.ready
  ctl.resize()
  const api: FsApi = {
    id, duration: ctl.duration, steps: ctl.steps.map((s) => ({ ...s })), ctl,
    renderAt: (t) => api.ctl.seek(t),
    setTheme: (th) => api.ctl.setTheme(th),
    setLocale: (l) => api.ctl.setLocale(l),
    // проверка утечек: освободить и смонтировать заново (selftest)
    remount: async () => { api.ctl.dispose(); api.ctl = await mount() },
  }
  window.__fs = api
  window.__ready = true
}

main().catch((e: unknown) => {
  push('mount: ' + ((e as Error)?.stack || String(e)))
  window.__ready = true
})
