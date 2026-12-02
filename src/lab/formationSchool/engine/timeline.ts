// Время сцены шагами: заставка + шаги {id, dur}. Абсолютные t0/t1 считаются сами; помощники берут время ВНУТРИ шага,
// поэтому смена длительности шага в сценарии не ломает сцену (CONTRACT §3).
import { lin, pulse, seg, win } from './math'

export type StepSpan = { id: string; i: number; t0: number; t1: number; dur: number }

export type Timeline = {
  /** длина заставки, с */
  readonly intro: number
  /** полная длина: заставка + все шаги */
  readonly total: number
  readonly steps: readonly StepSpan[]
  has(id: string): boolean
  step(id: string): StepSpan
  t0(id: string): number
  t1(id: string): number
  dur(id: string): number
  /** абсолютное время: начало шага + s */
  at(id: string, s?: number): number
  /** абсолютное время: конец шага + s (s < 0 — до конца) */
  end(id: string, s?: number): number
  /** время от начала шага */
  local(t: number, id: string): number
  /** плавная доля a→b (секунды внутри шага) */
  seg(t: number, id: string, a: number, b: number): number
  /** линейная доля a→b */
  lin(t: number, id: string, a: number, b: number): number
  /** появление a→b и исчезновение c→d */
  win(t: number, id: string, a: number, b: number, c?: number, d?: number): number
  /** вспышка 0→1→0 на a→b */
  pulse(t: number, id: string, a: number, b: number): number
  /** доля прошедшего шага 0…1 */
  k(t: number, id: string): number
  /** номер текущего шага (−1 — заставка; после конца — последний) */
  index(t: number): number
}

const r6 = (x: number): number => Math.round(x * 1e6) / 1e6

export function createTimeline(steps: ReadonlyArray<{ id: string; dur: number }>, intro = 2.2): Timeline {
  const spans: StepSpan[] = []
  let t = intro
  steps.forEach((s, i) => {
    const t0 = r6(t), t1 = r6(t + s.dur)
    spans.push({ id: s.id, i, t0, t1, dur: r6(t1 - t0) })
    t = t1
  })
  const byId = new Map(spans.map((s) => [s.id, s]))
  if (byId.size !== spans.length) throw new Error('formationSchool: повторяются id шагов: ' + spans.map((s) => s.id).join(', '))
  const step = (id: string): StepSpan => {
    const s = byId.get(id)
    if (!s) throw new Error(`formationSchool: нет шага «${id}» (есть: ${spans.map((x) => x.id).join(', ')})`)
    return s
  }
  const at = (id: string, s = 0): number => step(id).t0 + s
  const total = spans.length ? spans[spans.length - 1].t1 : intro
  return {
    intro,
    total,
    steps: spans,
    has: (id) => byId.has(id),
    step,
    t0: (id) => step(id).t0,
    t1: (id) => step(id).t1,
    dur: (id) => step(id).dur,
    at,
    end: (id, s = 0) => step(id).t1 + s,
    local: (tt, id) => tt - step(id).t0,
    seg: (tt, id, a, b) => { const o = step(id).t0; return seg(tt, o + a, o + b) },
    lin: (tt, id, a, b) => { const o = step(id).t0; return lin(tt, o + a, o + b) },
    win: (tt, id, a, b, c, d) => {
      const o = step(id).t0
      return win(tt, o + a, o + b, c === undefined ? undefined : o + c, d === undefined ? undefined : o + d)
    },
    pulse: (tt, id, a, b) => { const o = step(id).t0; return pulse(tt, o + a, o + b) },
    k: (tt, id) => { const s = step(id); return lin(tt, s.t0, s.t1) },
    index: (tt) => {
      if (!spans.length || tt < spans[0].t0) return -1
      for (let i = spans.length - 1; i >= 0; i--) if (tt >= spans[i].t0) return i
      return -1
    },
  }
}
