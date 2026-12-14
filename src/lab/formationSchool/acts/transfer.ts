// Блок «переход электронов» (как в эталоне NaCl): электроны летят от доноров к приёмникам по одному, дугой со
// шлейфом, группами по приёмнику (Al₄C₃: к первому C — четыре подряд от разных Al, пауза, ко второму …); счётчик
// «отдано n = принято n»; заряды по ходу; опустевшее кольцо гаснет; электрон с предпоследнего слоя — после внешних
// (сердцевина разворачивается на одно кольцо); катион сжимается, анион растёт (валентный режим); H⁻ (пара на кольце
// водорода — «как у гелия»). Особые приёмники: KeptBond — связь O–O остаётся (O₂ → O₂⁻ → O₂²⁻, кратность 2 → 1,5 → 1),
// PeroxideSplit — обратный ход (O₂²⁻ + 2e⁻ → 2O²⁻).
// Порядок в кадре: атомы и вид (SchemeAtom.view) → общие пары (SharedPairs.frame) → ElectronTransfer.frame.
import { P, clamp, lerp, rad, seg } from '../engine'
import type { Atom, Brackets, Cap, Electron, FreeLabel, LabelOpts, Stage, Timeline, Vec2 } from '../engine'
import { SchemeAtom, ionRadius } from './atoms'
import type { SharedPairs } from './covalent'
import { Trail, cueT, curve, qText } from './_util'
import type { Cue } from './_util'

/** донор: атом и сколько электронов отдаёт; fromInner — сколько из них с предпоследнего слоя (Fe³⁺: 3, из них 1) */
export type Donor = { sa: SchemeAtom; gives?: number; fromInner?: number; facing?: number }

/** приёмник электронов */
export interface Acceptor {
  readonly takes: number
  /** атом, у которого по ходу растёт заряд «−», «2−» … (null — заряд показывает сам приёмник, например скобками) */
  readonly atom: Atom | null
  /** точка посадки k-го пришедшего электрона на кадре t (может двигаться и после посадки) */
  slot(k: number, t: number): Vec2
  /** прозрачность пришедших электронов на этом кадре */
  eAlpha(): number
  /** расписание своих приходов (абсолютные времена посадки) и сами электроны — один раз при сборке */
  bind(lands: readonly number[], es: readonly Electron[]): void
  /** кадр приёмника: свои электроны, капсулы, скобки (после полётов) */
  frame(t: number, a: number): void
}

/**
 * Приёмник-атом: k-й пришедший электрон встаёт в пару к k-му неспаренному (сам неспаренный сдвигается на полпары).
 * Если неспаренных нет (H⁺, катион металла в ОВР), места задаёт angles (°) — иначе свободные места по кругу.
 */
export class AtomAcceptor implements Acceptor {
  readonly sa: SchemeAtom
  readonly takes: number
  private readonly angles: readonly number[] | null
  private lands: number[] = []
  constructor(sa: SchemeAtom, takes?: number, angles?: readonly number[]) {
    this.sa = sa; this.angles = angles ?? null
    this.takes = takes ?? Math.max(0, (sa.shells.length <= 1 ? 2 : 8) - sa.nOuter)
  }
  get atom(): Atom { return this.sa.atom }
  eAlpha(): number { return this.sa.eA }
  private angle(k: number): number {
    if (this.angles) return rad(this.angles[k % this.angles.length])
    const si = this.sa.singles[k]
    // запас: если неспаренных меньше, чем пришедших, — свободные места по кругу
    return si !== undefined ? this.sa.es[si].ang + 0.15 / this.sa.R : rad(90 + (360 * k) / Math.max(1, this.takes))
  }
  slot(k: number): Vec2 {
    const A = this.sa.atom, ang = this.angle(k)
    return [A.x + this.sa.R * Math.cos(ang), A.y + this.sa.R * Math.sin(ang)]
  }
  bind(lands: readonly number[]): void { this.lands = [...lands] }
  frame(t: number): void {
    if (this.angles) return
    const A = this.sa.atom, d = 0.15 / this.sa.R
    this.lands.forEach((tl, k) => {
      const si = this.sa.singles[k]
      if (si === undefined) return
      const kk = seg(t, tl - 0.3, tl + 0.1)
      if (kk <= 0) return
      const e = this.sa.es[si], ang = e.ang - d * kk
      e.x = A.x + this.sa.R * Math.cos(ang); e.y = A.y + this.sa.R * Math.sin(ang)
    })
  }
}

// ---------------------------------------------------------------- связь O–O остаётся: O₂ → O₂⁻ → O₂²⁻
export type KeptBondOpts = {
  /** общие пары O=O (кратность 2): вторая пара «раскрывается» */
  pairs: SharedPairs
  /** 1 — надпероксид O₂⁻ (кратность 1,5, нечётный электрон), 2 — пероксид O₂²⁻ (кратность 1) */
  takes: 1 | 2
  /** скобки с зарядом вокруг O–O (по умолчанию да) */
  brackets?: boolean
  /** подсветка нечётного электрона у O₂⁻ (по умолчанию да) */
  odd?: boolean
}

/**
 * Приёмник «молекула O₂, связь не рвётся». Первый пришедший электрон садится во вторую общую пару: она становится
 * «половиной пары» (пунктирная капсула, три электрона — кратность 1,5; у KO₂ на этом всё, пришедший электрон
 * подсвечен как нечётный). Второй (Na₂O₂) — четыре электрона этой области расходятся неподелёнными парами по атомам:
 * остаётся одна общая пара, кратность 1. Атомы O — SchemeAtom с раскладкой facingSpec (две пары сзади).
 */
export class KeptBond implements Acceptor {
  readonly takes: number
  readonly atom = null
  readonly half: Cap
  readonly br: Brackets | null
  private readonly o: KeptBondOpts
  private lands: number[] = []
  private es: readonly Electron[] = []
  constructor(S: Stage, o: KeptBondOpts) {
    this.o = o; this.takes = o.takes
    console.assert(o.pairs.slots.length === 2, 'KeptBond: нужна двойная связь O=O (две общие пары)')
    this.half = S.cap('half')
    this.br = o.brackets === false ? null : S.bracket([o.pairs.a.atom, o.pairs.b.atom])
  }
  eAlpha(): number { return this.o.pairs.a.eA }
  bind(lands: readonly number[], es: readonly Electron[]): void { this.lands = [...lands]; this.es = es }
  /** кратность связи O–O на кадре: 2 → 1,5 → 1 (для палочки модели) */
  order(t: number): number {
    const n = this.lands.filter((tl) => t >= tl).length
    return n === 0 ? 2 : n === 1 ? 1.5 : 1
  }
  /** место новой неподелённой пары у атома (после второго электрона): A — слева от оси, B — справа (центр симметрии) */
  private loneAt(side: 0 | 1, sign: number): Vec2 {
    const p = this.o.pairs, g = p.geom(), sa = side ? p.b : p.a
    const ang = g.rot + (side ? -Math.PI / 2 : Math.PI / 2) + sign * (0.15 / sa.R)
    return [sa.atom.x + sa.R * Math.cos(ang), sa.atom.y + sa.R * Math.sin(ang)]
  }
  slot(k: number, t: number): Vec2 {
    const p = this.o.pairs, g = p.geom(), c0 = p.center(1, t)
    // первый садится в середину второй пары; второй — рядом, ближе к атому B
    const c: Vec2 = k === 0 ? c0 : [c0[0] + g.ux * 0.24, c0[1] + g.uy * 0.24]
    const kD = this.takes === 2 && this.lands.length === 2 ? seg(t, this.lands[1] + 0.15, this.lands[1] + 1.05) : 0
    if (kD <= 0) return c
    const to = this.loneAt(k === 0 ? 0 : 1, 1)
    return [lerp(c[0], to[0], kD), lerp(c[1], to[1], kD)]
  }
  frame(t: number, a: number): void {
    const p = this.o.pairs, s = p.slots[1], g = p.geom(), c = p.center(1, t)
    const l0 = this.lands[0] ?? Infinity, l1 = this.lands[1] ?? Infinity
    const kH = seg(t, l0 - 0.25, l0 + 0.35)                                   // пара → «половина пары»
    const kD = this.takes === 2 ? seg(t, l1 + 0.15, l1 + 1.05) : 0            // область расходится в неподелённые пары
    // свои электроны второй пары: три в ряд поперёк оси (+0,27 · 0 · −0,27), потом — к своим атомам
    const nx = g.nx * s.side, ny = g.ny * s.side
    if (kH > 0) {
      s.ea.x = lerp(s.ea.x, c[0] + nx * 0.27, kH); s.ea.y = lerp(s.ea.y, c[1] + ny * 0.27, kH)
      s.eb.x = lerp(s.eb.x, c[0] - nx * 0.27, kH); s.eb.y = lerp(s.eb.y, c[1] - ny * 0.27, kH)
    }
    if (kD > 0) {
      const ta = this.loneAt(0, -1), tb = this.loneAt(1, -1)
      s.ea.x = lerp(s.ea.x, ta[0], kD); s.ea.y = lerp(s.ea.y, ta[1], kD)
      s.eb.x = lerp(s.eb.x, tb[0], kD); s.eb.y = lerp(s.eb.y, tb[1], kD)
    }
    // капсулы: обычная гаснет, «половина пары» загорается; при пероксиде гаснет и она
    s.cap.a *= 1 - kH
    this.half.x = c[0]; this.half.y = c[1]; this.half.rot = g.rot; this.half.a = a * kH * (1 - kD)
    // нечётный электрон O₂⁻ — пришедший (13-й): мягкая пульсация
    if (this.takes === 1 && this.o.odd !== false && this.es[0] && t > l0) {
      this.es[0].hot = Math.max(this.es[0].hot, (0.82 + 0.18 * Math.sin(2 * Math.PI * 0.8 * (t - l0))) * seg(t, l0, l0 + 0.4))
    }
    if (this.br) {
      const n = this.lands.filter((tl) => t >= tl).length
      this.br.q = qText(-Math.max(1, n)); this.br.rings = true; this.br.a = a * seg(t, l0, l0 + 0.5)
    }
  }
}

// ---------------------------------------------------------------- пероксид → оксид: O₂²⁻ + 2e⁻ → 2O²⁻
/**
 * Приёмник «готовый ион O₂²⁻ (одна общая пара) принимает два электрона»: каждый садится на кольцо «своего» O рядом со
 * связью (сверху); когда пришли оба, общая пара расходится — по электрону к каждому атому, и вместе с пришедшими они
 * становятся новой неподелённой парой со стороны бывшей связи; связь и скобки [O–O]²⁻ гаснут, у каждого O заряд 2−.
 * Сцена в это время разводит атомы (split(t) — доля разрыва). Атомы O — SchemeAtom с charge −1 (7 внешних e⁻).
 */
export class PeroxideSplit implements Acceptor {
  readonly takes = 2
  readonly atom = null
  readonly br: Brackets | null
  private readonly pairs: SharedPairs
  private lands: number[] = []
  constructor(S: Stage, pairs: SharedPairs, o: { brackets?: boolean } = {}) {
    this.pairs = pairs
    console.assert(pairs.slots.length === 1, 'PeroxideSplit: нужна одна общая пара O–O')
    this.br = o.brackets === false ? null : S.bracket([pairs.a.atom, pairs.b.atom], '2−')
  }
  eAlpha(): number { return this.pairs.a.eA }
  bind(lands: readonly number[]): void { this.lands = [...lands] }
  /** момент, когда связь начинает рваться (оба электрона пришли) */
  get splitAt(): number { return (this.lands[1] ?? Infinity) + 0.1 }
  /** 0…1 — разрыв связи на кадре (для палочки модели и разведения атомов) */
  split(t: number): number { return seg(t, this.splitAt, this.splitAt + 1.0) }
  /** точка кольца атома side (0 — A, 1 — B) под углом deg от направления на соседа, со сдвигом на полпары */
  private ringAt(side: 0 | 1, deg: number, sign: number): Vec2 {
    const g = this.pairs.geom(), sa = side ? this.pairs.b : this.pairs.a
    const ang = g.rot + (side ? Math.PI : 0) + rad(side ? -deg : deg) + sign * (0.15 / sa.R)
    return [sa.atom.x + sa.R * Math.cos(ang), sa.atom.y + sa.R * Math.sin(ang)]
  }
  slot(k: number, t: number): Vec2 {
    const side = k === 0 ? 0 : 1, wait = this.ringAt(side, 50, 0), fin = this.ringAt(side, 0, 1), s = this.split(t)
    return [lerp(wait[0], fin[0], s), lerp(wait[1], fin[1], s)]
  }
  frame(t: number, a: number): void {
    const s = this.pairs.slots[0], k = this.split(t)
    if (k > 0) {
      // электрон общей пары от A уходит к A (от B — к B): вместе с пришедшими — новая пара, у каждого O четыре пары
      const ta = this.ringAt(0, 0, -1), tb = this.ringAt(1, 0, -1)
      s.ea.x = lerp(s.ea.x, ta[0], k); s.ea.y = lerp(s.ea.y, ta[1], k)
      s.eb.x = lerp(s.eb.x, tb[0], k); s.eb.y = lerp(s.eb.y, tb[1], k)
      s.cap.a *= 1 - k
    }
    const A = this.pairs.a.atom, B = this.pairs.b.atom
    if (this.br) { this.br.rings = true; this.br.a = a * (1 - k) }
    if (k > 0) { A.q = B.q = '2−'; A.qA = Math.max(A.qA, a * k); B.qA = Math.max(B.qA, a * k) }
  }
}

// ---------------------------------------------------------------- перенос
export type TransferOpts = {
  donors: Array<SchemeAtom | Donor>
  acceptors: Array<SchemeAtom | Acceptor>
  /** порядок полётов; по умолчанию — группами по приёмнику, доноры по кругу, сначала все внешние электроны, потом с
   *  предпоследнего слоя (так получается и Al₄C₃, и Fe₃O₄: сначала по 2 от трёх Fe, потом по одному от двух) */
  order?: Array<{ from: number; to: number; inner?: boolean }>
  start: Cue
  /** полёт одного электрона, с (≥ 0,8) */
  fly?: number
  /** от начала одного полёта до начала следующего, с (по умолчанию fly + 0,45: пауза ≥ 0,4 с) */
  stagger?: number
  /** уложить все полёты в столько секунд (stagger подбирается, не меньше 0,4 с) */
  within?: number
  /** добавочная пауза между группами (сменился приёмник), с */
  groupGap?: number
  /** время на разворот сердцевины перед первым электроном предпоследнего слоя, с */
  unfold?: number
  /** изгиб дуги, единицы сцены */
  lift?: number
  /** заряды на атомах по ходу (по умолчанию да); stepwise — растут с каждым электроном (иначе — после последнего) */
  charges?: boolean
  /** заряд на доноре (по умолчанию как charges): false — донор остаётся в ковалентной частице (C в CO, Cl в ClO₃⁻),
   *  его степень окисления — только чипом, не «C²⁺» на шарике (О4) */
  donorCharges?: boolean
  stepwise?: boolean
  /** в валентном режиме катион сжимается, анион растёт (по умолчанию да) */
  scaleIons?: boolean
  /** счётчик «отдано n = принято n»: true — слева внизу (место доски баланса), либо своё место (px кадра 1280 × 720) */
  counter?: boolean | { x: number; y: number; ax?: number; ay?: number; cls?: string; size?: number }
  /** шлейф за летящим электроном (по умолчанию да) */
  trail?: boolean
}

export type Flight = {
  from: number
  to: number
  inner: boolean
  /** номер прихода к этому приёмнику */
  k: number
  e: Electron
  /** индекс электрона в atom.inE (для электрона предпоследнего слоя) */
  inIdx: number
  t0: number
  t1: number
  trail: number
}

type DonorN = { sa: SchemeAtom; gives: number; fromInner: number; facing: number }

/** переход электронов от доноров к приёмникам (ионная связь, ОВР) — по расписанию, кадр — функция времени */
export class ElectronTransfer {
  readonly donors: DonorN[]
  readonly acceptors: Acceptor[]
  readonly flights: Flight[]
  readonly t0: number
  /** когда сел последний электрон */
  readonly t1: number
  readonly counter: FreeLabel | null
  private readonly o: TransferOpts
  private readonly trails: Trail[]

  constructor(S: Stage, T: Timeline, o: TransferOpts) {
    this.o = o
    this.donors = o.donors.map((d) => {
      const x = d instanceof SchemeAtom ? { sa: d } : d
      return { sa: x.sa, gives: x.gives ?? x.sa.nOuter, fromInner: x.fromInner ?? 0, facing: x.facing ?? 0 }
    })
    this.acceptors = o.acceptors.map((a) => (a instanceof SchemeAtom ? new AtomAcceptor(a) : a))
    const given = this.donors.reduce((s, d) => s + d.gives, 0), taken = this.acceptors.reduce((s, a) => s + a.takes, 0)
    console.assert(given === taken, `ElectronTransfer: отдано ${given} ≠ принято ${taken}`)
    // --- порядок полётов
    const order = o.order ?? defaultOrder(this.donors, this.acceptors)
    // --- электроны: внешние — по порядку неспаренных донора; с предпоследнего — ближайшие к facing
    const outerUsed = this.donors.map(() => 0), innerUsed = this.donors.map(() => 0), arrivals = this.acceptors.map(() => 0)
    const innerPick = this.donors.map((d) => {
      const A = d.sa.atom
      if (!d.fromInner) return []
      console.assert(A.penRing >= 0, `ElectronTransfer: у ${d.sa.el} нет кольца предпоследнего слоя (нужен penult: true)`)
      const dd = (k: number): number => Math.abs(((((A.inE[k].ang * 180) / Math.PI - d.facing) % 360) + 540) % 360 - 180)
      return A.inOf(A.penRing).sort((x, y) => dd(x) - dd(y))
    })
    const outerPick = this.donors.map((d) => [...d.sa.singles, ...d.sa.pairs.flat()])
    // --- время
    const fly = o.fly ?? 0.9
    let groupGap = o.groupGap ?? 0.5, unfold = o.unfold ?? 1.0
    const nGroups = order.reduce((n, f, i) => n + (i > 0 && f.to !== order[i - 1].to ? 1 : 0), 0)
    const hasInner = order.some((f) => f.inner)
    let stagger = o.stagger ?? fly + 0.45
    if (o.within !== undefined && order.length > 1) {
      const n1 = order.length - 1
      stagger = clamp((o.within - fly - nGroups * groupGap - (hasInner ? unfold : 0)) / n1, 0.4, stagger)
      // не влезает и с шагом 0,4 с (Fe₃O₄: 8 e⁻ к четырём O и раскрытие слоя) — паузы между группами и раскрытие
      // слоя ужимаются (до 40 %), шаг — до 0,3 с; иначе итог счётчика не успевают прочесть (О8)
      const gaps = nGroups * groupGap + (hasInner ? unfold : 0)
      if (fly + n1 * stagger + gaps > o.within + 1e-6 && gaps > 0) {
        const k = clamp((o.within - fly - n1 * 0.3) / gaps, 0.4, 1)
        groupGap *= k; unfold *= k
        stagger = clamp((o.within - fly - k * gaps) / n1, 0.3, 0.4)
      }
    }
    this.t0 = cueT(T, o.start)
    let t = this.t0, innerSeen = false
    const nTrail = o.trail === false ? 0 : Math.min(order.length, Math.ceil(fly / stagger) + 1)
    this.trails = Array.from({ length: nTrail }, () => new Trail(S, 4))
    this.flights = order.map((f, i): Flight => {
      if (i > 0) { t += stagger; if (f.to !== order[i - 1].to) t += groupGap }
      if (f.inner && !innerSeen) { innerSeen = true; t += unfold }
      const d = this.donors[f.from]
      let e: Electron, inIdx = -1
      if (f.inner) { inIdx = innerPick[f.from][innerUsed[f.from]++]; e = S.electron() }
      else e = d.sa.es[outerPick[f.from][outerUsed[f.from]++]]
      console.assert(!!e && (!f.inner || inIdx >= 0), `ElectronTransfer: у ${d.sa.el} не хватает электронов`)
      return { from: f.from, to: f.to, inner: !!f.inner, k: arrivals[f.to]++, e, inIdx, t0: t, t1: t + fly, trail: nTrail ? i % nTrail : -1 }
    })
    this.t1 = Math.max(this.t0, ...this.flights.map((f) => f.t1))
    this.acceptors.forEach((acc, j) => {
      const fs = this.flights.filter((f) => f.to === j).sort((x, y) => x.k - y.k)
      console.assert(fs.length === acc.takes, `ElectronTransfer: приёмник ${j} ждёт ${acc.takes}, летит ${fs.length}`)
      acc.bind(fs.map((f) => f.t1), fs.map((f) => f.e))
    })
    // --- счётчик
    if (o.counter) {
      const c = typeof o.counter === 'object' ? o.counter : null
      const lo: LabelOpts = { cls: c?.cls ?? 'board', size: c?.size ?? 18, fixed: true, ax: c?.ax ?? 0, ay: c?.ay ?? 1 }
      this.counter = S.label('', lo)
      this.counter.x = c?.x ?? 46; this.counter.y = c?.y ?? 586
    } else this.counter = null
  }

  /** сколько электронов уже принято к моменту t (= отдано: счёт «отдано = принято» верен на каждом кадре) */
  count(t: number): number { return this.flights.filter((f) => t >= f.t1).length }
  /** сколько отдал донор i к моменту t (считая улетающие) */
  given(i: number, t: number): number { return this.flights.filter((f) => f.from === i && t >= f.t0).length }
  /** сколько принял приёмник j к моменту t */
  taken(j: number, t: number): number { return this.flights.filter((f) => f.to === j && t >= f.t1).length }
  /** первый вылет от донора i / первая посадка у приёмника j / последний вылет донора i */
  firstDepart(i: number): number { return Math.min(...this.flights.filter((f) => f.from === i).map((f) => f.t0)) }
  lastDepart(i: number): number { return Math.max(...this.flights.filter((f) => f.from === i).map((f) => f.t0)) }
  firstLand(j: number): number { return Math.min(...this.flights.filter((f) => f.to === j).map((f) => f.t1)) }
  lastLand(j: number): number { return Math.max(...this.flights.filter((f) => f.to === j).map((f) => f.t1)) }
  /** первый вылет с предпоследнего слоя донора i (Infinity — нет) */
  firstInner(i: number): number { return Math.min(Infinity, ...this.flights.filter((f) => f.from === i && f.inner).map((f) => f.t0)) }

  /** a — общая прозрачность счётчика и подсветок (электроны и атомы берут прозрачность у своих SchemeAtom.view) */
  frame(t: number, a = 1): void {
    const o = this.o, charges = o.charges !== false, stepwise = o.stepwise !== false, scale = o.scaleIons !== false, lift = o.lift ?? 0.9
    // --- доноры: опустевшее кольцо гаснет, сердцевина разворачивается, электроны предпоследнего слоя улетают, заряд
    this.donors.forEach((d, i) => {
      const A = d.sa.atom, fs = this.flights.filter((f) => f.from === i)
      if (!fs.length) return
      const outer = fs.filter((f) => !f.inner)
      if (outer.length >= d.sa.nOuter && outer.length) {
        const tl = Math.max(...outer.map((f) => f.t0)), fly = outer[0].t1 - outer[0].t0
        A.ra[A.outer - 1] *= 1 - seg(t, tl + 0.3 * fly, tl + fly + 0.4)
      }
      // предпоследний слой разворачивается к первому «внутреннему» электрону; у донора, что из него не отдаёт (Fe²⁺
      // рядом с Fe³⁺), — в тот же момент, что у соседа
      const ti0 = this.firstInner(i), ti = ti0 < Infinity ? ti0 : Math.min(...this.donors.map((_, j) => this.firstInner(j)))
      if (ti < Infinity && A.penRing >= 0) A.fold = Math.max(A.fold, 1 - seg(t, ti - (o.unfold ?? 1.0), ti - 0.1))
      for (const f of fs) if (f.inner && t >= f.t0) A.inE[f.inIdx].a = 0
      // заряд «+» растёт, когда электрон уже на полпути (как в эталоне NaCl — заряд после ухода электрона)
      const half = (f: Flight): number => (f.t0 + f.t1) / 2
      const n = fs.filter((f) => t >= half(f)).length, z0 = d.sa.charge
      if (charges && o.donorCharges !== false) {
        // заряд по ходу: z0 (если донор уже ион) → z0 + отданные
        const z = z0 + (stepwise ? n : n === fs.length ? d.gives : 0), th = Math.min(...fs.map(half))
        if (z !== 0) { A.q = qText(z); A.qA = Math.max(A.qA, a * (z0 !== 0 ? 1 : seg(t, th, th + 0.35))) }
      }
      // валентный режим: катион сжимается, подпись заряда ядра уходит (на маленьком шарике она не читается); донор
      // без заряда (ковалентная частица) — не катион, не сжимается
      if (scale && o.donorCharges !== false && A.mode === 'valence') {
        const k = seg(t, this.lastDepart(i), this.lastDepart(i) + 1.0), z1 = z0 + d.gives
        A.r *= lerp(1, ionRadius(d.sa.el, z1, 1) / ionRadius(d.sa.el, z0, 1), k)
        if (z1 !== 0) A.zA *= 1 - k
      }
    })
    // --- полёты
    for (const f of this.flights) {
      const d = this.donors[f.from], acc = this.acceptors[f.to], A = d.sa.atom, e = f.e
      if (t < f.t0) {
        if (f.inner) e.a = 0
        continue
      }
      const end = acc.slot(f.k, t)
      if (t < f.t1) {
        const p0 = f.inner ? A.inPos(f.inIdx) : e.home(), side = end[0] >= p0[0] ? 1 : -1
        const k = seg(t, f.t0, f.t1), path = (kk: number): Vec2 => curve(p0, end, kk, lift * side)
        const p = path(k)
        e.x = p[0]; e.y = p[1]; e.hot = 1
        e.a = f.inner ? A.a * (A.ra[A.penRing] ?? 1) : Math.max(e.a, d.sa.eA)
        if (f.trail >= 0) this.trails[f.trail].frame(path, k, e.a)
      } else {
        e.x = end[0]; e.y = end[1]; e.a = acc.eAlpha()
        e.hot = Math.max(e.hot, 1 - seg(t, f.t1, f.t1 + 0.8))
      }
    }
    // --- приёмники: свои электроны и заряд
    this.acceptors.forEach((acc, j) => {
      acc.frame(t, a)
      const A = acc.atom
      if (!A) return
      const n = this.taken(j, t), z0 = acc instanceof AtomAcceptor ? acc.sa.charge : 0
      if (charges) {
        // z0 (H⁺, Cu²⁺ … — приёмник уже ион) → z0 − принятые; у нейтрального заряд загорается с первым электроном
        const z = z0 - (stepwise ? n : n === acc.takes ? acc.takes : 0), tl = this.firstLand(j)
        if (z !== 0) { A.q = qText(z); A.qA = Math.max(A.qA, a * (z0 !== 0 ? 1 : seg(t, tl, tl + 0.35))) }
      }
      if (scale && A.mode === 'valence' && acc instanceof AtomAcceptor && acc.takes > 0) {
        const k = seg(t, this.lastLand(j), this.lastLand(j) + 1.0), z1 = z0 - acc.takes
        A.r *= lerp(1, ionRadius(acc.sa.el, z1, 1) / ionRadius(acc.sa.el, z0, 1), k)
        if (z1 !== 0) A.zA *= 1 - k
      }
    })
    // --- счётчик «отдано n = принято n»
    if (this.counter) {
      this.counter.html = P.givenTaken(this.count(t))
      this.counter.a = a * seg(t, this.t0 - 0.4, this.t0)
    }
  }
}

/** по умолчанию: каждому приёмнику по очереди его электроны, доноры по кругу; сначала внешние, потом предпоследний слой */
function defaultOrder(donors: DonorN[], acceptors: Acceptor[]): Array<{ from: number; to: number; inner: boolean }> {
  return planFlights(donors, acceptors.map((a) => a.takes))
}

/**
 * Порядок полётов (чистая функция): каждому приёмнику по очереди его takes[j] электронов, доноры по кругу; сначала
 * все внешние электроны всех доноров, потом — с предпоследнего слоя. Al₄C₃: к первому C — от Al₁…Al₄; Fe₃O₄
 * ([2, 0], [3, 1], [3, 1]): сначала шесть внешних, потом по одному от второго и третьего.
 */
export function planFlights(donors: ReadonlyArray<{ gives: number; fromInner?: number }>, takes: readonly number[]): Array<{ from: number; to: number; inner: boolean }> {
  const out: Array<{ from: number; to: number; inner: boolean }> = []
  const outer = donors.map((d) => d.gives - (d.fromInner ?? 0)), inner = donors.map((d) => d.fromInner ?? 0)
  let ptr = 0
  takes.forEach((tk, j) => {
    for (let m = 0; m < tk; m++) {
      let pick = -1, isIn = false
      for (let s = 0; s < donors.length && pick < 0; s++) { const i = (ptr + s) % donors.length; if (outer[i] > 0) pick = i }
      if (pick < 0) for (let s = 0; s < donors.length && pick < 0; s++) { const i = (ptr + s) % donors.length; if (inner[i] > 0) { pick = i; isIn = true } }
      if (pick < 0) break
      if (isIn) inner[pick]--; else outer[pick]--
      out.push({ from: pick, to: j, inner: isIn })
      ptr = (pick + 1) % donors.length
    }
  })
  return out
}

export function electronTransfer(S: Stage, T: Timeline, o: TransferOpts): ElectronTransfer { return new ElectronTransfer(S, T, o) }
export function keptBond(S: Stage, o: KeptBondOpts): KeptBond { return new KeptBond(S, o) }
export function peroxideSplit(S: Stage, pairs: SharedPairs, o: { brackets?: boolean } = {}): PeroxideSplit { return new PeroxideSplit(S, pairs, o) }
