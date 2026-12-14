// Геометрия ионных решёток для «Итога»: фрагмент вокруг центрального иона, контакты катион–анион (верное КЧ),
// координаты — из src/chemistry/data/crystalData.ts, где там есть базис (NaCl, корунд, глёт, барит), остальные
// структурные типы — идеализированные ячейки по справочным параметрам (Wyckoff, Crystal Structures; ссылки в KINDS).
// «schema» — обобщённый кубический фрагмент с ТОЧНЫМ соотношением ионов (решётка типа каменной соли с
// упорядоченными вакансиями), тип не называется. Модуль без three — проверяется в Node.
import { getCrystal } from '../../../chemistry/data/crystalData'
import type { CrystalDatum } from '../../../chemistry/data/crystalData'
import { add, centroid, cubic, dist, frac2, hash3, hexa, len, mul, norm, ortho, sub, tetra } from './vec'
import type { Cell, V3 } from './vec'

export type Role = 'cation' | 'anion'
export type FragAtom = { el: string; p: V3 }
export type FragPart = {
  role: Role
  /** номер вида иона этой роли (schema с несколькими видами: Fe²⁺ и Fe³⁺, OH⁻ и CO₃²⁻); иначе 0 */
  sp: number
  /** узел, Å — относительно опорной точки фрагмента */
  c: V3
  /** настоящие атомы группы (кальцит, барит), Å относительно опорной точки; нет — частицу строит шаблон иона */
  atoms?: FragAtom[]
  /** ориентация шаблона многоатомной частицы (ось шаблона → dir) и поворот вокруг оси */
  dir?: V3
  spin?: number
  /** «случайность» узла 0…1 (разброс времени роста) */
  key: number
}
/** контакт катион a – анион b; ai / bi — номер атома группы (−1 — сам ион) */
export type FragContact = { a: number; b: number; ai: number; bi: number }
export type Fragment = {
  kind: string
  parts: FragPart[]
  contacts: FragContact[]
  /** частица для подсветки «ион и его соседи» и её сосед-затравка */
  center: number
  partner: number
  /** кратчайшее катион–анион, Å */
  dmin: number
  /** ожидаемые КЧ [катион, анион] (null — не называть) */
  cn: [number, number | null]
  /** КЧ по большому блоку решётки (для console.assert) */
  cnPeriodic: [number, number | null]
  /** точное соотношение катион:анион в формуле (schema) или null */
  ratio: [number, number] | null
  /** множитель радиусов ионов (плотные упаковки: ионы уменьшены, чтобы был виден порядок) */
  rScale?: number
  note?: string
  /** плоский/вытянутый фрагмент (цепи, димеры): смотреть «лицом» и покачивать, а не вращать */
  face?: boolean
  /** особый вид (поворот, покачивание) */
  view?: FragView
}

type BasisSite = { role: Role; f: V3; el?: string }
type KindDef = {
  cell: Cell
  basis: BasisSite[]
  /** многоатомные анионы с настоящими атомами: элемент центра и радиус сборки группы, Å */
  group?: { center: string; r: number }
  /** контакт: d ≤ tol·dmin (по умолчанию 1,08) или d ≤ cutoff, Å */
  tol?: number
  cutoff?: number
  cn: [number, number | null]
  /** дробные координаты центрального катиона */
  origin: V3
  /** узел частицы входит во фрагмент (p — Å от центрального катиона) */
  cut?: (p: V3, role: Role) => boolean
  /** фрагмент — частицы не дальше bfs шагов по контактам от центрального катиона */
  bfs?: number
  /** опорная точка (центр вращения), Å от центрального катиона; по умолчанию — центр масс узлов */
  pivot?: V3 | 'origin'
  skip?: (ijk: V3, b: number) => boolean
  /** ориентация многоатомной частицы по дробным координатам узла (мод 1) */
  dir?: (fr: V3, role: Role) => { dir: V3; spin?: number } | null
  range?: number
  rScale?: number
  note?: string
  /** ось c ячейки — вертикально в кадре (слои лежат горизонтально, «стопкой»): (x, y, z) → (x, z, −y) */
  cUp?: boolean
  /** вид на «Итоге» (поворот, покачивание), если особый: квадрат CuO₄ тенорита — «лицом» к кадру */
  view?: FragView
}
/** параметры вырезки: слоистые типы — сколько слоёв (по умолчанию один, как в эталоне Ca(OH)₂) */
export type KindOpts = { layers?: number }
/** вид фрагмента на «Итоге» (поверх вращения по умолчанию) */
export type FragView = { yaw?: number; pitch?: number; sway?: number | null; speed?: number }

const EPS = 0.02
const box = (hx: number, hy = hx, hz = hx, o: V3 = [0, 0, 0]) => (p: V3): boolean =>
  Math.abs(p[0] - o[0]) <= hx + EPS && Math.abs(p[1] - o[1]) <= hy + EPS && Math.abs(p[2] - o[2]) <= hz + EPS
const FCC: V3[] = [[0, 0, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.5, 0.5, 0]]
const shift = (list: V3[], s: readonly number[]): V3[] => list.map((f) => [f[0] + s[0], f[1] + s[1], f[2] + s[2]])
const TET8: V3[] = [0.25, 0.75].flatMap((x) => [0.25, 0.75].flatMap((y) => [0.25, 0.75].map((z): V3 => [x, y, z])))
const frac1 = (x: number): number => x - Math.floor(x + 1e-9)
/** пирит (Pa-3): гантель в узле аниона типа NaCl направлена по своей диагонали куба */
function pyriteDir(fr: V3): V3 {
  const k = [Math.round(frac1(fr[0]) * 2) % 2, Math.round(frac1(fr[1]) * 2) % 2, Math.round(frac1(fr[2]) * 2) % 2].join('')
  return ({ '111': [1, 1, 1], '100': [-1, 1, -1], '010': [-1, -1, 1], '001': [1, -1, -1] } as Record<string, V3>)[k] ?? [1, 1, 1]
}
const basisOf = (cr: CrystalDatum): BasisSite[] =>
  (cr.basis ?? []).map((b) => ({ role: (b.charge ?? 0) > 0 ? 'cation' : 'anion', f: [b.frac[0], b.frac[1], b.frac[2]], el: b.el }))
const cellOf = (cr: CrystalDatum): Cell => {
  const { a, b, c } = cr.cellPm, A = a / 100, B = (b ?? a) / 100, C = (c ?? a) / 100
  if (cr.setting === 'hexagonal' || cr.setting === 'rhombohedral-hex') return hexa(A, C)
  if (cr.setting === 'tetragonal') return tetra(A, C)
  if (cr.setting === 'orthorhombic') return ortho(A, B, C)
  return cubic(A)
}

/** структурные типы (параметры — Å); у каждого: ожидаемые КЧ, центр, вырезка фрагмента */
const KINDS: Record<string, (o: KindOpts) => KindDef> = {
  // NaCl (crystalData nacl): две ГЦК-подрешётки со сдвигом ½a; фрагмент 3 × 3 × 3 вокруг катиона (13 + 14), КЧ 6 : 6
  rocksalt: () => {
    const cr = getCrystal('nacl')!, a = cr.cellPm.a / 100
    return { cell: cubic(a), basis: basisOf(cr), cn: [6, 6], origin: [0, 0, 0], cut: box(a / 2), pivot: 'origin',
      dir: (fr, role) => (role === 'anion' ? { dir: pyriteDir(fr) } : { dir: pyriteDir([fr[0] + 0.5, fr[1], fr[2]]) }) }
  },
  // CsCl (Pm-3m, a = 412,3 пм): анион в вершинах куба, катион в центре; фрагмент — четыре куба 2 × 2 × 1
  // (18 анионов, 4 катиона: все катионы видны сверху), КЧ 8 : 8
  cscl: () => {
    const a = 4.123
    return { cell: cubic(a), basis: [{ role: 'anion', f: [0, 0, 0] }, { role: 'cation', f: [0.5, 0.5, 0.5] }], cn: [8, 8],
      origin: [0.5, 0.5, 0.5], cut: box(a, a / 2, a, [-a / 2, 0, -a / 2]), pivot: [-a / 2, 0, -a / 2], rScale: 0.8,
      // NH₄⁺ (NH₄Cl): все тетраэдры одинаково — атомы H смотрят на четыре из восьми анионов куба
      dir: () => ({ dir: [1, 1, 1] }) }
  },
  // флюорит CaF₂ (Fm-3m, a = 546,3 пм): катионы ГЦК, анионы во всех 8 тетраэдрических пустотах; КЧ 8 : 4
  fluorite: () => {
    const a = 5.463
    return { cell: cubic(a), basis: [...FCC.map((f): BasisSite => ({ role: 'cation', f })), ...TET8.map((f): BasisSite => ({ role: 'anion', f }))],
      cn: [8, 4], origin: [0, 0, 0], cut: box(a / 2), pivot: 'origin' }
  },
  // антифлюорит (Li₂O, Na₂O, K₂O, Na₂S, K₂S; Na₂O a = 555 пм): анионы ГЦК, катионы во всех тетраэдрических пустотах; КЧ 4 : 8
  antifluorite: () => {
    const a = 5.55
    return { cell: cubic(a), basis: [...FCC.map((f): BasisSite => ({ role: 'anion', f })), ...TET8.map((f): BasisSite => ({ role: 'cation', f }))],
      cn: [4, 8], origin: [0.25, 0.25, 0.25], cut: box(a / 2, a / 2, a / 2, [-a / 4, -a / 4, -a / 4]), pivot: [-a / 4, -a / 4, -a / 4] }
  },
  // сфалерит ZnS (F-43m, a = 540,9 пм): катионы ГЦК, анионы в половине тетраэдрических пустот; куб [−¼a, ¾a] — 4 катиона
  // внутри (у каждого 4 аниона), 14 анионов по вершинам и граням; КЧ 4 : 4
  sphalerite: () => {
    const a = 5.409
    return { cell: cubic(a), basis: [...FCC.map((f): BasisSite => ({ role: 'cation', f })), ...shift(FCC, [0.25, 0.25, 0.25]).map((f): BasisSite => ({ role: 'anion', f }))],
      cn: [4, 4], origin: [0, 0, 0], cut: box(a / 2, a / 2, a / 2, [a / 4, a / 4, a / 4]), pivot: [a / 4, a / 4, a / 4] }
  },
  // α-ZnCl₂ (схема): анионы ГЦК, катионы в четверти тетраэдрических пустот — у Zn²⁺ 4 соседа Cl⁻, у Cl⁻ 2 соседа Zn²⁺
  zncl2: () => {
    const a = 5.4
    return { cell: cubic(a), basis: [...FCC.map((f): BasisSite => ({ role: 'anion', f })), { role: 'cation', f: [0.25, 0.25, 0.25] }, { role: 'cation', f: [0.75, 0.75, 0.25] }],
      cn: [4, 2], origin: [0.25, 0.25, 0.25], bfs: 3, note: 'схема: каркас тетраэдров ZnCl₄ с общими вершинами' }
  },
  // вюрцит ZnO (P6₃mc, a = 325,0, c = 520,7 пм, u = 0,382): ГПУ-упаковка, КЧ 4 : 4; фрагмент — шестигранная призма
  // (ось c вертикально)
  wurtzite: () => {
    const a = 3.25, c = 5.207, u = 0.382
    return { cell: hexa(a, c), cn: [4, 4], origin: [1 / 3, 2 / 3, 0], cUp: true,
      basis: [{ role: 'cation', f: [1 / 3, 2 / 3, 0] }, { role: 'cation', f: [2 / 3, 1 / 3, 0.5] }, { role: 'anion', f: [1 / 3, 2 / 3, u] }, { role: 'anion', f: [2 / 3, 1 / 3, 0.5 + u] }],
      cut: (p) => Math.hypot(p[0], p[1]) <= 1.05 * a && p[2] >= -0.8 && p[2] <= (0.5 + u) * c + 0.1 }
  },
  // корунд α-Al₂O₃ (crystalData corundum): O²⁻ ГПУ, Al³⁺ в 2/3 октаэдрических пустот; КЧ 6 : 4 (ось c вертикально)
  corundum: () => {
    const cr = getCrystal('corundum')!
    return { cell: cellOf(cr), basis: basisOf(cr), cn: [6, 4], origin: cr.basis![0].frac as V3, cut: (p) => len(p) <= 3.3, pivot: 'origin', cUp: true }
  },
  // рутил (β-MnO₂, P4₂/mnm: a = 439,8, c = 287,3 пм, x(O) = 0,305): КЧ 6 : 3; тот же тип — CaCl₂, CrCl₂ (слабо
  // искажённый рутил); ось c вертикально — цепочки октаэдров с общими рёбрами стоят столбиками
  rutile: () => {
    const a = 4.398, c = 2.873, u = 0.305
    return { cell: tetra(a, c), cn: [6, 3], origin: [0.5, 0.5, 0.5], cUp: true,
      basis: [{ role: 'cation', f: [0, 0, 0] }, { role: 'cation', f: [0.5, 0.5, 0.5] },
        ...([[u, u, 0], [1 - u, 1 - u, 0], [0.5 + u, 0.5 - u, 0.5], [0.5 - u, 0.5 + u, 0.5]] as V3[]).map((f): BasisSite => ({ role: 'anion', f }))],
      cut: (p, role) => (role === 'cation' ? box(0.5 * a, 0.5 * a, c)(p) : box(0.62 * a, 0.62 * a, 0.5 * c)(p)), pivot: 'origin' }
  },
  // NiAs (FeS — подъячейка троилита: a = 344, c = 588 пм): катион в октаэдре, анион в тригональной призме; КЧ 6 : 6
  nias: () => {
    const a = 3.44, c = 5.88
    return { cell: hexa(a, c), cn: [6, 6], origin: [0, 0, 0], cUp: true,
      basis: [{ role: 'cation', f: [0, 0, 0] }, { role: 'cation', f: [0, 0, 0.5] }, { role: 'anion', f: [1 / 3, 2 / 3, 0.25] }, { role: 'anion', f: [2 / 3, 1 / 3, 0.75] }],
      // катионы: слой z = 0 и столбик над и под центром (октаэдры с общими гранями); анионы — два слоя рядом
      cut: (p, role) => (role === 'cation'
        ? (Math.abs(p[2]) < 0.1 && Math.hypot(p[0], p[1]) <= 1.05 * a) || (Math.hypot(p[0], p[1]) < 0.1 && Math.abs(p[2]) <= c / 2 + 0.01)
        : Math.hypot(p[0], p[1]) <= 1.2 * a && Math.abs(p[2]) <= c / 4 + 0.01),
      pivot: 'origin' }
  },
  // слой CdI₂ (Mg(OH)₂, Ca(OH)₂, Fe(OH)₂, PbI₂; тип CdCl₂ — та же сетка в слое): M (0 0 0), X (⅓ ⅔ z), (⅔ ⅓ −z); КЧ 6 : 3
  layer: (o) => layerDef(3.59, 4.91, 0.234, false, o.layers ?? 1),
  // слоистая MX₃ (AlCl₃, FeCl₃, CrCl₃): слой CdI₂ без каждого третьего катиона — сотовая сетка; КЧ 6 : 2
  layeredMX3: (o) => layerDef(3.47, 5.8, 0.23, true, o.layers ?? 1),
  // глёт α-PbO (crystalData litharge): слой O²⁻ — квадратная сетка, Pb²⁺ над и под ней; КЧ 4 : 4
  litharge: () => {
    const cr = getCrystal('litharge')!, a = cr.cellPm.a / 100, zc = (cr.basis![0].frac[2] * cr.cellPm.c!) / 100
    return { cell: cellOf(cr), basis: basisOf(cr), cn: [4, 4], origin: cr.basis![0].frac as V3, cUp: true,
      cut: (p) => Math.abs(p[0]) <= a + EPS && Math.abs(p[1]) <= a + EPS && Math.abs(p[2] + zc) <= 0.3 * (cr.cellPm.c! / 100) }
  },
  // кальцит CaCO₃ (R-3c, a = 499,0, c = 1706,1 пм; Ca 6b, C 6a, O 18e x = 0,2578): Ca²⁺ — 6 атомов O шести разных
  // групп CO₃²⁻, у группы — 6 ионов Ca²⁺
  calcite: () => {
    const x = 0.2578, R: V3[] = [[0, 0, 0], [2 / 3, 1 / 3, 1 / 3], [1 / 3, 2 / 3, 2 / 3]]
    const ca: V3[] = [[0, 0, 0], [0, 0, 0.5]], c: V3[] = [[0, 0, 0.25], [0, 0, 0.75]]
    const o: V3[] = [[x, 0, 0.25], [0, x, 0.25], [-x, -x, 0.25], [-x, 0, 0.75], [0, -x, 0.75], [x, x, 0.75]]
    const rc = (l: V3[]): V3[] => R.flatMap((t) => shift(l, t))
    return { cell: hexa(4.99, 17.061), cn: [6, 6], origin: [0, 0, 0], group: { center: 'C', r: 1.5 }, cUp: true,
      basis: [...rc(ca).map((f): BasisSite => ({ role: 'cation', f, el: 'Ca' })), ...rc(c).map((f): BasisSite => ({ role: 'anion', f, el: 'C' })), ...rc(o).map((f): BasisSite => ({ role: 'anion', f, el: 'O' }))],
      cut: (p, role) => len(p) <= (role === 'cation' ? 4.1 : 3.4), pivot: 'origin' }
  },
  // барит BaSO₄ (crystalData barite): Ba²⁺ касается 12 атомов O семи разных групп SO₄²⁻ (276,6…331,5 пм)
  barite: () => {
    const cr = getCrystal('barite')!
    return { cell: cellOf(cr), basis: basisOf(cr).map((b) => ({ ...b, role: b.el === 'Ba' ? 'cation' : 'anion' })), cn: [12, null],
      origin: cr.basis![0].frac as V3, group: { center: 'S', r: 1.7 }, cutoff: 3.35, cut: (p, role) => len(p) <= (role === 'cation' ? 4.7 : 3.9), pivot: 'origin' }
  },
  // куприт Cu₂O / Ag₂O (Pn-3m, a = 427,0 пм): O²⁻ — ОЦК, Cu⁺ между ними; у Cu⁺ 2 соседа (линия), у O²⁻ 4 (тетраэдр)
  cuprite: () => {
    const a = 4.27
    return { cell: cubic(a), cn: [2, 4], origin: [0.25, 0.25, 0.25],
      basis: [{ role: 'anion', f: [0, 0, 0] }, { role: 'anion', f: [0.5, 0.5, 0.5] },
        ...([[0.25, 0.25, 0.25], [0.25, 0.75, 0.75], [0.75, 0.25, 0.75], [0.75, 0.75, 0.25]] as V3[]).map((f): BasisSite => ({ role: 'cation', f }))],
      cut: box(a / 2, a / 2, a / 2, [a / 4, a / 4, a / 4]), pivot: [a / 4, a / 4, a / 4] }
  },
  // тенорит CuO — идеализация типом PtS (P4₂/mmc, a = 347, c = 610 пм): катион — квадрат из 4 анионов, анион — тетраэдр;
  // фрагмент — центр, его квадрат CuO₄ и у каждого O²⁻ ещё три Cu²⁺ (видно и КЧ 4 аниона); квадрат — «лицом» к кадру
  tenorite: () => {
    const a = 3.47, c = 6.1
    return { cell: tetra(a, c), cn: [4, 4], origin: [0, 0.5, 0], cUp: true,
      basis: [{ role: 'cation', f: [0, 0.5, 0] }, { role: 'cation', f: [0.5, 0, 0.5] }, { role: 'anion', f: [0, 0, 0.25] }, { role: 'anion', f: [0, 0, 0.75] }],
      bfs: 2, pivot: 'origin', view: { yaw: -1.25, sway: 0.32, speed: 0.45 }, note: 'идеализация: тип PtS (у CuO ячейка моноклинная)' }
  },
}
function layerDef(a: number, c: number, z: number, mx3: boolean, layers: number): KindDef {
  // один слой (как в эталоне Ca(OH)₂: катионы в плоскости, анионы над ней и под ней) или два — видно, что слои лежат
  // друг на друге (между ними — слабое притяжение); у сотовой MX₃ круг шире, иначе в слое только центр и три соседа
  const one = layers <= 1, rc = (mx3 ? 1.8 : 1.05) * a, ra = (mx3 ? 2.0 : 1.2) * a
  return {
    cell: hexa(a, c), cn: [6, mx3 ? 2 : 3], origin: [0, 0, 0], cUp: true,
    basis: [{ role: 'cation', f: [0, 0, 0] }, { role: 'anion', f: [1 / 3, 2 / 3, z] }, { role: 'anion', f: [2 / 3, 1 / 3, -z] }],
    cut: (p, role) => Math.hypot(p[0], p[1]) <= (role === 'cation' ? rc : ra) && (one ? Math.abs(p[2]) < c / 2 : p[2] > -c / 2 && p[2] < 1.5 * c),
    // три «цвета» треугольной сетки: (i + j) mod 3 — у соседних узлов цвета разные, у каждого X уходит ровно один M
    skip: mx3 ? (ijk, b) => b === 0 && (((ijk[0] + ijk[1]) % 3) + 3) % 3 === 1 : undefined,
    // OH⁻ в слое: H смотрит наружу из слоя (вверх у верхних, вниз у нижних)
    dir: (fr, role) => (role === 'anion' ? { dir: frac1(fr[2] + 0.5) > 0.5 ? [0, 0, 1] : [0, 0, -1] } : null),
    pivot: one ? [0, 0, 0] : [0, 0, c / 2],
  }
}

/** синонимы из director.md (final.lattice) */
export const LATTICE_ALIAS: Readonly<Record<string, string>> = {
  troilite: 'nias', layeredCdI2: 'layer', layeredCdCl2: 'layer', cdi2: 'layer', cdcl2: 'layer', mx3layer: 'layeredMX3',
  nacl: 'rocksalt', mgo: 'rocksalt', cao: 'rocksalt', spinel: 'schema',
}
export const LATTICE_KINDS = [...Object.keys(KINDS), 'chainCuCl2', 'chainHgO', 'dimerM2X6', 'schema'] as const
export const latticeKind = (k: string): string => LATTICE_ALIAS[k] ?? k

// ---------------------------------------------------------------- периодические типы
type Raw = { role: Role; c: V3; fr: V3; atoms?: FragAtom[]; dir?: V3; spin?: number }

function periodic(kind: string, def: KindDef, centerRole: Role = 'cation'): Fragment {
  const R = def.range ?? 3
  const o = frac2(def.cell, def.origin)
  const raw: Raw[] = []
  const grpAtoms: Array<{ el: string; p: V3 }> = []
  for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) {
    def.basis.forEach((b, bi) => {
      if (def.skip?.([i, j, k], bi)) return
      const fr: V3 = [b.f[0] + i, b.f[1] + j, b.f[2] + k], p = sub(frac2(def.cell, fr), o)
      if (len(p) > 15) return
      if (def.group && b.el && b.el !== def.group.center && b.role === 'anion') { grpAtoms.push({ el: b.el, p }); return }
      const d = def.dir?.(fr, b.role)
      raw.push({ role: b.role, c: p, fr, dir: d?.dir, spin: d?.spin, atoms: def.group && b.el === def.group.center ? [{ el: b.el, p }] : undefined })
    })
  }
  // группы: лиганды — к ближайшему центру
  if (def.group) {
    const cens = raw.filter((r) => r.atoms)
    for (const g of grpAtoms) {
      let best: Raw | null = null, bd = def.group.r
      for (const c of cens) { const d = dist(c.c, g.p); if (d < bd) { bd = d; best = c } }
      best?.atoms!.push(g)
    }
    // неполные группы на краю большого блока не нужны
    const full = Math.max(...cens.map((c) => c.atoms!.length))
    for (let n = raw.length - 1; n >= 0; n--) if (raw[n].atoms && raw[n].atoms!.length < full) raw.splice(n, 1)
  }
  // точки контакта аниона: лиганды группы или сам ион
  const contactPts = (r: Raw): Array<{ p: V3; i: number }> => (r.atoms ? r.atoms.slice(1).map((a, i) => ({ p: a.p, i: i + 1 })) : [{ p: r.c, i: -1 }])
  const cats = raw.map((r, i) => ({ r, i })).filter((x) => x.r.role === 'cation' && len(x.r.c) < 7)
  const ans = raw.map((r, i) => ({ r, i })).filter((x) => x.r.role === 'anion')
  let dmin = Infinity
  for (const c of cats) for (const a of ans) for (const q of contactPts(a.r)) dmin = Math.min(dmin, dist(c.r.c, q.p))
  const thr = def.cutoff ?? (def.tol ?? 1.08) * dmin
  // контакты в пределах 12,5 Å от центра
  const near = raw.map((r, i) => ({ r, i })).filter((x) => len(x.r.c) < 12.5)
  const contacts: FragContact[] = []
  for (const c of near) {
    if (c.r.role !== 'cation') continue
    for (const a of near) {
      if (a.r.role !== 'anion' || dist(c.r.c, a.r.c) > thr + 2.5) continue
      for (const q of contactPts(a.r)) if (dist(c.r.c, q.p) <= thr) contacts.push({ a: c.i, b: a.i, ai: -1, bi: q.i })
    }
  }
  const nb = new Map<number, Set<number>>()
  const link = (x: number, y: number): void => { (nb.get(x) ?? nb.set(x, new Set()).get(x)!).add(y) }
  for (const k of contacts) { link(k.a, k.b); link(k.b, k.a) }
  const i0 = raw.findIndex((r) => r.role === 'cation' && len(r.c) < 1e-6)
  const cnCat = contacts.filter((k) => k.a === i0).length
  const an0 = ans.filter((x) => (nb.get(x.i)?.size ?? 0) > 0).sort((x, y) => len(x.r.c) - len(y.r.c))[0]
  const cnAn = an0 ? nb.get(an0.i)!.size : null
  // фрагмент: вырезка и/или обход по контактам; соседи центра — всегда
  const keep = new Set<number>()
  if (def.bfs) {
    let front = [i0]
    keep.add(i0)
    for (let d = 0; d < def.bfs; d++) {
      const next: number[] = []
      for (const x of front) for (const y of nb.get(x) ?? []) if (!keep.has(y)) { keep.add(y); next.push(y) }
      front = next
    }
  } else raw.forEach((r, i) => { if (len(r.c) < 12 && def.cut!(r.c, r.role)) keep.add(i) })
  keep.add(i0)
  const cut0 = [...keep]
  // центр подсветки: центральный катион или (centerRole = 'anion') анион у середины фрагмента; его соседи — всегда
  // во фрагменте (недостающие на краю добавляются), чтобы подсветка показывала полное КЧ
  let c0 = i0
  if (centerRole === 'anion') {
    const mid = def.pivot === 'origin' ? [0, 0, 0] : def.pivot ?? centroid(cut0.map((x) => raw[x].c))
    const cand = cut0.filter((x) => raw[x].role === 'anion' && (nb.get(x)?.size ?? 0) > 0)
      .sort((x, y) => [...(nb.get(x) ?? [])].filter((z) => !keep.has(z)).length - [...(nb.get(y) ?? [])].filter((z) => !keep.has(z)).length
        || len(sub(raw[x].c, mid)) - len(sub(raw[y].c, mid)) || x - y)
    if (cand.length) c0 = cand[0]
  }
  for (const y of nb.get(c0) ?? []) keep.add(y)
  for (const y of nb.get(i0) ?? []) keep.add(y)
  const idx = [...keep].sort((x, y) => len(raw[x].c) - len(raw[y].c) || x - y)
  const map = new Map(idx.map((x, n) => [x, n]))
  const pv: V3 = def.pivot === 'origin' ? [0, 0, 0] : def.pivot ?? centroid(cut0.map((x) => raw[x].c))
  // ось c — вертикально в кадре: (x, y, z) → (x, z, −y) (поворот, а не отражение: хиральность не меняется)
  const up = (p: V3): V3 => (def.cUp ? [p[0], p[2], -p[1]] : p)
  const parts: FragPart[] = idx.map((x) => {
    const r = raw[x]
    return {
      role: r.role, sp: 0, c: up(sub(r.c, pv)), atoms: r.atoms?.map((a) => ({ el: a.el, p: up(sub(a.p, pv)) })), dir: r.dir && up(r.dir), spin: r.spin,
      key: hash3(r.fr[0], r.fr[1], r.fr[2], 3),
    }
  })
  const fc = contacts.filter((k) => map.has(k.a) && map.has(k.b)).map((k) => ({ ...k, a: map.get(k.a)!, b: map.get(k.b)! }))
  const center = map.get(c0)!
  // КЧ аниона в кристалле — у выбранного центра-аниона (иначе — у ближайшего к центру аниона)
  const cnA = centerRole === 'anion' && c0 !== i0 ? nb.get(c0)!.size : cnAn
  return { kind, parts, contacts: fc, center, partner: partnerOf(parts, fc, center), dmin, cn: def.cn, cnPeriodic: [cnCat, cnA], ratio: null, rScale: def.rScale, note: def.note, view: def.view }
}

/** сосед-затравка: ближайший к «правой» стороне сосед центра (до поворота) */
function partnerOf(parts: FragPart[], contacts: FragContact[], center: number): number {
  let best = -1, bs = -Infinity
  for (const k of contacts) {
    const other = k.a === center ? k.b : k.b === center ? k.a : -1
    if (other < 0) continue
    const d = norm(sub(parts[other].c, parts[center].c)), s = d[0] + 0.3 * d[1] + 0.1 * d[2]
    if (s > bs) { bs = s; best = other }
  }
  return best
}

// ---------------------------------------------------------------- цепи и димеры (явные координаты)
function explicit(kind: string, cats: V3[], ans: V3[], dCA: number, cn: [number, number | null], note?: string): Fragment {
  const pv = centroid([...cats, ...ans])
  const parts: FragPart[] = [
    ...cats.map((c): FragPart => ({ role: 'cation', sp: 0, c: sub(c, pv), key: hash3(c[0], c[1], c[2], 5) })),
    ...ans.map((c): FragPart => ({ role: 'anion', sp: 0, c: sub(c, pv), key: hash3(c[0], c[1], c[2], 7) })),
  ]
  const contacts: FragContact[] = []
  parts.forEach((p, a) => { if (p.role === 'cation') parts.forEach((q, b) => { if (q.role === 'anion' && dist(p.c, q.c) <= dCA * 1.08) contacts.push({ a, b, ai: -1, bi: -1 }) }) })
  // центр — катион ближе всех к середине; КЧ аниона — у самого «внутреннего» аниона
  const center = parts.map((p, i) => ({ p, i })).filter((x) => x.p.role === 'cation').sort((x, y) => len(x.p.c) - len(y.p.c))[0].i
  const an = parts.map((p, i) => ({ p, i })).filter((x) => x.p.role === 'anion').sort((x, y) => len(x.p.c) - len(y.p.c))[0].i
  const cnA = contacts.filter((k) => k.b === an).length
  return {
    kind, parts, contacts, center, partner: partnerOf(parts, contacts, center), dmin: dCA, cn, cnPeriodic: [contacts.filter((k) => k.a === center).length, cn[1] === null ? null : cnA],
    ratio: null, note, face: true,
  }
}
/** CuCl₂: плоские ленты квадратов CuCl₄ с общими рёбрами (Cu–Cl 226 пм, Cu···Cu 330 пм); две ленты по три Cu²⁺ —
 *  лента в плоскости кадра, вторая — позади и ниже (смотреть «лицом», покачивать) */
function chainCuCl2(): Fragment {
  const d = 3.3, h = Math.sqrt(2.26 ** 2 - (d / 2) ** 2), cats: V3[] = [], ans: V3[] = []
  for (const ch of [0, 1]) {
    const y0 = -ch * 3.3, z0 = -ch * 2.6, x0 = ch ? d / 2 : 0
    for (let n = 0; n < 3; n++) cats.push([x0 + (n - 1) * d, y0, z0])
    for (let n = 0; n < 4; n++) { const x = x0 + (n - 1.5) * d; ans.push([x, y0 + h, z0], [x, y0 - h, z0]) }
  }
  return explicit('chainCuCl2', cats, ans, 2.26, [4, 2], 'цепи CuCl₄ с общими рёбрами')
}
/** HgO (монтройдит): плоские зигзагообразные цепи –Hg–O–Hg–O–: O–Hg–O 180°, Hg–O–Hg 109°, Hg–O 203 пм; две цепи
 *  по три Hg²⁺ — передняя в плоскости кадра, вторая позади и ниже */
function chainHgO(): Fragment {
  const L = 2.03, th = (109 * Math.PI) / 180, h = Math.sqrt((L * L * (1 + Math.cos(th))) / 2), p = Math.sqrt(4 * L * L - 4 * h * h)
  const cats: V3[] = [], ans: V3[] = []
  for (const ch of [0, 1]) {
    const y0 = -ch * 3.4, z0 = -ch * 2.6, x0 = ch ? p / 2 : 0
    const O = (n: number): V3 => [x0 + (n - 1.5) * p, y0 + (n % 2 ? h : -h), z0]
    for (let n = 0; n <= 3; n++) ans.push(O(n))
    for (let n = 0; n < 3; n++) cats.push(mul(add(O(n), O(n + 1)), 0.5))
  }
  return explicit('chainHgO', cats, ans, L, [2, 2], 'зигзагообразные цепи –Hg–O–')
}
/** Au₂Cl₆: два квадрата AuCl₄ с общим ребром (Au–Cl мост 233, конец 224 пм); три плоских димера стопкой (шаг 3,4 Å),
 *  каждый следующий чуть сдвинут — видно, что это отдельные молекулы */
function dimerM2X6(): Fragment {
  const xb = 1.7, yb = Math.sqrt(2.33 ** 2 - xb * xb), t = 2.24, c = Math.cos((46.8 * Math.PI) / 180), s = Math.sin((46.8 * Math.PI) / 180)
  const one = (o: V3): { cats: V3[]; ans: V3[] } => {
    const P = (x: number, y: number): V3 => [o[0] + x, o[1] + y, o[2]]
    return { cats: [P(-xb, 0), P(xb, 0)], ans: [P(0, yb), P(0, -yb), P(xb + t * c, t * s), P(xb + t * c, -t * s), P(-xb - t * c, t * s), P(-xb - t * c, -t * s)] }
  }
  const cats: V3[] = [], ans: V3[] = []
  for (let k = -1; k <= 1; k++) {
    const m = one([k * 1.1, -k * 1.5, -k * 3.4])
    cats.push(...m.cats); ans.push(...m.ans)
  }
  return explicit('dimerM2X6', cats, ans, 2.33, [4, null], 'в кристалле — молекулы-димеры Au₂Cl₆')
}

// ---------------------------------------------------------------- schema: кубический фрагмент с точным соотношением
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
/**
 * Обобщённый фрагмент: узлы решётки типа каменной соли (заряды чередуются, одноимённые ионы не соседи), лишние узлы —
 * упорядоченные вакансии, так что во фрагменте ТОЧНО nCat : nAn формульных единиц. cat / an — числа ионов каждого
 * вида на формульную единицу (Fe²⁺ 1 + Fe³⁺ 2 : O²⁻ 4; Cu²⁺ 2 : OH⁻ 2 + CO₃²⁻ 1).
 */
export function schemaFragment(cat: number[], an: number[], d = 2.8, dims: SchemaDims = [3, 3, 3]): Fragment {
  // делим на общий делитель ВСЕХ видов, чтобы число ионов каждого вида во фрагменте было целым
  const g = [...cat, ...an].reduce((x, y) => gcd(x, y), 0) || 1
  const P = cat.reduce((x, y) => x + y, 0) / g, Q = an.reduce((x, y) => x + y, 0) / g
  // центр — ион меньшинства; если так точного соотношения не выходит (1 : 3, 3 : 1 — каждому аниону нужен сосед-катион),
  // центр — ион большинства
  const minor: Role = P <= Q ? 'cation' : 'anion', major: Role = minor === 'cation' ? 'anion' : 'cation'
  const a = schemaTry(cat, an, d, g, P, Q, minor, dims)
  return a.ok ? a.F : schemaTry(cat, an, d, g, P, Q, major, dims).F
}
/** узлов по x, y, z: 3 × 3 × 3 (по умолчанию) или меньше — 3 × 2 × 2 у солей с многоатомными ионами (меньше узлов,
 *  крупнее ионы); центр фрагмента — узел (0, 0, 0), блок отцентрован */
export type SchemaDims = readonly [number, number, number]
function schemaTry(cat: number[], an: number[], d: number, g: number, P: number, Q: number, cenRole: Role, dims: SchemaDims): { F: Fragment; ok: boolean } {
  // куб 3 × 3 × 3 с центром на ионе cenRole (у 1 : 1 — на катионе, без одного углового аниона: 13 + 13);
  // у центра все 6 соседей на месте
  const flat = false
  type G = { i: number; j: number; k: number; role: Role; on: boolean; sh: number }
  const grid: G[] = []
  const lo = dims.map((n) => -Math.floor((n - 1) / 2)), hi = dims.map((n, q) => lo[q] + n - 1)
  for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = flat ? 0 : lo[2]; k <= hi[2]; k++) {
    const even = (((i + j + k) % 2) + 2) % 2 === 0
    const role: Role = even === (cenRole === 'cation') ? 'cation' : 'anion'
    grid.push({ i, j, k, role, on: true, sh: Math.abs(i) + Math.abs(j) + Math.abs(k) })
  }
  const nC = grid.filter((x) => x.role === 'cation').length, nA = grid.length - nC
  const kk = Math.max(1, Math.min(Math.floor(nC / P), Math.floor(nA / Q)))
  const want: Record<Role, number> = { cation: kk * P, anion: kk * Q }
  const nbOf = (x: G): G[] => grid.filter((y) => y.on && Math.abs(x.i - y.i) + Math.abs(x.j - y.j) + Math.abs(x.k - y.k) === 1)
  const removed: G[] = []
  for (const role of ['cation', 'anion'] as Role[]) {
    let have = grid.filter((x) => x.role === role).length
    while (have > want[role]) {
      // кандидаты: дальние оболочки первыми; среди них — дальше всех от уже снятых (вакансии вразброс)
      const cand = grid.filter((x) => x.on && x.role === role && x.sh > 0 && nbOf(x).every((y) => nbOf(y).length > 1))
      if (!cand.length) break
      const far = Math.max(...cand.map((x) => x.sh))
      let best = cand.filter((x) => x.sh === far)
      const score = (x: G): number => (removed.length ? Math.min(...removed.map((r) => Math.hypot(x.i - r.i, x.j - r.j, x.k - r.k))) : 0) + hash3(x.i, x.j, x.k, 11) * 0.01
      best = best.sort((x, y) => score(y) - score(x))
      best[0].on = false; removed.push(best[0]); have--
    }
  }
  const on = grid.filter((x) => x.on)
  // виды ионов по узлам: центр — первый вид своей роли; остальные — вразброс в нужной пропорции
  const assign = (role: Role, counts: number[]): Map<G, number> => {
    const m = new Map<G, number>(), sites = on.filter((x) => x.role === role).sort((x, y) => x.sh - y.sh)
    const need = counts.map((n) => (n / g) * kk)
    const left = [...need]
    const taken: G[][] = counts.map(() => [])
    for (const s of sites) {
      // вид с наибольшей недостачей; при равенстве — тот, чьи узлы дальше
      let bi = 0, bs = -Infinity
      left.forEach((n, i) => {
        if (n <= 0) return
        const dmin = taken[i].length ? Math.min(...taken[i].map((t) => Math.hypot(s.i - t.i, s.j - t.j, s.k - t.k))) : 9
        const sc = n / Math.max(1, need[i]) + dmin * 0.05
        if (sc > bs) { bs = sc; bi = i }
      })
      m.set(s, bi); left[bi]--; taken[bi].push(s)
    }
    return m
  }
  const spC = assign('cation', cat), spA = assign('anion', an)
  // середина блока (у чётного числа узлов — между слоями)
  const mid = lo.map((l, q) => (l + hi[q]) / 2), zc = flat ? 0.5 : mid[2]
  const parts: FragPart[] = on.map((x) => {
    // ориентация многоатомных частиц: по диагоналям куба, как гантели в пирите (четыре подрешётки своей роли)
    const ev = (((x.i + x.j + x.k) % 2) + 2) % 2 === 0
    const dir = pyriteDir([(x.i + (ev ? 1 : 0)) / 2, x.j / 2, x.k / 2])
    return {
      role: x.role, sp: (x.role === 'cation' ? spC : spA).get(x) ?? 0, c: [(x.i - mid[0]) * d, (x.j - mid[1]) * d, (x.k - zc) * d], dir,
      spin: (((x.i + 2 * x.j + 3 * x.k) % 2) + 2) % 2 ? Math.PI / 3 : 0, key: hash3(x.i, x.j, x.k, 9),
    }
  })
  const contacts: FragContact[] = []
  on.forEach((x, a) => { if (x.role === 'cation') on.forEach((y, b) => { if (y.role === 'anion' && Math.abs(x.i - y.i) + Math.abs(x.j - y.j) + Math.abs(x.k - y.k) === 1) contacts.push({ a, b, ai: -1, bi: -1 }) }) })
  const center = on.findIndex((x) => x.i === 0 && x.j === 0 && x.k === 0)
  const onC = on.filter((x) => x.role === 'cation').length, onA = on.length - onC
  // удалось: точное соотношение и у каждого иона есть сосед противоположного знака
  const ok = onC * Q === onA * P && on.every((_, i) => contacts.some((c) => c.a === i || c.b === i))
  return { F: { kind: 'schema', parts, contacts, center, partner: partnerOf(parts, contacts, center), dmin: d, cn: [0, null], cnPeriodic: [0, null], ratio: [P, Q] }, ok }
}

/** фрагмент решётки по виду (синонимы director.md понимаются) */
export function latticeFragment(kind0: string, o: { cat?: number[]; an?: number[]; centerRole?: Role; dims?: SchemaDims } & KindOpts = {}): Fragment {
  const kind = latticeKind(kind0)
  if (kind === 'schema') return schemaFragment(o.cat ?? [1], o.an ?? [1], undefined, o.dims)
  if (kind === 'chainCuCl2') return chainCuCl2()
  if (kind === 'chainHgO') return chainHgO()
  if (kind === 'dimerM2X6') return dimerM2X6()
  const def = KINDS[kind]
  if (!def) throw new Error(`formationSchool: нет решётки «${kind0}» (есть: ${LATTICE_KINDS.join(', ')})`)
  return periodic(kind, def(o), o.centerRole)
}
