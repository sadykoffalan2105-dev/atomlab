// Плеер «Как образуется» по-школьному (CONTRACT §3): оверлей поверх карточки каталога.
// Кадр 16:9 по размеру окна; панель: ⏮ сначала, ⏯, сегменты шагов (клик — к шагу, подсказка — заголовок шага),
// скорость 0,75× / 1× / 1,25×, полный экран, ✕. Клавиши: пробел, ← →, Esc; фокус не уходит из окна.
// Тема — атрибут data-app-theme на <html>, язык — useT(); меняются на лету. Узкий кадр — подпись шага под кадром.
// Движок (three) грузится только здесь — import('../mount') после открытия; один WebGL-контекст на плеер.
import { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useT } from '../../../i18n/useT'
import { KICKER } from '../engine/hud'
import { CSS_VARS } from '../engine/palette'
import { pick, rich } from '../engine/richText'
import { FONT_FAMILY, injectStyles } from '../engine/styles'
import type { Controller, ControllerStep, Locale, PlayerState, Scenario, Theme } from '../engine/types'
import { PlayerIcon } from './icons'
import { playerLayout } from './layout'
import { clockText, speedText, ui } from './strings'
import styles from './FormationSchoolPlayer.module.css'

/** скорости плеера (как SPEEDS в mount.ts; сам mount — в отдельном чанке) */
const SPEEDS = [0.75, 1, 1.25] as const
const FOCUSABLE = 'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

// ---------------------------------------------------------------- тема и окно (внешние источники)
const htmlTheme = (): Theme => (document.documentElement.getAttribute('data-app-theme') === 'light' ? 'light' : 'dark')
function subscribeTheme(cb: () => void): () => void {
  const mo = new MutationObserver(cb)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-app-theme'] })
  return () => mo.disconnect()
}
const viewportKey = (): string => `${window.innerWidth}|${window.innerHeight}|${document.fullscreenElement ? 1 : 0}`
function subscribeViewport(cb: () => void): () => void {
  window.addEventListener('resize', cb)
  document.addEventListener('fullscreenchange', cb)
  return () => {
    window.removeEventListener('resize', cb)
    document.removeEventListener('fullscreenchange', cb)
  }
}

const cx = (...c: Array<string | false | null | undefined>): string => c.filter(Boolean).join(' ')
const plain = (s: string): string => s.replace(/<[^>]+>/g, '')
const isEditable = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')

type Info = { sc: Scenario; steps: readonly ControllerStep[]; duration: number }

export default function FormationSchoolPlayer({ id, onClose }: { id: string; onClose: () => void }) {
  const { locale: appLocale } = useT()
  const locale: Locale = appLocale === 'uz' || appLocale === 'en' ? appLocale : 'ru'
  const theme = useSyncExternalStore(subscribeTheme, htmlTheme, () => 'light' as Theme)
  const vp = useSyncExternalStore(subscribeViewport, viewportKey, () => '1280|720|0')
  const [vw, vh, vfs] = vp.split('|')
  const fullscreen = vfs === '1'
  const L = useMemo(() => playerLayout(Number(vw), Number(vh), fullscreen), [vw, vh, fullscreen])
  const [canFs] = useState(() => !!document.fullscreenEnabled && typeof document.documentElement.requestFullscreen === 'function')

  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const mainBtnRef = useRef<HTMLButtonElement>(null)
  const ctlRef = useRef<Controller | null>(null)
  const fsExitAt = useRef(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [st, setSt] = useState<PlayerState | null>(null)
  const [info, setInfo] = useState<Info | null>(null)

  // стили кадра и @font-face Onest — сразу, чтобы шрифт панели начал грузиться вместе с движком
  useEffect(() => { injectStyles() }, [])

  // ---------------------------------------------------------------- сцена
  const prefs = useEffectEvent(() => ({ theme, locale }))
  useEffect(() => {
    const host = stageRef.current
    if (!host) return
    let dead = false
    let ctl: Controller | null = null
    // «меньше движения» — сцена стоит на заставке, пока не нажмут ⏯
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const p0 = prefs()
    import('../mount')
      .then(({ mountFormationSchool }) =>
        dead
          ? null
          : mountFormationSchool(host, id, {
              theme: p0.theme, locale: p0.locale, autoplay: !reduce, startAt: reduce ? 1.1 : 0,
              compact: 'auto', captionSlot: slotRef.current, progress: false,
              onState: (s) => { if (!dead) setSt(s) },
            }),
      )
      .then((c) => {
        if (!c) return
        if (dead) { c.dispose(); return }
        ctl = c; ctlRef.current = c
        // тема или язык могли смениться, пока грузилось
        const p = prefs()
        if (p.theme !== c.state.theme) c.setTheme(p.theme)
        if (p.locale !== c.state.locale) c.setLocale(p.locale)
        setInfo({ sc: c.scenario, steps: c.steps, duration: c.duration })
        setStatus('ready')
      })
      .catch((e: unknown) => {
        if (dead) return
        console.error(`formationSchool: плеер «${id}» не открылся`, e)
        setStatus('error')
      })
    return () => {
      dead = true
      ctlRef.current = null
      ctl?.dispose()
    }
  }, [id])

  useEffect(() => { ctlRef.current?.setTheme(theme) }, [theme])
  useEffect(() => { ctlRef.current?.setLocale(locale) }, [locale])

  // ---------------------------------------------------------------- действия
  const close = (): void => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    onClose()
  }
  const toggle = (): void => { ctlRef.current?.toggle() }
  const restart = (): void => {
    const c = ctlRef.current
    if (!c) return
    c.seek(0); c.play()
  }
  /** к шагу i: во время показа — с начала шага; на паузе — чуть дальше, чтобы подпись шага уже была видна */
  const goStep = (i: number): void => {
    const c = ctlRef.current
    if (!c) return
    if (i < 0) { c.seek(0); return }
    const s = c.steps[i]
    if (!s) { c.seek(c.duration); return }
    if (c.state.playing) c.seekStep(i)
    else c.seek(Math.min(s.t1 - 0.05, s.t0 + 0.6))
  }
  /** ←: внутри шага (дальше 1,2 с от начала) — в его начало, иначе — к предыдущему */
  const prevStep = (): void => {
    const c = ctlRef.current
    if (!c) return
    const { step, t } = c.state
    if (step < 0) { c.seek(0); return }
    const s = c.steps[step]
    goStep(s && t - s.t0 > 1.2 ? step : step - 1)
  }
  const nextStep = (): void => {
    const c = ctlRef.current
    if (c) goStep(c.state.step + 1)
  }
  const toggleFullscreen = (): void => {
    const root = rootRef.current
    if (!root) return
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    else void root.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined)
  }

  // ---------------------------------------------------------------- клавиши и фокус (окно модальное)
  const onKey = useEffectEvent((e: KeyboardEvent): void => {
    const root = rootRef.current
    if (!root || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
    const k = e.key
    if (k === 'Tab') {
      // ловушка фокуса; дальше событие не пускаем — иначе ловушка карточки под плеером забирает фокус себе
      e.stopPropagation()
      const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.getClientRects().length > 0)
      const a = document.activeElement
      if (!items.length) { e.preventDefault(); return }
      const first = items[0], last = items[items.length - 1]
      if (!root.contains(a) || a === root) { e.preventDefault(); (e.shiftKey ? last : first).focus() }
      else if (e.shiftKey && a === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus() }
      return
    }
    if (isEditable(e.target)) return
    if (k === 'Escape' || k === 'Esc') {
      e.preventDefault(); e.stopPropagation()
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
      // Esc, которым браузер только что вышел из полного экрана, плеер не закрывает
      else if (performance.now() - fsExitAt.current > 500) close()
      return
    }
    if (k === ' ' || k === 'Spacebar') {
      e.preventDefault(); e.stopPropagation()
      if (!e.repeat) toggle()
      return
    }
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault(); e.stopPropagation()
      if (k === 'ArrowLeft') prevStep(); else nextStep()
    }
  })
  useEffect(() => {
    const down = (e: KeyboardEvent): void => onKey(e)
    // пробел на кнопке — только ⏯, а не «нажатие» кнопки в фокусе (её click приходит на keyup)
    const up = (e: KeyboardEvent): void => {
      if ((e.key === ' ' || e.key === 'Spacebar') && !isEditable(e.target)) { e.preventDefault(); e.stopPropagation() }
    }
    const fsChange = (): void => { if (!document.fullscreenElement) fsExitAt.current = performance.now() }
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    document.addEventListener('fullscreenchange', fsChange)
    return () => {
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up, true)
      document.removeEventListener('fullscreenchange', fsChange)
    }
  }, [])
  // фокус — на ⏯ при открытии, обратно к кнопке «Как образуется» при закрытии
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const raf = requestAnimationFrame(() => mainBtnRef.current?.focus({ preventScroll: true }))
    return () => {
      cancelAnimationFrame(raf)
      if (opener && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  // ---------------------------------------------------------------- вид
  const steps = useMemo(
    () =>
      (info?.steps ?? []).map((s) => {
        const ss = info?.sc.steps.find((x) => x.id === s.id)
        return { ...s, title: pick(ss?.title, locale), text: pick(ss?.text, locale) }
      }),
    [info, locale],
  )
  const n = steps.length
  const t = st?.t ?? 0
  const cur = st?.step ?? -1
  const playing = !!st?.playing
  const ended = !!st?.ended
  const speed = st?.speed ?? 1
  const name = info ? `${pick(info.sc.name, locale)} (${info.sc.formula})` : ''
  const dialogLabel = name ? `${pick(KICKER, locale)}: ${name}` : ui('dialog', locale)
  const live = !info ? '' : cur < 0 ? name : `${ui('step', locale, { i: cur + 1, n })}. ${plain(steps[cur]?.title ?? '')}. ${plain(steps[cur]?.text ?? '')}`
  const mainLabel = ended ? ui('replay', locale) : playing ? ui('pause', locale) : ui('play', locale)
  const fsLabel = fullscreen ? ui('exitFullscreen', locale) : ui('fullscreen', locale)

  const vars = { ...CSS_VARS[theme], fontFamily: FONT_FAMILY } as CSSProperties
  const box: CSSProperties = L.mode === 'column' ? {} : { width: L.w + (L.mode === 'side' ? L.slotW : 0) }

  return createPortal(
    <div
      ref={rootRef}
      className={cx(styles.overlay, styles[L.mode], fullscreen && styles.fs)}
      style={{ ...vars, padding: L.pad }}
      data-theme={theme}
      data-fs-player={id}
      role="dialog"
      aria-modal="true"
      aria-label={dialogLabel}
      tabIndex={-1}
      onClick={(e) => { if (e.target === e.currentTarget) close() }}
    >
      <div className={styles.box} style={box}>
        <div className={styles.main}>
          <div className={styles.stageWrap} style={{ width: L.w, height: L.h }} onClick={toggle}>
            <div ref={stageRef} className={styles.stage} aria-hidden="true" />
            {status !== 'ready' ? (
              <div className={styles.status} role="status">
                {status === 'loading' ? (
                  <>
                    <span className={styles.spinner} aria-hidden="true" />
                    {ui('loading', locale)}
                  </>
                ) : (
                  <>
                    {ui('error', locale)}
                    <button type="button" className={styles.statusBtn} onClick={close}>
                      {ui('close', locale)}
                    </button>
                  </>
                )}
              </div>
            ) : null}
          </div>
          <div ref={slotRef} className={styles.slot} style={L.mode === 'side' ? { width: L.slotW } : undefined} aria-hidden="true" />
        </div>

        <div className={styles.bar}>
          <button type="button" className={styles.btn} onClick={restart} aria-label={ui('restart', locale)} title={ui('restart', locale)} data-fs-restart="">
            <PlayerIcon name="restart" />
          </button>
          <button
            ref={mainBtnRef}
            type="button"
            className={cx(styles.btn, styles.btnMain)}
            onClick={toggle}
            aria-label={mainLabel}
            title={mainLabel}
            data-fs-toggle={playing ? 'playing' : ended ? 'ended' : 'paused'}
          >
            <PlayerIcon name={ended ? 'replay' : playing ? 'pause' : 'play'} />
          </button>
          <span className={styles.time} aria-hidden="true">
            {clockText(t)} / {clockText(info?.duration ?? 0)}
          </span>
          <div className={styles.segs} role="group" aria-label={ui('steps', locale)}>
            {steps.map((s, i) => {
              const fill = s.t1 > s.t0 ? Math.min(1, Math.max(0, (t - s.t0) / (s.t1 - s.t0))) : 0
              const third = n / 3
              return (
                <button
                  key={s.id}
                  type="button"
                  className={cx(styles.seg, i === cur && styles.segOn)}
                  style={{ flexGrow: s.t1 - s.t0 }}
                  onClick={() => goStep(i)}
                  aria-label={`${ui('step', locale, { i: i + 1, n })}: ${plain(s.title)}`}
                  aria-current={i === cur ? 'step' : undefined}
                  data-fs-step={s.id}
                >
                  <span className={styles.track}>
                    <span className={styles.fill} style={{ transform: `scaleX(${fill.toFixed(4)})` }} />
                  </span>
                  <span className={cx(styles.tip, i < third ? styles.tipStart : i >= n - third ? styles.tipEnd : null)} aria-hidden="true">
                    <b>{i + 1}</b>
                    <span dangerouslySetInnerHTML={{ __html: rich(s.title) }} />
                  </span>
                </button>
              )
            })}
          </div>
          <div className={styles.speeds} role="group" aria-label={ui('speed', locale)}>
            {SPEEDS.map((x) => (
              <button
                key={x}
                type="button"
                className={cx(styles.sp, x === speed && styles.spOn)}
                aria-pressed={x === speed}
                onClick={() => ctlRef.current?.setSpeed(x)}
                data-fs-speed={x}
              >
                {speedText(x, locale)}
              </button>
            ))}
          </div>
          {canFs ? (
            <button type="button" className={cx(styles.btn, styles.fsBtn)} onClick={toggleFullscreen} aria-label={fsLabel} title={fsLabel} data-fs-fullscreen="">
              <PlayerIcon name={fullscreen ? 'exitFullscreen' : 'fullscreen'} />
            </button>
          ) : null}
          <button type="button" className={styles.btn} onClick={close} aria-label={ui('close', locale)} title={ui('close', locale)} data-fs-close="">
            <PlayerIcon name="close" />
          </button>
        </div>
      </div>
      <p className={styles.sr} aria-live="polite">
        {live}
      </p>
    </div>,
    document.body,
  )
}
