// Блок «ковалентная связь» (как в эталонах Cl₂, CO₂, NH₃): общие пары по одной («линза» перекрывания внешних слоёв →
// капсула), кратность 1 / 2 / 3 и «половина пары» (1,5); донорно-акцепторная пара (пара донора уезжает целиком,
// стрелка, ярлык); смещение пар к более электроотрицательному атому и δ+ / δ−; неподелённые пары «лепестками» у модели;
// нечётный электрон; переход схема → шаростержневая модель с настоящим углом и дугой.
// Порядок в кадре: сцена ставит атомы и вид (SchemeAtom.view) → эти блоки двигают электроны.
import { P, clamp, lens, lerp, pose, rot3, seg, win } from '../engine'
import type { AngleArc, Atom, Cap, Electron, FreeLabel, L10n, Stage, Stick, Timeline, Vec2, Vec3 } from '../engine'
import type { Arrow } from '../engine'
import { SchemeAtom } from './atoms'
import { cueT, num, winT } from './_util'
import type { Cue } from './_util'

/** места пар вдоль оси связи (от A к B) для кратности 1, 2, 3 — как в эталоне CO₂ (две пары: ±0,19) */
const OFFS: Record<number, number[]> = { 1: [0], 2: [-0.19, 0.19], 3: [-0.37, 0, 0.37] }
/** полуширина пары поперёк оси (как в эталонах) */
const PD = 0.16

/** геометрия «линзы» между атомами A и B на этом кадре */
export type LensGeom = { x: number; y: number; ux: number; uy: number; nx: number; ny: number; d: number; rot: number }
export function lensGeom(A: { x: number; y: number }, Ra: number, B: { x: number; y: number }, Rb: number): LensGeom {
  const c = lens(A, Ra, B, Rb)
  return { ...c, rot: Math.atan2(c.uy, c.ux) }
}

// ---------------------------------------------------------------- общие пары
export type SharedPairsOpts = {
  a: SchemeAtom
  b: SchemeAtom
  /** кратность: столько пар, по одной; 1,5 — см. half */
  order: 1 | 2 | 3
  /** электроны A и B для пар (по одному на пару); по умолчанию — неспаренные, смотрящие на партнёра */
  ea?: Electron[]
  eb?: Electron[]
  /** направление A → B, ° (для выбора электронов по умолчанию; 0 — B справа) */
  dir?: number
  /** начало первой пары; следующие — через move + gap */
  start: Cue
  /** съезд пары, с (≥ 0,8) и пауза между парами, с (≥ 0,4) */
  move?: number
  gap?: number
  /** радиусы колец для «линзы» (по умолчанию — внешние кольца атомов) */
  ra?: number
  rb?: number
  /** сдвиг всех пар вдоль оси от середины линзы (если рядом есть ещё пара), единицы сцены */
  offset?: number
  /** смещение пар к более электроотрицательному атому to (amount — на сколько, по умолчанию 0,17) и δ+ / δ− */
  shift?: { to: 'a' | 'b'; at: Cue; dur?: number; amount?: number; partial?: boolean }
  /** последняя пара — «половина пары» (кратность 1,5): пунктирная капсула */
  half?: boolean
}

type PairSlot = { ea: Electron; eb: Electron; off: number; side: number; cap: Cap; t0: number; t1: number }

/** общие электронные пары между двумя атомами: электроны съезжаются в «линзу» по одной паре, затем капсула */
export class SharedPairs {
  readonly a: SchemeAtom
  readonly b: SchemeAtom
  readonly slots: PairSlot[]
  readonly t0: number
  /** когда сложилась последняя пара */
  readonly t1: number
  private readonly ra: number
  private readonly rb: number
  private readonly offset: number
  private readonly sh: { sgn: number; amount: number; t0: number; t1: number; partial: boolean } | null

  constructor(S: Stage, T: Timeline, o: SharedPairsOpts) {
    this.a = o.a; this.b = o.b
    this.ra = o.ra ?? o.a.R; this.rb = o.rb ?? o.b.R; this.offset = o.offset ?? 0
    const n = o.order, dir = o.dir ?? 0, move = o.move ?? 1.0, gap = o.gap ?? 0.5
    const ea = o.ea ?? o.a.towards(dir, n), eb = o.eb ?? o.b.towards(dir + 180, n)
    console.assert(ea.length === n && eb.length === n, `SharedPairs: на ${n} пар нужно по ${n} электрона от каждого атома`)
    // сторона поперёк оси: электрон идёт на ту сторону, где он и был (пути не перекрещиваются, как в эталоне CO₂)
    const nc = (e: Electron): number => Math.sin(e.ang - (dir * Math.PI) / 180)
    const A = [...ea].sort((x, y) => nc(y) - nc(x)), B = [...eb].sort((x, y) => nc(y) - nc(x))
    const plan: Array<[Electron, Electron, number]> =
      n === 1 ? [[A[0], B[0], nc(A[0]) >= nc(B[0]) ? 1 : -1]]
        : n === 2 ? [[A[0], B[1], 1], [A[1], B[0], -1]]
          : [[A[0], B[2], 1], [A[1], B[1], -1], [A[2], B[0], -1]]
    const t0 = cueT(T, o.start)
    this.t0 = t0
    this.slots = plan.map(([pa, pb, side], i) => ({
      ea: pa, eb: pb, off: OFFS[n][i], side, cap: S.cap(o.half && i === n - 1 ? 'half' : 'pair'),
      t0: t0 + i * (move + gap), t1: t0 + i * (move + gap) + move,
    }))
    this.t1 = this.slots[this.slots.length - 1].t1
    this.sh = o.shift
      ? { sgn: o.shift.to === 'a' ? -1 : 1, amount: o.shift.amount ?? 0.17, t0: cueT(T, o.shift.at), t1: cueT(T, o.shift.at) + (o.shift.dur ?? 1.3), partial: o.shift.partial !== false }
      : null
  }

  /** геометрия линзы на этом кадре (после того как атомы поставлены) */
  geom(): LensGeom { return lensGeom(this.a.atom, this.ra, this.b.atom, this.rb) }

  /** центр пары i на кадре t (со смещением к более ЭО-атому) */
  center(i: number, t: number): Vec2 {
    const g = this.geom(), s = this.slots[i], along = s.off + this.offset + this.shiftAt(t)
    return [g.x + g.ux * along, g.y + g.uy * along]
  }

  private shiftAt(t: number): number { return this.sh ? this.sh.sgn * this.sh.amount * seg(t, this.sh.t0, this.sh.t1) : 0 }

  /** a — прозрачность капсул (электроны берут прозрачность у SchemeAtom.view) */
  frame(t: number, a = 1): void {
    const g = this.geom(), sh = this.shiftAt(t)
    for (const s of this.slots) {
      const along = s.off + this.offset + sh, px = g.x + g.ux * along, py = g.y + g.uy * along
      const k = seg(t, s.t0, s.t1), d = s.cap.kind === 'half' ? 0.26 : PD
      s.ea.to(px + g.nx * d * s.side, py + g.ny * d * s.side, k)
      s.eb.to(px - g.nx * d * s.side, py - g.ny * d * s.side, k)
      const hot = win(t, s.t0 - 0.35, s.t0, s.t1, s.t1 + 0.6)
      s.ea.hot = Math.max(s.ea.hot, hot); s.eb.hot = Math.max(s.eb.hot, hot)
      s.cap.x = px; s.cap.y = py; s.cap.rot = g.rot; s.cap.a = a * seg(t, s.t1 - 0.2, s.t1 + 0.4)
    }
    if (this.sh?.partial) {
      const q = a * seg(t, this.sh.t1 - 0.4, this.sh.t1 + 0.3), toA = this.sh.sgn < 0
      const A = this.a.atom, B = this.b.atom, th = (g.rot * 180) / Math.PI
      A.dq = toA ? 'δ−' : 'δ+'; B.dq = toA ? 'δ+' : 'δ−'
      A.dqA = Math.max(A.dqA, q); B.dqA = Math.max(B.dqA, q)
      // δ — со стороны, противоположной связи (если сцена или другой блок уже не выбрали место)
      if (!Number.isFinite(A.dqDir)) A.dqDir = dqSide(th + 180)
      if (!Number.isFinite(B.dqDir)) B.dqDir = dqSide(th)
    }
  }
}

/** направление подписи δ: не строго вверх / вниз — там электроны первого слоя схемы (90° и 270°) */
function dqSide(deg: number): number {
  const m = ((deg % 360) + 360) % 360
  if (Math.abs(m - 90) < 28) return m < 90 ? 55 : 125
  if (Math.abs(m - 270) < 28) return m < 270 ? 235 : 305
  return m
}

export function sharedPairs(S: Stage, T: Timeline, o: SharedPairsOpts): SharedPairs { return new SharedPairs(S, T, o) }

// ---------------------------------------------------------------- донорно-акцепторная пара
export type DativeOpts = {
  donor: SchemeAtom
  acceptor: SchemeAtom | Atom
  /** электроны неподелённой пары донора (по умолчанию — пара донора, ближайшая к акцептору по dir) */
  pair?: [Electron, Electron]
  /** направление донор → акцептор, ° */
  dir?: number
  start: Cue
  /** переезд пары, с (≥ 0,8) */
  move?: number
  /** радиусы для «линзы»: донора и акцептора (у Atom без схемы — 1,0) */
  rd?: number
  ra?: number
  /** сдвиг места пары вдоль оси (если рядом уже есть пары), единицы сцены */
  offset?: number
  /** смещение к более ЭО-атому — как у SharedPairs (to: 'donor' | 'acceptor') */
  shift?: { to: 'donor' | 'acceptor'; at: Cue; dur?: number; amount?: number }
  /** стрелка вдоль пути пары (по умолчанию да) */
  arrow?: boolean
  /** ярлык у пары (по умолчанию «донорно-акцепторная связь»; null — без), до какого момента он виден и где:
   *  chipAt — расстояние от пары поперёк оси (знак — сторона; по умолчанию 2,0 — за кольцами схемы) */
  chip?: L10n | null
  chipUntil?: Cue
  chipAt?: number
}

/** донорно-акцепторная пара: готовая неподелённая пара донора целиком уезжает в «линзу» к акцептору */
export class DativePair {
  readonly cap: Cap
  readonly arrow: Arrow | null
  readonly chip: FreeLabel | null
  readonly e: [Electron, Electron]
  readonly t0: number
  readonly t1: number
  private readonly o: DativeOpts
  private readonly accAtom: Atom
  private readonly rd: number
  private readonly ra: number
  private readonly sh: { sgn: number; amount: number; t0: number; t1: number } | null
  private readonly chipT1: number

  constructor(S: Stage, T: Timeline, o: DativeOpts) {
    this.o = o
    this.accAtom = o.acceptor instanceof SchemeAtom ? o.acceptor.atom : o.acceptor
    this.rd = o.rd ?? o.donor.R
    this.ra = o.ra ?? (o.acceptor instanceof SchemeAtom ? o.acceptor.R : 1.0)
    if (o.pair) this.e = o.pair
    else {
      const dir = o.dir ?? 0, dd = (i: number): number => Math.abs((((o.donor.angleOf(i) - dir) % 360) + 540) % 360 - 180)
      const best = [...o.donor.pairs].sort((x, y) => dd(x[0]) + dd(x[1]) - dd(y[0]) - dd(y[1]))[0]
      console.assert(!!best, `DativePair: у донора ${o.donor.el} нет неподелённой пары`)
      this.e = [o.donor.es[best[0]], o.donor.es[best[1]]]
    }
    this.t0 = cueT(T, o.start); this.t1 = this.t0 + (o.move ?? 1.2)
    this.cap = S.cap()
    this.arrow = o.arrow === false ? null : S.arrow({ tone: 'accent', w: 2.6 })
    this.chip = o.chip === null ? null : S.label(o.chip ?? P.dative(), { cls: 'tag', size: 16 })
    this.chipT1 = o.chipUntil !== undefined ? cueT(T, o.chipUntil) : Infinity
    this.sh = o.shift
      ? { sgn: o.shift.to === 'donor' ? -1 : 1, amount: o.shift.amount ?? 0.17, t0: cueT(T, o.shift.at), t1: cueT(T, o.shift.at) + (o.shift.dur ?? 1.3) }
      : null
  }

  frame(t: number, a = 1): void {
    const D = this.o.donor.atom, g = lensGeom(D, this.rd, this.accAtom, this.ra)
    const along = (this.o.offset ?? 0) + (this.sh ? this.sh.sgn * this.sh.amount * seg(t, this.sh.t0, this.sh.t1) : 0)
    const px = g.x + g.ux * along, py = g.y + g.uy * along
    const k = seg(t, this.t0, this.t1)
    // пара едет целиком: оба электрона вместе, поперёк оси на ±0,16
    const [e1, e2] = this.e, s1 = Math.sin(e1.ang - g.rot) >= Math.sin(e2.ang - g.rot) ? 1 : -1
    e1.to(px + g.nx * PD * s1, py + g.ny * PD * s1, k); e2.to(px - g.nx * PD * s1, py - g.ny * PD * s1, k)
    const hot = win(t, this.t0 - 0.4, this.t0, this.t1, this.t1 + 0.7)
    e1.hot = Math.max(e1.hot, hot); e2.hot = Math.max(e2.hot, hot)
    this.cap.x = px; this.cap.y = py; this.cap.rot = g.rot; this.cap.a = a * seg(t, this.t1 - 0.2, this.t1 + 0.4)
    if (this.arrow) {
      // стрелка вдоль пути пары: от её места у донора к месту в «линзе», выгнута наружу (в обход ядра)
      const h1 = e1.home(), h2 = e2.home(), m0: Vec2 = [(h1[0] + h2[0]) / 2, (h1[1] + h2[1]) / 2]
      const ar = this.arrow, side = (m0[0] - g.x) * g.nx + (m0[1] - g.y) * g.ny >= 0 ? 1 : -1
      ar.x0 = m0[0]; ar.y0 = m0[1]; ar.x1 = px + g.nx * 0.42 * side; ar.y1 = py + g.ny * 0.42 * side
      const dx = ar.x1 - ar.x0, dy = ar.y1 - ar.y0, out = (-dy * g.nx + dx * g.ny) * side >= 0 ? 1 : -1
      ar.bend = 0.35 * out; ar.gap0 = 0.25; ar.gap1 = 0.05
      ar.k = seg(t, this.t0 - 0.5, this.t0 + 0.2)
      ar.a = a * win(t, this.t0 - 0.5, this.t0 - 0.2, this.t1 + 0.5, this.t1 + 1.0)
    }
    if (this.chip) {
      const d = this.o.chipAt ?? 2.0
      this.chip.x = px + g.nx * d; this.chip.y = py + g.ny * d
      this.chip.a = a * winT(t, this.t1 - 0.1, this.t1 + 0.4, this.chipT1 - 0.4, this.chipT1)
    }
  }
}

export function dativePair(S: Stage, T: Timeline, o: DativeOpts): DativePair { return new DativePair(S, T, o) }

// ---------------------------------------------------------------- неподелённые пары «лепестками» (модель)
export type PetalsOpts = {
  atom: Atom
  /** направления неподелённых пар в координатах модели (3D, как у ToModel), длина любая */
  dirs: ReadonlyArray<readonly number[]>
  /** электроны пар из схемы (по 2 на лепесток): переезжают с кольца в лепесток; по умолчанию — свои */
  es?: Electron[][]
  /** расстояние центра лепестка от центра атома (по умолчанию r + 0,26) */
  dist?: number
}

/** неподелённые пары у модели: «лепестки» по настоящим направлениям, по 2 электрона в каждом */
export class LonePetals {
  readonly caps: Cap[]
  readonly es: Electron[][]
  private readonly o: PetalsOpts
  private readonly own: boolean
  constructor(S: Stage, o: PetalsOpts) {
    this.o = o
    this.caps = o.dirs.map(() => {
      const c = S.cap('petal')
      c.mat.depthTest = true   // лепесток за шариком атома прячется
      return c
    })
    this.own = !o.es
    this.es = o.es ?? o.dirs.map(() => [S.electron(), S.electron()])
  }
  /** k — 0…1 переезд электронов с кольца в лепестки и проявление лепестков; поза — как у модели */
  frame(k: number, o: { yaw?: number; pitch?: number; roll?: number; a?: number } = {}): void {
    const A = this.o.atom, a = o.a ?? 1, roll = o.roll ?? 0
    const D = this.o.dist ?? A.r + 0.26
    this.o.dirs.forEach((d0, j) => {
      const L = Math.hypot(d0[0], d0[1], d0[2]) || 1
      let q: readonly number[] = [d0[0] / L, d0[1] / L, d0[2] / L]
      if (roll) { const cr = Math.cos(roll), sr = Math.sin(roll); q = [q[0] * cr - q[1] * sr, q[0] * sr + q[1] * cr, q[2]] }
      const r = rot3(q, o.yaw ?? 0, o.pitch ?? 0), L2 = Math.hypot(r[0], r[1])
      const c = this.caps[j]
      c.x = A.x + r[0] * D; c.y = A.y + r[1] * D; c.z = A.z + r[2] * D
      c.h = 0.78 * Math.max(0.42, L2); c.rot = Math.atan2(-r[0], r[1])
      c.a = a * A.a * seg(k, 0.45, 1)
      // электроны — у круглого конца, поперёк направления
      const tx = L2 > 1e-3 ? -r[1] / L2 : 1, ty = L2 > 1e-3 ? r[0] / L2 : 0, D2 = D + 0.12 * Math.max(0.42, L2)
      this.es[j].forEach((e, i) => {
        const s = i ? -1 : 1, x = A.x + r[0] * D2 + tx * 0.12 * s, y = A.y + r[1] * D2 + ty * 0.12 * s
        if (this.own) { e.x = x; e.y = y; e.a = a * A.a * seg(k, 0.3, 1) }
        else { e.x = lerp(e.x, x, k); e.y = lerp(e.y, y, k); e.a = Math.max(e.a, a * A.a * seg(k, 0.35, 0.9)) }
        e.z = A.z + r[2] * D2 + 0.05
      })
    })
  }
}

export function lonePetals(S: Stage, o: PetalsOpts): LonePetals { return new LonePetals(S, o) }

// ---------------------------------------------------------------- нечётный электрон
/** нечётный (неспаренный) электрон молекулы — NO, NO₂, O₂⁻: мягкое пульсирующее свечение и ярлык рядом */
export class OddElectron {
  readonly e: Electron
  readonly label: FreeLabel | null
  readonly t0: number
  readonly t1: number
  private readonly dx: number
  private readonly dy: number
  constructor(S: Stage, T: Timeline, e: Electron, o: { at: Cue; until?: Cue; label?: L10n | null; dx?: number; dy?: number }) {
    this.e = e; this.t0 = cueT(T, o.at); this.t1 = o.until !== undefined ? cueT(T, o.until) : Infinity
    this.label = o.label === null ? null : S.label(o.label ?? P.oddElectron(), { cls: 'tag', size: 16 })
    this.dx = o.dx ?? 0; this.dy = o.dy ?? 0.62
  }
  frame(t: number, a = 1): void {
    const w = winT(t, this.t0, this.t0 + 0.4, this.t1 - 0.4, this.t1)
    if (!(w > 0)) return
    const beat = 0.82 + 0.18 * Math.sin(2 * Math.PI * 0.8 * (t - this.t0))
    this.e.hot = Math.max(this.e.hot, w * beat)
    if (this.label) { this.label.x = this.e.x + this.dx; this.label.y = this.e.y + this.dy; this.label.a = a * w * clamp(this.e.a * 1.5) }
  }
}

export function oddElectron(S: Stage, T: Timeline, e: Electron, o: { at: Cue; until?: Cue; label?: L10n | null; dx?: number; dy?: number }): OddElectron {
  return new OddElectron(S, T, e, o)
}

// ---------------------------------------------------------------- схема → шаростержневая модель
/** модель молекулы: координаты атомов (единицы сцены, центр в начале), связи [i, j, кратность], главный угол.
 *  Совместима с MolModel из structures (molModel(id)) — геометрия и углы из карточки. */
export type ModelSpec = {
  atoms: ReadonlyArray<{ p: readonly number[] }>
  bonds: ReadonlyArray<readonly [number, number, number?]>
  angle?: { c: number; p: number; q: number; deg: number; text?: string }
}
export type ModelPose = {
  /** центр модели на сцене */
  c?: readonly number[]
  yaw?: number
  pitch?: number
  roll?: number
  scale?: number
  a?: number
  /** 0…1 — палочки связей (по умолчанию появляются во второй половине перехода) */
  bonds?: number
  /** 0…1 — дуга главного угла с подписью */
  angle?: number
}

/** переход «схема → модель»: атомы съезжают из своих мест на схеме в позу модели, шарики растут, появляются палочки */
export class ToModel {
  readonly atoms: Atom[]
  readonly model: ModelSpec
  readonly sticks: Stick[]
  readonly arc: AngleArc | null
  private readonly S: Stage
  private readonly rBall: number[]
  private readonly P: Vec3[]
  constructor(S: Stage, atoms: Atom[], model: ModelSpec, o: { r?: number | number[]; angle?: boolean } = {}) {
    this.S = S; this.atoms = atoms; this.model = model
    console.assert(atoms.length === model.atoms.length, `ToModel: атомов ${atoms.length}, в модели ${model.atoms.length}`)
    this.rBall = atoms.map((at, i) => (Array.isArray(o.r) ? o.r[i] : typeof o.r === 'number' ? o.r : at.baseR))
    this.sticks = model.bonds.map(([i, j, ord]) => S.stick(atoms[i], atoms[j], ord ?? 1))
    const A = model.angle
    this.arc = A && o.angle !== false && A.deg < 179 ? S.angleArc(atoms[A.c], atoms[A.p], atoms[A.q]) : null
    this.P = atoms.map(() => [0, 0, 0])
  }
  /** k: 0 — атомы там, где их поставила сцена (схема), 1 — модель в позе o */
  frame(k: number, o: ModelPose = {}): void {
    const c = o.c ?? [0, 0, 0], sc = o.scale ?? 1, a = o.a ?? 1
    this.model.atoms.forEach((m, i) => {
      const p = pose([m.p[0] * sc, m.p[1] * sc, m.p[2] * sc], c, o.yaw ?? 0, o.pitch ?? 0, o.roll ?? 0)
      this.P[i] = p
      const at = this.atoms[i]
      at.at(lerp(at.x, p[0], k), lerp(at.y, p[1], k), lerp(at.z, p[2], k))
      at.r = lerp(at.r, this.rBall[i] * sc, k)
    })
    const ba = (o.bonds ?? seg(k, 0.55, 1)) * a
    for (const s of this.sticks) s.a = ba
    if (this.arc && this.model.angle) {
      this.arc.a = clamp(o.angle ?? 0) * a
      this.arc.text = num(this.S, this.model.angle.text ?? String(this.model.angle.deg)) + '°'
    }
  }
  /** мировое положение атома i в позе последнего кадра (без учёта перехода) */
  pos(i: number): Vec3 { return this.P[i] }
}

export function toModel(S: Stage, atoms: Atom[], model: ModelSpec, o: { r?: number | number[]; angle?: boolean } = {}): ToModel {
  return new ToModel(S, atoms, model, o)
}
