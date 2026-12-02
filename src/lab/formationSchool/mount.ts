// mountFormationSchool(host, id, opts) → Controller: сцена «Как образуется» по-школьному в любом контейнере.
// Сценарий и генератор грузятся по реестру (dynamic import): особая сцена scenes/<id>.ts → архетип archetypes/<имя>.ts.
// Часы — requestAnimationFrame, кадр — чистая функция времени frame(t); один WebGL-контекст на плеер.
import { clamp } from './engine/math'
import { Hud } from './engine/hud'
import { pick } from './engine/richText'
import { Stage } from './engine/stage'
import { ensureFont, injectStyles } from './engine/styles'
import { createTimeline } from './engine/timeline'
import type {
  Controller, ControllerStep, Locale, MountOptions, PlayerState, Scenario, SceneGenerator, SceneRuntime, Theme,
} from './engine/types'
import { ARCHETYPE_LOADERS, SCENARIO_LOADERS, SCENE_LOADERS } from './registry.gen'

/** скорости плеера (CONTRACT §3) */
export const SPEEDS: readonly number[] = [0.75, 1, 1.25]

/** сценарий и генератор вещества (или служебной сцены «__имя») */
export async function loadSchoolEntry(id: string): Promise<{ scenario: Scenario; generator: SceneGenerator }> {
  const scL = SCENARIO_LOADERS[id], seL = SCENE_LOADERS[id]
  const [scMod, seMod] = await Promise.all([scL ? scL() : null, seL ? seL() : null])
  const scenario = (scMod?.default as Scenario | undefined) ?? seMod?.scenario
  if (!scenario) throw new Error(`formationSchool: нет сценария «${id}»`)
  if (scenario.v !== 1) throw new Error(`formationSchool: сценарий «${id}» — версия ${String(scenario.v)}, нужна 1`)
  let generator = seMod?.default
  if (!generator) {
    const aL = ARCHETYPE_LOADERS[scenario.archetype]
    if (!aL) throw new Error(`formationSchool: нет генератора ${scenario.archetype} (нет и особой сцены scenes/${id}.ts)`)
    generator = (await aL()).default
  }
  return { scenario, generator }
}

/** сцена вещества из реестра в контейнере host */
export async function mountFormationSchool(host: HTMLElement, id: string, opts: MountOptions = {}): Promise<Controller> {
  injectStyles()
  const [entry] = await Promise.all([loadSchoolEntry(id), ensureFont()])
  return mountSchoolScene(host, entry, opts)
}

/** сцена из готовых сценария и генератора (проверки, галереи, черновики архетипов) */
export async function mountSchoolScene(
  host: HTMLElement, entry: { scenario: Scenario; generator: SceneGenerator }, opts: MountOptions = {},
): Promise<Controller> {
  await ensureFont()
  const { scenario: sc, generator } = entry
  const id = sc.id
  let theme: Theme = opts.theme ?? 'light'
  let locale: Locale = opts.locale ?? 'ru'
  const stage = new Stage(host, { theme, locale, preserveDrawingBuffer: opts.preserveDrawingBuffer, maxPixelRatio: opts.maxPixelRatio })
  const T = createTimeline(sc.steps, sc.intro ?? 2.2)
  let rt: SceneRuntime
  try {
    rt = generator(stage, sc, T)
  } catch (e) {
    stage.dispose()
    throw e
  }
  const duration = rt.duration
  const compactMode = opts.compact ?? 'auto'
  const isCompact = (): boolean => (compactMode === 'auto' ? stage.W < 760 : compactMode)
  let compact = isCompact()

  let t = clamp(opts.startAt ?? 0, 0, duration)
  let playing = false, ended = false, speed = opts.speed ?? 1
  let raf = 0, lastNow = 0, lastEmit = 0, lastStep = -2, frameErr = false, disposed = false
  let ro: ResizeObserver | null = null

  const hud = new Hud(stage, sc, rt, T, {
    locale, compact, captionSlot: opts.captionSlot ?? null, progress: opts.progress,
    onSeekStep: opts.onSeekStep ?? ((i) => ctl.seekStep(i)),
  })
  const stepIndex = (tt: number): number => {
    for (let i = rt.steps.length - 1; i >= 0; i--) if (tt >= rt.steps[i].t0) return i
    return -1
  }
  const snapshot = (): PlayerState => ({ t, duration, playing, ended, speed, step: stepIndex(t), theme, locale, compact })
  /** onState: сразу при событиях, во время игры — не чаще ~15 раз в секунду (и всегда при смене шага) */
  const emit = (force = true): void => {
    if (!opts.onState) return
    const now = performance.now(), st = stepIndex(t)
    if (!force && st === lastStep && now - lastEmit < 66) return
    lastEmit = now; lastStep = st
    opts.onState(snapshot())
  }
  const render = (): void => {
    if (disposed) return
    stage.reset()
    try {
      rt.frame(t)
    } catch (e) {
      if (!frameErr) { frameErr = true; console.error(`formationSchool ${id}: ошибка кадра t=${t.toFixed(2)}`, e) }
    }
    hud.update(t)
    stage.sync()
  }
  const tick = (now: number): void => {
    raf = 0
    if (!playing || disposed) return
    const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000))
    lastNow = now
    t += dt * speed
    if (t >= duration) {
      if (opts.loop) t = 0
      else { t = duration; playing = false; ended = true }
    }
    render()
    emit(!playing)
    if (playing) raf = requestAnimationFrame(tick)
  }
  const ctl: Controller = {
    play() {
      if (disposed || playing) return
      if (t >= duration - 1e-3) t = 0
      playing = true; ended = false
      lastNow = performance.now()
      raf = requestAnimationFrame(tick)
      emit()
    },
    pause() {
      if (!playing) return
      playing = false
      if (raf) cancelAnimationFrame(raf)
      raf = 0
      emit()
    },
    toggle() { if (playing) ctl.pause(); else ctl.play() },
    seek(x: number) {
      t = clamp(Number.isFinite(x) ? x : 0, 0, duration)
      ended = !playing && t >= duration
      render(); emit()
    },
    seekStep(i: number) {
      const s = rt.steps[clamp(Math.round(i), 0, rt.steps.length - 1)]
      if (s) ctl.seek(s.t0 + 0.001)
    },
    setSpeed(x: number) { speed = clamp(x || 1, 0.25, 3); emit() },
    setTheme(th: Theme) { theme = th; stage.setTheme(th); hud.applyTheme(); render(); emit() },
    setLocale(l: Locale) { locale = l; stage.locale = l; hud.setLocale(l); render(); emit() },
    resize() {
      stage.resize()
      const c = isCompact()
      if (c !== compact) { compact = c; hud.setCompact(c) }
      hud.layout(); render(); emit()
    },
    get state() { return snapshot() },
    duration,
    get steps(): readonly ControllerStep[] {
      return rt.steps.map((s) => ({ id: s.id, i: s.i, t0: s.t0, t1: s.t1, title: pick(sc.steps.find((x) => x.id === s.id)?.title, locale) }))
    },
    scenario: sc,
    dispose() {
      if (disposed) return
      disposed = true; playing = false
      if (raf) cancelAnimationFrame(raf)
      ro?.disconnect()
      try { rt.dispose?.() } catch (e) { console.warn('formationSchool: dispose сцены', e) }
      hud.dispose()
      stage.dispose()
    },
  }
  // размер кадра — по контейнеру
  if (typeof ResizeObserver !== 'undefined') {
    let pending = 0
    ro = new ResizeObserver(() => {
      if (pending) return
      pending = requestAnimationFrame(() => { pending = 0; if (!disposed) ctl.resize() })
    })
    ro.observe(host)
  }
  // шрифт мог догрузиться после первого измерения стрелок уравнения
  if (document.fonts?.ready) void document.fonts.ready.then(() => { if (!disposed) { hud.layout(); render() } })
  render()
  if (opts.autoplay) ctl.play()
  else emit()
  return ctl
}

export { hasSchoolScenario, SCHOOL_SCENARIO_IDS } from './registry.gen'
