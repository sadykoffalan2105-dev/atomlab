// hydrate — кристаллогидрат (схема): катион и молекулы воды вокруг него, повёрнутые кислородом к катиону
// (квадрат у Cu²⁺, октаэдр у Fe²⁺/Mg²⁺, два октаэдра с общим ребром у Na₂SO₄·10H₂O), анионы снаружи, «лишняя» вода
// держится водородной связью у аниона (пунктир); 'layers' — гипс CaSO₄·2H₂O: слой Ca²⁺/SO₄²⁻ и вода над и под ним.
// pose({embed}) — вода прилетает и поворачивается кислородом к катиону.
import { chargeOf } from '../engine/equation'
import { elStyle } from '../engine/palette'
import { clamp, ease, lerp } from '../engine/math'
import type { Stage, Theme } from '../engine/index'
import { SPIN } from './fit'
import type { StructView } from './fit'
import { ionLegend, ionR } from './ionicLattice'
import { ionTpl, parseElems, qText } from './ions'
import { Struct } from './struct'
import type { SAtomDef, SBondDef, SPart, SPartIn, StructPose } from './struct'
import { add, cross, dist, dot, len, mul, norm, rotAxis, rotFromTo, sub } from './vec'
import type { V3 } from './vec'

export type HydrateShape = 'square' | 'octahedron' | 'tetrahedron' | 'fac' | 'line' | 'pair' | 'layers'
export type HydrateOpts = {
  /** катион, вокруг которого вода: «Cu²⁺» */
  cation: string
  /** остальные ионы формульной единицы (без этого катиона): [{f: 'SO₄²⁻', n: 1}], у карналлита — K⁺ и 3Cl⁻ */
  ions: Array<{ f: string; n: number }>
  /** вода на формульную единицу: всего n; near — у катиона (остальные — «лишние» у аниона, водородной связью);
   *  форма многогранника (по умолчанию: near 4 — квадрат, n ≥ 10 — два октаэдра, иначе октаэдр) */
  water: { n: number; near?: number; shape?: HydrateShape }
  /** M–O(воды) в сцене (по умолчанию 1,9) */
  d?: number
  zoom?: number
  view?: StructView
}
export type HydratePose = StructPose & {
  /** 0…1 — молекулы воды подлетают и поворачиваются кислородом к катиону; 1 — на местах */
  embed?: number
}

const OCT: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
const TET: V3[] = [norm([1, 1, 1]), norm([-1, -1, 1]), norm([-1, 1, -1]), norm([1, -1, -1])]

/** сборка (до super): атомы, частицы, связи и вода */
type Build = {
  defs: SAtomDef[]; bonds: SBondDef[]; parts: SPartIn[]; catParts: number[]
  waters: number[]; home: V3[]; from: V3[]; spin: Array<{ ax: V3; c: V3 }>; towards: V3[]
  /** формульных единиц во фрагменте */
  units: number
}

function build(o: HydrateOpts): Build {
  const d = o.d ?? 1.9, zc = chargeOf(o.cation), elC = parseElems(o.cation)[0].el
  const nW = o.water.n
  const shape: HydrateShape = o.water.shape ?? (o.water.near === 4 ? 'square' : nW >= 10 ? 'pair' : 'octahedron')
  const B: Build = { defs: [], bonds: [], parts: [], catParts: [], waters: [], home: [], from: [], spin: [], towards: [], units: 1 }
  const { defs, bonds, parts } = B
  const addPart = (f: string, role: SPart['role'], c: V3, atoms: number[]): number => {
    parts.push({ i: parts.length, f, role, charge: chargeOf(f), c, atoms, nb: [], key: (parts.length * 0.61) % 1 }); return parts.length - 1
  }
  const link = (x: number, y: number): void => { parts[x].nb.push(y); parts[y].nb.push(x) }
  const rc = ionR(elC, zc)
  const addCation = (c: V3): number => {
    defs.push({ el: elC, p: c, r: rc, part: parts.length, label: true, q: qText(zc) })
    const pi = addPart(o.cation, 'cation', c, [defs.length - 1]); B.catParts.push(pi); return pi
  }
  // вода: O к катиону, атомы H — наружу (угол H–O–H 104,5°, O–H в сцене 0,62)
  const waterAt = (O: V3, toward: V3, ref: V3): V3[] => {
    const u = norm(sub(O, toward)), w0 = cross(u, ref), w = len(w0) > 1e-6 ? norm(w0) : norm(cross(u, [0, 0, 1])), h = (104.5 / 2) * (Math.PI / 180)
    return [add(O, mul(add(mul(u, Math.cos(h)), mul(w, Math.sin(h))), 0.62)), add(O, mul(add(mul(u, Math.cos(h)), mul(w, -Math.sin(h))), 0.62))]
  }
  const putWater = (O: V3, toward: V3, ref: V3, start: V3): number => {
    B.towards.push(toward)
    const [H1, H2] = waterAt(O, toward, ref), base = defs.length
    defs.push({ el: 'O', p: O, r: elStyle('O').r * 0.72, part: parts.length }, { el: 'H', p: H1, r: elStyle('H').r * 0.72, part: parts.length }, { el: 'H', p: H2, r: elStyle('H').r * 0.72, part: parts.length })
    bonds.push({ a: base, b: base + 1, order: 1, kind: 'bond' }, { a: base, b: base + 2, order: 1, kind: 'bond' })
    const pi = addPart('H₂O', 'water', O, [base, base + 1, base + 2])
    B.waters.push(pi); B.home.push(O); B.from.push(start); B.spin.push({ ax: norm(cross(sub(O, toward), [0.3, 1, 0.2])), c: O })
    return pi
  }
  // многоатомный ион: один из атомов O смотрит в сторону look (на катион)
  const addIon = (f: string, C: V3, look: V3): { pi: number; lig: number } => {
    const T = ionTpl(f), z = chargeOf(f), L = 0.62, atoms: number[] = []
    let ligAtom = -1
    if (T.shape === 'mono') {
      atoms.push(defs.length); defs.push({ el: T.atoms[0].el, p: C, r: ionR(T.atoms[0].el, z), part: parts.length, label: true, q: qText(z) })
    } else {
      const lig = T.atoms.findIndex((a, i) => i !== T.anchor && a.el === 'O')
      const anc = T.anchor >= 0 ? T.atoms[T.anchor].p : [0, 0, 0] as V3
      const R = rotFromTo(sub(T.atoms[lig >= 0 ? lig : 0].p, anc), look)
      T.atoms.forEach((a, n) => {
        if (n === lig) ligAtom = defs.length
        atoms.push(defs.length); defs.push({ el: a.el, p: add(C, mul(R(sub(a.p, anc)), L)), r: elStyle(a.el).r * 0.52, part: parts.length })
      })
      T.bonds.forEach(([i, j, ord]) => bonds.push({ a: atoms[i], b: atoms[j], order: ord, kind: 'bond' }))
    }
    const pi = addPart(f, z > 0 ? 'cation' : 'anion', C, atoms)
    if (T.shape !== 'mono') parts[pi].tag = qText(z)
    return { pi, lig: ligAtom }
  }

  if (shape === 'layers') {
    // гипс: слой 2 × 2 (Ca²⁺ и SO₄²⁻ в шахматном порядке), у каждого Ca²⁺ — две молекулы воды: над слоем и под ним
    B.units = 2
    const D0 = d * 1.35
    const cs = [[-1, -1], [1, 1]].map(([i, k]) => addCation([i * D0 / 2, 0, k * D0 / 2]))
    const an = [[1, -1], [-1, 1]].map(([i, k]) => {
      const C: V3 = [i * D0 / 2, 0, k * D0 / 2]
      const near = parts[cs[0]].c, look = norm(sub(near, C))
      return addIon(o.ions[0]?.f ?? 'SO₄²⁻', C, look).pi
    })
    for (const ci of cs) for (const ai of an) { link(ci, ai); bonds.push({ a: parts[ci].atoms[0], b: parts[ai].atoms[0], order: 1, kind: 'link' }) }
    cs.forEach((ci, k) => {
      const M = parts[ci].c
      for (const sg of [1, -1]) {
        const O = add(M, [0, sg * d, 0]), pi = putWater(O, M, k % 2 ? [1, 0, 0] : [0, 0, 1], add(O, [0, sg * 3.2, 0]))
        bonds.push({ a: parts[ci].atoms[0], b: parts[pi].atoms[0], order: 1, kind: 'link' }); link(ci, pi)
      }
    })
    return B
  }
  // места воды у катиона(ов)
  const cats: V3[] = shape === 'pair' ? [[-d / Math.SQRT2, 0, 0], [d / Math.SQRT2, 0, 0]] : [[0, 0, 0]]
  let wDirs: Array<{ p: V3; m: number[] }>
  if (shape === 'pair') {
    // два октаэдра с общим ребром: у каждого катиона 6 вершин, две — общие
    const seen: Array<{ p: V3; m: number[] }> = []
    cats.forEach((c, ci) => {
      for (const v of [[1, 1, 0], [1, -1, 0], [-1, 1, 0], [-1, -1, 0]] as V3[]) {
        const p = add(c, mul(norm(v), d)), old = seen.find((s) => dist(s.p, p) < 1e-3)
        if (old) old.m.push(ci); else seen.push({ p, m: [ci] })
      }
      for (const v of [[0, 0, 1], [0, 0, -1]] as V3[]) seen.push({ p: add(c, mul(v, d)), m: [ci] })
    })
    wDirs = seen
  } else {
    // квадрат — в горизонтальной плоскости (ось z экрана не загораживает катион), анион — над/под ним по оси
    const list = shape === 'square' ? [OCT[0], OCT[1], OCT[4], OCT[5]] : shape === 'tetrahedron' ? TET : shape === 'line' ? [OCT[2], OCT[3]]
      : shape === 'fac' ? [OCT[0], OCT[2], OCT[4]] : OCT
    const near = Math.min(o.water.near ?? Math.min(list.length, nW), list.length)
    wDirs = list.slice(0, near).map((v) => ({ p: mul(v, d), m: [0] }))
  }
  const nNear = wDirs.length, nExtra = Math.max(0, nW - nNear)
  // остальные ионы: снаружи, между молекулами воды и так, чтобы на экране не заслоняли катион
  const others = o.ions.flatMap((s) => Array.from({ length: s.n }, () => s.f))
  const diag: V3[] = [[-1, -1, 0.4], [1, -1, 0.4], [-1, 1, -0.4], [1, 1, -0.4], [0, 0, 1], [0, 0, -1]]
  const free: V3[] = shape === 'square' ? [[0, -1, 0], [0, 1, 0], ...diag] : diag
  const catParts = cats.map((c) => addCation(c))
  wDirs.forEach((w, k) => {
    const M = cats[w.m[0]]
    const pi = putWater(w.p, w.m.length > 1 ? mul(add(cats[0], cats[1]), 0.5) : M, k % 2 ? [0, 0, 1] : [0, 1, 0], mul(w.p, 3.2))
    for (const ci of w.m) { bonds.push({ a: parts[catParts[ci]].atoms[0], b: parts[pi].atoms[0], order: 1, kind: 'link' }); link(pi, catParts[ci]) }
  })
  // анионы и прочие ионы
  const R0 = d + 1.75
  const anionParts: number[] = []
  others.forEach((f, k) => {
    const T = ionTpl(f), z = chargeOf(f), L = 0.62
    // у квадрата (Cu²⁺) анион садится по оси, атомом O к катиону (Cu···O длиннее Cu–OH₂ — связь слабее);
    // остальные — во второй сфере, между молекулами воды
    const axial = shape === 'square' && k < 2 && z < 0 && T.shape !== 'mono'
    const dir = norm(free[k % free.length])
    const C = axial ? mul(dir, d * 1.22 + L) : mul(dir, R0 * (shape === 'pair' ? 1.35 : 1) * (1 + Math.floor(k / free.length) * 0.5))
    const { pi, lig } = addIon(f, C, mul(dir, -1))
    if (z < 0) anionParts.push(pi)
    if (axial && lig >= 0) bonds.push({ a: parts[catParts[0]].atoms[0], b: lig, order: 1, kind: 'link' })
  })
  // «лишняя» вода: у ближайшего аниона, атом H — к его кислороду (водородная связь)
  for (let k = 0; k < nExtra; k++) {
    const ap = anionParts[k % Math.max(1, anionParts.length)]
    const A = ap !== undefined ? parts[ap] : null
    const out = A ? norm(A.c) : norm([1, -1, 0.4])
    const side = norm(cross(out, [0, 1, 0.3]))
    const O = A ? add(A.c, add(mul(out, 1.55), mul(side, 0.9 * (k % 2 ? -1 : 1)))) : mul(out, R0 + 1.6)
    // ближайший к этой воде атом O аниона
    let acc = -1, bd = Infinity
    if (A) for (const ai of A.atoms) { const dd = dist(defs[ai].p, O); if (defs[ai].el !== 'H' && dd < bd) { bd = dd; acc = ai } }
    const target = acc >= 0 ? defs[acc].p : [0, 0, 0] as V3
    // H смотрит на атом аниона: «к чему» для waterAt — точка за молекулой воды по ту же сторону
    const back = add(O, mul(norm(sub(O, target)), 1))
    const pi = putWater(O, back, [0, 0, 1], add(O, mul(norm(O), 3)))
    if (acc >= 0) {
      const hs = parts[pi].atoms.slice(1), hb = hs.sort((x, y) => dist(defs[x].p, target) - dist(defs[y].p, target))[0]
      bonds.push({ a: hb, b: acc, order: 1, kind: 'dash' })
      link(pi, ap)
    }
  }
  // соседство катион — анионы (для подсветки и роста)
  for (const ci of catParts) for (const ap of anionParts) link(ci, ap)
  return B
}

export class Hydrate extends Struct {
  /** номера частиц-молекул воды и их место/старт */
  readonly waters: number[]
  /** формульных единиц во фрагменте (гипс — 2) */
  readonly units: number
  /** легенда ионов (катион и остальные ионы формульной единицы) */
  readonly legend: (theme: Theme) => string
  private readonly home: V3[]
  private readonly from: V3[]
  private readonly spin: Array<{ ax: V3; c: V3 }>
  constructor(S: Stage, o: HydrateOpts) {
    const B = build(o)
    super(S, 'hydrate:' + o.cation, B.defs, B.parts, B.bonds, { center: B.catParts[0], seed: B.catParts, view: o.view ?? SPIN, zoom: o.zoom })
    this.waters = B.waters; this.home = B.home; this.from = B.from; this.spin = B.spin; this.units = B.units
    const fs = [...new Set([o.cation, ...o.ions.map((i) => i.f)])]
    this.legend = (theme: Theme): string => ionLegend(fs, theme)
    this.labelsDefault = 0
    // проверки: воды ровно n на формульную единицу; фрагмент нейтрален; каждая молекула воды у катиона повёрнута
    // кислородом к нему (у общей воды двух октаэдров — к середине между катионами)
    const q = B.parts.reduce((s, p) => s + p.charge, 0)
    console.assert(B.waters.length === o.water.n * B.units && q === 0, `hydrate ${o.cation}: воды ${B.waters.length} из ${o.water.n * B.units}, заряд ${q}`)
    const okO = B.waters.every((pi, k) => {
      const at = B.parts[pi].atoms, O = B.defs[at[0]].p, M = B.towards[k]
      // «лишняя» вода (у аниона) смотрит атомом H на анион — её не проверяем
      if (!B.bonds.some((b) => b.kind === 'link' && (b.a === at[0] || b.b === at[0]))) return true
      return at.slice(1).every((h) => dot(sub(B.defs[h].p, O), sub(M, O)) < 0)
    })
    console.assert(okO, `hydrate ${o.cation}: вода повёрнута кислородом к катиону`)
  }

  /** как Struct.pose, плюс embed: вода прилетает издалека, крутясь, и встаёт кислородом к катиону */
  override pose(o: HydratePose = {}): void {
    const e = o.embed ?? 1
    if (e < 1) {
      // временно сдвинуть атомы воды в модели, выставить позу и вернуть модель на место
      const saved = this.waters.map((pi) => this.parts[pi].atoms.map((ai) => this.defs[ai].p))
      this.waters.forEach((pi, k) => {
        const kk = ease(clamp((e - k * 0.04) / 0.8)), c0 = this.home[k], c1: V3 = [lerp(this.from[k][0], c0[0], kk), lerp(this.from[k][1], c0[1], kk), lerp(this.from[k][2], c0[2], kk)]
        const R = rotAxis(this.spin[k].ax, (1 - kk) * Math.PI * 1.4)
        for (const ai of this.parts[pi].atoms) this.defs[ai].p = add(c1, R(sub(this.defs[ai].p, c0)))
      })
      super.pose(o)
      this.waters.forEach((pi, k) => this.parts[pi].atoms.forEach((ai, n) => { this.defs[ai].p = saved[k][n] }))
      // связи катион — вода появляются, когда вода на месте
      this.bonds.forEach((b) => { if (b.kind !== 'bond') b.s.a *= clamp((e - 0.7) / 0.3) })
      return
    }
    super.pose(o)
  }
}

export function hydrate(S: Stage, o: HydrateOpts): Hydrate { return new Hydrate(S, o) }
