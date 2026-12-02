// hydrate — кристаллогидрат (схема): катион и молекулы воды вокруг него, повёрнутые кислородом к катиону
// (квадрат у Cu²⁺, октаэдр у Fe²⁺/Mg²⁺, два октаэдра с общим ребром у Na₂SO₄·10H₂O), анионы снаружи, «лишняя» вода
// держится водородной связью у аниона (пунктир). pose({embed}) — вода прилетает и поворачивается кислородом к катиону.
import { chargeOf } from '../engine/equation'
import { elStyle } from '../engine/palette'
import { clamp, ease, lerp } from '../engine/math'
import type { Stage } from '../engine/index'
import { ionR } from './ionicLattice'
import { ionTpl, parseElems, qText } from './ions'
import { Struct } from './struct'
import type { SAtomDef, SBondDef, SPart, StructPose } from './struct'
import { add, cross, dist, dot, len, mul, norm, rotAxis, rotFromTo, sub } from './vec'
import type { V3 } from './vec'

export type HydrateShape = 'square' | 'octahedron' | 'tetrahedron' | 'fac' | 'line' | 'pair'
export type HydrateOpts = {
  /** катион, вокруг которого вода: «Cu²⁺» */
  cation: string
  /** остальные ионы формульной единицы (без этого катиона): [{f: 'SO₄²⁻', n: 1}], у карналлита — K⁺ и 3Cl⁻ */
  ions: Array<{ f: string; n: number }>
  /** вода: всего n; near — у катиона (остальные — «лишние» у аниона, водородной связью); форма многогранника */
  water: { n: number; near?: number; shape?: HydrateShape }
  /** M–O(воды) в сцене (по умолчанию 1,9) */
  d?: number
}
export type HydratePose = StructPose & {
  /** 0…1 — молекулы воды подлетают и поворачиваются кислородом к катиону; 1 — на местах */
  embed?: number
}

const OCT: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
const TET: V3[] = [norm([1, 1, 1]), norm([-1, -1, 1]), norm([-1, 1, -1]), norm([1, -1, -1])]

export class Hydrate extends Struct {
  /** номера частиц-молекул воды и их место/старт */
  readonly waters: number[]
  private readonly home: V3[]
  private readonly from: V3[]
  private readonly spin: Array<{ ax: V3; c: V3 }>
  constructor(S: Stage, o: HydrateOpts) {
    const d = o.d ?? 1.9, zc = chargeOf(o.cation), elC = parseElems(o.cation)[0].el
    const nW = o.water.n, shape: HydrateShape = o.water.shape ?? (o.water.near === 4 ? 'square' : nW >= 10 ? 'pair' : 'octahedron')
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
      const near = Math.min(o.water.near ?? list.length, list.length)
      wDirs = list.slice(0, near).map((v) => ({ p: mul(v, d), m: [0] }))
    }
    const nNear = wDirs.length, nExtra = Math.max(0, nW - nNear)
    // остальные ионы: снаружи, между молекулами воды и так, чтобы на экране не заслоняли катион
    const others = o.ions.flatMap((s) => Array.from({ length: s.n }, () => s.f))
    const diag: V3[] = [[-1, -1, 0.4], [1, -1, 0.4], [-1, 1, -0.4], [1, 1, -0.4], [0, 0, 1], [0, 0, -1]]
    const free: V3[] = shape === 'square' ? [[0, -1, 0], [0, 1, 0], ...diag] : diag
    const defs: SAtomDef[] = [], bonds: SBondDef[] = [], parts: Omit<SPart, 'shell' | 'order' | 'seed'>[] = []
    const addPart = (f: string, role: SPart['role'], c: V3, atoms: number[]): number => {
      parts.push({ i: parts.length, f, role, charge: chargeOf(f), c, atoms, nb: [], key: (parts.length * 0.61) % 1 }); return parts.length - 1
    }
    const rc = ionR(elC, zc)
    const catParts = cats.map((c) => { defs.push({ el: elC, p: c, r: rc, part: parts.length, label: true, q: qText(zc) }); return addPart(o.cation, 'cation', c, [defs.length - 1]) })
    // вода: O к катиону, атомы H — наружу (угол H–O–H 104,5°, O–H в сцене 0,62)
    const waterAt = (O: V3, toward: V3, ref: V3): V3[] => {
      const u = norm(sub(O, toward)), w0 = cross(u, ref), w = len(w0) > 1e-6 ? norm(w0) : norm(cross(u, [0, 0, 1])), h = (104.5 / 2) * (Math.PI / 180)
      return [add(O, mul(add(mul(u, Math.cos(h)), mul(w, Math.sin(h))), 0.62)), add(O, mul(add(mul(u, Math.cos(h)), mul(w, -Math.sin(h))), 0.62))]
    }
    const waters: number[] = [], home: V3[] = [], from: V3[] = [], spin: Array<{ ax: V3; c: V3 }> = [], towards: V3[] = []
    const putWater = (O: V3, toward: V3, ref: V3, start: V3): number => {
      towards.push(toward)
      const [H1, H2] = waterAt(O, toward, ref), base = defs.length
      defs.push({ el: 'O', p: O, r: elStyle('O').r * 0.72, part: parts.length }, { el: 'H', p: H1, r: elStyle('H').r * 0.72, part: parts.length }, { el: 'H', p: H2, r: elStyle('H').r * 0.72, part: parts.length })
      bonds.push({ a: base, b: base + 1, order: 1, kind: 'bond' }, { a: base, b: base + 2, order: 1, kind: 'bond' })
      const pi = addPart('H₂O', 'water', O, [base, base + 1, base + 2])
      waters.push(pi); home.push(O); from.push(start); spin.push({ ax: norm(cross(sub(O, toward), [0.3, 1, 0.2])), c: O })
      return pi
    }
    wDirs.forEach((w, k) => {
      const M = cats[w.m[0]]
      const pi = putWater(w.p, w.m.length > 1 ? mul(add(cats[0], cats[1]), 0.5) : M, k % 2 ? [0, 0, 1] : [0, 1, 0], mul(w.p, 3.2))
      for (const ci of w.m) { bonds.push({ a: parts[catParts[ci]].atoms[0], b: parts[pi].atoms[0], order: 1, kind: 'link' }); parts[pi].nb.push(catParts[ci]); parts[catParts[ci]].nb.push(pi) }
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
      const atoms: number[] = []
      let ligAtom = -1
      if (T.shape === 'mono') {
        atoms.push(defs.length); defs.push({ el: T.atoms[0].el, p: C, r: ionR(T.atoms[0].el, z), part: parts.length, label: true, q: qText(z) })
      } else {
        // многоатомный ион: один из атомов O смотрит на катион
        const lig = T.atoms.findIndex((a, i) => i !== T.anchor && a.el === 'O')
        const anc = T.anchor >= 0 ? T.atoms[T.anchor].p : [0, 0, 0] as V3
        const R = rotFromTo(sub(T.atoms[lig >= 0 ? lig : 0].p, anc), mul(dir, -1))
        T.atoms.forEach((a, n) => {
          if (n === lig) ligAtom = defs.length
          atoms.push(defs.length); defs.push({ el: a.el, p: add(C, mul(R(sub(a.p, anc)), L)), r: elStyle(a.el).r * 0.52, part: parts.length })
        })
        T.bonds.forEach(([i, j, ord]) => bonds.push({ a: atoms[i], b: atoms[j], order: ord, kind: 'bond' }))
      }
      const pi = addPart(f, z > 0 ? 'cation' : 'anion', C, atoms)
      if (z < 0) anionParts.push(pi)
      if (axial && ligAtom >= 0) bonds.push({ a: parts[catParts[0]].atoms[0], b: ligAtom, order: 1, kind: 'link' })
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
        parts[pi].nb.push(ap); parts[ap].nb.push(pi)
      }
    }
    // соседство катион — анионы (для подсветки и роста)
    for (const ci of catParts) for (const ap of anionParts) { parts[ci].nb.push(ap); parts[ap].nb.push(ci) }
    super(S, 'hydrate:' + o.cation, defs, parts, bonds, { center: catParts[0], seed: catParts })
    this.waters = waters; this.home = home; this.from = from; this.spin = spin
    this.labelsDefault = 0
    // проверки: воды ровно n; формульная единица нейтральна; каждая молекула воды повёрнута кислородом к катиону
    const q = zc * cats.length + others.reduce((s, f) => s + chargeOf(f), 0)
    console.assert(waters.length === nW && q === 0, `hydrate ${o.cation}: воды ${waters.length} из ${nW}, заряд ${q}`)
    // (у общей воды двух октаэдров — к середине между катионами)
    const okO = wDirs.every((_, k) => {
      const at = parts[waters[k]].atoms, O = defs[at[0]].p, M = towards[k]
      return at.slice(1).every((h) => dot(sub(defs[h].p, O), sub(M, O)) < 0)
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
