// mixture — смесь двух ионных кристаллов (сильвинит KCl·NaCl, director §6): два зерна решётки типа NaCl рядом.
// Расстояния — по радиусам Шеннона (K⁺–Cl⁻ 319 пм, Na⁺–Cl⁻ 283 пм): зерно KCl заметно крупнее, K⁺ больше Na⁺.
// Зёрна чуть повёрнуты друг к другу (разные кристаллы); граница подсвечивается мягким свечением, ионы на границе —
// подписями. pose({ join, boundary, grow }) — зёрна растут каждое от своей затравки, сдвигаются и срастаются.
import { clamp, elColor, pose as place } from '../engine/index'
import type { Glow, Stage, Theme } from '../engine/index'
import { latticeFragment } from './crystal'
import { frameBox, fitScale, sway } from './fit'
import type { StructView } from './fit'
import { ionLegend, ionR, mixHex, oxText } from './ionicLattice'
import type { IonSpec } from './ionicLattice'
import { parseElems, qText } from './ions'
import { Struct } from './struct'
import type { SAtomDef, SBondDef, SPartIn, StructPose } from './struct'
import { add, mul, rotAxis } from './vec'
import type { V3 } from './vec'

/** типичные заряды ионов простых солей (для частей смеси, заданных формулой «KCl») */
const Z: Record<string, number> = {
  Li: 1, Na: 1, K: 1, Rb: 1, Cs: 1, Ag: 1, Mg: 2, Ca: 2, Sr: 2, Ba: 2, F: -1, Cl: -1, Br: -1, I: -1, O: -2, S: -2,
}
const SUPN = (n: number): string => (n === 1 ? '' : String(n).replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]))
const ionF = (el: string, z: number): string => el + SUPN(Math.abs(z)) + (z > 0 ? '⁺' : '⁻')
/** «KCl» → [{K⁺,1},{Cl⁻,1}] (только простые бинарные соли из таблицы Z) */
export function ionsOfSalt(f: string): IonSpec[] {
  return parseElems(f).map((e) => {
    const z = Z[e.el]
    console.assert(z !== undefined, `mixture: нет заряда для ${e.el} в ${f}`)
    return { f: ionF(e.el, z ?? 1), n: e.n }
  })
}

export type MixturePart = { f: string; lattice?: string; ions?: IonSpec[]; cn?: ReadonlyArray<number | null> | null }
export type MixtureOpts = {
  parts: MixturePart[]
  /** Na⁺–Cl⁻ в сцене (остальные зёрна — пропорционально радиусам ионов), по умолчанию 2,0 */
  d?: number
  zoom?: number
  view?: StructView
}
export type MixturePose = StructPose & {
  /** 0 — зёрна порознь (между ними ещё 2,6 ед.), 1 — срослись (по умолчанию 1) */
  join?: number
  /** 0…1 — подсветка границы зёрен: свечение и подписи ионов на границе */
  boundary?: number
}

export class Mixture extends Struct {
  /** частицы по зёрнам и частицы на границе (слои, обращённые друг к другу) */
  readonly grains: number[][]
  readonly boundary: number[]
  /** формулы зёрен: ['KCl', 'NaCl'] */
  readonly grainF: string[]
  readonly ions: IonSpec[]
  private readonly glowPts: V3[]
  private readonly glows: Glow[]
  /** куда отъезжают зёрна при join = 0 */
  private readonly apart: number[]
  legend: (theme: Theme) => string

  constructor(S: Stage, o: MixtureOpts) {
    const d0 = o.d ?? 2.0
    const defs: SAtomDef[] = [], bonds: SBondDef[] = [], parts: SPartIn[] = []
    const grains: number[][] = [], centers: number[] = []
    const spec = o.parts.map((p) => ({ ...p, ions: p.ions ?? ionsOfSalt(p.f) }))
    // расстояние катион–анион зерна: по сумме радиусов Шеннона, NaCl = d0
    const pm = (ions: IonSpec[]): number => ions.reduce((s, i) => {
      const el = parseElems(i.f)[0].el, z = Z[el] ?? 1
      return s + (ionR(el, z) - 0.24) / 0.0022
    }, 0)
    const ref = pm([{ f: 'Na⁺', n: 1 }, { f: 'Cl⁻', n: 1 }])
    // зёрна вдоль x: первое слева, второе справа; каждое повёрнуто вокруг вертикали на свой угол
    const turns = [0.26, -0.18]
    const grainD = spec.map((p) => d0 * (pm(p.ions) / ref))
    // катионы одного семейства (K⁺ и Na⁺ — оба фиолетовые): у второго зерна катион светлее, чтобы зёрна различались
    const catOf = (p: (typeof spec)[number]): IonSpec => p.ions.find((i) => i.f.includes('⁺'))!
    const hex = (f: string): number => elColor(parseElems(f)[0].el, 'light')
    const near = (a: number, b: number): boolean => Math.hypot(((a >> 16) & 255) - ((b >> 16) & 255), ((a >> 8) & 255) - ((b >> 8) & 255), (a & 255) - (b & 255)) < 90
    const own = new Map<string, number>()
    spec.forEach((p, g) => { if (g && near(hex(catOf(p).f), hex(catOf(spec[0]).f))) own.set(catOf(p).f, mixHex(hex(catOf(p).f), 0xffffff, 0.4)) })
    spec.forEach((p, g) => {
      const F = latticeFragment(p.lattice ?? 'rocksalt'), d = grainD[g], k = d / F.dmin
      const R = rotAxis([0, 1, 0], turns[g % 2])
      const cat = catOf(p), an = p.ions.find((i) => i.f.includes('⁻'))!
      const list: number[] = []
      F.parts.forEach((fp) => {
        const sp = fp.role === 'cation' ? cat : an, el = parseElems(sp.f)[0].el, z = Z[el] ?? 1
        const c = R(mul(fp.c, k))
        const pi = parts.length
        defs.push({ el, p: c, r: ionR(el, z), part: pi, q: qText(z), label: true, ox: oxText(z), color: own.get(sp.f) })
        parts.push({ i: pi, f: sp.f, role: fp.role, charge: z, c, atoms: [defs.length - 1], nb: [], key: fp.key, grain: g })
        list.push(pi)
      })
      for (const ct of F.contacts) {
        const a = list[ct.a], b = list[ct.b]
        parts[a].nb.push(b); parts[b].nb.push(a)
        bonds.push({ a: parts[a].atoms[0], b: parts[b].atoms[0], order: 1, kind: 'link' })
      }
      grains.push(list); centers.push(list[F.center])
      console.assert(F.contacts.filter((ct) => ct.a === F.center || ct.b === F.center).length === 6, `mixture ${p.f}: у центра зерна 6 соседей`)
    })
    // раздвинуть зёрна: ближайшие ионы разных зёрен — не ближе 0,9 среднего расстояния катион–анион
    const dA = (grainD[0] + (grainD[1] ?? grainD[0])) / 2
    const move = (g: number, dx: number): void => grains[g].forEach((pi) => {
      parts[pi].c = add(parts[pi].c, [dx, 0, 0])
      for (const ai of parts[pi].atoms) defs[ai].p = add(defs[ai].p, [dx, 0, 0])
    })
    if (grains.length > 1) {
      move(0, -Math.max(...grains[0].map((pi) => parts[pi].c[0]))); move(1, -Math.min(...grains[1].map((pi) => parts[pi].c[0])))
      const near = (): number => Math.min(...grains[0].flatMap((a) => grains[1].map((b) => Math.hypot(parts[a].c[0] - parts[b].c[0], parts[a].c[1] - parts[b].c[1], parts[a].c[2] - parts[b].c[2]))))
      for (let n = 0; n < 60 && near() < 0.9 * dA; n++) { move(0, -0.05); move(1, 0.05) }
    }
    // центр композиции — в начале координат
    const mx = (Math.min(...defs.map((x) => x.p[0] - x.r)) + Math.max(...defs.map((x) => x.p[0] + x.r))) / 2
    for (const x of defs) x.p = add(x.p, [-mx, 0, 0])
    for (const p of parts) p.c = add(p.c, [-mx, 0, 0])
    // граница: ионы каждого зерна, до которых от другого зерна не дальше 1,6 среднего расстояния катион–анион
    const boundary: number[] = []
    const dd = (a: number, b: number): number => Math.hypot(parts[a].c[0] - parts[b].c[0], parts[a].c[1] - parts[b].c[1], parts[a].c[2] - parts[b].c[2])
    if (grains.length > 1) grains.forEach((list, g) => {
      for (const pi of list) if (grains[1 - g].some((q) => dd(pi, q) < 1.6 * dA)) boundary.push(pi)
    })
    const xb = grains.length > 1 ? (Math.max(...grains[0].map((pi) => parts[pi].c[0])) + Math.min(...grains[1].map((pi) => parts[pi].c[0]))) / 2 : 0
    const view = o.view ?? sway(0, 0.36, 0.28)
    // вписано с запасом: при join = 0 зёрна раздвинуты ещё на ±1 ед.
    super(S, 'mixture:' + spec.map((p) => p.f).join('·'), defs, parts, bonds,
      { center: centers[0], seed: centers, view, fit: Math.min(1, fitScale(defs, view, frameBox(o.zoom)) * 0.94) })
    this.grains = grains; this.boundary = boundary; this.grainF = spec.map((p) => p.f)
    this.ions = [...new Map(spec.flatMap((p) => p.ions).map((i) => [i.f, i])).values()]
    this.apart = [-1, 1]
    // свечение границы: столбик мягких пятен в плоскости между зёрнами
    this.glowPts = [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): V3 => [xb, y * dA, z * dA]))
    this.glows = this.glowPts.map(() => S.glow())
    this.legend = (theme: Theme): string => ionLegend(this.ions.map((i) => i.f), theme, (f) => own.get(f))
  }

  override pose(o: MixturePose = {}): void {
    const join = clamp(o.join ?? 1), bd = clamp(o.boundary ?? 0)
    const sep = 1 - join
    // зёрна порознь: временно сдвинуть атомы и узлы зерна, выставить позу и вернуть модель на место
    const shift = (k: number): void => this.grains.forEach((list, g) => list.forEach((pi) => {
      const dx = this.apart[g % 2] * sep * k
      this.parts[pi].c = add(this.parts[pi].c, [dx, 0, 0])
      for (const ai of this.parts[pi].atoms) this.defs[ai].p = add(this.defs[ai].p, [dx, 0, 0])
    }))
    if (sep > 1e-4) shift(1)
    super.pose(o)
    if (sep > 1e-4) shift(-1)
    // граница: свечение и подписи ионов на ней
    const c = o.c ?? [0, 0.1, 0], yaw = o.yaw ?? this.view.yaw, pitch = o.pitch ?? this.view.pitch, sc = o.scale ?? this.fit, A = o.a ?? 1
    this.glowPts.forEach((p, i) => {
      const w = place(mul(p, sc), c, yaw, pitch, o.roll ?? 0), G = this.glows[i]
      G.x = w[0]; G.y = w[1]; G.z = w[2]; G.s = 2.1 * sc; G.a = 0.34 * bd * A * join
    })
    if (bd > 0) for (const pi of this.boundary) for (const ai of this.parts[pi].atoms) this.atoms[ai].labA = Math.max(this.atoms[ai].labA, bd)
  }
}

export function mixture(S: Stage, o: MixtureOpts): Mixture { return new Mixture(S, o) }
