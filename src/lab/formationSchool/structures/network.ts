// Каркасы и цепи: network — каркас кварца (тетраэдры SiO₄ соединены вершинами; координаты — генератор quartz из
// crystalData.ts), chain — цепь тетраэдров с общими вершинами (CrO₃, (HPO₃)ₙ, H₂SiO₃, цепи силикатов SiO₃²⁻ с
// катионами рядом), layer — слой V₂O₅ (схема: квадратные пирамиды VO₅). Рост — по счёту звеньев: pose({count: 1 → 3 → 7}).
import { getCrystal } from '../../../chemistry/data/crystalData'
import { chargeOf } from '../engine/equation'
import { elColor, elStyle } from '../engine/palette'
import type { Atom, Stage } from '../engine/index'
import { SPIN, sway } from './fit'
import type { StructView } from './fit'
import { ionR, mixHex } from './ionicLattice'
import { parseElems, qText } from './ions'
import { Struct } from './struct'
import type { SAtomDef, SBondDef, SPartIn } from './struct'
import { add, angleAt, centroid, cross, dist, dot, frac2, hexa, len, mul, norm, rotAxis, rotFromTo, sub } from './vec'
import type { V3 } from './vec'

type Unit = { center: number; atoms: number[] }
/** звенья → частицы Struct: атомы звена — центр и ещё не взятые соседние O (общий O — у звена, что раньше) */
function unitsToStruct(S: Stage, kind: string, defs: SAtomDef[], bonds: SBondDef[], units: Unit[], unitNb: number[][], f: string, center: number,
  extra: { adopt?: Map<number, Atom>; view?: StructView; zoom?: number } = {}): Struct {
  const parts: SPartIn[] = units.map((u, i) => ({ i, f, role: 'unit', charge: 0, c: defs[u.center].p, atoms: u.atoms, nb: unitNb[i], key: (i * 0.37) % 1 }))
  return new Struct(S, kind, defs, parts, bonds, { center, partner: -1, adopt: extra.adopt, view: extra.view ?? SPIN, zoom: extra.zoom })
}
/** порядок звеньев по графу от центра: затравка → соседи → … */
function bfsOrder(n: number, nb: number[][], start: number): number[] {
  const seen = new Set([start]), out = [start]
  for (let k = 0; k < out.length; k++) for (const y of nb[out[k]]) if (!seen.has(y)) { seen.add(y); out.push(y) }
  for (let i = 0; i < n; i++) if (!seen.has(i)) out.push(i)
  return out
}

// ---------------------------------------------------------------- каркас кварца
export type NetworkOpts = {
  /** генератор crystalData (пока — quartz) */
  gen?: string
  /** сколько тетраэдров (по умолчанию 9) */
  units?: number
  /** Si–O в сцене (по умолчанию 1,05) */
  d?: number
  zoom?: number
  view?: StructView
  /** элемент в центре тетраэдров (по умолчанию Si; Al — каркас алюмината): геометрия та же, меняется подпись */
  el?: string
  /** false — объёмный фрагмент (кольцо лицом в кадр); по умолчанию — проекция вдоль оси c: кольца Si–O–Si читаются */
  proj?: boolean
}
export type Network = Struct & {
  /** число Si и O во фрагменте и угол Si–O–Si (проверка) */
  counts: { Si: number; O: number }
  bridgeAngle: number
  /** проекция вдоль c: номера атомов «узла» — Si и его четыре O (подсветка «1 Si : 2 O»), иначе [] */
  nodeAtoms: number[]
}
export function network(S: Stage, o: NetworkOpts = {}): Network {
  const cr = getCrystal(o.gen ?? 'quartz')!
  const cell = hexa(cr.cellPm.a / 100, cr.cellPm.c! / 100)
  const si: V3[] = [], ox: V3[] = []
  const o0 = frac2(cell, cr.basis![0].frac)
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) for (const b of cr.basis!) {
    const p = sub(frac2(cell, [b.frac[0] + i, b.frac[1] + j, b.frac[2] + k]), o0)
    if (len(p) > 11) continue
    ;(b.el === 'Si' ? si : ox).push(p)
  }
  const dSiO = 1.7
  // связи Si–O и соседство тетраэдров через мостиковый O
  const oOf = si.map((s) => ox.map((q, k) => (dist(s, q) < dSiO ? k : -1)).filter((k) => k >= 0))
  const siOfO = new Map<number, number[]>()
  oOf.forEach((ks, i) => ks.forEach((k) => siOfO.set(k, [...(siOfO.get(k) ?? []), i])))
  const nbSi = si.map((_, i) => [...new Set(oOf[i].flatMap((k) => (siOfO.get(k) ?? []).filter((x) => x !== i)))])
  const start = si.findIndex((p) => len(p) < 1e-6)
  if (o.proj !== false) return projected(S, o, { si, ox, oOf, siOfO, o0 })
  // каркас читается кольцом: первыми — шесть тетраэдров кольца Si–O–Si через затравку (самое плоское из колец), затем
  // соседи по графу; кольцо лицом в кадр (polish sio2: «клубок из 7 тетраэдров, каркас не читается»)
  const full = (i: number): boolean => oOf[i].length === 4
  let ring: number[] = [], flat = Infinity
  const walk = (path: number[]): void => {
    const last = path[path.length - 1]
    if (path.length === 6) {
      if (!nbSi[last].includes(start)) return
      const c = centroid(path.map((i) => si[i]))
      let nrm: number[] = [0, 0, 0]
      for (let q = 0; q < 6; q++) nrm = add(nrm, cross(sub(si[path[q]], c), sub(si[path[(q + 1) % 6]], c)))
      const n = norm(nrm), dev = path.reduce((m, i) => Math.max(m, Math.abs(dot(sub(si[i], c), n))), 0)
      if (dev < flat - 1e-9) { flat = dev; ring = [...path] }
      return
    }
    for (const y of nbSi[last]) if (!path.includes(y) && full(y)) walk([...path, y])
  }
  if (full(start)) walk([start])
  const rest = bfsOrder(si.length, nbSi, start).filter((i) => full(i) && !ring.includes(i))
  const order = [...ring, ...rest].slice(0, o.units ?? 9)
  let face = (p: readonly number[]): V3 => [p[0], p[1], p[2]]
  if (ring.length === 6) {
    const c = centroid(ring.map((i) => si[i]))
    let nrm: number[] = [0, 0, 0]
    for (let q = 0; q < 6; q++) nrm = add(nrm, cross(sub(si[ring[q]], c), sub(si[ring[(q + 1) % 6]], c)))
    face = rotFromTo(nrm, [0, 0, 1])
  }
  // масштаб: Si–O (160,5 пм) → d
  const k = (o.d ?? 1.05) / (cr.cationAnionPm / 100)
  const defs: SAtomDef[] = [], bonds: SBondDef[] = [], units: Unit[] = []
  const oIdx = new Map<number, number>()
  const cen = centroid(order.map((i) => si[i]))
  // концевые O (у фрагмента — только с одним Si) мельче и приглушены: глаз идёт по мостикам Si–O–Si
  const inFrag = (q: number): number => (siOfO.get(q) ?? []).filter((x) => order.includes(x)).length
  const oMuted = mixHex(elColor('O', 'light'), 0xc3cad6, 0.55)
  for (const i of order) {
    const u: Unit = { center: defs.length, atoms: [defs.length] }
    defs.push({ el: o.el ?? 'Si', p: mul(face(sub(si[i], cen)), k), r: elStyle(o.el ?? 'Si').r * 0.62, part: units.length, label: true })
    for (const q of oOf[i]) {
      const end = inFrag(q) < 2
      if (!oIdx.has(q)) { oIdx.set(q, defs.length); u.atoms.push(defs.length); defs.push({ el: 'O', p: mul(face(sub(ox[q], cen)), k), r: elStyle('O').r * (end ? 0.46 : 0.62), part: units.length, label: !end, ...(end ? { color: oMuted } : {}) }) }
      bonds.push({ a: u.center, b: oIdx.get(q)!, order: 1, kind: 'bond' })
    }
    units.push(u)
  }
  const unitNb = order.map((i) => nbSi[i].map((j) => order.indexOf(j)).filter((x) => x >= 0))
  // кольцо лицом в кадр — покачивание, а не вращение (при вращении кольцо встаёт ребром)
  const st = unitsToStruct(S, 'network:' + (o.gen ?? 'quartz'), defs, bonds, units, unitNb, (o.el ?? 'Si') + 'O₄', 0, { view: o.view ?? (ring.length === 6 ? sway(0.2, 0.32, 0.35) : undefined), zoom: o.zoom }) as Network
  st.labelsDefault = 0
  // проверки: у каждого Si 4 атома O; мостиковый O — у двух Si; угол Si–O–Si = 143,7° (Levien 1980)
  const bridge = [...siOfO.entries()].find(([, s]) => s.length === 2 && order.includes(s[0]) && order.includes(s[1]))
  st.bridgeAngle = bridge ? angleAt(ox[bridge[0]], si[bridge[1][0]], si[bridge[1][1]]) : 0
  st.counts = { Si: units.length, O: oIdx.size }
  st.nodeAtoms = []
  console.assert(order.every((i) => oOf[i].length === 4) && Math.abs(st.bridgeAngle - 143.7) < 0.6, `network: тетраэдры SiO₄ и угол Si–O–Si ${st.bridgeAngle.toFixed(1)}°`)
  return st
}

// ---------------------------------------------------------------- каркас в проекции вдоль c
/**
 * Каркас кварца в проекции вдоль оси c (рисунок «кварц сверху»): атомы одного столбца совпадают, и каркас читается
 * плоской сеткой — шестичленные кольца Si–O–Si вокруг каналов и треугольники винтовых цепочек. Координаты xy —
 * настоящие (проекция по данным Levien 1980), глубина — 0: покачивание даёт объём, кольца не ломаются. Сначала
 * шесть тетраэдров кольца вокруг канала, затем вершины соседних треугольников. O, второй Si которого не во
 * фрагменте, — концевой: мельче и приглушён («связь продолжается»). У каждого Si — четыре O, каждый O — общий для двух
 * Si: на один Si — два O (узел для подсветки — st.nodeAtoms).
 */
function projected(S: Stage, o: NetworkOpts, g: { si: V3[]; ox: V3[]; oOf: number[][]; siOfO: Map<number, number[]>; o0: V3 }): Network {
  const { si, ox, oOf, siOfO } = g
  const key = (p: readonly number[]): string => `${Math.round(p[0] * 20)},${Math.round(p[1] * 20)}`
  // ось канала — через узел решётки (0, 0); начало координат здесь — Si базиса[0]
  const ch = mul(g.o0, -1)
  const siP = new Map<string, V3>(), oP = new Map<string, V3>()
  const siO = new Map<string, Set<string>>(), oSi = new Map<string, Set<string>>()
  si.forEach((p, i) => {
    const a = key(p)
    if (!siP.has(a)) siP.set(a, [p[0] - ch[0], p[1] - ch[1], 0])
    for (const q of oOf[i]) {
      const b = key(ox[q])
      if (!oP.has(b)) oP.set(b, [ox[q][0] - ch[0], ox[q][1] - ch[1], 0])
      ;(siO.get(a) ?? siO.set(a, new Set()).get(a)!).add(b)
      ;(oSi.get(b) ?? oSi.set(b, new Set()).get(b)!).add(a)
    }
  })
  // фрагмент: кольцо (6 ближайших к каналу Si) по кругу, затем вершины треугольников — тоже по кругу от первого Si
  const ang = (p: readonly number[], a0: number): number => (((Math.atan2(p[1], p[0]) - a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  const byD = [...siP.keys()].filter((k) => (siO.get(k)?.size ?? 0) === 4).sort((x, y) => len(siP.get(x)!) - len(siP.get(y)!))
  const a0 = Math.atan2(siP.get(byD[0])![1], siP.get(byD[0])![0]) - 0.05
  const hexK = byD.slice(0, 6).sort((x, y) => ang(siP.get(x)!, a0) - ang(siP.get(y)!, a0))
  const outK = byD.slice(6, 12).sort((x, y) => ang(siP.get(x)!, a0) - ang(siP.get(y)!, a0))
  const order = [...hexK, ...outK].slice(0, o.units ?? 12)
  const inFrag = new Set(order)
  // кольцо — Si соседей через общий O: проверка, что шесть Si кольца идут по кругу связанными
  const linked = (x: string, y: string): boolean => [...(siO.get(x) ?? [])].some((b) => oSi.get(b)?.has(y))
  console.assert(hexK.every((x, i) => linked(x, hexK[(i + 1) % 6])), 'network(proj): кольцо из шести тетраэдров')
  // масштаб: Si–O (160,5 пм) → d; в проекции связи короче (112 и 147 пм), поэтому d крупнее, чем у объёмного
  const cr = getCrystal(o.gen ?? 'quartz')!
  const k = (o.d ?? 1.45) / (cr.cationAnionPm / 100)
  // кольцо — вершиной вверх (первый Si — сверху)
  const rot = rotAxis([0, 0, 1], Math.PI / 2 - Math.atan2(siP.get(hexK[0])![1], siP.get(hexK[0])![0]))
  const P = (p: V3): V3 => mul(rot(p), k)
  const el = o.el ?? 'Si', oMuted = mixHex(elColor('O', 'light'), 0xc3cad6, 0.55)
  const defs: SAtomDef[] = [], bonds: SBondDef[] = [], units: Unit[] = []
  const oIdx = new Map<string, number>()
  for (const sk of order) {
    const u: Unit = { center: defs.length, atoms: [defs.length] }
    defs.push({ el, p: P(siP.get(sk)!), r: elStyle(el).r * 0.6, part: units.length, label: true })
    for (const ok of siO.get(sk)!) {
      const end = [...(oSi.get(ok) ?? [])].filter((x) => inFrag.has(x)).length < 2
      if (!oIdx.has(ok)) {
        oIdx.set(ok, defs.length); u.atoms.push(defs.length)
        defs.push({ el: 'O', p: P(oP.get(ok)!), r: elStyle('O').r * (end ? 0.46 : 0.62), part: units.length, label: !end, ...(end ? { color: oMuted } : {}) })
      }
      bonds.push({ a: u.center, b: oIdx.get(ok)!, order: 1, kind: 'bond' })
    }
    units.push(u)
  }
  const unitNb = order.map((x) => order.map((y, j) => (y !== x && linked(x, y) ? j : -1)).filter((j) => j >= 0))
  // рост — по кругу кольца (затравка — всё кольцо, порядок — по номеру), потом вершины треугольников
  const parts: SPartIn[] = units.map((u, i) => ({ i, f: el + 'O₄', role: 'unit', charge: 0, c: defs[u.center].p, atoms: u.atoms, nb: unitNb[i], key: i / units.length }))
  const st = new Struct(S, 'network:' + (o.gen ?? 'quartz'), defs, parts, bonds,
    { center: 0, partner: -1, seed: units.map((_, i) => i).filter((i) => i < 6), view: o.view ?? sway(0, 0.2, 0.22), zoom: o.zoom }) as Network
  st.labelsDefault = 0
  // угол Si–O–Si — по объёмной структуре (в проекции углы искажены)
  const bridge = [...siOfO.entries()].find(([, s]) => s.length === 2)
  st.bridgeAngle = bridge ? angleAt(ox[bridge[0]], si[bridge[1][0]], si[bridge[1][1]]) : 0
  st.counts = { Si: units.length, O: oIdx.size }
  // узел «1 Si : 2 O» — первый Si кольца: все его четыре O — мостики внутри фрагмента
  const nodeO = [...siO.get(hexK[0])!].map((b) => oIdx.get(b)!)
  st.nodeAtoms = [units[0].center, ...nodeO]
  console.assert(order.every((x) => siO.get(x)!.size === 4) && [...oIdx.keys()].every((b) => (oSi.get(b)?.size ?? 0) === 2) && Math.abs(st.bridgeAngle - 143.7) < 0.6,
    `network(proj): у Si по 4 O, у O по 2 Si, угол Si–O–Si ${st.bridgeAngle.toFixed(1)}°`)
  return st
}

// ---------------------------------------------------------------- цепь тетраэдров
export type ChainOpts = {
  /** звено: «SiO₄», «CrO₄», «PO₄» */
  unit?: string
  /** число звеньев (по умолчанию 4) */
  links?: number
  /** концевые O: «O–H» (H₂SiO₃, HPO₃ — по одному OH на звено у HPO₃), «O⁻» (силикаты), «O=» (CrO₃) */
  side?: 'O–H' | 'O⁻' | 'O='
  /** катионы рядом с цепью (Na⁺ у Na₂SiO₃): формула и число на звено */
  cation?: { f: string; n: number }
  /** M–O в сцене (по умолчанию 1,15) */
  d?: number
  zoom?: number
  view?: StructView
}
/** угол M–O–M мостика (градусы): Si 140, P 130, Cr 125 */
const BRIDGE: Record<string, number> = { Si: 140, P: 130, Cr: 125, Mn: 125, V: 130 }
export function chain(S: Stage, o: ChainOpts = {}): Struct {
  const M = parseElems(o.unit ?? 'SiO₄')[0].el, n = o.links ?? 4, L = o.d ?? 1.15
  const phi = ((BRIDGE[M] ?? 135) * Math.PI) / 180, tet = (109.47 * Math.PI) / 180
  // плоская зигзаг-цепь O–M–O–M…: на M поворот на 180° − 109,5°, на мостике O — на 180° − φ; стороны поворотов
  // чередуются (+α, −β, −α, +β), поэтому цепь в целом прямая
  const al = Math.PI - tet, be = Math.PI - phi
  const step = (p: V3, ang: number): V3 => [p[0] + Math.cos(ang) * L, p[1] + Math.sin(ang) * L, 0]
  const Mp: V3[] = [], Ob: V3[] = [[0, 0, 0]]
  let dir = 0, pos = step([0, 0, 0], 0)
  for (let k = 0; k < n; k++) {
    Mp.push(pos)
    dir += (k % 2 ? -1 : 1) * al
    const ob = step(pos, dir)
    Ob.push(ob)
    if (k < n - 1) { dir += (k % 2 ? 1 : -1) * be; pos = step(ob, dir) }
  }
  // направление цепи — по оси x, центр — в середине
  const ax: V3 = n > 1 ? norm(sub(Mp[n - 1], Mp[0])) : [1, 0, 0], rot = (p: V3): V3 => [p[0] * ax[0] + p[1] * ax[1], -p[0] * ax[1] + p[1] * ax[0], p[2]]
  const cen = centroid(Mp)
  const MP = Mp.map((p) => rot(sub(p, cen))), OB = Ob.map((p) => rot(sub(p, cen)))
  const defs: SAtomDef[] = [], bonds: SBondDef[] = [], units: Unit[] = []
  const side = o.side ?? (M === 'Cr' ? 'O=' : M === 'Si' ? 'O⁻' : 'O–H')
  const rr = (el: string): number => elStyle(el).r * 0.7
  const obIdx: number[] = []
  for (let i = 0; i < n; i++) {
    const u: Unit = { center: defs.length, atoms: [defs.length] }
    defs.push({ el: M, p: MP[i], r: rr(M), part: i, label: true })
    // мостики слева (только у первого звена) и справа
    for (const bi of i === 0 ? [0, 1] : [i + 1]) {
      obIdx[bi] = defs.length; u.atoms.push(defs.length); defs.push({ el: 'O', p: OB[bi], r: rr('O'), part: i, label: true })
    }
    bonds.push({ a: u.center, b: obIdx[i], order: 1, kind: 'bond' }, { a: u.center, b: obIdx[i + 1], order: 1, kind: 'bond' })
    // два концевых O: в плоскости, перпендикулярной плоскости мостиков, по биссектрисе наружу
    const u1 = norm(sub(OB[i], MP[i])), u2 = norm(sub(OB[i + 1], MP[i])), b = norm(add(u1, u2)), nn = norm(cross(u1, u2))
    const half = tet / 2
    for (const sg of [1, -1]) {
      const dir3 = norm(add(mul(b, -Math.cos(half)), mul(nn, sg * Math.sin(half))))
      const op = add(MP[i], mul(dir3, L * (side === 'O=' ? 0.9 : 1)))
      const oi = defs.length
      u.atoms.push(oi)
      const dbl = side === 'O=' || (M === 'P' && sg === 1)
      defs.push({ el: 'O', p: op, r: rr('O'), part: i, label: true, q: side === 'O⁻' ? '−' : undefined })
      bonds.push({ a: u.center, b: oi, order: dbl ? 2 : 1, kind: 'bond' })
      // O–H: у H₂SiO₃ — оба концевых O, у HPO₃ — один (второй — P=O)
      if (side === 'O–H' && !dbl) {
        const hi = defs.length
        const hp = add(op, mul(norm(add(dir3, mul(b, -0.35))), L * 0.62))
        u.atoms.push(hi); defs.push({ el: 'H', p: hp, r: elStyle('H').r * 0.7, part: i, label: true })
        bonds.push({ a: oi, b: hi, order: 1, kind: 'bond' })
      }
    }
    units.push(u)
  }
  // катионы рядом с цепью: по n на звено, у концевых O⁻ (сверху и снизу цепи)
  if (o.cation) {
    const z = chargeOf(o.cation.f), el = parseElems(o.cation.f)[0].el
    for (let i = 0; i < n; i++) for (let c = 0; c < o.cation.n; c++) {
      const sg = c % 2 ? -1 : 1
      // два катиона на звено (Na₂SiO₃): один под цепью, другой над ней — иначе в проекции они ложатся друг на друга
      const two = o.cation.n > 1
      const p: V3 = two ? [MP[i][0] + (c > 1 ? 0.9 : 0), MP[i][1] + sg * -L * 2.1, sg * L * 0.9] : [MP[i][0] + (c > 1 ? 0.9 : 0), MP[i][1] - L * 2.1, sg * L * 1.6]
      units[i].atoms.push(defs.length)
      defs.push({ el, p, r: ionR(el, z), part: i, label: true, q: qText(z) })
    }
  }
  const unitNb = units.map((_, i) => [i - 1, i + 1].filter((x) => x >= 0 && x < n))
  const mid = Math.floor((n - 1) / 2)
  // цепь лежит вдоль x «лицом» к кадру: покачивание, а не вращение
  const st = unitsToStruct(S, 'chain:' + M, defs, bonds, units, unitNb, (o.unit ?? 'SiO₄'), mid, { view: o.view ?? sway(0, 0.32, 0.32), zoom: o.zoom })
  // проверки: у каждого M — 4 атома O (тетраэдр), углы O–M–O мостиков 109,5°, M–O–M = φ
  const ok = units.every((u, i) => bonds.filter((b) => b.kind === 'bond' && (b.a === u.center || b.b === u.center)).length === 4 && Math.abs(angleAt(MP[i], OB[i], OB[i + 1]) - 109.47) < 0.5)
  const okB = n < 2 || Math.abs(angleAt(OB[1], MP[0], MP[1]) - (phi * 180) / Math.PI) < 0.5
  console.assert(ok && okB, `chain ${M}: тетраэдры и углы мостиков`)
  // состав цепи: M : O (без концевых мостиков фрагмента) = 1 : 3 — у CrO₃, HPO₃, H₂SiO₃, SiO₃²⁻
  const nO = defs.filter((x) => x.el === 'O').length - 1
  console.assert(nO === 3 * n, `chain ${M}: на звено 3 атома O (нужно ${3 * n}, есть ${nO})`)
  return st
}

// ---------------------------------------------------------------- слой V₂O₅ (схема)
/**
 * Слой V₂O₅ (схема, Kimyo: «слоистое строение»): квадратные пирамиды VO₅ на плоской сетке основания. Пирамиды
 * идут «лесенкой» (общие рёбра, вершины поочерёдно вверх и вниз), лесенки соединены общими углами. У каждого V:
 * 1 концевой O (V=O), 1 O-мостик между лесенками (на 2 атома V) и 3 O, общих для трёх атомов V → V : O = 1 : 2,5.
 */
export function layer(S: Stage, o: { stairs?: number; per?: number; q?: number; zoom?: number; view?: StructView } = {}): Struct {
  const q = o.q ?? 1.75, nS = o.stairs ?? 3, per = o.per ?? 4
  const sq: Array<{ i: number; j: number; up: boolean; s: number }> = []
  for (let s = 0; s < nS; s++) for (let m = 0; m < per / 2; m++) {
    const sh: [number, number] = [2 * (s - (nS - 1) / 2), -(s - (nS - 1) / 2)]
    sq.push({ i: m - 1 + sh[0], j: m + sh[1], up: false, s }, { i: m + sh[0], j: m + sh[1], up: true, s })
  }
  // узлы основания (общие у соседних квадратов)
  const key = (x: number, y: number): string => `${x},${y}`
  const verts = new Map<string, { x: number; y: number; n: number }>()
  for (const c of sq) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const k = key(c.i + dx, c.j + dy), v = verts.get(k)
    if (v) v.n++
    else verts.set(k, { x: c.i + dx, y: c.j + dy, n: 1 })
  }
  // лесенки вдоль диагонали → поворот на 45°, центр — в середине
  const cx = sq.reduce((s, c) => s + c.i + 0.5, 0) / sq.length, cy = sq.reduce((s, c) => s + c.j + 0.5, 0) / sq.length
  const R45 = rotAxis([0, 0, 1], -Math.PI / 4)
  const P = (x: number, y: number, z: number): V3 => { const r = R45([(x - cx) * q, (y - cy) * q, 0]); return [r[0], r[2] + z, r[1]] }
  const defs: SAtomDef[] = [], bonds: SBondDef[] = [], units: Unit[] = []
  const vIdx = new Map<string, number>()
  const order = sq.map((_, i) => i).sort((a, b) => Math.hypot(sq[a].i + 0.5 - cx, sq[a].j + 0.5 - cy) - Math.hypot(sq[b].i + 0.5 - cx, sq[b].j + 0.5 - cy))
  // V над основанием; V=O короче связей с основанием (158 пм против 178–202 пм)
  const rV = elStyle('V').r * 0.6, rO = elStyle('O').r * 0.62, hV = 0.29 * q, hO = hV + 0.635 * q
  for (const si of order) {
    const c = sq[si], ui = units.length, z = c.up ? 1 : -1
    const u: Unit = { center: defs.length, atoms: [defs.length] }
    defs.push({ el: 'V', p: P(c.i + 0.5, c.j + 0.5, z * hV), r: rV, part: ui, label: true })
    const ap = defs.length
    u.atoms.push(ap); defs.push({ el: 'O', p: P(c.i + 0.5, c.j + 0.5, z * hO), r: rO, part: ui, label: true })
    bonds.push({ a: u.center, b: ap, order: 2, kind: 'bond' })
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const k = key(c.i + dx, c.j + dy)
      if (!vIdx.has(k)) { vIdx.set(k, defs.length); u.atoms.push(defs.length); defs.push({ el: 'O', p: P(c.i + dx, c.j + dy, 0), r: rO, part: ui, label: true }) }
      bonds.push({ a: u.center, b: vIdx.get(k)!, order: 1, kind: 'bond' })
    }
    units.push(u)
  }
  const unitNb = order.map((si) => order.map((sj, n) => ({ sj, n })).filter(({ sj }) => sj !== si && Math.abs(sq[sj].i - sq[si].i) <= 1 && Math.abs(sq[sj].j - sq[si].j) <= 1).map(({ n }) => n))
  // слой лежит горизонтально: смотреть сверху-сбоку (наклон 0,8), медленно вращать
  const st = unitsToStruct(S, 'layer:V₂O₅', defs, bonds, units, unitNb, 'VO₅', 0, { view: o.view ?? { ...SPIN, yaw: -0.5, pitch: 0.8 }, zoom: o.zoom })
  st.labelsDefault = 0
  // проверки: у каждого V 5 атомов O; внутри лесенки общие O — у трёх V, угол между лесенками — у двух
  const shared = [...verts.values()].map((v) => v.n)
  console.assert(units.every((u) => bonds.filter((b) => b.a === u.center).length === 5) && shared.every((n) => n <= 3) && shared.some((n) => n === 3),
    'layer V₂O₅: пирамиды VO₅ и общие атомы O')
  return st
}

/** число атомов элемента в частицах Struct (для подсчётов «на один Si — два O») */
export function countEl(st: Struct, el: string, parts?: number[]): number {
  const ps = parts ?? st.parts.map((p) => p.i)
  return ps.reduce((s, i) => s + st.parts[i].atoms.filter((a) => st.defs[a].el === el).length, 0)
}
