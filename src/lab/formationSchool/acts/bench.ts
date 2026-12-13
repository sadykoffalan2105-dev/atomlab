// Реквизит «лабораторного стола» для архетипов oxideToSalt, decomposition, dehydration (director §3.7, §3.9, §3.10):
//   Pair      — пара электронов «как на доске» (две точки и капсула): неподелённая пара у атома или пара, что едет в связь;
//   Specimen  — кусочки / горка порошка / кристаллики своего цвета, которые читаются и на светлом, и на тёмном фоне:
//               контур, тень, объём (белые CaCO₃, CaSiO₃, Na₂CO₃ — не «серые крошки»); могут раствориться (melt);
//   Splint    — тлеющая лучинка: уголёк на конце, в кислороде вспыхивает пламенем;
//   Vessel    — пробирка или тигель (контур стекла / фарфора), с содержимым своего цвета;
//   shake / shakeStruct — дрожание частиц при нагревании (амплитуда ≤ 0,06, медленно).
// Актёры: создаются один раз в генераторе, в frame(t) — только pose({...}); кадр — чистая функция времени, тема на лету.
import { clamp, lerp, rad, rng, seg, tintColor } from '../engine'
import type { Cap, Electron, Glow, Stage, Vec2 } from '../engine'
import type { Struct } from '../structures'
import { paint, quad, showQuad } from './solution'
import type { Painter } from './solution'
import { flame } from './props'
import type { Flame } from './props'

const sm = (a: number, b: number, x: number): number => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
const luma = (c: number): number => (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255
const mix = (a: number, b: number, k: number): number => {
  const ch = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

// ================================================================ пара электронов «как на доске»
/** центр неподелённой пары у атома: на расстоянии r в направлении deg */
export const around = (A: { x: number; y: number }, deg: number, r = 0.86): Vec2 => [A.x + r * Math.cos(rad(deg)), A.y + r * Math.sin(rad(deg))]

/** пара электронов: две точки поперёк направления от атома и капсула (как неподелённые пары воды в эталоне h2so4) */
export class Pair {
  readonly e: [Electron, Electron]
  readonly cap: Cap
  constructor(S: Stage) {
    this.e = [S.electron(), S.electron()]
    this.cap = S.cap()
  }
  /** пара с центром (x, y); dir — направление от атома (°): электроны — поперёк него */
  place(x: number, y: number, dir: number, a: number, hot = 0): this {
    const nx = -Math.sin(rad(dir)), ny = Math.cos(rad(dir))
    const [e1, e2] = this.e
    e1.x = x + nx * 0.14; e1.y = y + ny * 0.14; e2.x = x - nx * 0.14; e2.y = y - ny * 0.14
    e1.a = e2.a = a; e1.hot = e2.hot = hot
    const c = this.cap
    c.x = x; c.y = y; c.rot = rad(dir); c.w = 0.3; c.h = 0.62; c.a = a
    return this
  }
  /** у атома A под углом deg */
  at(A: { x: number; y: number }, deg: number, a: number, hot = 0, r = 0.86): this {
    const p = around(A, deg, r)
    return this.place(p[0], p[1], deg, a, hot)
  }
}

// ================================================================ дрожание при нагревании
/** смещение частицы i при нагревании (детерминированно по t): медленно, амплитуда amp ≤ 0,06 */
export const shake = (t: number, i: number, amp = 0.05): Vec2 => [amp * Math.sin(t * 8.3 + i * 2.39), amp * Math.cos(t * 6.7 + i * 1.71)]
/** дрожат частицы структуры (многоатомный ион — целиком) — вызывать после st.pose */
export function shakeStruct(st: Struct, t: number, amp: number): void {
  if (amp <= 1e-4) return
  st.parts.forEach((p, i) => {
    const d = shake(t, i, amp)
    for (const k of p.atoms) { const A = st.atoms[k]; A.x += d[0]; A.y += d[1] }
  })
}

// ================================================================ кусочки вещества (читаются на любом фоне)
/** кусочек: неровный округлый многоугольник; объём — лёгкая тень к правому нижнему краю, тёмная кайма.
 *  Тело почти не темнеет (≥ 0,86): белое вещество остаётся белым, читается контуром и тенью */
const lumpR = (seed: number): ((th: number) => number) => {
  const r = rng(seed), p1 = r() * 6.28, p2 = r() * 6.28, a1 = 0.08 + r() * 0.06, a2 = 0.04 + r() * 0.04
  return (th) => 0.8 + a1 * Math.sin(3 * th + p1) + a2 * Math.sin(5 * th + p2)
}
function lumpP(seed: number): Painter {
  const R = lumpR(seed)
  return (x, y) => {
    const d = Math.hypot(x, y * 1.12) - R(Math.atan2(y, x))
    const light = 1 - 0.12 * sm(-0.3, 0.9, (x - y) * 0.6) + 0.02 * Math.sin(x * 23 + y * 17)
    return [clamp(light) * (1 - 0.22 * sm(-0.12, -0.02, d)), 1 - sm(-0.02, 0.03, d)]
  }
}
/** силуэт кусочка (контур): та же форма, чуть толще */
function lumpS(seed: number): Painter {
  const R = lumpR(seed)
  return (x, y) => [1, 1 - sm(0.035, 0.085, Math.hypot(x, y * 1.12) - R(Math.atan2(y, x)))]
}
/** горка порошка: неровный купол, зернистая поверхность, крупинки у подножия */
const domeR = (th: number): number => 1 + 0.04 * Math.sin(7 * th) + 0.03 * Math.sin(13 * th + 1)
const domeD = (x: number, y: number): number => { const yy = (y + 0.7) / 1.2; return Math.hypot(x / 0.94, Math.max(0, yy)) - domeR(Math.atan2(Math.max(0, yy), x)) }
const domeP: Painter = (x, y) => {
  const d = domeD(x, y), grain = 0.06 * Math.sin(x * 47 + y * 13) * Math.sin(y * 41 - x * 9)
  const light = 1 - 0.1 * sm(-0.2, 1, x * 0.7 - y * 0.3) + grain
  // крупинки у подножия
  const g = (cx: number, cy: number, r: number): number => 1 - sm(r * 0.6, r, Math.hypot(x - cx, y - cy))
  const grains = Math.max(g(-0.98, -0.72, 0.05), g(0.99, -0.74, 0.045), g(-0.86, -0.78, 0.035), g(0.8, -0.8, 0.04))
  const body = y < -0.7 ? 0 : 1 - sm(-0.02, 0.03, d)
  return [clamp(light) * (1 - 0.22 * sm(-0.1, -0.01, d)), Math.max(body, grains)]
}
const domeS: Painter = (x, y) => {
  const g = (cx: number, cy: number, r: number): number => 1 - sm(r * 0.9, r * 1.6, Math.hypot(x - cx, y - cy))
  const grains = Math.max(g(-0.98, -0.72, 0.05), g(0.99, -0.74, 0.045), g(-0.86, -0.78, 0.035), g(0.8, -0.8, 0.04))
  return [1, Math.max(y < -0.76 ? 0 : 1 - sm(0.035, 0.085, domeD(x, y)), grains)]
}
/** кристаллик-кубик в изометрии (верх светлее, правая грань темнее) и его силуэт; рёбра граней — тонкие линии */
const cubeD = (x: number, y: number): number => { const R = 0.84, ax = Math.abs(x); return Math.max(ax - R * 0.866, Math.abs(y) + ax * 0.577 - R) }
const cubeP: Painter = (x, y) => {
  const d = cubeD(x, y), th = Math.atan2(y, x) * (180 / Math.PI)
  const face = th >= 30 && th <= 150 ? 1 : th < 30 && th >= -90 ? 0.84 : 0.93
  // рёбра от центра: к верхней-левой, верхней-правой и нижней вершинам
  const rd = y >= 0 ? Math.abs(y - Math.abs(x) * 0.577) : Math.abs(x)
  const ridge = 1 - 0.14 * (1 - sm(0.012, 0.035, rd))
  return [face * ridge * (1 - 0.25 * sm(-0.09, -0.01, d)), 1 - sm(-0.02, 0.02, d)]
}
const cubeS: Painter = (x, y) => [1, 1 - sm(0.035, 0.08, cubeD(x, y))]
/** мягкая тень-эллипс */
const shadowP: Painter = (x, y) => [1, Math.exp(-(x * x * 2.6 + y * y * 9))]

export type SpecimenKind = 'lumps' | 'powder' | 'crystals'
export type SpecimenOpts = {
  /** lumps — несколько кусочков (известь, мел); powder — горка порошка; crystals — кристаллики-кубики */
  kind?: SpecimenKind
  /** цвет — слово из TINTS (director §3.0) */
  tint: string
  /** сколько кусочков / кристалликов (по умолчанию 4) */
  n?: number
  seed?: number
  /** ширина, единицы сцены (по умолчанию 1,6) */
  size?: number
}
type Bit = { body: ReturnType<typeof quad>; edge: ReturnType<typeof quad>; dx: number; dy: number; s: number; rot: number; z: number }

/** кусочек вещества своего цвета: контур (тёмный на светлом фоне, светлый у тёмного вещества на тёмном), тень,
 *  объём; плавная смена цвета (tintTo) и растворение (melt: кусочки уменьшаются и исчезают) */
export class Specimen {
  readonly S: Stage
  private readonly bits: Bit[] = []
  private readonly shadow: ReturnType<typeof quad>
  private readonly o: SpecimenOpts
  constructor(S: Stage, o: SpecimenOpts) {
    this.S = S; this.o = o
    const kind = o.kind ?? 'lumps', n = kind === 'powder' ? 1 : o.n ?? 4, R = rng(o.seed ?? 3)
    this.shadow = quad(S, paint(S, 'b-shadow', 64, 32, shadowP))
    for (let i = 0; i < n; i++) {
      const v = (o.seed ?? 3) * 7 + i
      const [bp, sp] = kind === 'powder' ? [domeP, domeS] : kind === 'crystals' ? [cubeP, cubeS] : [lumpP(v), lumpS(v)]
      const key = kind === 'lumps' ? `b-lump${v}` : `b-${kind}`
      const body = quad(S, paint(S, key, 96, 96, bp)), edge = quad(S, paint(S, key + 's', 96, 96, sp))
      // раскладка: самый крупный — в середине, остальные по бокам и чуть сзади
      const side = i === 0 ? 0 : (i % 2 ? -1 : 1) * Math.ceil(i / 2)
      const s = kind === 'powder' ? 1 : (i === 0 ? 0.62 : 0.5 - 0.06 * Math.ceil(i / 2)) * (0.92 + 0.16 * R())
      this.bits.push({ body, edge, dx: side * 0.3 + (R() - 0.5) * 0.06, dy: kind === 'powder' ? 0.45 : s * 0.42 + (i ? 0.05 : 0), s, rot: kind === 'crystals' ? (R() - 0.5) * 0.4 : (R() - 0.5) * 0.8, z: i === 0 ? 0.02 : -0.01 * i })
    }
  }
  /** x, y — середина основания; k — появление; melt — растворение 0…1; tintTo / tintK — смена цвета */
  pose(o: { x: number; y: number; k?: number; a?: number; size?: number; melt?: number; tintTo?: string | null; tintK?: number; z?: number }): void {
    const th = this.S.theme, k = clamp(o.k ?? 1), A = k * (o.a ?? 1), melt = clamp(o.melt ?? 0)
    if (A <= 0.003) return
    const size = (o.size ?? this.o.size ?? 1.6) * lerp(0.85, 1, k), z0 = o.z ?? 1.2
    const c0 = tintColor(this.o.tint), col = o.tintTo ? mix(c0, tintColor(o.tintTo), clamp(o.tintK ?? 0)) : c0
    const L = luma(col), dark = th === 'dark'
    // контур: на светлом фоне — тёмно-серый (у белого вещества — заметнее), на тёмном фоне у тёмного вещества — светлый
    // белое вещество на светлом фоне: контур темнее и толще, тень плотнее — иначе читается как серые крошки
    const white = !dark && L > 0.85
    const edge = dark ? (L < 0.42 ? 0xaab7cf : 0x0a1020) : (white ? 0x56627a : L > 0.6 ? 0x6f7b90 : mix(col, 0x000000, 0.45))
    const ek = white ? 1.07 : 1
    const body = col
    const shrink = 1 - melt
    showQuad(this.shadow, o.x, o.y + 0.02, z0 - 0.2, size * 1.25 * Math.max(0.2, shrink), size * 0.32 * Math.max(0.2, shrink), dark ? 0x000000 : 0x5a6578, A * (dark ? 0.45 : white ? 0.5 : 0.3) * (1 - seg(melt, 0.7, 1)))
    this.bits.forEach((b, i) => {
      // растворение: сначала мелкие кусочки, потом крупный
      const m = seg(melt, i === 0 ? 0.25 : 0.05 * i, i === 0 ? 1 : 0.55 + 0.05 * i)
      const s = b.s * size * (1 - 0.85 * m), a = A * (1 - seg(m, 0.75, 1))
      if (a <= 0.003) return
      const w = this.o.kind === 'powder' ? size : s, h = this.o.kind === 'powder' ? size * 0.62 * (1 - 0.8 * m) : s
      const x = o.x + b.dx * size, y = o.y + (this.o.kind === 'powder' ? h * 0.34 : b.dy * size * (1 - 0.85 * m))
      showQuad(b.edge, x, y, z0 + b.z - 0.05, w * ek, h * ek, edge, a, b.rot)
      showQuad(b.body, x, y, z0 + b.z, w, h, body, a, b.rot)
    })
  }
}
export function specimen(S: Stage, o: SpecimenOpts): Specimen { return new Specimen(S, o) }

// ================================================================ тлеющая лучинка
/** палочка: светлое дерево, скруглённые концы */
const splintP: Painter = (x, y) => {
  const d = Math.max(Math.abs(x) - 0.96, 0) + Math.abs(y) - 0.7
  return [0.85 + 0.15 * y, 1 - sm(-0.1, 0.05, Math.max(d, Math.abs(y) - 0.8))]
}
/** тлеющая лучинка: палочка, уголёк на конце (мерцает); в кислороде вспыхивает пламенем */
export class Splint {
  private readonly body: ReturnType<typeof quad>
  private readonly ember: Glow
  private readonly fl: Flame
  constructor(S: Stage) {
    this.body = quad(S, paint(S, 'b-splint', 128, 16, splintP))
    this.ember = S.glow(0xff7a2a)
    this.fl = flame(S, { color: 0xffb347 })
  }
  /** x, y — горящий конец; ang — направление от конца к ручке (°); k — появление; flare — вспыхивает 0…1 */
  pose(o: { x: number; y: number; t: number; k?: number; flare?: number; ang?: number; len?: number }): void {
    const k = clamp(o.k ?? 1), f = clamp(o.flare ?? 0), ang = o.ang ?? -60, L = o.len ?? 2.4
    if (k <= 0.003) return
    const cx = o.x + Math.cos(rad(ang)) * L / 2, cy = o.y + Math.sin(rad(ang)) * L / 2
    showQuad(this.body, cx, cy, 1.0, L, 0.16, 0xb98a55, k, rad(ang))
    const e = this.ember
    e.x = o.x; e.y = o.y; e.z = 1.2; e.s = (0.75 + 0.2 * Math.sin(o.t * 7)) * (1 - 0.4 * f); e.a = k * 0.9 * (1 - 0.6 * f)
    this.fl.pose({ x: o.x, y: o.y - 0.05, t: o.t, k: k * f, h: 1.5 })
  }
}
export function splint(S: Stage): Splint { return new Splint(S) }

// ================================================================ пробирка и тигель
/** пробирка: стенки и скруглённое дно (контур), лёгкое стекло внутри */
const tubeP: Painter = (x, y) => {
  const w = 0.62, r = w, yb = -1 + r
  const d = y > yb ? Math.abs(x) - w : Math.hypot(x, y - yb) - r
  const wall = 1 - sm(0.035, 0.075, Math.abs(d)), top = y > 0.94 ? 0 : 1
  const glass = d < 0 ? 0.1 : 0
  return [1, Math.max(wall, glass) * top]
}
/** тигель: усечённый конус (шире сверху), толстые стенки */
const crucP: Painter = (x, y) => {
  const half = lerp(0.62, 0.92, (y + 0.9) / 1.6), d = Math.max(Math.abs(x) - half, -0.9 - y, y - 0.7)
  const wall = 1 - sm(0.05, 0.1, Math.abs(d)), top = y > 0.66 ? 0 : 1
  return [1, Math.max(wall * top, d < 0 ? 0.08 : 0)]
}
/** содержимое пробирки / тигля до уровня lv (доля высоты) */
const fillTubeP = (lv: number): Painter => (x, y) => {
  const w = 0.56, r = w, yb = -1 + r
  const d = Math.max(y > yb ? Math.abs(x) - w : Math.hypot(x, y - yb) - r, y - (-1 + 2 * lv))
  return [0.9 + 0.1 * y, 1 - sm(-0.03, 0.01, d)]
}
const fillCrucP = (lv: number): Painter => (x, y) => {
  const half = lerp(0.52, 0.82, (y + 0.8) / 1.5), d = Math.max(Math.abs(x) - half, -0.8 - y, y - (-0.8 + 1.5 * lv))
  return [0.9 + 0.1 * y, 1 - sm(-0.03, 0.01, d)]
}

export type VesselKind = 'tube' | 'crucible'
/** пробирка (tube) или тигель (crucible): контур и содержимое своего цвета до уровня level (доля высоты) */
export class Vessel {
  readonly S: Stage
  readonly kind: VesselKind
  private readonly wall: ReturnType<typeof quad>
  private readonly fill: ReturnType<typeof quad>
  constructor(S: Stage, kind: VesselKind = 'tube', level = 0.28) {
    this.S = S; this.kind = kind
    const lv = Math.round(clamp(level) * 20) / 20, tube = kind === 'tube'
    this.wall = quad(S, paint(S, 'b-' + kind, 64, tube ? 192 : 96, tube ? tubeP : crucP))
    this.fill = quad(S, paint(S, `b-fill-${kind}-${lv}`, 64, tube ? 192 : 96, tube ? fillTubeP(lv) : fillCrucP(lv)))
  }
  /** x, y — центр; w, h — размеры; fillA — содержимое (0 — пусто); tint / tintTo / tintK — его цвет */
  pose(o: { x: number; y: number; w?: number; h?: number; a?: number; fillA?: number; tint?: string | null; tintTo?: string | null; tintK?: number }): void {
    const th = this.S.theme, a = clamp(o.a ?? 1)
    if (a <= 0.003) return
    const w = o.w ?? (this.kind === 'tube' ? 1.0 : 2.0), h = o.h ?? (this.kind === 'tube' ? 3.0 : 1.2)
    showQuad(this.wall, o.x, o.y, 0.9, w, h, th === 'dark' ? 0xa5b4d4 : 0x7d8aa3, a)
    const fa = a * clamp(o.fillA ?? 1)
    if (fa > 0.003 && o.tint) {
      const c0 = tintColor(o.tint), col = o.tintTo ? mix(c0, tintColor(o.tintTo), clamp(o.tintK ?? 0)) : c0
      showQuad(this.fill, o.x, o.y, 0.85, w, h, th === 'light' && luma(col) > 0.9 ? mix(col, 0xc9d2e0, 0.35) : col, fa * 0.95)
    }
  }
}
export function vessel(S: Stage, kind: VesselKind = 'tube', level?: number): Vessel { return new Vessel(S, kind, level) }
