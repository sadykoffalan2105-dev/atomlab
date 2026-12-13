// Блоки окислительно-восстановительных сцен сверх acts/transfer и acts/redox (архетип redox, director §3.6, §3.15, §6):
//   RingAcceptor  — приёмник «ядро / шарик»: H⁺ (голое ядро, кольцо без электронов), N нитрат-иона, Cl в ClO₂;
//   ElectronHops  — электроны летят от частиц (ион MnO₄²⁻, атомы O пероксида), а не от схемы атома; приёмники — любые
//                   Acceptor из acts/transfer (RingAcceptor, PeroxideSplit, AtomAcceptor); счётчик «отдано = принято»;
//   PairShift     — у ковалентного продукта электроны не улетают: новая общая пара появляется на связи и смещается к
//                   более электроотрицательному атому (сноска «степень окисления — условный заряд»);
//   HeteroSplit   — общая пара молекулы Cl₂ целиком уходит к одному атому (диспропорционирование: Cl⁻ и Cl⁺);
//   PairJoin      — два неспаренных электрона двух частиц становятся общей парой (H + H → H₂, NO + NO₂ → N₂O₃, S–S);
//   MetalChunk    — кусочек металла (комок, лента, гранулы, опилки, гвоздь), тает по атому;
//   GasCloud      — молекулы газа без «стакана» (NO и O₂, SO₂ над катализатором);
//   Haze          — цветная дымка за частицами: бурый NO₂, синяя жидкость N₂O₃; плавная смена цвета (бурый → нет / синий).
// Кадр — чистая функция времени: актёры создаются один раз, в frame(t) / pose({...}) — только по t.
import { clamp, lens, lerp, rad, rng, seg, tintColor } from '../engine'
import type { Atom, Cap, Electron, Stage, Timeline, Vec2 } from '../engine'
import type { Acceptor } from './transfer'
import { planFlights } from './transfer'
import { SolParticle, paint, quad, showQuad } from './solution'
import type { Box, Painter } from './solution'
import { Trail, cueT, curve } from './_util'
import type { Cue } from './_util'

// ================================================================ приёмник «ядро / шарик»
export type RingAcceptorOpts = {
  /** сколько электронов принимает (по умолчанию — число углов) */
  takes?: number
  /** места посадки, ° (0 — вправо) */
  angles: readonly number[]
  /** радиус посадки: число или функция кадра (по умолчанию — край шарика + 0,14) */
  R?: number | (() => number)
  /** заряд у символа после k посадок: q[0] — до первой, q[1] — после первой … ('' — без заряда) */
  q?: readonly string[]
}

/** приёмник без своих неспаренных электронов: H⁺ (кольцо атома водорода без электрона), атом в многоатомной частице */
export class RingAcceptor implements Acceptor {
  readonly A: Atom
  readonly takes: number
  readonly atom = null
  private readonly o: RingAcceptorOpts
  private lands: number[] = []
  constructor(A: Atom, o: RingAcceptorOpts) { this.A = A; this.o = o; this.takes = o.takes ?? o.angles.length }
  private R(): number { const r = this.o.R; return typeof r === 'function' ? r() : r ?? this.A.r + 0.14 }
  slot(k: number): Vec2 {
    const a = rad(this.o.angles[k % this.o.angles.length]), R = this.R()
    return [this.A.x + R * Math.cos(a), this.A.y + R * Math.sin(a)]
  }
  eAlpha(): number { return this.A.a }
  bind(lands: readonly number[]): void { this.lands = [...lands] }
  /** сколько уже село к моменту t */
  landed(t: number): number { return this.lands.filter((tl) => t >= tl).length }
  frame(t: number, a: number): void {
    const q = this.o.q?.[this.landed(t)]
    if (q !== undefined) { this.A.q = q; if (q) this.A.qA = Math.max(this.A.qA, a) }
  }
}

// ================================================================ электроны от частиц
export type HopsOpts = {
  /** где электрон до вылета (точка донора на кадре) — по донору */
  from: Array<() => Vec2>
  /** сколько отдаёт каждый донор (по умолчанию 1) */
  gives?: number[]
  to: Acceptor[]
  /** порядок полётов (по умолчанию — planFlights: группами по приёмнику, доноры по кругу) */
  order?: Array<{ from: number; to: number }>
  start: Cue
  fly?: number
  stagger?: number
  within?: number
  groupGap?: number
  lift?: number
  /** электрон виден у донора до вылета (подсветка «вот он»), с какого момента */
  showFrom?: Cue
}
export type Hop = { from: number; to: number; k: number; e: Electron; t0: number; t1: number; trail: number }

/** перелёт электронов от точек-доноров к приёмникам (кадр — функция t); совместим со счётчиком доски баланса */
export class ElectronHops {
  readonly flights: Hop[]
  readonly t0: number
  readonly t1: number
  private readonly o: HopsOpts
  private readonly trails: Trail[]
  private readonly tShow: number
  constructor(S: Stage, T: Timeline, o: HopsOpts) {
    this.o = o
    const gives = o.from.map((_, i) => o.gives?.[i] ?? 1)
    const order = o.order ?? planFlights(gives.map((g) => ({ gives: g })), o.to.map((a) => a.takes))
    console.assert(gives.reduce((s, g) => s + g, 0) === o.to.reduce((s, a) => s + a.takes, 0) && order.length === gives.reduce((s, g) => s + g, 0),
      'ElectronHops: отдано ≠ принято')
    const fly = o.fly ?? 0.95, gg = o.groupGap ?? 0.3
    let stagger = o.stagger ?? fly + 0.45
    const nGroups = order.reduce((n, f, i) => n + (i > 0 && f.to !== order[i - 1].to ? 1 : 0), 0)
    if (o.within !== undefined && order.length > 1) stagger = clamp((o.within - fly - nGroups * gg) / (order.length - 1), 0.4, stagger)
    this.t0 = cueT(T, o.start)
    this.tShow = o.showFrom !== undefined ? cueT(T, o.showFrom) : Infinity
    const arr = o.to.map(() => 0)
    const nTrail = Math.min(order.length, Math.ceil(fly / stagger) + 1)
    this.trails = Array.from({ length: nTrail }, () => new Trail(S, 4))
    let t = this.t0
    this.flights = order.map((f, i) => {
      if (i > 0) { t += stagger; if (f.to !== order[i - 1].to) t += gg }
      return { from: f.from, to: f.to, k: arr[f.to]++, e: S.electron(), t0: t, t1: t + fly, trail: i % nTrail }
    })
    this.t1 = Math.max(this.t0, ...this.flights.map((h) => h.t1))
    o.to.forEach((acc, j) => {
      const fs = this.flights.filter((h) => h.to === j).sort((x, y) => x.k - y.k)
      acc.bind(fs.map((h) => h.t1), fs.map((h) => h.e))
    })
  }
  count(t: number): number { return this.flights.filter((h) => t >= h.t1).length }
  given(i: number, t: number): number { return this.flights.filter((h) => h.from === i && t >= h.t0).length }
  taken(j: number, t: number): number { return this.flights.filter((h) => h.to === j && t >= h.t1).length }
  firstDepart(i: number): number { return Math.min(...this.flights.filter((h) => h.from === i).map((h) => h.t0)) }
  lastDepart(i: number): number { return Math.max(...this.flights.filter((h) => h.from === i).map((h) => h.t0)) }
  firstLand(j: number): number { return Math.min(...this.flights.filter((h) => h.to === j).map((h) => h.t1)) }
  lastLand(j: number): number { return Math.max(...this.flights.filter((h) => h.to === j).map((h) => h.t1)) }
  /** a — прозрачность электронов (вместе с частицами) */
  frame(t: number, a = 1): void {
    const lift = this.o.lift ?? 0.8
    for (const h of this.flights) {
      const e = h.e, p0 = this.o.from[h.from](), acc = this.o.to[h.to]
      if (t < h.t0) {
        const w = seg(t, this.tShow, this.tShow + 0.4)
        e.x = p0[0]; e.y = p0[1]; e.a = a * w; e.hot = w * 0.6
        continue
      }
      const end = acc.slot(h.k, t)
      if (t < h.t1) {
        const k = seg(t, h.t0, h.t1), side = end[0] >= p0[0] ? 1 : -1, path = (kk: number): Vec2 => curve(p0, end, kk, lift * side)
        const p = path(k)
        e.x = p[0]; e.y = p[1]; e.a = a; e.hot = 1
        this.trails[h.trail].frame(path, k, a)
      } else {
        e.x = end[0]; e.y = end[1]; e.a = a * acc.eAlpha(); e.hot = Math.max(0, 1 - seg(t, h.t1, h.t1 + 0.8))
      }
    }
    this.o.to.forEach((acc) => acc.frame(t, a))
  }
}

// ================================================================ смещение новой общей пары (ковалентный продукт)
export type PairShiftOpts = {
  a: Atom
  b: Atom
  /** сколько пар на связи (1 или 2) */
  n?: 1 | 2
  /** когда пара появляется на связи */
  at: Cue
  /** когда начинает смещаться к b и сколько длится */
  shift: Cue
  dur?: number
  /** куда смещается центр пары: доля пути a → b (по умолчанию 0,7) */
  to?: number
  /** δ+ / δ− после смещения (по умолчанию да) */
  dq?: boolean
}
/** новая общая пара (или две) на связи a–b: появляется посередине и смещается к b; δ+ у a, δ− у b */
export class PairShift {
  readonly es: Electron[]
  readonly caps: Cap[]
  readonly t0: number
  readonly ts: number
  readonly t1: number
  private readonly o: PairShiftOpts
  constructor(S: Stage, T: Timeline, o: PairShiftOpts) {
    this.o = o
    const n = o.n ?? 1
    this.es = Array.from({ length: 2 * n }, () => S.electron())
    this.caps = Array.from({ length: n }, () => S.cap())
    this.t0 = cueT(T, o.at); this.ts = cueT(T, o.shift); this.t1 = this.ts + (o.dur ?? 1.1)
  }
  /** доля смещения 0…1 */
  k(t: number): number { return seg(t, this.ts, this.t1) }
  frame(t: number, a = 1): void {
    const { a: A, b: B } = this.o, n = this.caps.length
    const w = seg(t, this.t0, this.t0 + 0.5) * a
    if (!(w > 0.003)) return
    const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, nx = -uy, ny = ux
    const f = lerp(0.5, this.o.to ?? 0.7, this.k(t))
    const offs = n === 1 ? [0] : [-0.19, 0.19]
    const hot = seg(t, this.t0, this.t0 + 0.3) * (1 - seg(t, this.t1, this.t1 + 0.8))
    this.caps.forEach((c, i) => {
      const cx = A.x + dx * f + ux * offs[i], cy = A.y + dy * f + uy * offs[i]
      c.x = cx; c.y = cy; c.rot = Math.atan2(uy, ux); c.a = w; c.z = 1.4
      const e1 = this.es[2 * i], e2 = this.es[2 * i + 1]
      e1.x = cx + nx * 0.16; e1.y = cy + ny * 0.16; e2.x = cx - nx * 0.16; e2.y = cy - ny * 0.16
      for (const e of [e1, e2]) { e.a = w; e.z = 1.6; e.hot = Math.max(e.hot, hot) }
    })
    if (this.o.dq !== false) {
      const q = a * seg(t, this.t1 - 0.4, this.t1 + 0.3)
      A.dq = 'δ+'; B.dq = 'δ−'; A.dqA = Math.max(A.dqA, q); B.dqA = Math.max(B.dqA, q)
    }
  }
}

// ================================================================ общая пара уходит к одному атому
export type HeteroSplitOpts = {
  /** общая пара: два электрона и капсула (из SharedPairs.slots[0]) и атомы */
  ea: Electron
  eb: Electron
  cap: Cap
  a: Atom
  b: Atom
  /** радиус внешнего кольца атома-приёмника (пара встаёт на кольцо со стороны бывшей связи) */
  R: number
  /** к кому уходит пара */
  to: 'a' | 'b'
  start: Cue
  dur?: number
  /** заряды после: [у a, у b] */
  q?: [string, string]
}
/** гетеролитический разрыв: общая пара целиком уходит к одному атому (Cl₂ → Cl⁺ + Cl⁻ в диспропорционировании) */
export class HeteroSplit {
  readonly t0: number
  readonly t1: number
  private readonly o: HeteroSplitOpts
  constructor(T: Timeline, o: HeteroSplitOpts) { this.o = o; this.t0 = cueT(T, o.start); this.t1 = this.t0 + (o.dur ?? 1.1) }
  /** 0…1 — пара ушла */
  k(t: number): number { return seg(t, this.t0, this.t1) }
  /** вызывать после SharedPairs.frame (электроны пары уже стоят в «линзе») */
  frame(t: number, a = 1): void {
    const o = this.o, k = this.k(t)
    if (k <= 0) return
    const R = o.to === 'b' ? o.b : o.a, D = o.to === 'b' ? o.a : o.b
    const th = Math.atan2(D.y - R.y, D.x - R.x), d = 0.15 / o.R
    const p1: Vec2 = [R.x + o.R * Math.cos(th + d), R.y + o.R * Math.sin(th + d)], p2: Vec2 = [R.x + o.R * Math.cos(th - d), R.y + o.R * Math.sin(th - d)]
    // электрон, что ближе к «+d», идёт на «+d» — пути не перекрещиваются
    const nx = -Math.sin(th), ny = Math.cos(th)
    const [e1, e2] = (o.ea.x - R.x) * nx + (o.ea.y - R.y) * ny >= (o.eb.x - R.x) * nx + (o.eb.y - R.y) * ny ? [o.ea, o.eb] : [o.eb, o.ea]
    e1.x = lerp(e1.x, p1[0], k); e1.y = lerp(e1.y, p1[1], k); e2.x = lerp(e2.x, p2[0], k); e2.y = lerp(e2.y, p2[1], k)
    const hot = seg(t, this.t0 - 0.3, this.t0) * (1 - seg(t, this.t1 + 0.2, this.t1 + 0.9))
    e1.hot = Math.max(e1.hot, hot); e2.hot = Math.max(e2.hot, hot)
    o.cap.a *= 1 - k
    if (o.q) {
      const qa = a * seg(t, this.t1 - 0.3, this.t1 + 0.2)
      if (o.q[0]) { o.a.q = o.q[0]; o.a.qA = Math.max(o.a.qA, qa) }
      if (o.q[1]) { o.b.q = o.q[1]; o.b.qA = Math.max(o.b.qA, qa) }
    }
  }
}

// ================================================================ два неспаренных → общая пара
export type PairJoinOpts = {
  a: Atom
  b: Atom
  ea: Electron
  eb: Electron
  /** радиусы колец для «линзы» (0 — у шариков без колец: пара посередине связи) */
  ra?: number
  rb?: number
  start: Cue
  move?: number
}
/** два неспаренных электрона двух частиц съезжаются в общую пару (капсула) */
export class PairJoin {
  readonly cap: Cap
  readonly t0: number
  readonly t1: number
  private readonly o: PairJoinOpts
  constructor(S: Stage, T: Timeline, o: PairJoinOpts) { this.o = o; this.cap = S.cap(); this.t0 = cueT(T, o.start); this.t1 = this.t0 + (o.move ?? 1.0) }
  k(t: number): number { return seg(t, this.t0, this.t1) }
  /** вызывать после того, как электроны поставлены «по дому» на этом кадре */
  frame(t: number, a = 1): void {
    const o = this.o, k = this.k(t)
    if (k <= 0) return
    const L = lens(o.a, o.ra ?? 0, o.b, o.rb ?? 0)
    // сторона поперёк оси: каждый электрон — на свою сторону (как SharedPairs)
    const sa = (o.ea.x - L.x) * L.nx + (o.ea.y - L.y) * L.ny >= (o.eb.x - L.x) * L.nx + (o.eb.y - L.y) * L.ny ? 1 : -1
    o.ea.x = lerp(o.ea.x, L.x + L.nx * 0.16 * sa, k); o.ea.y = lerp(o.ea.y, L.y + L.ny * 0.16 * sa, k)
    o.eb.x = lerp(o.eb.x, L.x - L.nx * 0.16 * sa, k); o.eb.y = lerp(o.eb.y, L.y - L.ny * 0.16 * sa, k)
    const hot = seg(t, this.t0 - 0.3, this.t0) * (1 - seg(t, this.t1 + 0.2, this.t1 + 0.9))
    o.ea.hot = Math.max(o.ea.hot, hot); o.eb.hot = Math.max(o.eb.hot, hot)
    const c = this.cap
    c.x = L.x; c.y = L.y; c.rot = Math.atan2(L.uy, L.ux); c.a = a * seg(t, this.t1 - 0.2, this.t1 + 0.4); c.z = 1.4
  }
}

// ================================================================ кусочек металла
export type ChunkShape = 'lump' | 'ribbon' | 'granules' | 'filings' | 'nail'
/** кусочек металла из шариков-атомов: комок (K, Li, Ba, Ag, Cr), лента (Mg), гранулы (Zn), опилки и гвоздь (Fe) */
export class MetalChunk {
  readonly balls: Atom[]
  /** места шариков относительно центра (единицы сцены) */
  readonly pos: Vec2[]
  /** главный атом — с поверхности, справа сверху: он отдаёт электроны */
  readonly main: number
  /** порядок «таяния» (сначала верхние) */
  private readonly order: number[]
  readonly r: number
  constructor(S: Stage, el: string, o: { shape?: ChunkShape; r?: number } = {}) {
    const r = (this.r = o.r ?? 0.3), d = 2 * r * 0.96, shape = o.shape ?? 'lump'
    const P: Vec2[] = []
    if (shape === 'ribbon') for (let i = 0; i < 9; i++) P.push([(i - 4) * d, (i % 2) * d * 0.5])
    else if (shape === 'nail') {
      for (let i = 0; i < 8; i++) P.push([(i - 3.5) * d, 0])
      P.push([-4.2 * d, d * 0.62], [-4.2 * d, -d * 0.62])
    } else if (shape === 'granules') {
      for (const [cx, cy] of [[-1.25, 0], [0, 0.12], [1.25, -0.04]] as Vec2[]) for (const [x, y] of [[0, 0], [d, 0], [d / 2, d * 0.86]] as Vec2[]) P.push([cx + x - d / 2, cy + y - d * 0.3])
    } else if (shape === 'filings') {
      const R = rng(17)
      for (let i = 0; i < 9; i++) P.push([(i - 4) * 0.42 + (R() - 0.5) * 0.12, (R() - 0.5) * 0.34])
    } else {
      // комок: два ряда «ёлочкой» (7 + 6)
      for (let i = 0; i < 4; i++) P.push([(i - 1.5) * d, 0])
      for (let i = 0; i < 3; i++) P.push([(i - 1) * d, d * 0.86])
    }
    this.pos = P
    this.balls = P.map(() => S.atom(el, { r }))
    let main = 0
    P.forEach((p, i) => { if (p[1] * 2 + p[0] > P[main][1] * 2 + P[main][0]) main = i })
    this.main = main
    this.order = P.map((_, i) => i).sort((i, j) => P[j][1] - P[i][1] || Math.abs(P[i][0]) - Math.abs(P[j][0]))
  }
  /** x, y — центр; k — появление; dissolve — доля растаявших атомов (главный — первым); t, wobble — покачивание на воде */
  pose(o: { x: number; y: number; t?: number; a?: number; k?: number; dissolve?: number; wobble?: number; s?: number; tilt?: number }): void {
    const a = clamp(o.k ?? 1) * (o.a ?? 1), s = o.s ?? 1, n = this.balls.length, dis = clamp(o.dissolve ?? 0) * n
    const wob = o.wobble ?? 0, t = o.t ?? 0, tilt = o.tilt ?? 0, ct = Math.cos(tilt), st = Math.sin(tilt)
    const rank = (i: number): number => (i === this.main ? -1 : this.order.indexOf(i))
    this.balls.forEach((B, i) => {
      const p = this.pos[i], gone = clamp(dis - (rank(i) + 1))
      const px = p[0] * ct - p[1] * st, py = p[0] * st + p[1] * ct
      B.at(o.x + px * s + wob * 0.12 * Math.sin(t * 2.2), o.y + py * s + wob * 0.05 * Math.sin(t * 3.1 + 1), 0.1 - 0.02 * i)
      B.set({ a: a * (1 - gone), r: this.r * s * lerp(1, 0.4, gone) * lerp(0.85, 1, clamp(o.k ?? 1)) })
    })
  }
  /** где главный атом (после pose) */
  mainAt(): Vec2 { const B = this.balls[this.main]; return [B.x, B.y] }
}

// ================================================================ молекулы газа без «стакана»
export type GasSpecies = { f: string; n: number }
/** молекулы газа плавают в своей области (медленно, детерминированно); подпись формулы — у первой молекулы вида */
export class GasCloud {
  readonly ps: SolParticle[]
  private readonly home: Array<{ x: number; y: number; ph: number; w: number; yaw: number }>
  readonly box: Box
  constructor(S: Stage, o: { species: GasSpecies[]; box: Box; seed?: number; scale?: number }) {
    this.box = { ...o.box }
    const R = rng(o.seed ?? 5), list: string[] = []
    for (const sp of o.species) for (let i = 0; i < sp.n; i++) list.push(sp.f)
    // раскладка по сетке с дрожанием (молекулы не налезают друг на друга)
    const n = list.length, cols = Math.ceil(Math.sqrt(n * (o.box.w / o.box.h))), rows = Math.ceil(n / cols)
    const cells: Vec2[] = []
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([o.box.x + ((c + 0.5) / cols - 0.5) * o.box.w, o.box.y + ((r + 0.5) / rows - 0.5) * o.box.h])
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]] }
    const seen = new Set<string>()
    this.ps = list.map((f, i) => {
      const p = new SolParticle(S, f, { i })
      p.rep = !seen.has(f); seen.add(f)
      p.s = o.scale ?? 1
      return p
    })
    this.home = list.map((_, i) => ({ x: cells[i][0] + (R() - 0.5) * 0.3, y: cells[i][1] + (R() - 0.5) * 0.3, ph: R() * 6.28, w: 0.2 + R() * 0.2, yaw: R() * 6.28 }))
  }
  all(f: string): SolParticle[] { return this.ps.filter((p) => p.f === f) }
  /** dim — по видам приглушение (до 30 %), hl — подсветка, labels — подписи формул, hide — частицы по номеру гаснут */
  pose(o: { t: number; a?: number; labels?: number; dim?: Record<string, number>; hl?: Record<string, number>; scale?: number; dx?: number; dy?: number }): void {
    const a = o.a ?? 1
    this.ps.forEach((p, i) => {
      const h = this.home[i]
      p.x = h.x + 0.18 * Math.sin(o.t * h.w + h.ph) + (o.dx ?? 0); p.y = h.y + 0.14 * Math.cos(o.t * h.w * 0.8 + h.ph) + (o.dy ?? 0); p.z = 0
      p.yaw = h.yaw + 0.3 * o.t * h.w; p.pitch = 0.35
      p.a = a * (1 - 0.7 * (o.dim?.[p.f] ?? 0)); p.hot = o.hl?.[p.f] ?? 0
      if (o.scale !== undefined) p.s = o.scale
      p.labA = 1; p.haloA = 0; p.strike = 0; p.tagA = p.rep ? (o.labels ?? 0) : 0
      p.apply()
    })
  }
}

// ================================================================ кусочек ионного вещества
/** кусочек ионного кристалла уровня «частицы»: ионы рядами, катионы и анионы чередуются; подпись — у первого иона вида */
export class IonPatch {
  readonly ps: SolParticle[]
  private readonly home: Vec2[]
  constructor(S: Stage, o: { species: GasSpecies[]; c: Vec2; cols?: number; step?: number; scale?: number }) {
    const cat = o.species.filter((s) => /⁺$/.test(s.f)), an = o.species.filter((s) => !/⁺$/.test(s.f))
    const qc: string[] = [], qa: string[] = []
    for (const s of cat) for (let i = 0; i < s.n; i++) qc.push(s.f)
    for (const s of an) for (let i = 0; i < s.n; i++) qa.push(s.f)
    // ряды: при 1 : 1 — «шахматка»; при 2 : 1 — в каждом ряду «большинство – меньшинство – большинство» (Na⁺ O²⁻ Na⁺,
    // OH⁻ Ca²⁺ OH⁻); анионы разных видов чередуются (Cl⁻ Ca²⁺ ClO⁻)
    const mixAn = (xs: string[]): string[] => { const kinds = [...new Set(xs)]; if (kinds.length < 2) return xs; const out: string[] = []; const by = kinds.map((k) => xs.filter((x) => x === k)); for (let i = 0; out.length < xs.length; i++) for (const g of by) if (g[i]) out.push(g[i]); return out }
    const A = mixAn(qa)
    const two = qc.length === 2 * A.length || A.length === 2 * qc.length
    let cols: number
    const list: string[] = []
    if (two) {
      const big = qc.length > A.length ? qc : A, small = big === qc ? A : qc
      cols = 3
      for (let r = 0; r < small.length; r++) list.push(big[2 * r], small[r], big[2 * r + 1])
    } else {
      const n = qc.length + A.length
      cols = o.cols ?? Math.min(4, Math.ceil(Math.sqrt(n * 1.4)))
      const rows = Math.ceil(n / cols)
      let ic = 0, ia = 0
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const wantCat = (r + c) % 2 === 0
        if ((wantCat && ic < qc.length) || ia >= A.length) { if (ic < qc.length) list.push(qc[ic++]) } else list.push(A[ia++])
      }
    }
    const rows = Math.ceil(list.length / cols), st = o.step ?? 1.15
    const seen = new Set<string>()
    this.ps = list.map((f, i) => { const p = new SolParticle(S, f, { i }); p.rep = !seen.has(f); seen.add(f); p.s = o.scale ?? 1; return p })
    this.home = list.map((_, i) => [o.c[0] + ((i % cols) - (cols - 1) / 2) * st, o.c[1] - (Math.floor(i / cols) - (rows - 1) / 2) * st])
  }
  all(f: string): SolParticle[] { return this.ps.filter((p) => p.f === f) }
  /** высота места частицы в кусочке */
  yOf(p: SolParticle): number { return this.home[this.ps.indexOf(p)]?.[1] ?? 0 }
  pose(o: { t: number; a?: number; labels?: number; dim?: Record<string, number>; hl?: Record<string, number>; jig?: number }): void {
    const a = o.a ?? 1, j = o.jig ?? 0.03
    this.ps.forEach((p, i) => {
      p.x = this.home[i][0] + j * Math.sin(o.t * 2.3 + i); p.y = this.home[i][1] + j * Math.cos(o.t * 2.1 + i * 1.7); p.z = 0
      p.yaw = 0.5 + i * 0.7; p.pitch = 0.3
      p.a = a * (1 - 0.7 * (o.dim?.[p.f] ?? 0)); p.hot = o.hl?.[p.f] ?? 0
      p.labA = 1; p.haloA = 1; p.strike = 0; p.tagA = p.rep ? (o.labels ?? 0) : 0
      p.apply()
    })
  }
}

// ================================================================ цветная дымка газа / жидкости
/** мягкое пятно: ровная середина, плавный край (сверхгауссово) */
const hazeP: Painter = (x, y) => [1, Math.exp(-Math.pow(Math.hypot(x, y) / 0.66, 4))]
const mixHex = (a: number, b: number, k: number): number => {
  const ch = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}
/** цвет газа или жидкости за частицами (бурый NO₂, синий N₂O₃): tint → tintTo на долю k; null — бесцветно (дымки нет) */
export class Haze {
  private readonly S: Stage
  private readonly m: ReturnType<typeof quad>
  constructor(S: Stage) { this.S = S; this.m = quad(S, paint(S, 'rk-haze', 128, 128, hazeP)) }
  pose(o: { x: number; y: number; w: number; h: number; a: number; tint: string | null; tintTo?: string | null; k?: number; z?: number }): void {
    const k = clamp(o.k ?? 0), to = o.tintTo === undefined ? o.tint : o.tintTo
    const has = lerp(o.tint ? 1 : 0, to ? 1 : 0, k)
    const cA = o.tint ? tintColor(o.tint) : null, cB = to ? tintColor(to) : null
    const col = cA !== null && cB !== null ? mixHex(cA, cB, k) : (cA ?? cB ?? 0)
    const a = clamp(o.a) * has * (this.S.theme === 'dark' ? 0.46 : 0.32)
    if (a <= 0.003) return
    showQuad(this.m, o.x, o.y, o.z ?? -9.5, o.w, o.h, col, a)
  }
}
