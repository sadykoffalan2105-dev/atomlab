// Фрагмент «как на доске» для архетипов decomposition и dehydration (director §3.9, §3.10): частица из шаблона
// (ionTpl / molModel: атомы + связи с кратностями) — свои атомы и палочки движка, которые сцена ставит сама.
//   Frag      — поставить целиком (центр, масштаб, поворот: матрица выравнивания + покачивание), затем сцена двигает
//               отдельные атомы (уходящий кислород, перескок H⁺), гасит одни палочки и зажигает другие;
//   alignRot  — поворот, переводящий направление u в направление v (Родриг): «группа O–H смотрит на соседа»;
//   flyE      — электрон летит дугой от точки к точке (0,9 с и дольше), подсвечен в полёте.
// Кадр — чистая функция времени: актёры создаются один раз, в frame(t) — только place / положения / прозрачности.
import { arc, clamp, lerp, seg } from '../engine'
import type { Atom, Electron, Stage, Stick, Vec2, Vec3 } from '../engine'

export type FragTpl = { atoms: ReadonlyArray<{ el: string; p: readonly number[] }>; bonds: ReadonlyArray<readonly [number, number, number]> }
export type M3 = [Vec3, Vec3, Vec3]
export const I3: M3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]

const nrm = (v: readonly number[]): Vec3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const crs = (a: readonly number[], b: readonly number[]): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dt = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** произведение матриц (строки) */
export const mmul = (A: M3, B: M3): M3 => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])) as M3
export const mvec = (A: M3, v: readonly number[]): Vec3 => [dt(A[0], v), dt(A[1], v), dt(A[2], v)]
/** поворот вокруг единичной оси k на угол th (рад) */
export function axisRot(k: readonly number[], th: number): M3 {
  const [x, y, z] = nrm(k), c = Math.cos(th), s = Math.sin(th), C = 1 - c
  return [[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]]
}
/** поворот, переводящий направление u в v */
export function alignRot(u: readonly number[], v: readonly number[]): M3 {
  const a = nrm(u), b = nrm(v), c = dt(a, b)
  if (c > 0.99999) return I3
  if (c < -0.99999) { const ax = Math.abs(a[0]) < 0.9 ? crs(a, [1, 0, 0]) : crs(a, [0, 1, 0]); return axisRot(ax, Math.PI) }
  return axisRot(crs(a, b), Math.acos(clamp(c, -1, 1)))
}
/** поворот «сначала yaw вокруг y, потом pitch вокруг x» (лёгкое покачивание модели) */
export const yawPitch = (yaw: number, pitch: number): M3 => mmul(axisRot([1, 0, 0], pitch), axisRot([0, 1, 0], yaw))

export type FragPlace = {
  /** центр на сцене (x, y[, z]) */
  c: readonly number[]
  /** масштаб шаблона (единица шаблона → единицы сцены) */
  scale?: number
  /** поворот шаблона (по умолчанию — без поворота) */
  R?: M3
  a?: number
  /** подписи символов (0…1) */
  labels?: number
}

/** частица из шаблона: атомы и палочки движка; place ставит все атомы, дальше сцена правит отдельные */
export class Frag {
  readonly S: Stage
  readonly tpl: FragTpl
  readonly atoms: Atom[]
  readonly sticks: Stick[]
  /** где атом стоял бы по place (до правок сцены) — для «отрыва» и возврата */
  readonly home: Vec3[]
  constructor(S: Stage, tpl: FragTpl, o: { r?: number } = {}) {
    this.S = S; this.tpl = tpl
    this.atoms = tpl.atoms.map((a) => { const A = S.atom(a.el); if (o.r) A.r *= o.r; return A })
    this.sticks = tpl.bonds.map(([i, j, k]) => S.stick(this.atoms[i], this.atoms[j], Math.max(1, Math.round(k))))
    this.home = tpl.atoms.map(() => [0, 0, 0])
  }
  /** точка шаблона p на сцене при позе o */
  at(p: readonly number[], o: FragPlace): Vec3 {
    const q = mvec(o.R ?? I3, p), s = o.scale ?? 1, c = o.c
    return [c[0] + q[0] * s, c[1] + q[1] * s, (c[2] ?? 0) + q[2] * s]
  }
  /** поставить все атомы; палочки видны (a = 1; общая прозрачность — от атомов) */
  place(o: FragPlace): this {
    const a = clamp(o.a ?? 1), lab = clamp(o.labels ?? 1)
    this.tpl.atoms.forEach((t, i) => {
      const w = this.at(t.p, o)
      this.home[i] = w
      this.atoms[i].at(w[0], w[1], w[2]).set({ a, labA: lab })
    })
    for (const s of this.sticks) s.a = 1
    return this
  }
  /** индекс палочки между атомами i и j (−1 — нет) */
  stickOf(i: number, j: number): number { return this.tpl.bonds.findIndex(([a, b]) => (a === i && b === j) || (a === j && b === i)) }
  /** соседи атома i по шаблону */
  nb(i: number): number[] { return this.tpl.bonds.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])) }
  /** сдвинуть атом i на d от его места по place */
  shift(i: number, d: readonly number[]): void { const h = this.home[i]; this.atoms[i].at(h[0] + d[0], h[1] + d[1], h[2] + (d[2] ?? 0)) }
}
export function frag(S: Stage, tpl: FragTpl, o: { r?: number } = {}): Frag { return new Frag(S, tpl, o) }

/** электрон летит дугой от a к b на отрезке времени [t0, t1]; до — у a, после — у b (если keep); подсвечен в полёте */
export function flyE(e: Electron, t: number, t0: number, t1: number, a: readonly number[], b: readonly number[], o: { alpha?: number; lift?: number; keep?: boolean; before?: boolean } = {}): void {
  const k = seg(t, t0, t1), A = clamp(o.alpha ?? 1)
  if ((k <= 0 && !o.before) || (k >= 1 && !o.keep)) { e.a = 0; return }
  const p: Vec2 = arc(a, b, k, o.lift ?? 0.7)
  e.x = p[0]; e.y = p[1]; e.z = 1.4
  e.a = A; e.hot = k > 0 && k < 1 ? 1 : 0.4 * (1 - seg(t, t1, t1 + 0.8))
}

/** плавная смена числа «до → после» в момент tc (для подписи заряда) */
export const switchAt = <T>(t: number, tc: number, from: T, to: T): T => (t < tc ? from : to)
export const lerp3 = (a: readonly number[], b: readonly number[], k: number): Vec3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2] ?? 0, b[2] ?? 0, k)]
