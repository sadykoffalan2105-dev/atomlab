// Итоговые молекулярные структуры: molecule3d — молекула по 3D-модели карточки (compoundById, кратности
// schoolBondOrders), подписи атомов и дуга угла; gas — молекулы вокруг главной без наложений; liquid — плотная «живая»
// группа (водородные связи пунктиром); molecularCrystal — молекулы в узлах (I₂, S₈, P₄, P₄O₁₀ …).
import { covalentRadiusPm } from '../../../chemistry/data/atomicData'
import type { ElementSymbol } from '../../../chemistry/data/atomicData'
import { bondAngleDeg } from '../../../chemistry/data/bondData'
import type { AngleKey } from '../../../chemistry/data/bondData'
import { schoolBondOrders } from '../../../components/lab/hero/schoolHeroModel'
import { compoundById } from '../../../data/compounds'
import { D, clamp, elStyle, lerp, pose as place, rng } from '../engine/index'
import type { AngleArc, Atom, Stage, Stick } from '../engine/index'
import { FIT, SPIN, fitScale, frameBox, rFloor, sway } from './fit'
import type { Ball, StructView } from './fit'
import { Struct } from './struct'
import type { SAtomDef, SBondDef, SPartIn, StructPose } from './struct'
import { add, angleAt, centroid, cross, dist, dot, len, mul, norm, rotFromTo, sub } from './vec'
import type { V3 } from './vec'

export type MolModel = {
  id: string
  f: string
  /** координаты — единицы сцены (связь = D(длина, Å)), центр масс атомов в начале */
  atoms: Array<{ el: string; p: V3 }>
  /** [i, j, кратность]; кратность 0 — пунктир водородной связи (ассоциаты HF) */
  bonds: Array<[number, number, number]>
  /** главный угол формы (если есть справочный): центр c, лиганды p и q, градусы и подпись по-школьному */
  angle?: { c: number; p: number; q: number; deg: number; text: string }
  /** радиус охвата с шариками */
  R: number
}

/** справочный угол формы: ключ bondData и подпись по-школьному (CONTRACT §2: H₂O 104,5°, NH₃ 107°, SO₂ 119° …) */
const SHAPE: Record<string, { key: AngleKey; text: string }> = {
  'H₂O': { key: 'water', text: '104,5' }, 'NH₃': { key: 'ammonia', text: '107' }, 'H₂S': { key: 'hydrogenSulfide', text: '92' },
  'PH₃': { key: 'phosphine', text: '93,5' }, 'SO₂': { key: 'sulfurDioxide', text: '119' }, 'O₃': { key: 'ozone', text: '117' },
  'NO₂': { key: 'nitrogenDioxide', text: '134' }, 'ClO₂': { key: 'chlorineDioxide', text: '117' }, 'CH₄': { key: 'methane', text: '109,5' },
  'SiH₄': { key: 'tetrahedral', text: '109,5' }, 'SiF₄': { key: 'tetrahedral', text: '109,5' }, 'CO₂': { key: 'carbonDioxide', text: '180' },
  'CS₂': { key: 'linear', text: '180' }, 'SO₃': { key: 'sulfurTrioxide', text: '120' }, 'N₂O': { key: 'nitrousOxide', text: '180' },
}

const cov = (el: string): number => { try { return covalentRadiusPm(el as ElementSymbol) / 100 } catch { return 0.75 } }
/** длина связи по ковалентным радиусам (Å), кратная связь короче */
const bondA = (a: string, b: string, order: number): number => (cov(a) + cov(b)) * (order >= 3 ? 0.78 : order === 2 ? 0.87 : 1)

/** модель молекулы карточки в единицах сцены: направления связей — из карточки, длины — D(Å), углы — справочные */
export function molModel(id: string, o: { orders?: number[] } = {}): MolModel {
  const c = compoundById[id]
  if (!c) throw new Error(`formationSchool: нет карточки «${id}» (compoundById)`)
  const els = c.atoms.map((a) => a.symbol)
  let P: V3[] = c.atoms.map((a) => [a.pos[0], a.pos[1], a.pos[2]])
  const pairs = c.bonds.map(([i, j]) => [i, j] as [number, number])
  const ord = o.orders ?? schoolBondOrders(els, pairs)
  console.assert(ord.length === pairs.length, `molModel ${id}: кратностей ${ord.length}, связей ${pairs.length}`)
  const want = pairs.map(([i, j], k) => D(bondA(els[i], els[j], ord[k] ?? 1)))
  // справочный угол формы AXₙ: перестроить лиганды вокруг центра (карточка бывает приблизительной: H₂O 107°, NH₃ 109,5°)
  const sh = SHAPE[c.formulaUnicode]
  let angle: MolModel['angle']
  if (sh) {
    const deg = bondAngleDeg(sh.key), th = (deg * Math.PI) / 180
    const deg0 = els.map((_, i) => pairs.filter((p) => p[0] === i || p[1] === i).length)
    const ci = deg0.indexOf(Math.max(...deg0)), lig = pairs.filter((p) => p[0] === ci || p[1] === ci).map((p) => (p[0] === ci ? p[1] : p[0]))
    if (lig.length >= 2 && lig.length === els.length - 1) {
      const C = P[ci], u = lig.map((l) => norm(sub(P[l], C)))
      if (lig.length === 2) {
        // изогнутая / линейная AX₂: биссектриса и плоскость — из карточки
        const bis = len(add(u[0], u[1])) > 1e-6 ? norm(add(u[0], u[1])) : norm(cross(u[0], [0, 0, 1]))
        let w = sub(u[0], mul(bis, dot(u[0], bis)))
        if (len(w) < 1e-6) w = cross(bis, [0, 0, 1])
        const wn = norm(w), h = th / 2
        P[lig[0]] = add(C, add(mul(bis, Math.cos(h)), mul(wn, Math.sin(h))))
        P[lig[1]] = add(C, add(mul(bis, Math.cos(h)), mul(wn, -Math.sin(h))))
      } else if (lig.length === 3 && deg < 119.9) {
        // пирамида AX₃: ось — из карточки, угол X–A–X = справочному
        const ax = norm(mul(add(add(u[0], u[1]), u[2]), 1)), ca = Math.sqrt((2 * Math.cos(th) + 1) / 3), sa = Math.sqrt(1 - ca * ca)
        lig.forEach((l, n) => {
          let r = sub(u[n], mul(ax, dot(u[n], ax)))
          if (len(r) < 1e-6) r = cross(ax, [1, 0, 0])
          P[l] = add(C, add(mul(ax, ca), mul(norm(r), sa)))
        })
      }
      angle = { c: ci, p: lig[0], q: lig[1], deg, text: sh.text }
    }
  }
  // длины связей: у дерева — каждая своя D(Å) от корня по направлениям карточки; у колец и клеток — общий масштаб
  const n = els.length, adj = els.map(() => [] as Array<[number, number]>)
  pairs.forEach(([i, j], k) => { adj[i].push([j, k]); adj[j].push([i, k]) })
  const seen = new Set<number>([0]), stack = [0]
  while (stack.length) { const x = stack.pop()!; for (const [y] of adj[x]) if (!seen.has(y)) { seen.add(y); stack.push(y) } }
  const tree = pairs.length === n - 1 && seen.size === n
  if (tree && n > 1) {
    const root = adj.map((a, i) => ({ i, d: a.length + (els[i] === 'H' ? -9 : 0) })).sort((x, y) => y.d - x.d)[0].i
    const Q: V3[] = P.map(() => [0, 0, 0]), done = new Set([root]), queue = [root]
    while (queue.length) {
      const x = queue.shift()!
      for (const [y, k] of adj[x]) if (!done.has(y)) { done.add(y); Q[y] = add(Q[x], mul(norm(sub(P[y], P[x])), want[k])); queue.push(y) }
    }
    P = Q
  } else if (pairs.length) {
    const L0 = pairs.reduce((s, [i, j]) => s + dist(P[i], P[j]), 0) / pairs.length, L1 = want.reduce((x, y) => x + y, 0) / want.length
    P = P.map((p) => mul(p, L1 / (L0 || 1)))
  }
  const cm = centroid(P)
  P = canon(P.map((p) => sub(p, cm)), angle)
  if (angle) console.assert(Math.abs(angleAt(P[angle.c], P[angle.p], P[angle.q]) - angle.deg) < 0.05, `molModel ${id}: угол ${angle.deg}°`)
  const R = Math.max(0.4, ...P.map((p, i) => len(p) + elStyle(els[i]).r))
  return { id, f: c.formulaUnicode, atoms: els.map((el, i) => ({ el, p: P[i] })), bonds: pairs.map(([i, j], k) => [i, j, ord[k] ?? 1]), angle, R }
}

/** главные оси облака точек (Якоби 3 × 3): по убыванию разброса, правая тройка */
function principal(P: V3[]): [V3, V3, V3] {
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
  for (const p of P) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[i][j] += p[i] * p[j]
  const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  for (let sweep = 0; sweep < 12; sweep++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
    if (Math.abs(A[p][q]) < 1e-12) continue
    const th = 0.5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]), c = Math.cos(th), s = Math.sin(th)
    for (let k = 0; k < 3; k++) { const a = A[k][p], b = A[k][q]; A[k][p] = c * a - s * b; A[k][q] = s * a + c * b }
    for (let k = 0; k < 3; k++) { const a = A[p][k], b = A[q][k]; A[p][k] = c * a - s * b; A[q][k] = s * a + c * b }
    for (let k = 0; k < 3; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = c * a - s * b; V[k][q] = s * a + c * b }
  }
  const ev = [0, 1, 2].map((i) => ({ l: A[i][i], v: [V[0][i], V[1][i], V[2][i]] as V3 })).sort((x, y) => y.l - x.l)
  const e1 = ev[0].v, e2 = ev[1].v
  return [e1, e2, cross(e1, e2)]
}
/**
 * Каноническая поза модели (дальше сцена крутит её yaw/pitch): AX₂ — уголком вниз в плоскости экрана (O сверху, H снизу,
 * как в учебнике), пирамида AX₃ — вершиной вверх (неподелённая пара сверху), плоская AX₃ — в плоскости экрана,
 * прочие — по главным осям (длинная — по x, кольцо S₈ — в плоскости экрана).
 */
function canon(P: V3[], angle?: MolModel['angle']): V3[] {
  let ex: V3, ey: V3, ez: V3
  if (angle && P.length >= 3) {
    const C = P[angle.c], lig = P.map((_, i) => i).filter((i) => i !== angle.c), u = lig.map((i) => norm(sub(P[i], C)))
    const sum = u.reduce((s, v) => add(s, v), [0, 0, 0] as V3)
    if (lig.length === 2 && len(sum) > 1e-3) {
      ey = mul(norm(sum), -1); ez = norm(cross(u[0], u[1])); ex = cross(ey, ez)
    } else if (lig.length === 2) {
      ex = u[0]; ey = norm(cross(ex, Math.abs(ex[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0])); ez = cross(ex, ey)
    } else if (lig.length === 3 && len(sum) > 1e-3) {
      ey = mul(norm(sum), -1)
      ez = norm(sub(u[0], mul(ey, dot(u[0], ey)))); ex = cross(ey, ez)
    } else {
      ;[ex, ey, ez] = principal(P)
    }
  } else [ex, ey, ez] = principal(P)
  return P.map((p) => [dot(p, ex), dot(p, ey), dot(p, ez)] as V3)
}

const asModel = (m: string | MolModel): MolModel => (typeof m === 'string' ? molModel(m) : m)
const fmtDeg = (S: Stage, t: string): string => (S.locale === 'en' ? t.replace(',', '.') : t) + '°'

/**
 * Ассоциат (HF)ₙ — зигзаг F–H···F–H···F (director §3.2: «цепочки из 3–4 молекул с пунктиром водородных связей»):
 * F···F 250 пм, угол F···F···F ≈ 120°, атом H — на линии F···F у «своего» F; водородная связь (158 пм) длиннее
 * ковалентной F–H (92 пм) — и в модели тоже (пунктир, кратность 0).
 */
export function hfZigzag(n = 3, id = 'hf'): MolModel {
  const fh = D(0.92), hb = fh * (1.58 / 0.92) * 0.8, ff = fh + hb, th = (120 * Math.PI) / 180
  const F: V3[] = []
  for (let i = 0; i < n; i++) {
    // зигзаг в плоскости xy: каждый следующий F — на ff, поворот ±(180° − 120°)/2 от оси x
    const prev = F[i - 1] ?? [0, 0, 0], ang = (i % 2 ? -1 : 1) * (Math.PI - th) / 2
    F.push(i ? add(prev, [ff * Math.cos(ang), ff * Math.sin(ang), 0]) : [0, 0, 0])
  }
  const atoms: MolModel['atoms'] = [], bonds: MolModel['bonds'] = []
  F.forEach((f, i) => {
    atoms.push({ el: 'F', p: f })
    // H — к следующему F (у последнего — наружу, по направлению предыдущей связи)
    const dir = i < n - 1 ? norm(sub(F[i + 1], f)) : norm(sub(f, F[i - 1] ?? [-1, 0, 0]))
    atoms.push({ el: 'H', p: add(f, mul(dir, fh)) })
    bonds.push([2 * i, 2 * i + 1, 1])
    if (i < n - 1) bonds.push([2 * i + 1, 2 * i + 2, 0])
  })
  const cm = centroid(atoms.map((a) => a.p))
  const at2 = atoms.map((a) => ({ el: a.el, p: sub(a.p, cm) }))
  return { id: `${id}×${n}`, f: `(HF)${n}`, atoms: at2, bonds, R: Math.max(...at2.map((a) => len(a.p) + elStyle(a.el).r)) }
}
/** связь модели → палочка движка (кратность 0 — пунктир) */
const stickOf = (S: Stage, a: Atom, b: Atom, ord: number): Stick => (ord > 0 ? S.stick(a, b, ord) : S.dashed(a, b, 4))

// ---------------------------------------------------------------- одна молекула
export type MoleculePose = StructPose & {
  /** 0…1 — дуга главного угла с подписью «104,5°» */
  angle?: number
}
export class Molecule extends Struct {
  readonly model: MolModel
  readonly arc: AngleArc | null
  constructor(S: Stage, model: MolModel, o: { r?: number; adopt?: Atom[]; angle?: boolean }) {
    const defs: SAtomDef[] = model.atoms.map((a) => ({ el: a.el, p: a.p, r: elStyle(a.el).r * (o.r ?? 1), part: 0, label: true }))
    const bonds: SBondDef[] = model.bonds.map(([a, b, order]) => ({ a, b, order: order || 1, kind: order ? 'bond' : 'dash' }))
    const adopt = new Map<number, Atom>()
    o.adopt?.forEach((at, i) => { if (at) adopt.set(i, at) })
    // одна молекула: масштаб задаёт сцена (zoom), fit = 1; вид — лёгкое покачивание
    super(S, 'molecule:' + model.id, defs, [{ i: 0, f: model.f, role: 'mol', charge: 0, c: [0, 0, 0], atoms: defs.map((_, i) => i), nb: [], key: 0 }], bonds,
      { adopt, fit: 1, view: sway(0, 0.18, 0.5) })
    this.model = model
    this.labelsDefault = 1
    const A = model.angle
    this.arc = A && o.angle !== false && A.deg < 179 ? S.angleArc(this.atoms[A.c], this.atoms[A.p], this.atoms[A.q]) : null
  }
  override pose(o: MoleculePose = {}): void {
    super.pose(o)
    if (this.arc && this.model.angle) { this.arc.a = clamp(o.angle ?? 0) * (o.a ?? 1); this.arc.text = fmtDeg(this.S, this.model.angle.text) }
  }
}
/** молекула по 3D-модели карточки: orders — свои кратности (если schoolBondOrders карточки даёт одинарные: CO, NO …) */
export function molecule3d(S: Stage, id: string | MolModel, o: { orders?: number[]; r?: number; adopt?: Atom[]; angle?: boolean } = {}): Molecule {
  return new Molecule(S, typeof id === 'string' ? molModel(id, { orders: o.orders }) : id, o)
}

// ---------------------------------------------------------------- газ
type Flier = { model: MolModel; atoms: Atom[]; sticks: Stick[]; x: number; y: number; ax: number; ay: number; fx: number; fy: number; ph: number; yaw0: number; w: number; pitch: number; roll0: number; wr: number }
export type GasOpts = {
  /** сколько молекул вокруг главной (по умолчанию 6) */
  n?: number
  /** смесь: свои модели и числа (N₂O₄ + NO₂) */
  mix?: Array<{ model: string | MolModel; n: number }>
  /** ассоциаты HF: вокруг главной молекулы летят зигзаги (HF)₃ и (HF)₄ с пунктиром водородных связей */
  associates?: 'zigzag'
  /** где могут стоять центры молекул (единицы сцены): по умолчанию — как места газа в эскизах при zoom 0,72 */
  box?: { x0: number; x1: number; y0: number; y1: number }
  /** место главной молекулы (её не загораживают): центр и полуоси её модели на экране */
  keep?: { x: number; y: number; rx: number; ry: number }
  seed?: number
  /** глубина (за главной молекулой) */
  z?: number
  /** zoom сцены с газом (по умолчанию FIT.gasZoom = 0,72, как в эталонах): от него — наименьший радиус шара */
  zoom?: number
}
/** газ: молекулы медленно плывут и вращаются вокруг своих мест; места выбраны так, что молекулы не налезают */
export class Gas {
  readonly fliers: Flier[] = []
  constructor(S: Stage, spec: string | MolModel, o: GasOpts = {}) {
    const rnd = rng(o.seed ?? 7)
    const list = o.mix?.length ? o.mix.map((m) => ({ model: asModel(m.model), n: m.n }))
      : o.associates === 'zigzag' ? [{ model: hfZigzag(3), n: 2 }, { model: asModel(spec), n: Math.max(0, (o.n ?? 6) - 4) }]
        : [{ model: asModel(spec), n: o.n ?? 6 }]
    const B = o.box ?? { x0: -8.2, x1: 8.2, y0: -2.4, y1: 2.6 }
    // главная молекула — первой модели (у смеси — самая крупная); на экране она лежит в канонической позе
    const R0 = Math.max(...list.map((l) => l.model.R)), K = o.keep ?? { x: 0, y: 0.2, rx: R0, ry: Math.max(0.7, R0 * 0.5) }
    // молекулы вращаются: на экране каждая — круг радиуса R; круги соседей не пересекаются (+ запас 0,2)
    const items = list.flatMap((l) => Array.from({ length: l.n }, () => l.model)).sort((a, b) => b.R - a.R)
    // кандидаты — частая решётка точек; укладка «изнутри наружу»: ближайший к главной молекуле свободный кандидат —
    // газ кольцом вокруг главной, без наложений (крупные молекулы ставятся первыми)
    const grid: Array<[number, number]> = []
    for (let x = B.x0; x <= B.x1 + 1e-6; x += 0.2) for (let y = B.y0; y <= B.y1 + 1e-6; y += 0.2) grid.push([x + (rnd() - 0.5) * 0.06, y + (rnd() - 0.5) * 0.06])
    // крупные молекулы (SiF₄, ассоциаты HF) все не влезают — молекулы фона чуть мельче (шары не мельче FIT.rMin)
    const gz = o.zoom ?? FIT.gasZoom
    this.zoom = gz
    this.S = S
    // угол справа вверху — уравнение и ярлыки HUD (до трёх чипов): молекула с ходом вокруг места туда не заходит
    // (кадр 1280×720: правее 890 px и выше 175 px; в единицах сцены при zoom газа)
    const hx = 250 / (64 * gz), hy = 141 / (64 * gz)
    const offHud = (p: readonly number[], r: number): boolean => Math.hypot(Math.max(0, hx - p[0]), Math.max(0, hy - p[1])) >= r + 0.5
    const sMin = Math.min(1, Math.max(...items.flatMap((m) => m.atoms.map((a) => rFloor(a.el, false, gz) / elStyle(a.el).r))))
    let placed: Array<{ p: [number, number]; m: MolModel }> = [], sc = 1
    for (const s of [1, 0.9, 0.8, 0.7, 0.62].filter((x) => x >= sMin - 1e-6)) {
      sc = s; placed = []
      for (const m of items) {
        let best: [number, number] | null = null, be = Infinity
        for (const p of grid) {
          const ex = (p[0] - K.x) / (K.rx + m.R * s), ey = (p[1] - K.y) / (K.ry + m.R * s), e = ex * ex + ey * ey
          if (e <= 1 || e >= be) continue
          if (!offHud(p, m.R * s)) continue
          if (placed.every((q) => Math.hypot(p[0] - q.p[0], p[1] - q.p[1]) >= (m.R + q.m.R) * s + 0.2)) { be = e; best = p }
        }
        if (best) placed.push({ p: best, m })
      }
      if (placed.length === items.length) break
    }
    this.sc = sc
    placed.forEach((pl, k) => {
      const atoms = pl.m.atoms.map((a) => S.atom(a.el))
      const sticks = pl.m.bonds.map(([a, b, ord]) => stickOf(S, atoms[a], atoms[b], ord))
      // ход вокруг места: не больше половины зазора до соседей
      const gap = Math.min(99, ...placed.filter((_, j) => j !== k).map((q) => Math.hypot(pl.p[0] - q.p[0], pl.p[1] - q.p[1]) - (pl.m.R + q.m.R) * sc))
      const room = Math.max(0.05, Math.min(0.45, gap / 2))
      this.fliers.push({
        model: pl.m, atoms, sticks, x: pl.p[0], y: pl.p[1], ax: room, ay: room * 0.6, fx: 0.18 + rnd() * 0.12, fy: 0.13 + rnd() * 0.1, ph: rnd() * 6.28,
        yaw0: rnd() * 6.28, w: (rnd() < 0.5 ? -1 : 1) * (0.35 + rnd() * 0.5), pitch: (rnd() - 0.5) * 1.1, roll0: rnd() * 6.28, wr: (rnd() - 0.5) * 0.5,
      })
    })
    this.z = o.z ?? -1.5
    console.assert(this.fliers.length === items.length, `gas: поместилось ${this.fliers.length} из ${items.length} молекул`)
  }
  private readonly z: number
  private readonly S: Stage
  /** масштаб молекул фона (1 — как главная; меньше, если иначе все не влезают) */
  readonly sc: number
  /** zoom сцены, под который рассчитан газ */
  readonly zoom: number
  /** t — секунды с появления газа; a — прозрачность; labels — подписи атомов (обычно 0) */
  pose(o: { t: number; a?: number; labels?: number; dx?: number; dy?: number }): void {
    // пока камера ещё не отъехала (переход к «Итогу»), газ не виден: крупные молекулы у краёв налезали на HUD
    const zr = this.zoom / Math.max(1e-6, this.S.view.zoom)
    const t = o.t, A = (o.a ?? 1) * clamp((zr - 0.65) / 0.2, 0, 1), s = this.sc
    for (const M of this.fliers) {
      const c = [M.x + M.ax * Math.sin(M.fx * t + M.ph) + (o.dx ?? 0), M.y + M.ay * Math.sin(M.fy * t + M.ph * 1.7) + (o.dy ?? 0), this.z]
      M.model.atoms.forEach((a, i) => {
        const q = place(mul(a.p, s), c, M.yaw0 + M.w * t, M.pitch, M.roll0 + M.wr * t)
        M.atoms[i].at(q[0], q[1], q[2]).set({ a: A, labA: o.labels ?? 0, r: Math.max(elStyle(a.el).r * s, rFloor(a.el, false, this.zoom)) })
      })
      for (const s of M.sticks) s.a = 1
    }
  }
}
export function gas(S: Stage, spec: string | MolModel, o: GasOpts = {}): Gas { return new Gas(S, spec, o) }

// ---------------------------------------------------------------- жидкость
export type LiquidOpts = {
  /** число молекул (по умолчанию 12) */
  n?: number
  /** водородные связи пунктиром (H₂O, H₂O₂, HF …) */
  hbonds?: boolean
  seed?: number
  /** плотность: доля от касания (по умолчанию 1 — молекулы почти касаются) */
  gap?: number
  /** zoom сцены на этом шаге, если не 0,8 */
  zoom?: number
}
type Drop = { atoms: number[]; c: V3; rot: (p: readonly number[]) => V3; ph: number; f: number }
/** жидкость: плотная группа молекул; каждая чуть дрожит и покачивается, места не меняются (кадр — функция времени) */
export class Liquid extends Struct {
  readonly drops: Drop[]
  readonly model: MolModel
  private readonly base: V3[]
  constructor(S: Stage, spec: string | MolModel, o: LiquidOpts = {}) {
    const model = asModel(spec)
    // места: подсолнух (золотой угол) в эллипсе + немного по глубине; расстояние между соседями — почти касание
    // (у воды и других с водородными связями — O···O = D(2,8 Å), как в жидкости)
    const step = (o.hbonds ? D(2.8) : 2 * model.R * 0.92) * (o.gap ?? 1)
    const sitesFor = (n: number): V3[] => {
      const rz = rng(o.seed ?? 11), out: V3[] = []
      for (let i = 0; i < n; i++) {
        const r = (step / 1.9) * Math.sqrt(i + 0.5), th = i * 2.39996
        out.push([r * Math.cos(th) * 1.18, r * Math.sin(th) * 0.85, (rz() - 0.5) * step * 0.6])
      }
      return out
    }
    // крупные молекулы: меньше молекул (не меньше 5), чтобы шары остались не мельче FIT.rMin; запас 6 % — на дрожание
    const view = sway(0, 0.15, 0.2), box = frameBox(o.zoom)
    const sMin = Math.min(1, Math.max(...model.atoms.map((a) => rFloor(a.el, false, o.zoom) / elStyle(a.el).r)))
    const fitOf = (ss: V3[]): number => Math.min(1, fitScale(ss.map((p) => ({ p, r: model.R })), view, box) * 0.94)
    let n = o.n ?? 12, sites = sitesFor(n)
    while (o.n === undefined && n > 5 && fitOf(sites) < sMin) sites = sitesFor(--n)
    const rnd = rng((o.seed ?? 11) + 101)
    // поворот каждой молекулы: у доноров H — к ближайшим соседям (под водородную связь), иначе — случайный
    const hIdx = model.atoms.map((a, i) => (a.el === 'H' ? i : -1)).filter((i) => i >= 0)
    const acc = model.atoms.map((a, i) => (a.el === 'O' || a.el === 'N' || a.el === 'F' ? i : -1)).filter((i) => i >= 0)
    const rots: Array<(p: readonly number[]) => V3> = sites.map((s, i) => {
      const near = sites.map((q, j) => ({ j, d: dist(s, q) })).filter((x) => x.j !== i).sort((x, y) => x.d - y.d)
      if (o.hbonds && hIdx.length && acc.length) {
        const h0 = model.atoms[hIdx[0]].p, t0 = norm(sub(sites[near[0].j], s))
        const r1 = rotFromTo(h0, t0)
        if (hIdx.length > 1) {
          // второй H — как можно ближе к направлению на второго соседа (поворот вокруг первой связи)
          const h1 = r1(model.atoms[hIdx[1]].p), t1 = norm(sub(sites[near[1].j], s))
          const ax = t0, pr = (v: V3): V3 => norm(sub(v, mul(ax, dot(v, ax))))
          const a1 = pr(h1), b1 = pr(t1), ang = Math.atan2(dot(cross(a1, b1), ax), dot(a1, b1))
          const r2 = (p: readonly number[]): V3 => { const q = r1(p), c0 = Math.cos(ang), s0 = Math.sin(ang), k = dot(ax, q), cr = cross(ax, q); return add(add(mul(q, c0), mul(cr, s0)), mul(ax, k * (1 - c0))) }
          return r2
        }
        return r1
      }
      const yaw = rnd() * 6.28, pitch = (rnd() - 0.5) * 2, roll = rnd() * 6.28
      return (p: readonly number[]): V3 => place(p, [0, 0, 0], yaw, pitch, roll)
    })
    const defs: SAtomDef[] = [], parts: SPartIn[] = [], bonds: SBondDef[] = []
    sites.forEach((s, i) => {
      const atoms: number[] = []
      model.atoms.forEach((a) => { atoms.push(defs.length); defs.push({ el: a.el, p: add(s, rots[i](a.p)), r: elStyle(a.el).r, part: i }) })
      model.bonds.forEach(([a, b, ord]) => bonds.push({ a: atoms[a], b: atoms[b], order: ord, kind: 'bond' }))
      parts.push({ i, f: model.f, role: 'mol', charge: 0, c: s, atoms, nb: [], key: rnd() })
    })
    // соседи и водородные связи H···O (по готовым положениям)
    parts.forEach((p, i) => { p.nb = parts.filter((q, j) => j !== i && dist(p.c, q.c) < step * 1.25).map((q) => q.i) })
    if (o.hbonds) {
      for (const p of parts) for (const hi of hIdx) {
        const H = defs[p.atoms[hi]]
        let best = -1, bd = Infinity
        for (const q of parts) if (q !== p) for (const ai of acc) { const d = dist(H.p, defs[q.atoms[ai]].p); if (d < bd) { bd = d; best = q.atoms[ai] } }
        if (best >= 0 && bd < model.R * 1.6) bonds.push({ a: p.atoms[hi], b: best, order: 1, kind: 'dash' })
      }
    }
    super(S, 'liquid:' + model.id, defs, parts, bonds, { center: 0, view, fit: fitOf(sites), zoom: o.zoom })
    this.model = model
    this.base = defs.map((d) => d.p)
    this.drops = parts.map((p) => ({ atoms: p.atoms, c: p.c, rot: rots[p.i], ph: rnd() * 6.28, f: 0.7 + rnd() * 0.6 }))
    this.labelsDefault = 0
  }
  /** t — секунды (дрожание); остальное — как у Struct.pose */
  poseAt(t: number, o: StructPose = {}): void {
    // дрожание: сдвиг ≤ 0,08 и покачивание ≤ 0,12 рад вокруг своего места
    for (const D0 of this.drops) {
      const dx = 0.08 * Math.sin(D0.f * t * 1.3 + D0.ph), dy = 0.06 * Math.sin(D0.f * t * 1.1 + D0.ph * 2.1), ang = 0.12 * Math.sin(D0.f * t + D0.ph * 0.7)
      const ca = Math.cos(ang), sa = Math.sin(ang)
      for (const ai of D0.atoms) {
        const b = this.base[ai], r = sub(b, D0.c)
        this.defs[ai].p = [D0.c[0] + r[0] * ca - r[1] * sa + dx, D0.c[1] + r[0] * sa + r[1] * ca + dy, D0.c[2] + r[2]]
      }
    }
    this.pose(o)
  }
}
export function liquid(S: Stage, spec: string | MolModel, o: LiquidOpts = {}): Liquid { return new Liquid(S, spec, o) }

// ---------------------------------------------------------------- молекулярный кристалл
export type Packing = 'herringbone' | 'stackedRings' | 'spheres' | 'cages' | 'rows'
/** размеры укладки (молекул по x, y, z): у крупных молекул (ряды H₃PO₄, клетки P₄O₁₀) — до 4 молекул крупно сеткой
 *  2 × 2 в плоскости кадра (ревью Fable: ряд позади налезал на передний в проекции); покачивание, а не вращение */
const PACK_DIMS: Record<Packing, V3> = { herringbone: [3, 3, 2], stackedRings: [2, 3, 1], spheres: [3, 2, 2], cages: [2, 2, 1], rows: [2, 2, 1] }
const FLAT: ReadonlySet<Packing> = new Set(['cages', 'rows'])
/** молекулы в узлах решётки: укладка по виду (I₂ «ёлочка», S₈ стопки колец, P₄ шары, P₄O₁₀ клетки, ряды).
 *  Вписано по FIT: если при масштабе, где шары не мельче пола, все молекулы не влезают — дальние убираются (не меньше 3). */
export function molecularCrystal(S: Stage, spec: string | MolModel, o: {
  packing?: Packing; dims?: V3; gap?: number; zoom?: number; view?: StructView
  /** все молекулы в одном повороте [yaw, pitch, roll] (ракурс, где видны все атомы, — bestView), а не по укладке */
  rot?: readonly [number, number, number]
  /** у клеток подписывать только атомы этого элемента (P у P₄O₁₀) */
  labelEl?: string
} = {}): Struct {
  const model = asModel(spec), pk = o.packing ?? 'rows', R = model.R
  const dims = o.dims ?? PACK_DIMS[pk]
  // шаг: молекулы почти касаются; стопка колец S₈ — по толщине кольца
  const g = 2 * R + (o.gap ?? 0.3) * R
  const thick = 2 * Math.max(...model.atoms.map((a) => Math.abs(a.p[2]) + elStyle(a.el).r))
  let cells: Array<{ ijk: V3; c: V3; pts: Ball[]; rot: [number, number, number] }> = []
  for (let i = 0; i < dims[0]; i++) for (let j = 0; j < dims[1]; j++) for (let k = 0; k < dims[2]; k++) {
    const ijk: V3 = [i - (dims[0] - 1) / 2, j - (dims[1] - 1) / 2, k - (dims[2] - 1) / 2]
    // укладки: «ёлочка» и шары — соседние ряды сдвинуты на четверть шага; ряды/клетки — задний ряд на полшага
    const sx = pk === 'spheres' || pk === 'herringbone' ? ((j + k) % 2 ? 0.25 : -0.25) : FLAT.has(pk) && k === 0 && dims[2] > 1 ? 0.5 : 0
    const dy = pk === 'stackedRings' ? thick + 0.6 * R : g
    const par = (Math.round(ijk[0] + ijk[1] + ijk[2]) % 2 + 2) % 2
    let yaw: number, pitch = 0, roll = 0
    if (pk === 'herringbone') { roll = par ? 0.62 : -0.62; yaw = 0.35 }
    else if (pk === 'stackedRings') { pitch = Math.PI / 2; yaw = par ? 0.39 : 0 }
    else if (pk === 'spheres') { yaw = par * 0.7 + i * 0.3; pitch = j * 0.4 }
    else if (pk === 'cages') { yaw = par * Math.PI / 4 }
    else { yaw = par ? Math.PI : 0; roll = par ? 0.3 : -0.3 }
    if (o.rot) [yaw, pitch, roll] = o.rot
    cells.push({ ijk, c: [(ijk[0] + sx) * g, ijk[1] * dy, ijk[2] * g], pts: [], rot: [yaw, pitch, roll] })
  }
  const place2 = (): void => {
    const cm = centroid(cells.map((x) => x.c))
    for (const x of cells) { x.c = sub(x.c, cm); x.pts = model.atoms.map((a) => ({ p: place(a.p, x.c, ...x.rot), r: elStyle(a.el).r })) }
  }
  place2()
  // масштаб: всё в кадре; шары не мельче пола FIT (H 0,26, прочие 0,32) — иначе убрать дальние молекулы
  const view = o.view ?? (FLAT.has(pk) ? sway(0, 0.3, 0.3) : SPIN), box = frameBox(o.zoom)
  const sMin = Math.min(1, Math.max(...model.atoms.map((a) => rFloor(a.el, false, o.zoom) / elStyle(a.el).r)))
  // ряд молекул в одном ракурсе (rot) — крупнее натуральной величины, пока влезает в кадр (клетки P₄O₁₀ читаются)
  const sMax = o.rot ? 1.4 : 1
  let s = Math.min(sMax, fitScale(cells.flatMap((x) => x.pts), view, box))
  while (s < sMin && cells.length > 3) {
    cells.sort((x, y) => len(x.c) - len(y.c))
    cells = cells.slice(0, cells.length - 1)
    place2()
    s = Math.min(sMax, fitScale(cells.flatMap((x) => x.pts), view, box))
  }
  const defs: SAtomDef[] = [], bonds: SBondDef[] = [], parts: SPartIn[] = []
  cells.forEach((cell, pi) => {
    const [i, j, k] = cell.ijk
    const atoms: number[] = []
    model.atoms.forEach((a, n) => { atoms.push(defs.length); defs.push({ el: a.el, p: cell.pts[n].p as V3, r: elStyle(a.el).r, part: pi, label: pk !== 'cages' || a.el === o.labelEl }) })
    model.bonds.forEach(([a, b, ord]) => bonds.push({ a: atoms[a], b: atoms[b], order: ord || 1, kind: ord ? 'bond' : 'dash' }))
    parts.push({ i: pi, f: model.f, role: 'mol', charge: 0, c: cell.c, atoms, nb: [], key: ((i * 7 + j * 3 + k * 5 + 20) % 6) / 6 })
  })
  parts.forEach((p, i) => { p.nb = parts.filter((q, j) => j !== i && dist(p.c, q.c) < g * 1.3).map((q) => q.i) })
  const center = parts.map((p) => ({ i: p.i, d: len(p.c) })).sort((x, y) => x.d - y.d)[0].i
  // ни одна пара атомов разных молекул не ближе суммы радиусов (с учётом пола радиусов при этом масштабе)
  const rr = (x: SAtomDef): number => Math.max(x.r, rFloor(x.el, false, o.zoom) / s)
  let clash = 0
  for (let a = 0; a < defs.length; a++) for (let b = a + 1; b < defs.length; b++) if (defs[a].part !== defs[b].part && dist(defs[a].p, defs[b].p) < (rr(defs[a]) + rr(defs[b])) * 0.9) clash++
  console.assert(clash === 0, `molecularCrystal ${model.id}: атомы соседних молекул налезают (${clash})`)
  return new Struct(S, 'molecularCrystal:' + model.id, defs, parts, bonds, { center, fit: s, view, zoom: o.zoom })
}

/** плавное «дыхание» масштаба для итоговой модели (0,97…1,03) — по желанию сцены */
export const breathe = (t: number, f = 0.5): number => lerp(0.985, 1.015, 0.5 + 0.5 * Math.sin(t * f * Math.PI * 2))
