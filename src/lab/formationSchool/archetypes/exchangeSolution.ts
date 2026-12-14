// Архетип exchangeSolution (director §3.11): реакция обмена в растворе — так, как её видит школьник.
// solutions — два «стакана»-облака (или осадок / кристаллы на дне и раствор) сливаются в один;
// ions — ионы среди бледных молекул воды, внизу полное ионное уравнение;
// meet — нужные ионы сходятся (по одному, если так сказано), вода расступается, ионы-«зрители» тускнеют и зачёркиваются;
// sign — признак: осадок своего цвета падает ↓, пузырьки газа ↑, слабый электролит (молекула), смена цвета,
//        растворение осадка, отгонка в приёмник, отнятие воды (масло, иглы);
// net — сцена отъезжает вправо, на доске молекулярное, полное и сокращённое ионное уравнения;
// structure — строение продукта крупно: фрагмент решётки осадка, ион, комплекс, молекула, цепь;
// final — итог по final: осадок в пробирке рядом с решёткой, кристаллы из раствора, раствор, жидкость, газ, цепь;
//        и «послесловие» focus.after (амфотерность, окисление на воздухе, свет, «золотой дождь», пламя, обратимость …).
// Всё — из сценария: focus (solutions, meet, spectators, sign, product, byproducts, ionicFull / ionicNet, mechanism,
// intermediate, pre, after), final, шаги, labels. Уникальный момент (BEATS по unique.beat): группы встречи, промежуточные
// частицы, счёт зарядов, крупная модель, вид твёрдого вещества. Особое — через hooks (scenes/<id>.ts).
import { clamp, ease, lerp, rich, seg } from '../engine'
import type { FreeLabel, L10n, Scenario, SceneGenerator, SceneRuntime, Stage, Timeline, Vec2 } from '../engine'
import { SOL_BOX, SolParticle, boxBottom, boxTop, bubbles, clearSolid, crystals, precipitate, solution, steam } from '../acts/solution'
import type { Box, ComplexSpec, PrecipTexture, Precipitate, Solution } from '../acts/solution'
import { ionicEquation } from '../acts/ionicEquation'
import { finalSolution } from '../acts/finalSolution'
import { heatGlow } from '../acts/energy'
import { FLAME, flame, flash, puffs } from '../acts/props'
import { lonePetals } from '../acts/covalent'
import { FIT, compoundIdByFormula, fromFinal, ion3d, molecule3d, speciesRow } from '../structures'
import type { FinalSpec, Struct } from '../structures'

// ---------------------------------------------------------------- данные сценария
type ExIon = { f: string; n: number; tint?: string | null }
type ExSource = { f: string; tint?: string | null; solid?: boolean; weak?: boolean; cold?: boolean; conc?: boolean; ions: ExIon[] }
export type ExchangeFocus = {
  solutions: ExSource[]
  meet: Array<{ f: string; n: number }>
  spectators: string[]
  sign: 'precipitate' | 'gas' | 'weak' | 'dissolve' | 'color' | 'distill' | 'dehydrate'
  product: {
    f: string; tint?: string | null; texture?: PrecipTexture; anion?: string | { f: string; shape?: string; lonePairs?: number }
    shape?: string; angle?: number; polarity?: Record<string, string>
  }
  byproducts?: Array<{ f: string; sign: string; tint?: string; texture?: PrecipTexture; filter?: boolean }>
  ionicFull?: string
  ionicNet?: string
  mechanism?: string | null
  intermediate?: { f: string; n: number }
  pre?: { eq: string }
  after?: { text: string; half?: string | string[]; to?: string; tint?: string; texture?: PrecipTexture; see?: string; from?: string } | null
}
type ExFinal = FinalSpec & { habit?: string; tint?: string | null; thenCrystal?: boolean; weak?: boolean; reversible?: boolean; complex?: ComplexSpec }

/** момент: шаг и секунды внутри шага */
type At = readonly [string, number, number]
/** группа встречи: какие частицы (вид, сколько, пропустить), куда, когда сходятся, когда сливаются */
export type MeetGroup = {
  ions: Array<{ f: string; n?: number; skip?: number }>
  /** смещение центра встречи от главной точки M */
  d?: Vec2
  /** секунды шага meet: начало и конец подхода */
  k?: readonly [number, number]
  /** частицы (кроме первой) подходят по одному с этим шагом, с */
  stagger?: number
  /** когда частицы группы сливаются (исчезают); по умолчанию — окно первой стадии или sign 0…0,9 */
  form?: At
}
/** стадия: частицы, которые появляются на месте встречи («F@dx,dy», «^» — улетает вверх газом) */
export type ExStage = { at: At; items: string[]; d?: Vec2; lab?: string }
/** крупная модель шага structure */
export type ExModel =
  | { kind: 'ion'; f: string; ox?: { el: string; text: string }; lone?: boolean; scale?: number }
  | { kind: 'mol'; f: string; ox?: { el: string; text: string }; angle?: boolean; polarity?: Record<string, string>; scale?: number }
  | { kind: 'row'; species: string[]; scale?: number }
  | { kind: 'complex'; scale?: number }

export type ExchangeBeat = {
  /** главная точка встречи (по умолчанию — центр или у кучки твёрдого вещества) */
  meetAt?: Vec2
  groups?: MeetGroup[]
  stagger?: number
  stages?: ExStage[]
  /** вид твёрдого вещества на дне «стакана» */
  solid?: { texture?: PrecipTexture; tint?: string }
  /** счёт зарядов над встречей (формулы — без перевода) */
  counter?: string
  /** «зрители» тускнеют / зачёркиваются: секунды шага meet */
  spect?: readonly [number, number]
  /** «зрители» — нужные ионы (обмен наоборот): их подсвечивают, а не гасят */
  keepSpect?: boolean
  /** побочный осадок отфильтровывают в этом шаге */
  filterIn?: 'sign' | 'structure'
  /** решётка: после подсветки соседей катиона — соседи аниона */
  hlOther?: boolean
  model?: ExModel
  /** подпись у пробирки итога (ключ labels) */
  tubeLabel?: string
  /** итог: взвесь не оседает («молоко») */
  milk?: boolean
  /** итог-кристаллы: капля «+ OH⁻» / «+ H⁺» и цвет обратно */
  revDrop?: string
  /** раскладка частиц раствора (другой seed, если подписи налезают) */
  seed?: number
  /** пузырьки газа: молекула в большом пузырьке (id карточки) */
  gasMol?: string
}
export type ExchangeCtx = {
  S: Stage; sc: Scenario; T: Timeline; fx: ExchangeFocus; fin: ExFinal; beat: ExchangeBeat
  sol: Solution; M: Vec2; items: Map<string, SolParticle>
  precip: Precipitate | null; box: Box
}
export type ExchangeHooks = {
  beat?: Partial<ExchangeBeat>
  setup?: (c: ExchangeCtx) => void
  frame?: (t: number, c: ExchangeCtx) => void
}

// ---------------------------------------------------------------- уникальные моменты
const BEATS: Record<string, ExchangeBeat> = {
  blueJelly: {},
  jellyDissolves: {},
  rustFlakes: { tubeLabel: 'rust' },
  twoFaces: {},
  greenToBrown: {},
  milkOfMagnesia: { tubeLabel: 'milk', milk: true },
  yellowCr2: {},
  greyGreenCr3: {},
  malachite: {
    groups: [
      { ions: [{ f: 'CO₃²⁻' }, { f: 'H₂O' }], d: [-2.6, 0.2], k: [0.3, 2.1], form: ['meet', 2.3, 3.1] },
      { ions: [{ f: 'Cu²⁺', n: 2 }, { f: 'CO₃²⁻', skip: 1 }], k: [3.2, 5.6] },
    ],
    stages: [
      { at: ['meet', 2.3, 3.1], d: [-2.6, 0.2], items: ['OH⁻@-0.55,0.35', 'OH⁻@0.55,0.35', 'CO₂@-1.5,-1.0'] },
      { at: ['meet', 3.6, 5.6], items: ['OH⁻@-0.75,1.15', 'OH⁻@0.75,1.15', 'CO₂@-4.1,-0.8^'] },
      { at: ['sign', 0, 0.9], items: [] },
    ],
    spect: [5.6, 6.4], tubeLabel: 'patina', gasMol: 'co2', seed: 21,
  },
  unstableAgOH: {
    stages: [
      { at: ['meet', 3.7, 4.5], items: ['AgOH@-0.85,0', 'AgOH@0.85,0'], lab: 'unstable' },
      { at: ['sign', 0.3, 1.2], items: ['H₂O@2.0,-1.0'] },
    ],
    spect: [2.4, 3.1], hlOther: true,
  },
  fourOHtoZn: {
    stages: [{ at: ['sign', 0.2, 1.0], items: ['[Zn(OH)₄]²⁻@0,0.4'] }],
    model: { kind: 'complex' }, solid: { texture: 'jelly' },
  },
  curdyWhite: {},
  photoFilm: {},
  yellowAgI: { hlOther: true },
  goldenRain: {},
  hotWaterDissolves: {},
  flatCarbonate: {},
  threeToTwo: { counter: '3 × (2+) = 6+ &nbsp;·&nbsp; 2 × (3−) = 6−' },
  yellowPhosphate: {
    stagger: 0.75,
    stages: [
      { at: ['meet', 4.4, 5.2], items: ['PO₄³⁻@0,0', 'Ag⁺@-1.05,0.5', 'Ag⁺@1.05,0.5', 'Ag⁺@0,-1.15', 'H⁺@-2.4,1.3', 'H⁺@2.5,1.4', 'H⁺@2.3,-1.4'] },
      { at: ['sign', 0.1, 0.9], items: ['H⁺@-2.4,1.3', 'H⁺@2.5,1.4', 'H⁺@2.3,-1.4'] },
    ],
    counter: '3 × (1+) + (3−) = 0', seed: 1,
  },
  yellowToOrange: {
    stages: [
      { at: ['meet', 3.7, 4.5], items: ['HCrO₄⁻@-1.0,0', 'HCrO₄⁻@1.0,0'] },
      { at: ['sign', 0.3, 1.3], items: ['Cr₂O₇²⁻@-0.2,0', 'H₂O@2.0,-1.1'] },
    ],
    model: { kind: 'ion', f: 'Cr₂O₇²⁻', ox: { el: 'Cr', text: '+6' } }, revDrop: 'OH⁻',
  },
  orangeToYellow: {
    groups: [
      { ions: [{ f: 'Cr₂O₇²⁻' }, { f: 'OH⁻' }], k: [0.3, 2.2], form: ['meet', 2.5, 3.3] },
      { ions: [{ f: 'OH⁻', skip: 1 }], d: [-1.85, 0], k: [3.4, 5.0], form: ['sign', 0.2, 1.0] },
    ],
    stages: [
      { at: ['meet', 2.5, 3.3], items: ['CrO₄²⁻@1.0,0', 'HCrO₄⁻@-1.0,0'] },
      { at: ['sign', 0.2, 1.1], items: ['CrO₄²⁻@1.0,0', 'CrO₄²⁻@-1.0,0', 'H₂O@-2.3,-1.2'] },
    ],
    spect: [4.8, 5.5], model: { kind: 'ion', f: 'CrO₄²⁻', ox: { el: 'Cr', text: '+6' } }, revDrop: 'H⁺',
  },
  chalkFizz: {
    stagger: 0.9, solid: { texture: 'crystals' },
    stages: [
      { at: ['meet', 4.2, 5.0], items: ['H₂CO₃@0,0'] },
      { at: ['sign', 0.2, 1.0], items: ['H₂O@0.9,-0.5', 'CO₂@-0.4,0.9^'] },
    ],
    spect: [5.0, 5.6], model: { kind: 'row', species: ['NO₃⁻', 'Ca²⁺', 'NO₃⁻'] }, gasMol: 'co2',
  },
  greenFlame: {
    stagger: 0.9,
    stages: [
      { at: ['meet', 4.2, 5.0], items: ['H₂CO₃@0,0'] },
      { at: ['sign', 0.2, 1.0], items: ['H₂O@0.9,-0.5', 'CO₂@-0.4,0.9^'] },
    ],
    spect: [5.0, 5.6], model: { kind: 'row', species: ['NO₃⁻', 'Ba²⁺', 'NO₃⁻'] }, gasMol: 'co2',
  },
  superphosphate: {
    groups: [
      { ions: [{ f: 'PO₄³⁻' }, { f: 'H₃PO₄', n: 2 }], d: [-1.5, 0], k: [0.3, 2.8] },
      { ions: [{ f: 'PO₄³⁻', skip: 1 }, { f: 'H₃PO₄', n: 2, skip: 2 }], d: [1.7, 0.1], k: [0.6, 3.1] },
    ],
    stages: [{
      at: ['sign', 0.1, 1.0],
      items: ['H₂PO₄⁻@-2.5,0.5', 'H₂PO₄⁻@-1.5,-0.6', 'H₂PO₄⁻@-0.5,0.5', 'H₂PO₄⁻@0.7,0.6', 'H₂PO₄⁻@1.7,-0.5', 'H₂PO₄⁻@2.7,0.7'],
    }],
    model: { kind: 'ion', f: 'H₂PO₄⁻' }, meetAt: [0.2, -0.6], seed: 1,
  },
  filterOutBaSO4: { keepSpect: true, filterIn: 'structure', model: { kind: 'row', species: ['NO₃⁻', 'Fe²⁺', 'NO₃⁻'] } },
  violetOnlySolution: { keepSpect: true, filterIn: 'structure', model: { kind: 'ion', f: 'MnO₄⁻', ox: { el: 'Mn', text: '+7' } } },
  pyramidClO3: { keepSpect: true, filterIn: 'sign', model: { kind: 'ion', f: 'ClO₃⁻', lone: true } },
  openBook: {
    stagger: 0.9, solid: { texture: 'powder' },
    stages: [{ at: ['sign', 0.1, 0.9], items: ['H₂O₂@0,0.1'] }],
    model: { kind: 'mol', f: 'H₂O₂' },
  },
  onlyColdSolution: {
    groups: [
      { ions: [{ f: 'NO₂⁻' }, { f: 'H⁺' }], d: [-1.3, 0], k: [0.3, 2.6] },
      { ions: [{ f: 'NO₂⁻', skip: 1 }, { f: 'H⁺', skip: 1 }], d: [1.4, -0.2], k: [0.6, 2.9] },
    ],
    stages: [{ at: ['sign', 0.1, 0.9], items: ['HNO₂@-1.3,0', 'HNO₂@1.4,-0.2'] }],
    model: { kind: 'mol', f: 'HNO₂' },
  },
  silicaGel: { stages: [{ at: ['sign', 0.1, 0.9], items: ['H₂SiO₃@0,0'] }] },
  redNeedles: {
    stages: [
      { at: ['meet', 3.7, 4.5], items: ['H₂Cr₂O₇@0,0'] },
      { at: ['sign', 0.2, 1.0], items: ['H₂O@2.0,-1.1'] },
    ],
  },
  selfIgniteSiH4: {
    stagger: 0.55, solid: { texture: 'powder', tint: 'grey' },
    stages: [{ at: ['sign', 0.1, 0.9], items: ['SiH₄@0,0.1^'] }],
    model: { kind: 'mol', f: 'SiH₄', angle: true, polarity: { H: 'δ−', Si: 'δ+' } }, gasMol: 'tb_sih4',
  },
  strongestAcid: {
    solid: { texture: 'crystals', tint: 'white' },
    stages: [{ at: ['sign', 0.1, 0.9], items: ['HClO₄@0,0.1'] }],
    model: { kind: 'mol', f: 'HClO₄', ox: { el: 'Cl', text: '+7' } },
  },
  greenOil: {
    solid: { texture: 'crystals' },
    stages: [
      { at: ['meet', 3.7, 4.5], items: ['HMnO₄@-0.95,0', 'HMnO₄@0.95,0'] },
      { at: ['sign', 0.2, 1.1], items: ['Mn₂O₇@0,0.1', 'H₂O@2.6,-1.25'] },
    ],
    model: { kind: 'mol', f: 'Mn₂O₇', ox: { el: 'Mn', text: '+7' } },
  },
}

// ---------------------------------------------------------------- помощники
const clean = (f: string): string => f.replace(/[↓↑\s]/g, '')
/** «F@dx,dy^» → формула, смещение, улетает ли */
function parseItem(s: string): { f: string; p: Vec2 | null; rise: boolean } {
  const rise = s.endsWith('^'), body = rise ? s.slice(0, -1) : s
  const [f, at] = body.split('@')
  const p = at ? (at.split(',').map(Number) as unknown as Vec2) : null
  return { f, p, rise }
}

type Item = { key: string; p: SolParticle; f: string; first: number; last: number; pos: Array<Vec2 | null>; rise: boolean[] }

export function buildExchange(S: Stage, sc: Scenario, T: Timeline, hooks: ExchangeHooks = {}): SceneRuntime {
  const fx = sc.focus as unknown as ExchangeFocus
  const fin = sc.final as unknown as ExFinal
  const beat: ExchangeBeat = { ...(BEATS[sc.unique.beat] ?? {}), ...hooks.beat }
  const lab = (k: string): L10n | null => sc.labels?.[k] ?? null
  console.assert(['solutions', 'ions', 'meet', 'sign', 'structure', 'final'].every((id) => T.has(id)), `${sc.id}: шаги архетипа exchangeSolution`)
  const hasNet = T.has('net')
  // «стакан» чуть ниже верхнего края кадра: подписи частиц у верха не заходят на шапку
  const box: Box = { ...SOL_BOX, y: SOL_BOX.y - 0.3, h: SOL_BOX.h - 0.6 }
  const at = (a: At): [number, number] => [T.at(a[0], a[1]), T.at(a[0], a[2])]
  const segA = (t: number, a: At): number => { const [x, y] = at(a); return seg(t, x, y) }

  // ---------------- «стаканы»: частицы встречи, которых нет в растворах (H₂O у малахита), — во второй «стакан»
  const srcIons = fx.solutions.map((s) => s.ions.map((i) => ({ ...i })))
  const solidOf = new Map<string, number>()
  fx.solutions.forEach((s, k) => { if (s.solid) solidOf.set(clean(s.f), k) })
  for (const m of fx.meet) {
    if (solidOf.has(clean(m.f))) continue
    if (!srcIons.some((l) => l.some((i) => clean(i.f) === clean(m.f)))) srcIons[srcIons.length - 1].push({ f: m.f, n: m.n })
  }
  const solidK = fx.solutions.findIndex((s) => s.solid)
  const solidSrc = solidK >= 0 ? fx.solutions[solidK] : null
  const consumed = fx.meet.some((m) => solidOf.has(clean(m.f)))
  const complexMech = fx.mechanism === 'complex'
  // главная точка: центр раствора или над кучкой твёрдого вещества (кучка — у дна слева, как в acts/solution)
  const M: Vec2 = beat.meetAt ?? (solidK >= 0 ? [box.x - box.w * 0.22 + 0.9, boxBottom(box) + 2.0] : [0.3, 0.45])
  const groups0 = beat.groups
  const stages: ExStage[] = beat.stages ?? []
  // место встречи и частиц стадий — свободно от «зрителей» и воды
  const reserve: Array<{ x: number; y: number; R: number }> = [{ x: M[0], y: M[1], R: 1.45 }]
  for (const g of groups0 ?? []) if (g.d) reserve.push({ x: M[0] + g.d[0], y: M[1] + g.d[1] + 0.3, R: 1.5 })
  for (const st of stages) for (const it of st.items) {
    const q = parseItem(it).p
    if (q) reserve.push({ x: M[0] + (st.d?.[0] ?? 0) + q[0], y: M[1] + (st.d?.[1] ?? 0) + q[1], R: 0.6 })
  }
  const nParts = srcIons.flat().reduce((s, i) => s + i.n, 0)
  const sol = solution(S, {
    sources: fx.solutions.map((s, k) => ({ f: s.f, tint: s.solid ? null : s.tint ?? null, solid: !!s.solid, ions: srcIons[k] })),
    water: nParts > 11 ? 8 : nParts > 8 ? 10 : 12, seed: beat.seed ?? 3 + sc.id.length, reserve,
  })

  // ---------------- кто встречается
  const meetIons: Array<{ f: string; n: number }> = []
  for (const m of fx.meet) {
    const k = solidOf.get(clean(m.f))
    if (k === undefined) { meetIons.push({ f: m.f, n: m.n }); continue }
    for (const i of fx.solutions[k].ions) if (complexMech || i.f.endsWith('⁻')) meetIons.push({ f: i.f, n: i.n * m.n })
  }
  // одинаковые виды — вместе (OH⁻ осадка и щёлочи у [Zn(OH)₄]²⁻)
  const merged: Array<{ f: string; n: number }> = []
  for (const m of meetIons) { const o = merged.find((x) => x.f === m.f); if (o) o.n += m.n; else merged.push({ ...m }) }
  const groups: MeetGroup[] = groups0 ?? [{ ions: merged.map((m) => ({ f: m.f, n: m.n })), stagger: beat.stagger }]
  const firstStage = stages[0]
  const gAt = (g: MeetGroup): Vec2 => [M[0] + (g.d?.[0] ?? 0), M[1] + (g.d?.[1] ?? 0)]
  const gForm = (g: MeetGroup): At => g.form ?? (firstStage ? firstStage.at : ['sign', 0, 0.9])
  // места частиц во встрече — по раскладке acts/solution (пробный кадр с k = 1)
  sol.pose({ t: 0, meet: groups.map((g) => ({ ions: g.ions, at: gAt(g), k: 1 })) })
  type Dock = { p: SolParticle; g: MeetGroup; q: Vec2; j: number }
  const docks: Dock[] = []
  for (const g of groups) {
    const a = gAt(g)
    let j = 0
    for (const x of g.ions) for (const p of sol.all(x.f).slice(x.skip ?? 0, (x.skip ?? 0) + (x.n ?? 1))) docks.push({ p, g, q: [p.x - a[0], p.y - a[1]], j: j++ })
  }
  console.assert(docks.length === groups.reduce((s, g) => s + g.ions.reduce((x, i) => x + (i.n ?? 1), 0), 0), `${sc.id}: частицы встречи`)
  // ионы твёрдого вещества, которые уходят в раствор (Ca²⁺ из мела, Na⁺ из пероксида)
  const released = consumed && !complexMech ? sol.parts.filter((p) => p.src === solidK && !docks.some((d) => d.p === p)) : []
  const REL: Vec2[] = [[box.x - 3.6, 1.1], [box.x + 3.4, -0.7], [box.x - 1.2, 2.0], [box.x + 2.4, 1.6]]
  const relTo: Vec2[] = released.map((_, i) => REL[i % REL.length])

  // ---------------- стадии: частицы на месте встречи
  const items = new Map<string, SolParticle>()
  const itemList: Item[] = []
  const tintOf = (f: string): string | null => {
    for (const s of fx.solutions) for (const i of s.ions) if (clean(i.f) === clean(f) && i.tint) return i.tint
    const an = typeof fx.product.anion === 'string' ? fx.product.anion : fx.product.anion?.f
    if (an && clean(an) === clean(f)) return fx.product.tint ?? null
    return null
  }
  stages.forEach((st, si) => {
    const seen = new Map<string, number>()
    st.items.forEach((s) => {
      const it = parseItem(s), n = seen.get(it.f) ?? 0
      seen.set(it.f, n + 1)
      const key = `${it.f}#${n}`
      let rec = itemList.find((r) => r.key === key && r.last === si - 1)
      if (!rec) {
        const cx = it.f.startsWith('[') ? fin.complex ?? null : null
        const p = new SolParticle(S, it.f, { tint: tintOf(it.f), complex: cx })
        rec = { key: `${key}`, p, f: it.f, first: si, last: si, pos: [], rise: [] }
        itemList.push(rec)
        if (!items.has(key)) items.set(key, p)
      }
      rec.last = si
      const d = st.d ?? [0, 0]
      rec.pos[si] = it.p ? [M[0] + d[0] + it.p[0], M[1] + d[1] + it.p[1]] : [M[0] + d[0], M[1] + d[1]]
      rec.rise[si] = it.rise
    })
  })
  const stageLab: Array<FreeLabel | null> = stages.map((st) => (st.lab && lab(st.lab) ? S.label('', { cls: 'tag', size: 18 }) : null))

  // ---------------- реквизит раствора
  const prodPrecip = fx.sign === 'precipitate' && fin.kind === 'ionicLattice' && fin.habit === 'precipitate'
  const byP = (fx.byproducts ?? []).find((b) => b.sign === 'precipitate') ?? null
  const latOpts = fin.kind === 'ionicLattice' ? { kind: fin.lattice ?? 'schema', ions: fin.ions ?? [], cn: fin.cn ?? null } : null
  const dehyd = fx.sign === 'dehydrate'
  const gel = fx.product.texture === 'gel'
  const pTint = fx.product.tint ?? 'white'
  const precip: Precipitate | null = byP
    ? precipitate(S, { box, tint: byP.tint ?? 'white', texture: byP.texture ?? 'powder', from: M, n: 16, seed: 5, label: byP.f + '↓', filterLabel: byP.filter ? lab('filter') ?? true : undefined })
    : prodPrecip || dehyd || gel
      ? precipitate(S, {
        box, tint: pTint, texture: fx.product.texture ?? 'flakes', from: M, n: gel ? 18 : 14, seed: 7,
        label: prodPrecip ? fx.product.f + '↓' : null, lattice: prodPrecip && latOpts ? { ...latOpts, cn: latOpts.cn as Array<number | null> | null } : null,
      })
      : null
  // твёрдое вещество на дне до реакции: слой своего цвета под кучкой частиц
  const bedBox: Box = solidK >= 0 ? { x: sol.boxes[solidK].x, y: box.y, w: sol.boxes[solidK].w * 0.9, h: box.h } : box
  const bed = solidSrc ? precipitate(S, { box: bedBox, tint: beat.solid?.tint ?? solidSrc.tint ?? 'white', texture: beat.solid?.texture ?? 'powder', n: 9, seed: 11 }) : null
  // газ: сам продукт (силан) или побочный (CO₂)
  const gasF = fx.sign === 'gas' && fin.kind === 'gas' ? fx.product.f : (fx.byproducts ?? []).find((b) => b.sign === 'gas')?.f
  const bub = gasF ? bubbles(S, { box, f: gasF, molecule: beat.gasMol ?? null, n: 10, seed: 13, origin: { x: M[0] - 0.3, spread: 0.8, y: M[1] - 0.2 } }) : null
  const igniteFx = fx.after?.text === 'selfIgnites' ? [0, 1, 2].map(() => flash(S, { color: 0xffb347 })) : []
  const cold = fx.solutions.some((s) => s.cold), conc = fx.solutions.some((s) => s.conc)
  const coolG = cold ? heatGlow(S, { mode: 'cool', box, badge: true }) : null
  const heatG = fx.sign === 'distill' || conc ? heatGlow(S, { mode: fx.sign === 'distill' ? 'heat' : 'release', box, badge: true }) : null
  // приёмник отгонки
  const RB: Box = { x: 7.6, y: -1.5, w: 2.6, h: 2.6 }
  const recv = fx.sign === 'distill' ? solution(S, { sources: [{ f: '', label: lab('receiver') ?? '', sub: null, ions: [] }], box: RB, water: 0, seed: 2 }) : null
  const recvMol = fx.sign === 'distill' ? new SolParticle(S, fx.product.f) : null
  // встреча: подсказки
  const counter = beat.counter ? S.label(beat.counter, { cls: 'tag', size: 19 }) : null
  const dative = complexMech ? [0, 1].map(() => S.arrow({ tone: 'accent', w: 2.5 })) : []

  // ---------------- уравнения
  const spectK = (k: number): Record<string, number> => Object.fromEntries(fx.spectators.map((f) => [clean(f), k]))
  const eqFull = fx.ionicFull ? ionicEquation(S, { full: fx.ionicFull, spectators: fx.spectators, place: 'bottom', titles: false }) : null
  const eqPre = fx.pre ? ionicEquation(S, { net: fx.pre.eq, place: 'bottom' }) : null
  const board = hasNet && fx.ionicFull && fx.ionicNet
    ? ionicEquation(S, { molecular: sc.equation.text, full: fx.ionicFull, net: fx.ionicNet, spectators: fx.spectators, place: { x: 46, y: 540, ax: 0, ay: 1 } })
    : null

  // ---------------- цвет раствора после реакции
  const tinted = (tn: string | null | undefined): boolean => !!tn && tn !== 'white' && tn !== 'colourless'
  const spectTint = fx.solutions.flatMap((s) => s.ions).find((i) => tinted(i.tint) && fx.spectators.some((f) => clean(f) === clean(i.f)))?.tint ?? null
  const startTint = fx.solutions.some((s) => !s.solid && tinted(s.tint))
  const tintAfter: string | null = fx.sign === 'color' ? fx.product.tint ?? null
    : fin.kind === 'solution' ? fin.tint ?? spectTint : spectTint
  const tintChange = fx.sign !== 'dehydrate' && fx.sign !== 'distill' && (fx.sign === 'color' || (startTint && !tinted(tintAfter)) || (!startTint && tinted(tintAfter)) || fx.sign === 'weak' && tinted(tintAfter))

  // ---------------- строение крупно
  const legend = S.label('', { fixed: true, ax: 0, size: 19 })
  const model: ExModel | null = beat.model ?? null
  let big: Struct | null = null
  let bigP: SolParticle | null = null
  const polLabs: Array<{ l: FreeLabel; ai: number }> = []
  let petals: ReturnType<typeof lonePetals> | null = null
  let bigMol: ReturnType<typeof molecule3d> | null = null
  if (model?.kind === 'ion') big = ion3d(S, model.f)
  else if (model?.kind === 'row') big = speciesRow(S, model.species, { gap: 0.8 })
  else if (model?.kind === 'mol') { bigMol = molecule3d(S, compoundIdByFormula(model.f, sc.id) ?? sc.id, { angle: !!model.angle }); big = bigMol }
  else if (model?.kind === 'complex' && fin.complex) bigP = new SolParticle(S, '[Zn(OH)₄]²⁻'.replace('Zn', fin.complex.center.replace(/[⁰-⁹⁺⁻]+$/, '')), { complex: fin.complex })
  const bigBr = bigP ? S.bracket(bigP.atoms, '2−') : null
  // заряд иона — скобкой вокруг всего иона («[Cr₂O₇]²⁻»; был отдельный знак справа, и «²» терялась: ² — не в U+2070…2079)
  const qOf = (f: string): string => (f.match(/[⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻]$/)?.[0] ?? '').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => String('⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c))).replace('⁻', '−').replace('⁺', '+')
  const ionBr = big && model?.kind === 'ion' ? S.bracket(big.atoms, qOf(model.f)) : null
  // степень окисления — чипом над моделью (не на шариках: у Cr сверху стоят O), полной яркости (ревью: «+6 почти невидимы»)
  const oxSpec = model && 'ox' in model ? model.ox : undefined
  const oxLabs: FreeLabel[] = []
  if (big && oxSpec) big.defs.forEach((d) => { if (d.el === oxSpec.el) oxLabs.push(S.label(oxSpec.text, { cls: 'chip', size: 17 })) })
  if (big && model?.kind === 'mol' && model.polarity) big.defs.forEach((d, ai) => { const q = model.polarity?.[d.el]; if (q) polLabs.push({ l: S.label(q, { cls: 'tag', size: 17 }), ai }) })
  if (big && model?.kind === 'ion' && model.lone) {
    const ci = big.defs.findIndex((d) => d.el !== 'O')
    const os = big.defs.filter((d) => d.el === 'O'), c0 = big.defs[ci]
    if (ci >= 0 && os.length) petals = lonePetals(S, { atom: big.atoms[ci], dirs: [[0, 1, 2].map((k) => c0.p[k] - os.reduce((x, o) => x + o.p[k], 0) / os.length)] })
  }
  // итог
  const fb = fin.kind === 'liquid' || fin.kind === 'chain' ? fromFinal(S, sc.id, fin) : null
  // газ в итоге: молекула крупно слева, справа пробирка с пузырьками (и вспышками, если газ сам загорается)
  const gasFin = fin.kind === 'gas'
  const TBg: Box = { x: 3.4, y: -0.95, w: 3.4, h: 3.7 }
  const gasTube = gasFin ? solution(S, { sources: [{ f: '', label: null, ions: [] }], box: TBg, water: 4, seed: 61 }) : null
  const gasBub = gasFin ? bubbles(S, { box: TBg, f: fx.product.f, n: 8, seed: 19, molecule: null }) : null
  const fSol = fin.kind === 'solution'
    ? finalSolution(S, { species: fin.species ?? [], tint: fin.tint ?? null, weak: !!fin.weak, reversible: !!fin.weak, complex: fin.complex ?? null, seed: 21 })
    : null
  const fromSolution = fin.kind === 'ionicLattice' && fin.habit === 'crystalFromSolution'
  const cr = fromSolution && latOpts
    ? crystals(S, { box, tint: fin.tint ?? 'white', glass: clearSolid(sc), shape: fx.product.texture === 'needles' ? 'needle' : 'cube', n: 7, seed: 9, lattice: { ...latOpts, cn: latOpts.cn as Array<number | null> | null } })
    : fin.thenCrystal ? crystals(S, { box: { x: 0, y: -0.2, w: 7.4, h: 5.4 }, tint: fin.tint ?? 'pale-green', shape: 'needle', n: 6, seed: 4 }) : null
  const stm = fromSolution ? steam(S, { box }) : null
  // пробирка итога у осадка: раствор и слой осадка; «послесловие»
  const after = fx.after?.text ?? null
  const twin = after === 'amphoteric' && !!lab('acid') && !!lab('alkali')
  const TB: Box[] = prodPrecip ? (twin ? [{ x: 1.7, y: -1.05, w: 3.0, h: 3.5 }, { x: 5.0, y: -1.05, w: 3.0, h: 3.5 }] : [{ x: 3.2, y: -0.95, w: 3.6, h: 3.7 }]) : []
  const tubeSol = TB.map((b, i) => solution(S, { sources: [{ f: '', label: null, tint: tintAfter, ions: [] }], box: b, water: 4, seed: 30 + i }))
  const tubeP = TB.map((b, i) => precipitate(S, {
    box: b, tint: pTint, texture: fx.product.texture ?? 'flakes', n: 9, seed: 40 + i, label: i === TB.length - 1 ? fx.product.f + '↓' : null,
  }))
  const tubeTo = prodPrecip && (after === 'oxidizesInAir' || after === 'darkensInLight')
    ? precipitate(S, { box: TB[0], tint: fx.after?.to ?? (after === 'darkensInLight' ? 'grey' : 'brown'), texture: fx.product.texture ?? 'flakes', n: 9, seed: 40 })
    : null
  const rain = prodPrecip && after === 'recrystallize'
    ? precipitate(S, { box: TB[0], tint: fx.after?.tint ?? 'golden-yellow', texture: fx.after?.texture ?? 'flakes', n: 12, seed: 47 })
    : null
  const hotG = prodPrecip && (after === 'recrystallize' || after === 'dissolvesHot') ? heatGlow(S, { mode: 'heat', box: TB[0] }) : null
  const coolT = prodPrecip && after === 'recrystallize' ? heatGlow(S, { mode: 'cool', box: TB[0] }) : null
  const drops = TB.map(() => puffs(S, { kind: 'drops', color: 0x8fb8ff, n: 3, size: 0.16, seed: 3 }))
  const lightG = after === 'darkensInLight' ? S.glow(0xfff1a8) : null
  const tubeLabs: Array<FreeLabel | null> = TB.map((_, i) => {
    const key = twin ? (i ? 'alkali' : 'acid') : after === 'amphoteric' ? 'excess' : after === 'oxidizesInAir' ? 'air'
      : after === 'darkensInLight' ? 'light' : after === 'dissolvesHot' || after === 'recrystallize' ? 'hot' : beat.tubeLabel ?? ''
    const l = key ? lab(key) : null
    return l ? S.label(l, { cls: 'tag', size: 18 }) : null
  })
  const coolLab = after === 'recrystallize' && lab('cool') ? S.label(lab('cool') as L10n, { cls: 'tag', size: 18 }) : null
  const halfs = fx.after?.half ? (Array.isArray(fx.after.half) ? fx.after.half : [fx.after.half]) : []
  const halfLab = halfs.length && prodPrecip ? S.label(halfs.map((h) => rich(h)).join('<br>'), { cls: 'muted', size: 17, ax: 0 }) : null
  const fl = after === 'flameColor' ? flame(S, { color: FLAME[(fin.ions ?? [])[0]?.f.replace(/[⁰-⁹⁺⁻]+$/, '') ?? 'Ba'] ?? FLAME.Ba }) : null
  const flLab = fl && lab('flame') ? S.label(lab('flame') as L10n, { cls: 'tag', size: 18 }) : null
  const revTube = beat.revDrop ? solution(S, { sources: [{ f: '', label: null, tint: tintAfter, ions: [] }], box: { x: 4.6, y: -0.6, w: 3.4, h: 3.8 }, water: 4, seed: 51 }) : null
  const revLab = beat.revDrop ? S.label(rich('+ ' + beat.revDrop + ' &nbsp;⇄'), { cls: 'tag', size: 19 }) : null
  const revDrops = beat.revDrop ? puffs(S, { kind: 'drops', color: 0x8fb8ff, n: 3, size: 0.16, seed: 5 }) : null

  // ---------------- проверки химии
  console.assert(!prodPrecip || !!latOpts, `${sc.id}: у осадка есть решётка final`)
  console.assert(fx.spectators.every((f) => sol.parts.some((p) => p.f === clean(f))), `${sc.id}: «зрители» есть в растворе`)

  const ctx: ExchangeCtx = { S, sc, T, fx, fin, beat, sol, M, items, precip, box }
  hooks.setup?.(ctx)

  const tSign = T.at('sign'), tStruct = T.at('structure'), tFinal = T.at('final')
  const dFinal = T.dur('final')
  const filtT: At | null = byP?.filter ? (beat.filterIn === 'sign' ? ['sign', 3.4, 5.2] : ['structure', 0.1, 1.7]) : null
  const solOutAt: At = filtT && filtT[0] === 'structure' ? ['structure', 1.6, 2.3] : ['structure', 0, 0.6]
  const bigIn: At = filtT && filtT[0] === 'structure' ? ['structure', 1.9, 2.9] : ['structure', 0.5, 1.5]

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      if (t < T.at('solutions')) return
      const net = hasNet ? T.win(t, 'net', 0, 0.6, T.dur('net') - 0.6, T.dur('net')) : 0
      if (net > 0) { S.view.zoom = lerp(1, 0.78, net); S.view.x = -3.6 * net }
      const zoomF = fb ? T.win(t, 'final', 0, 0.6) : 0
      const zoomS = fin.kind === 'chain' ? T.seg(t, 'structure', 0, 0.6) : 0
      if (zoomF > 0 || zoomS > 0) S.view.zoom = lerp(1, FIT.zoom, Math.max(zoomF, zoomS))

      // ---- раствор
      const solA0 = 1 - segA(t, solOutAt)
      const solA = solA0 + (fromSolution ? T.win(t, 'final', 0, 0.5, 2.0, 2.6) : 0)
      const kMerge = T.seg(t, 'solutions', 2.4, 4.6)
      const parts = T.seg(t, 'ions', 0, 1.0)
      const dimK = beat.keepSpect ? 0 : T.seg(t, 'meet', (beat.spect ?? [2.6, 3.3])[0], (beat.spect ?? [2.6, 3.3])[0] + 0.7)
      const strK = beat.keepSpect ? 0 : T.seg(t, 'meet', (beat.spect ?? [2.6, 3.3])[1] + 0.7, (beat.spect ?? [2.6, 3.3])[1] + 1.5)
      const hlK = beat.keepSpect ? (hasNet ? T.win(t, 'net', 1.6, 2.2, 3.6, 4.4) : 0) + T.win(t, 'structure', 0.2, 0.8, 1.2, 1.8) : 0
      const tintK = tintChange ? (fx.sign === 'color' ? T.seg(t, 'sign', 0.5, 3.0) : T.seg(t, 'sign', 1.0, 3.2)) : 0
      const evapK = fromSolution ? T.seg(t, 'final', 0.2, 1.9) : 0
      const partsA = fromSolution ? 1 - T.seg(t, 'final', 0, 0.3) : 1
      sol.pose({
        t, a: solA, merge: kMerge, particles: parts * partsA, water: parts, drift: 0.55, labels: T.seg(t, 'ions', 0.8, 1.4) * (beat.keepSpect ? 1 : 1 - T.seg(t, 'sign', 0.6, 1.2)),
        dim: spectK(dimK), strike: spectK(strK), hl: beat.keepSpect ? spectK(hlK) : undefined,
        part: { x: M[0], y: M[1], r: 2.4, k: T.seg(t, 'meet', 0.3, 2.4) * (1 - T.seg(t, 'sign', 2.5, 4.0)) },
        tintTo: tintChange ? tintAfter : undefined, tintK, evap: evapK, level: 1 - 0.75 * evapK, sink: fromSolution ? T.seg(t, 'final', 0.4, 1.9) : 0,
      })
      // подпись кучки твёрдого вещества — только пока её рассматривают (в кучке тесно)
      for (const p of sol.parts) if (p.solid && p.tagA > 0) { p.tagA *= 1 - T.seg(t, 'ions', 3.0, 3.5); p.apply() }
      // встреча: частицы подходят (по одному — со сдвигом), светятся и сливаются
      for (const d of docks) {
        const g = d.g, k0 = g.k ?? [0.3, 2.6], st = (g.stagger ?? 0) * Math.max(0, d.j - 0) * (d.j > 0 ? 1 : 0)
        const span = Math.max(1.0, (k0[1] - k0[0]) - (g.stagger ?? 0) * (docks.filter((x) => x.g === g).length - 1))
        const k = T.seg(t, 'meet', k0[0] + st, k0[0] + st + span)
        if (k <= 0) continue
        const fm = segA(t, gForm(g)), a = gAt(g), sh = 1 - 0.3 * fm
        const p = d.p
        p.x = lerp(p.x, a[0] + d.q[0] * sh, ease(k)); p.y = lerp(p.y, a[1] + d.q[1] * sh, ease(k))
        p.hot = Math.max(p.hot, Math.min(1, k * 3) * (1 - seg(fm, 0.3, 0.8)))
        p.a *= 1 - seg(fm, 0.45, 1); p.s *= lerp(1, 0.75, fm); p.strike = 0; p.tagA *= 1 - clamp(Math.sin(Math.PI * k) * 3)
        p.apply()
      }
      // ионы твёрдого вещества уходят в раствор
      released.forEach((p, i) => {
        const k = T.seg(t, 'sign', 0.6 + 0.25 * i, 2.6 + 0.25 * i)
        if (k <= 0) return
        p.x = lerp(p.x, relTo[i][0] + 0.15 * Math.sin(t * 0.5 + i), k); p.y = lerp(p.y, relTo[i][1] + 0.1 * Math.sin(t * 0.4 + i * 2), k)
        p.apply()
      })
      // стадии
      const sAt = stages.map((st) => at(st.at))
      for (const r of itemList) {
        const [a0, a1] = sAt[r.first]
        let A = seg(t, a0, a1) * solA0
        if (r.last + 1 < stages.length) A *= 1 - seg(t, sAt[r.last + 1][0], sAt[r.last + 1][1])
        let cur = r.first
        for (let si = r.first; si <= r.last; si++) if (t >= sAt[si][0]) cur = si
        const prev = cur > r.first ? r.pos[cur - 1] : null, here = r.pos[cur] as Vec2
        const km = prev ? seg(t, sAt[cur][0], sAt[cur][1]) : 1
        let x = prev ? lerp(prev[0], here[0], km) : here[0], y = prev ? lerp(prev[1], here[1], km) : here[1]
        const nx = r.last + 1 < stages.length ? sAt[r.last + 1] : null
        let tagK = seg(t, lerp(a0, a1, 0.6), a1) * (nx ? 1 - seg(t, nx[0], lerp(nx[0], nx[1], 0.35)) : 1)
        if (r.rise[cur]) { const kr = seg(t, sAt[cur][0] + 0.5, sAt[cur][0] + 2.4); y += 2.1 * kr; tagK *= 1 - seg(kr, 0, 0.25); A *= 1 - seg(t, sAt[cur][0] + 1.3, sAt[cur][0] + 2.1) }
        // отгонка: кислота улетает в приёмник
        if (recvMol && r.f === fx.product.f) { const kd = T.seg(t, 'sign', 1.4, 4.2); x = lerp(x, RB.x, ease(kd)); y = lerp(y, RB.y, ease(kd)) + 2.6 * Math.sin(Math.PI * kd); A *= 1 - T.seg(t, 'sign', 4.0, 4.4) }
        const p = r.p
        p.x = x + 0.06 * Math.sin(t * 0.7 + r.first); p.y = y + 0.05 * Math.sin(t * 0.6 + r.last); p.z = 0.2
        p.a = A; p.s = sol.scale; p.yaw = 0.4 + 0.35 * t; p.pitch = 0.3; p.hot = 0.6 * (1 - km) * A; p.strike = 0
        p.labA = 1; p.haloA = 1; p.tagA = (itemList.filter((o) => o.f === r.f && o.first <= cur && o.last >= cur)[0] === r ? 1 : 0) * tagK
        p.apply()
      }
      stages.forEach((st, si) => {
        const l = stageLab[si]
        if (!l || !st.lab) return
        const a1 = sAt[si][1], next = sAt[si + 1]
        l.html = S.txt(lab(st.lab) ?? '')
        l.x = M[0] + (st.d?.[0] ?? 0); l.y = M[1] + 1.25; l.a = seg(t, a1 - 0.2, a1 + 0.3) * (next ? 1 - seg(t, next[0], next[0] + 0.5) : 1)
      })
      // твёрдое вещество на дне
      if (bed) {
        const out = consumed ? T.seg(t, 'sign', 0.5, 3.4) : 0
        bed.pose({ t, a: T.seg(t, 'solutions', 0, 0.5) * (1 - 0.45 * parts) * (1 - out) * solA0, form: 1, fall: 1 })
      }
      // признак реакции
      if (precip) {
        const f0 = byP || !dehyd ? 0.3 : 0.6
        const form = T.seg(t, 'sign', f0, f0 + 1.3), fall = gel ? 0.18 * T.seg(t, 'sign', 1.6, 3.4) : T.seg(t, 'sign', f0 + 0.6, f0 + 3.4)
        const out = filtT ? segA(t, filtT) : 0
        const zoom = prodPrecip ? T.seg(t, 'structure', 0, 1.4) : 0
        const hl1 = latOpts && latOpts.kind !== 'schema' ? T.win(t, 'structure', 2.6, 3.1, beat.hlOther ? 3.7 : 4.8, beat.hlOther ? 4.0 : 5.3) : 0
        const hl2 = latOpts && latOpts.kind !== 'schema' && beat.hlOther ? T.win(t, 'structure', 4.0, 4.4, 4.9, 5.3) : 0
        const lat = precip.lattice
        const other = lat && hl2 > 0 ? lat.parts.findIndex((q, i) => i !== lat.hlCenter && q.role !== lat.parts[lat.hlCenter]?.role && q.nb.length >= Math.max(...(latOpts?.cn ?? [0]).map((x) => x ?? 0)) - 4) : -1
        const zoomAt: Vec2 = t >= tFinal ? [lerp(0, TB.length > 1 ? -4.2 : -3.1, T.seg(t, 'final', 0, 1.0)), 0.25] : [0, 0.25]
        precip.pose({
          t, a: prodPrecip ? 1 : solA, form, fall, zoom, out, label: 1 - zoom,
          zoomAt, latticePose: { hl: Math.max(hl1, hl2), hlPart: hl2 > 0 && other >= 0 ? other : undefined, scale: t >= tFinal ? lerp(1, TB.length > 1 ? 0.8 : 0.9, T.seg(t, 'final', 0, 1.0)) : undefined },
        })
        if (prodPrecip) {
          legend.html = precip.legend(S.theme) + (latOpts?.kind === 'schema' ? `&nbsp;&nbsp;=&nbsp;&nbsp;${(fin.ions ?? []).map((i) => i.n).join(' : ')}` : '')
          legend.x = 62; legend.y = 508; legend.a = T.seg(t, 'structure', 1.2, 1.8)
        }
      }
      if (bub) {
        const tb = Math.max(0, t - tSign - 0.6)
        const rate = T.seg(t, 'sign', 0.6, 1.6) * (1 - T.seg(t, 'structure', 0, 0.5)) * (1 - 0.5 * (hasNet ? T.seg(t, 'net', 0, 1) : 0))
        bub.pose({ t: tb, a: solA0, rate, label: T.seg(t, 'sign', 1.2, 1.8), carrier: T.win(t, 'sign', 0.8, 1.4, T.dur('sign') - 1.4, T.dur('sign') - 0.7) })
        igniteFx.forEach((f, i) => {
          const per = 1.3, ph = ((tb + i * 0.43) % per) / per, on = rate > 0.3 ? 1 : 0
          f.pose({ x: M[0] - 1.2 + i * 1.2, y: boxTop(box) + 0.2, f: on * Math.sin(Math.PI * clamp(ph * 3)) * solA, size: 0.9 })
        })
      }
      // холод и тепло: свечение, значок — пока на него смотрят в шаге solutions (дальше там частицы и уравнение)
      if (coolG) coolG.pose({ t, k: T.seg(t, 'solutions', 3.4, 4.6) * (1 - T.seg(t, 'sign', 3.5, 4.5)) * 0.8 * solA0, badge: T.win(t, 'solutions', 3.8, 4.4, T.dur('solutions') - 0.3, T.dur('solutions') + 0.3) })
      if (heatG) {
        const dist = fx.sign === 'distill'
        const k = dist ? T.win(t, 'sign', 0.4, 1.2) * (1 - T.seg(t, 'structure', 0, 0.6)) : T.seg(t, 'solutions', 3.6, 4.8) * (1 - T.seg(t, 'meet', 3.0, 4.0))
        heatG.pose({ t, k: k * solA0, badge: dist ? k : T.win(t, 'solutions', 3.9, 4.5, T.dur('solutions') - 0.3, T.dur('solutions') + 0.3) })
      }
      if (recv && recvMol) {
        const ka = T.seg(t, 'sign', 1.0, 1.6) * (1 - T.seg(t, 'structure', 0, 0.6))
        recv.pose({ t, a: ka, particles: 0, water: 0, cloudLabels: 1 })
        const kin = T.seg(t, 'sign', 4.0, 4.4) * ka
        recvMol.x = RB.x; recvMol.y = RB.y + 0.2; recvMol.z = 0.2; recvMol.a = kin; recvMol.s = 0.85; recvMol.yaw = 0.4 + 0.3 * t; recvMol.pitch = 0.3
        recvMol.hot = 0; recvMol.strike = 0; recvMol.labA = 1; recvMol.haloA = 1; recvMol.tagA = 1; recvMol.apply()
      }
      if (counter) {
        counter.x = M[0]; counter.y = M[1] + 1.95; counter.a = T.seg(t, 'meet', 2.6, 3.2) * (1 - T.seg(t, 'sign', 2.0, 2.6))
      }
      if (dative.length) {
        const kz = T.win(t, 'meet', 3.0, 3.6, 6.4, 7.0)
        docks.filter((d) => d.p.f === 'OH⁻').slice(2).forEach((d, i) => {
          const ar = dative[i], c = docks.find((x) => x.p.f !== 'OH⁻')?.p
          if (!ar || !c) return
          ar.x0 = d.p.x; ar.y0 = d.p.y; ar.x1 = c.x; ar.y1 = c.y; ar.gap0 = d.p.R + 0.05; ar.gap1 = c.R + 0.05; ar.bend = 0.25
          ar.a = kz; ar.k = T.seg(t, 'meet', 3.0, 3.8)
        })
      }
      // уравнения
      if (eqFull) eqFull.pose({ a: solA, full: T.seg(t, 'ions', 1.6, 2.2) * (1 - (eqPre ? T.seg(t, 'meet', 1.6, 2.2) : 0)) * (1 - T.seg(t, 'sign', 3.8, 4.4) * (hasNet ? 1 : 0)), strike: eqPre ? 0 : strK })
      if (eqPre) eqPre.pose({ a: solA, net: T.seg(t, 'meet', 2.2, 2.8) * (1 - T.seg(t, 'sign', 0.4, 1.0)), hl: T.seg(t, 'meet', 2.8, 3.3) })
      if (board && net > 0) board.pose({ a: net, molecular: T.seg(t, 'net', 0.2, 0.6), full: T.seg(t, 'net', 0.6, 1.0), strike: T.seg(t, 'net', 1.1, 1.9), net: T.seg(t, 'net', 1.9, 2.4), hl: T.seg(t, 'net', 2.5, 3.0) })

      // ---- строение крупно
      const tsl = Math.max(0, t - tStruct)
      const bigA = segA(t, bigIn) * (gasFin ? 1 : 1 - T.seg(t, 'final', 0, 0.5))
      if (big && bigA > 0) {
        const kL = gasFin ? T.seg(t, 'final', 0, 1.0) : 0
        const sc0 = model?.scale ?? (model?.kind === 'row' ? 1.25 : model?.kind === 'mol' ? big.fit * (model.angle ? 1.0 : 1.3) : big.defs.length > 6 ? 1.15 : 1.5)
        const pose = {
          c: [lerp(0, -3.0, kL), lerp(0.05, 0.25, kL), 0] as number[], yaw: (model?.kind === 'mol' && model.angle ? 0.35 : -0.5) + 0.16 * tsl,
          pitch: model?.kind === 'row' ? 0.25 : 0.35, a: bigA, scale: sc0 * lerp(1, 0.8, kL), labels: 1, tags: model?.kind === 'ion' ? 0 : 1,
        }
        if (bigMol && model?.kind === 'mol' && model.angle) bigMol.pose({ ...pose, angle: T.win(t, 'structure', 2.4, 3.0, 3.9, 4.3) })
        else big.pose(pose)
        if (ionBr) ionBr.a = bigA * T.seg(t, 'structure', 1.0, 1.6)
        const top = Math.max(...big.atoms.map((q) => q.y + q.r))
        let oi = 0
        big.defs.forEach((d, ai) => {
          if (!oxSpec || d.el !== oxSpec.el) return
          const l = oxLabs[oi++]
          l.x = big!.atoms[ai].x; l.y = top + 0.5; l.a = bigA * T.seg(t, 'structure', 1.6, 2.2)
        })
        // заряды δ — от центра молекулы наружу (после дуги угла)
        const mx = big.atoms.reduce((x, q) => x + q.x, 0) / big.atoms.length, my = big.atoms.reduce((x, q) => x + q.y, 0) / big.atoms.length
        for (const { l, ai } of polLabs) {
          const A = big.atoms[ai], dx = A.x - mx, dy = A.y - my, L = Math.hypot(dx, dy)
          const ux = L > 0.15 ? dx / L : 0.7, uy = L > 0.15 ? dy / L : 0.7
          l.x = A.x + ux * (A.r + 0.3); l.y = A.y + uy * (A.r + 0.3); l.a = bigA * T.win(t, 'structure', 4.3, 4.8, T.dur('structure') - 0.5, T.dur('structure'))
        }
        if (petals) petals.frame(T.seg(t, 'structure', 2.6, 3.4), { a: bigA, yaw: -0.5 + 0.22 * tsl, pitch: 0.35 })
      }
      if (bigP && bigA > 0) {
        bigP.x = 0; bigP.y = 0.35; bigP.z = 0.3; bigP.a = bigA; bigP.s = 2.3; bigP.yaw = -0.4 + 0.25 * tsl; bigP.pitch = 0.35
        bigP.hot = 0; bigP.strike = 0; bigP.labA = 1; bigP.haloA = 1; bigP.tagA = 0; bigP.apply()
        if (bigBr) bigBr.a = bigA * T.seg(t, 'structure', 2.0, 2.6)
      }
      // цепь: растёт в structure и остаётся в итоге
      if (gasTube && gasBub) {
        const k = T.seg(t, 'final', 0.6, 1.3)
        gasTube.pose({ t, a: k, particles: 0, water: k })
        gasBub.pose({ t: Math.max(0, t - tFinal - 0.8), a: k, rate: T.seg(t, 'final', 0.9, 1.8), label: T.seg(t, 'final', 1.4, 2.0), carrier: 0 })
        igniteFx.forEach((f, i) => {
          const ph = ((t - tFinal + i * 0.47) % 1.4) / 1.4
          f.pose({ x: TBg.x - 0.9 + i * 0.9, y: boxTop(TBg) + 0.3, f: T.seg(t, 'final', 1.8, 2.2) * Math.sin(Math.PI * clamp(ph * 3)), size: 0.85 })
        })
      }
      if (fb && fin.kind === 'chain') fb.pose({ tl: tsl, a: T.seg(t, 'structure', 0.4, 1.4), grow: T.lin(t, 'structure', 0.6, 4.0) })
      else if (fb && t >= tFinal) fb.pose({ tl: Math.max(0, t - tFinal), a: T.seg(t, 'final', 0.2, 1.0) })

      // ---- итог
      const tfl = Math.max(0, t - tFinal)
      if (fSol) {
        fSol.pose({ t, a: T.seg(t, 'final', 0, 0.6), labels: T.seg(t, 'final', 0.6, 1.2) })
        if (coolG && fin.weak) coolG.pose({ t, k: T.seg(t, 'final', 1.0, 2.0) * 0.8, badge: T.win(t, 'final', 1.4, 2.0, dFinal - 0.6, dFinal) })
      }
      if (cr) {
        const grow = fromSolution ? T.seg(t, 'final', 1.0, 2.4) : T.seg(t, 'final', 3.6, 5.0)
        const crZ = fromSolution ? T.seg(t, 'final', 2.2, 3.4) : 0
        cr.pose({ t, a: fromSolution ? 1 : T.seg(t, 'final', 3.4, 3.8), grow, zoom: crZ, zoomAt: [beat.revDrop || fl ? -2.6 : 0, 0.25], keep: !!beat.revDrop })
        if (fromSolution) { legend.html = cr.legend(S.theme) + `&nbsp;&nbsp;=&nbsp;&nbsp;${(fin.ions ?? []).map((i) => i.n).join(' : ')}`; legend.x = 62; legend.y = 508; legend.a = T.seg(t, 'final', 2.8, 3.3) }
      }
      if (stm) stm.pose({ t: tfl, k: T.win(t, 'final', 0.2, 0.7, 1.8, 2.4), level: 1 - 0.75 * evapK, label: T.win(t, 'final', 0.8, 1.2, 1.8, 2.3) })
      if (revTube && revLab && revDrops) {
        const k = T.seg(t, 'final', 2.8, 3.3), flip = T.seg(t, 'final', 3.9, 5.0)
        const back = fx.solutions.find((s) => tinted(s.tint))?.tint ?? null
        revTube.pose({ t, a: k, particles: 0, water: k, tint: tintAfter, tintTo: back, tintK: flip })
        revDrops.pose({ x: 4.6, y: 0.9, t: tfl, k: T.win(t, 'final', 3.2, 3.5, 4.4, 4.8), w: 0.4, h: 1.4 })
        revLab.x = 4.6; revLab.y = -3.0; revLab.a = k
      }
      if (fl) {
        const k = T.seg(t, 'final', 3.2, 3.8)
        fl.pose({ x: 4.8, y: -1.9, t, k, h: 2.4 })
        if (flLab) { flLab.x = 4.8; flLab.y = -2.6; flLab.a = k }
      }
      // осадок в пробирке и «послесловие»
      TB.forEach((b, i) => {
        const k = T.seg(t, 'final', 0.6, 1.3)
        if (k <= 0) return
        tubeSol[i].pose({ t, a: k, particles: 0, water: k })
        let out = 0
        if (after === 'amphoteric') out = T.seg(t, 'final', 3.0, 5.0)
        if (after === 'recrystallize') out = T.seg(t, 'final', 1.8, 3.2)
        if (after === 'dissolvesHot') out = T.seg(t, 'final', 2.0, 4.2)
        const toK = tubeTo ? T.seg(t, 'final', 2.4, 4.6) : 0
        tubeP[i].pose({ t, a: k * (1 - out) * (1 - toK), form: 1, fall: beat.milk ? 0.25 : 1, label: 1 })
        if (tubeTo && i === 0) tubeTo.pose({ t, a: k * toK, form: 1, fall: 1 })
        if (after === 'amphoteric') drops[i].pose({ x: b.x, y: boxTop(b) - 0.6, t: tfl, k: T.win(t, 'final', 2.2, 2.6, 3.8, 4.3), w: 0.5, h: 1.6 })
        const l = tubeLabs[i]
        if (l) { l.x = b.x; l.y = boxBottom(b) - 0.42; l.a = T.seg(t, 'final', 1.8, 2.4) * (after === 'recrystallize' ? 1 - T.seg(t, 'final', 3.0, 3.4) : 1) }
      })
      if (lightG && TB[0]) { lightG.x = TB[0].x - 0.6; lightG.y = boxTop(TB[0]) + 0.2; lightG.z = 1.5; lightG.s = 3.2; lightG.a = 0.75 * T.win(t, 'final', 1.8, 2.4, dFinal - 0.6, dFinal) }
      if (halfLab && TB[0]) { halfLab.x = TB[0].x + TB[0].w / 2 + 0.25; halfLab.y = boxTop(TB[0]) - 0.6; halfLab.a = T.seg(t, 'final', 3.0, 3.6) }
      if (hotG && TB[0]) hotG.pose({ t, badge: 0, k: T.win(t, 'final', 1.4, 2.0, after === 'recrystallize' ? 3.0 : dFinal - 0.5, after === 'recrystallize' ? 3.5 : dFinal) })
      if (coolT && TB[0]) coolT.pose({ t, badge: 0, k: T.win(t, 'final', 3.4, 4.0, dFinal - 0.5, dFinal) })
      if (coolLab && TB[0]) { coolLab.x = TB[0].x; coolLab.y = boxBottom(TB[0]) - 0.42; coolLab.a = T.seg(t, 'final', 3.5, 4.0) }
      if (rain) rain.pose({ t, a: T.seg(t, 'final', 3.6, 4.0), form: T.seg(t, 'final', 3.6, 4.6), fall: T.lin(t, 'final', 3.9, dFinal) })
      hooks.frame?.(t, ctx)
    },
  }
}

const gen: SceneGenerator = (S, sc, T) => buildExchange(S, sc, T)
export default gen
