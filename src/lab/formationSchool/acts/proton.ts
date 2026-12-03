// Блок «перенос иона H⁺» (как в эталонах ca_oh_2 и h2so4): ядро атома водорода без электрона переходит от донора
// (вода, кислота) к акцептору (O²⁻, OH⁻, NH₃, анион) — по одному, дугой. Общая пара донор–H остаётся у донора его
// неподелённой парой, неподелённая пара акцептора становится общей с H; заряды меняются; стрелка-подсказка перед
// полётом. На схеме — электроны и капсулы, на модели — палочки связей (что передано, то и работает).
// Порядок в кадре: атомы и вид (SchemeAtom.view, свои электроны сцены) → ProtonTransfer.frame.
import { clamp, lens, lerp, pulse, seg, win } from '../engine'
import type { Arrow, Atom, Cap, Electron, Stage, Stick, Timeline, Vec2 } from '../engine'
import { cueT, curve } from './_util'
import type { Cue } from './_util'

/** конец переноса: атом, направление на H и расстояние до него, его пара, капсула, палочка, заряд до → после */
export type ProtonEnd = {
  atom: Atom
  /** направление от атома к H, ° */
  angle: number
  /** расстояние атом–H: на схеме — с перекрыванием колец (O–H 2,05), на модели — длина связи */
  dist: number
  /** схема: у донора — общая пара донор–H (останется у донора), у акцептора — его неподелённая пара */
  pair?: [Electron, Electron]
  /** радиус внешнего кольца атома (для «линзы» и места пары на кольце), по умолчанию 1,55 (второй слой) */
  R?: number
  /** капсула общей пары донор–H (погаснет) */
  cap?: Cap
  /** палочка связи с H на модели: у донора погаснет, у акцептора появится */
  stick?: Stick
  /** заряд атома до и после: ['', '−'] (вода → OH⁻), ['2−', '−'] (O²⁻ → OH⁻), ['', '+'] (NH₃ → NH₄⁺), ['−', ''] (OH⁻ → H₂O) */
  q?: [string, string]
}

export type ProtonOpts = {
  /** переходящий атом водорода (шарик; на время полёта — голое ядро: кольцо гаснет, «+») */
  h: Atom
  /** донор — атом, либо свободный H⁺ раствора (точка) */
  from: ProtonEnd | { x: number; y: number; z?: number }
  to: ProtonEnd
  start: Cue
  /** полёт, с (≥ 0,8) */
  fly?: number
  /** изгиб дуги, единицы сцены */
  lift?: number
  /** радиус кольца водорода на схеме (1,0) и прятать ли его на время полёта (по умолчанию да) */
  rH?: number
  ring?: boolean
  /** стрелка от H к паре акцептора перед полётом (по умолчанию да) */
  arrow?: boolean
  /** заряд «+» у H во время полёта (по умолчанию да) */
  plus?: boolean
}

const isEnd = (x: ProtonEnd | { x: number; y: number }): x is ProtonEnd => (x as ProtonEnd).atom !== undefined
const at = (e: ProtonEnd): Vec2 => [e.atom.x + e.dist * Math.cos((e.angle * Math.PI) / 180), e.atom.y + e.dist * Math.sin((e.angle * Math.PI) / 180)]

/** перенос одного иона H⁺ от донора к акцептору */
export class ProtonTransfer {
  readonly t0: number
  /** когда H⁺ сел на акцептор */
  readonly t1: number
  readonly capNew: Cap | null
  readonly arrow: Arrow | null
  private readonly o: ProtonOpts

  constructor(S: Stage, T: Timeline, o: ProtonOpts) {
    this.o = o
    this.t0 = cueT(T, o.start); this.t1 = this.t0 + (o.fly ?? 1.4)
    this.capNew = o.to.pair ? S.cap() : null
    this.arrow = o.arrow === false ? null : S.arrow({ tone: 'accent', w: 2.6 })
  }

  /** доля полёта на кадре */
  k(t: number): number { return seg(t, this.t0, this.t1) }

  frame(t: number, a = 1): void {
    const o = this.o, H = o.h, t0 = this.t0, t1 = this.t1, fly = t1 - t0, rH = o.rH ?? 1.0
    const from = o.from, to = o.to
    const p0: Vec2 = isEnd(from) ? at(from) : [from.x, from.y], p1 = at(to)
    const z0 = isEnd(from) ? from.atom.z : from.z ?? 0, z1 = to.atom.z
    // --- ион H⁺: по дуге (выгнута вверх при ходе вправо)
    const k = seg(t, t0, t1), side = p1[0] >= p0[0] ? 1 : -1
    const p = t <= t0 ? p0 : t >= t1 ? p1 : curve(p0, p1, k, (o.lift ?? 0.6) * side)
    H.at(p[0], p[1], lerp(z0, z1, k))
    if (o.ring !== false) H.ra[0] = (H.ra[0] ?? 0) * Math.max(1 - seg(t, t0 - 0.3, t0 + 0.2), seg(t, t1 - 0.1, t1 + 0.5))
    if (o.plus !== false) { H.q = '+'; H.qA = Math.max(H.qA, a * win(t, t0 - 0.3, t0 + 0.1, t1 - 0.1, t1 + 0.4)) }
    // --- донор: общая пара донор–H остаётся у донора неподелённой парой (на его кольце, в сторону ушедшего H)
    if (isEnd(from)) {
      const D = from.atom, R = from.R ?? 1.55, stay = seg(t, t0 - 0.1, t0 + 0.7)
      if (from.pair) {
        const g = lens(D, R, { x: p0[0], y: p0[1] }, rH), [e1, e2] = order2(from.pair, g.nx, g.ny)
        const rr = Math.sqrt(Math.max(0.01, R * R - 0.15 * 0.15))
        const q1: Vec2 = [D.x + g.ux * rr + g.nx * 0.15, D.y + g.uy * rr + g.ny * 0.15], q2: Vec2 = [D.x + g.ux * rr - g.nx * 0.15, D.y + g.uy * rr - g.ny * 0.15]
        e1.x = lerp(g.x + g.nx * 0.16, q1[0], stay); e1.y = lerp(g.y + g.ny * 0.16, q1[1], stay)
        e2.x = lerp(g.x - g.nx * 0.16, q2[0], stay); e2.y = lerp(g.y - g.ny * 0.16, q2[1], stay)
        const hot = win(t, t0 - 0.2, t0 + 0.2, t0 + 1.0, t0 + 1.6)
        e1.hot = Math.max(e1.hot, hot); e2.hot = Math.max(e2.hot, hot)
        if (from.cap) { from.cap.x = lerp(g.x, (q1[0] + q2[0]) / 2, stay); from.cap.y = lerp(g.y, (q1[1] + q2[1]) / 2, stay); from.cap.rot = Math.atan2(g.uy, g.ux); from.cap.a *= 1 - stay }
      }
      if (from.stick) from.stick.a *= 1 - seg(t, t0 - 0.1, t0 + 0.4)
      if (from.q) charge(D, from.q, t, t0 + 0.35 * fly, a)
    }
    // --- акцептор: его неподелённая пара съезжает в «линзу» с пришедшим H и становится общей
    const A = to.atom
    if (to.pair) {
      const R = to.R ?? 1.55, take = seg(t, t1 - 0.45, t1 + 0.3)
      const g = lens(A, R, { x: p1[0], y: p1[1] }, rH), [e1, e2] = order2(to.pair, g.nx, g.ny)
      e1.to(g.x + g.nx * 0.16, g.y + g.ny * 0.16, take); e2.to(g.x - g.nx * 0.16, g.y - g.ny * 0.16, take)
      const hot = win(t, t1 - 0.7, t1 - 0.3, t1 + 0.6, t1 + 1.2)
      e1.hot = Math.max(e1.hot, hot); e2.hot = Math.max(e2.hot, hot)
      if (this.capNew) {
        this.capNew.x = g.x; this.capNew.y = g.y; this.capNew.rot = Math.atan2(g.uy, g.ux)
        this.capNew.a = a * take * clamp(Math.min(e1.a, e2.a) * 1.2)
      }
      // стрелка-подсказка: от H к паре акцептора, перед полётом
      if (this.arrow) {
        const m: Vec2 = [(e1.home()[0] + e2.home()[0]) / 2, (e1.home()[1] + e2.home()[1]) / 2], ar = this.arrow
        ar.x0 = p0[0]; ar.y0 = p0[1]; ar.x1 = m[0]; ar.y1 = m[1]
        ar.bend = 0.55 * (m[0] >= p0[0] ? 1 : -1); ar.gap0 = 0.45; ar.gap1 = 0.25
        ar.k = seg(t, t0 - 1.3, t0 - 0.5)
        ar.a = a * win(t, t0 - 1.3, t0 - 1.0, t0 + 0.45 * fly, t0 + 0.8 * fly)
      }
    }
    if (to.stick) to.stick.a = Math.max(to.stick.a, a * seg(t, t1 - 0.2, t1 + 0.4))
    if (to.q) charge(A, to.q, t, t1 - 0.05, a)
  }
}

/** пара по сторонам поперёк оси: электрон, что ближе к +n, — первым (пути не перекрещиваются) */
function order2(p: [Electron, Electron], nx: number, ny: number): [Electron, Electron] {
  const h1 = p[0].home(), h2 = p[1].home()
  return h1[0] * nx + h1[1] * ny >= h2[0] * nx + h2[1] * ny ? p : [p[1], p[0]]
}

/** заряд атома меняется в момент tm: «до» гаснет, «после» загорается (без мелькания) */
function charge(A: Atom, q: [string, string], t: number, tm: number, a: number): void {
  const now = t < tm ? q[0] : q[1]
  if (!now) return
  A.q = now
  A.qA = Math.max(A.qA, a * (1 - 0.9 * pulse(t, tm - 0.25, tm + 0.25)))
}

export function protonTransfer(S: Stage, T: Timeline, o: ProtonOpts): ProtonTransfer { return new ProtonTransfer(S, T, o) }
