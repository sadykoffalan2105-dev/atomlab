// Архетип ionicFromElements (director §3.3, эталон scenes/nacl.ts): ионное вещество из простых веществ — сцены групп
// G03–G05. Три уровня по очереди: шарики (кусочек металла + молекулы / капля / кристалл неметалла) → электроны (полные
// схемы одного атома металла и неметалла; переход e⁻ на схемах для 1 : 1, иначе вся формульная единица в валентном
// режиме, электроны по одному, доска полуреакций и счётчик «отдано = принято») → вещество (ионы честных размеров →
// фрагмент решётки по final.lattice, подсветка соседей по final.cn, легенда; «Итог» — кусочек вещества своего цвета).
// Всё — из сценария: focus (metal, nonmetal, extraCations, electrons, halfReactions, metalSource, fromInner, bondKept),
// final (lattice, cn, ions, tint), шаги, chips / notes (HUD — сам mount), unique.beat. Уникальный момент: общие
// механизмы — здесь (таблица BEATS), особое — в scenes/<id>.ts через buildIonic(S, sc, T, hooks).
import { chargeOf, clamp, elStyle, lerp, plural, rich, seg, shellsOf } from '../engine'
import type { Atom, L10n, Scenario, SceneGenerator, SceneRuntime, Stage, Stick, Timeline, Vec2 } from '../engine'
import { atomicRadiusPm, covalentRadiusPm, ionicRadiusPm } from '../../../chemistry/data/atomicData'
import type { ElementSymbol } from '../../../chemistry/data/atomicData'
import { labelComplete, labelIon, labelLack, labelOuter, schemeAtom, unitLayout } from '../acts/atoms'
import type { EGroup, SchemeAtom } from '../acts/atoms'
import { AtomAcceptor, electronTransfer, keptBond } from '../acts/transfer'
import type { Acceptor, Donor, ElectronTransfer } from '../acts/transfer'
import { sharedPairs } from '../acts/covalent'
import type { SharedPairs } from '../acts/covalent'
import { balanceBoard, oxChips } from '../acts/redox'
import type { BalanceBoard, BalanceRow, OxChips } from '../acts/redox'
import { attraction } from '../acts/marks'
import { FLAME, flame, flash, puffs, sample } from '../acts/props'
import type { Flame, Flash, Puffs, Sample, SampleShape } from '../acts/props'
import { horseMagnet } from '../acts/props2'
import type { HorseMagnet } from '../acts/props2'
import { FIT, ionicLattice } from '../structures'
import type { IonicLattice } from '../structures'

// ================================================================ данные сценария
export type IonAtomSpec = {
  el: string
  mode: 'full' | 'core' | 'valence'
  shells: number[]
  n: number
  ion: { f: string; shells?: number[] }
  gives?: number
  takes?: number
  fromInner?: number
  source?: { f: string; kind: 'molecule' | 'ring' | 'solid' | 'liquid'; bondOrder?: number }
  bondKept?: { order: number } | null
}
export type IonicFocus = {
  metal: IonAtomSpec
  nonmetal: IonAtomSpec
  extraCations?: Array<{ f: string; n: number; shells: number[]; gives: number; fromInner?: number }>
  electrons: number
  halfReactions: string[]
  dEN: number
  covalentNote?: boolean
  metalSource?: { kind: 'solid' | 'liquid' }
}
export type IonicFinal = {
  kind: 'ionicLattice'
  lattice: string
  gen?: string
  cn: [number | null, number | null]
  ions: Array<{ f: string; n: number }>
  habit?: string
  tint?: string
}

// ================================================================ уникальные моменты: общие механизмы
/** параметры механизмов уникального момента (по unique.beat) */
export type IonicBeat = {
  /** «Итог»: язычок пламени цвета соли металла (FLAME[металл]) над кусочком вещества */
  flame?: boolean
  /** «Итог»: капли воды падают на кристаллы и впитываются (тянут воду из воздуха) */
  drops?: boolean
  /** реагенты: цветной пар над твёрдым неметаллом; гаснет вместе с реагентами */
  vapor?: number
  /** вспышка: шаг, момент (секунды в шаге; 'land' — посадка последнего электрона), цвет, диаметр */
  flash?: { step: string; at: number | 'land'; color: number; size?: number }
  /** решётка: после соседей главного иона — соседи иона другого знака («соседей: 8», потом «соседей: 4») */
  hlOther?: boolean
  /** ions: подпись суммы зарядов «+2 − 1 − 1 = 0» */
  sumCharges?: boolean
  /** ions: чипы степеней окисления над ионами (гидриды, пероксид) */
  oxChips?: boolean
  /** shells: подпись «6 слоёв, 56 электронов» над атомом металла */
  shellCount?: boolean
  /** transfer: над металлом «слой из 18 — на месте» (предпоследний слой цел) */
  penultStays?: boolean
  /** transfer: оставшаяся внешняя пара металла светится (PbO: из четырёх уходят два) */
  pairStays?: boolean
  /** ions: крупные стрелки притяжения (2+ и 2−) */
  bigPull?: boolean
  /** «Итог»: вид кусочка и смена цвета (from → final.tint; hot — цвет при нагревании и обратно) */
  sample?: { shape?: SampleShape; from?: string; hot?: string; metallic?: boolean }
  /** «Итог»: капля воды на кристалл → пузырьки газа ↑ с формулой */
  gasOut?: string
  /** «Итог»: дым над кристаллом (цвет) */
  smoke?: number
  /** решётка: число слоёв (слоистые) */
  layers?: number
  /** ions: схема атома-сравнения рядом с ионом (NaH: He рядом с H⁻) */
  twin?: { el: string; near: 'metal' | 'nonmetal' }
  /** ions: облако аниона стянуто к маленькому катиону (BeO) */
  cloudPull?: boolean
  /** «Итог»: справа модель димера M₂X₆ (AlCl₃ в паре) */
  dimer?: boolean
  /** «Итог»: над кусочком — обратная реакция при сильном нагреве (HgO → Hg + O₂) */
  reverse?: boolean
  /** «Итог»: рядом с кусочком — второй, с примесью (корунд + Cr³⁺ → рубин): цвет и ион примеси */
  doped?: { tint: string; ion: string }
  /** «Итог»: подковообразный магнит над горкой, крупинки подпрыгивают к полюсам (Fe₃O₄) */
  magnet?: boolean
}

/** механизмы по unique.beat (director §6 и записки групп G03–G05) */
const BEATS: Readonly<Record<string, IonicBeat>> = {
  // G03
  fourthShellK: { flame: true },
  twoToTwoCl: { sumCharges: true, hlOther: true, drops: true },
  fullShell18: { penultStays: true },
  innerElectronCu: { smoke: 0xa0703a },
  sixShellsBa: { shellCount: true },
  sandwichLayers: { layers: 2 },
  violetVaporGone: { vapor: 0x9a5ae0 },
  twoHydrides: { oxChips: true, gasOut: 'H₂' },
  bromineDrop: { flash: { step: 'transfer', at: 0.6, color: 0xffa040, size: 3.4 } },
  hydrideHe: { twin: { el: 'He', near: 'nonmetal' } },
  palePinkMn: { penultStays: true, layers: 2 },
  tinyLi: { flame: true, drops: true },
  hydrideMinus1: { oxChips: true },
  // G04
  redToBlack: { sample: { shape: 'wire', from: 'red-brown', metallic: true } },
  doubleChargePull: { bigPull: true },
  yellowWhenHot: { sample: { shape: 'heap', hot: 'yellow' } },
  whiteFlashMg: { flash: { step: 'transfer', at: 'land', color: 0xf4f6ff, size: 4.6 } },
  twoNaOneS: { sumCharges: true },
  onlyLiOxide: { flame: true },
  flashZnS: { flash: { step: 'reactants', at: 3.4, color: 0x9be86a, size: 4.4 } },
  galenaCubes: { sample: { shape: 'cubes', metallic: true } },
  lithargeLayers: { pairStays: true, layers: 2 },
  lavoisierHgO: { reverse: true },
  cn48: { hlOther: true },
  tinyBe: { cloudPull: true },
  copperPlus1: { penultStays: true, sample: { shape: 'cubes', metallic: true } },
  // G05
  sixElectronsRuby: { doped: { tint: 'red', ion: 'Cr³⁺' } },
  cl2TakesThree: { smoke: 0x8a5a3c },
  dimerVapor: { dimer: true },
  hydrolysisSmell: { gasOut: 'H₂S' },
  oxMinus1: { oxChips: true },
  violetScales: { layers: 2 },
  twelveElectrons: { gasOut: 'CH₄' },
  sixToTwoP: { gasOut: 'PH₃' },
  // Fe₃O₄: «притягивается магнитом» — реквизитом, не только чипом (ревью О3)
  twoIronIons: { magnet: true },
}

// ================================================================ подписи
const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
const shellsCount = (n: number, z: number): L10n => L3(
  `${n} ${plural(n, 'слой', 'слоя', 'слоёв')}, ${z} ${plural(z, 'электрон', 'электрона', 'электронов')}`,
  `${n} ta qavat, ${z} ta elektron`, `${n} shells, ${z} electrons`)
const neighbours = (n: number): L10n => L3(`соседей: ${n}`, `qoʻshnilar: ${n} ta`, `neighbours: ${n}`)
const penultStays = (n: number): L10n => L3(`слой из ${n} — на месте`, `${n} elektronli qavat joyida`, `the ${n}-electron shell stays`)
const LIKE_HE = L3('как у гелия', 'geliydagidek', 'like helium')

// ================================================================ размеры
/** честный радиус шарика (единицы сцены): 0,0047 · пм (атом — атомный радиус, ион — радиус Шеннона); не меньше 0,2,
 *  чтобы подпись иона читалась (Be²⁺, Al³⁺) */
export function honestR(el: string, z: number): number {
  let pm: number | null
  try { pm = z === 0 ? atomicRadiusPm(el as ElementSymbol) : ionicRadiusPm(el as ElementSymbol, z) } catch { pm = null }
  if (pm == null) {
    let cov = 100
    try { cov = covalentRadiusPm(el as ElementSymbol) } catch { /* нет в таблице */ }
    pm = z < 0 ? cov + 45 * Math.abs(z) : z > 0 ? cov * 0.62 : cov
  }
  return Math.max(0.2, 0.0047 * pm)
}
/** элемент одноатомного иона: «Fe³⁺» → «Fe» */
const elOf = (f: string): string => f.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻₀-₉]+/g, '')
/** полуреакция «Cl⁰ + 1e⁻ → Cl⁻ | ×2» → текст и множитель */
function parseHalf(s: string): { text: string; mult: number } {
  const m = /^(.*?)\s*\|\s*×\s*(\d+)\s*$/.exec(s)
  return m ? { text: m[1], mult: Number(m[2]) } : { text: s, mult: 1 }
}

// ================================================================ хуки особых сцен
export type IonicCtx = {
  S: Stage
  sc: Scenario
  T: Timeline
  f: IonicFocus
  fin: IonicFinal
  beat: IonicBeat
  /** pair — 1 : 1 на полных схемах (как NaCl); unit — формульная единица в валентном режиме */
  mode: 'pair' | 'unit'
  /** главные атомы уровня «электроны» (шаг shells; в режиме pair — до решётки) */
  mM: SchemeAtom
  nM: SchemeAtom
  /** формульная единица (unit): металлы (extraCations — первыми) и неметаллы */
  metals: SchemeAtom[]
  nonmetals: SchemeAtom[]
  tx: ElectronTransfer
  board: BalanceBoard | null
  lat: IonicLattice
  smp: Sample
  /** где кусочек вещества на «Итоге» (единицы сцены при zoom 0,8) */
  samplePos: Vec2
  /** реагенты: шарики кусочка металла и неметалла (без главных), палочки неметалла; центры групп */
  react: { metal: Atom[]; non: Atom[]; sticks: Stick[]; gm: Vec2; gn: Vec2 }
}
export type IonicHooks = {
  /** поправить механизмы уникального момента */
  beat?: IonicBeat
  /** после сборки: свои актёры обёртки */
  setup?(c: IonicCtx): void
  /** в кадре, после общего кадра */
  frame?(t: number, c: IonicCtx): void
}

// ================================================================ генератор
export function buildIonic(S: Stage, sc: Scenario, T: Timeline, hooks: IonicHooks = {}): SceneRuntime {
  const f = sc.focus as unknown as IonicFocus
  const fin = sc.final as unknown as IonicFinal
  const beat: IonicBeat = { ...(BEATS[sc.unique.beat] ?? {}), ...hooks.beat }
  const M = f.metal, N = f.nonmetal, extra = f.extraCations ?? []
  const zM = chargeOf(M.ion.f), kept = !!N.bondKept
  const zN = kept ? -1 : chargeOf(N.ion.f)
  const mode: 'pair' | 'unit' = M.n === 1 && N.n === 1 && !extra.length && !kept ? 'pair' : 'unit'
  console.assert(['reactants', 'shells', 'transfer', 'ions', 'lattice', 'final'].every((id) => T.has(id)), `${sc.id}: шаги архетипа`)

  // --- наука (CONTRACT §2): слои, «отдано = принято», заряды
  const given = (M.gives ?? 0) * M.n + extra.reduce((s, x) => s + x.gives * x.n, 0)
  const taken = (N.takes ?? 0) * N.n
  console.assert(given === taken && given === f.electrons, `${sc.id}: отдано ${given}, принято ${taken}, focus.electrons ${f.electrons}`)
  console.assert(shellsOf(M.el).join() === M.shells.join() && shellsOf(N.el).join() === N.shells.join(), `${sc.id}: слои атомов = CONTRACT §2`)
  console.assert(!M.ion.shells || shellsOf(M.el, zM).join() === M.ion.shells.join(), `${sc.id}: слои ${M.ion.f} = ${shellsOf(M.el, zM).join(', ')}`)
  console.assert(kept || !N.ion.shells || shellsOf(N.el, zN).join() === N.ion.shells.join(), `${sc.id}: слои ${N.ion.f}`)
  console.assert(zM === (M.gives ?? 0) && (kept || -zN === (N.takes ?? 0)), `${sc.id}: заряды ионов = отданным / принятым электронам`)
  const et = sc.checks?.electronsTransferred
  console.assert(et === undefined || et === f.electrons * (sc.products[0]?.n ?? 1), `${sc.id}: checks.electronsTransferred ${et}`)

  // ---------------------------------------------------------------- реагенты (шарики)
  const RZ = 1.3, XM = -3.15, XN = 3.15, Y0 = 0.3
  const GM: Vec2 = [-3.85, 0.25], GN: Vec2 = [3.35, 0.25]
  const rpM = Math.min(0.56, elStyle(M.el).r * 0.62), ddM = 2 * rpM * 0.97
  const liquidMetal = f.metalSource?.kind === 'liquid'
  // кусочек металла: шесть шариков вокруг седьмого; главный — правый (смотрит на неметалл)
  const hexM: Vec2[] = [[0, 0], ...[0, 60, 120, 180, 240, 300].map((d): Vec2 => [Math.cos((d * Math.PI) / 180) * ddM, Math.sin((d * Math.PI) / 180) * ddM * (liquidMetal ? 0.8 : 1)])]
  const MAIN_M = 1
  const metalBalls: Atom[] = hexM.slice(0, -1).map(() => S.atom(M.el))
  // неметалл по source.kind
  const src = N.source ?? { f: N.el + '₂', kind: 'molecule' as const, bondOrder: 1 }
  const rq = src.kind === 'ring' ? 0.4 : Math.min(0.56, elStyle(N.el).r * 0.85)
  const nonPos: Vec2[] = []
  const nonBonds: Array<[number, number, number]> = []
  const dm = 2 * rq * 0.8
  const mol = (x: number, y: number, a: number, order: number): void => {
    const i = nonPos.length
    nonPos.push([x - (Math.cos(a) * dm) / 2, y - (Math.sin(a) * dm) / 2], [x + (Math.cos(a) * dm) / 2, y + (Math.sin(a) * dm) / 2])
    nonBonds.push([i, i + 1, order])
  }
  if (src.kind === 'molecule') {
    // газ: три молекулы врозь; главная — горизонтально, ближе к металлу
    for (const [x, y, a] of [[0, 0, 0], [1.0, 1.5, 0.6], [0.9, -1.45, -0.5]]) mol(x, y, a, src.bondOrder ?? 1)
  } else if (src.kind === 'liquid') {
    // капля брома: пять молекул тесно
    for (const [x, y, a] of [[0, 0, 0], [0.2, 1.05, 0.7], [0.3, -1.02, -0.6], [1.35, 0.45, 1.4], [1.3, -0.55, 2.2]]) mol(x, y, a, 1)
  } else if (src.kind === 'ring') {
    // кольцо-«корона» S₈ (чуть сверху): соседние атомы поочерёдно выше и ниже
    for (let i = 0; i < 8; i++) {
      const a = Math.PI + (i * Math.PI) / 4
      nonPos.push([1.35 + Math.cos(a) * 1.5, Math.sin(a) * 0.82 + (i % 2 ? 0.2 : -0.2)])
      nonBonds.push([i, (i + 1) % 8, 1])
    }
  } else if (N.el === 'I') {
    // кристаллик иода: молекулы I₂ рядами
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) mol((c - 0.5) * 0.95 + (r ? 0.45 : 0), r ? -0.62 : 0.62, r ? -0.55 : 0.55, 1)
  } else {
    // кусочек серы, угля, фосфора: плотная горстка
    const dd = 2 * rq * 0.97
    nonPos.push([0, 0], [dd, 0], [2 * dd, 0], [dd / 2, dd * 0.87], [1.5 * dd, dd * 0.87], [dd / 2, -dd * 0.87], [1.5 * dd, -dd * 0.87])
  }
  // главный атом неметалла — ближний к металлу
  const MAIN_N = nonPos.reduce((b, p, i) => (p[0] + 0.3 * Math.abs(p[1]) < nonPos[b][0] + 0.3 * Math.abs(nonPos[b][1]) ? i : b), 0)
  const nonBalls: Atom[] = nonPos.slice(0, -1).map(() => S.atom(N.el))
  const nonAtom = (i: number): Atom => nonBalls[i < MAIN_N ? i : i - 1]
  const metalAtom = (i: number): Atom => metalBalls[i < MAIN_M ? i : i - 1]

  // ---------------------------------------------------------------- главные атомы (уровень «электроны»)
  const singleFacings = (n: number, facing: number): number[] => (n <= 1 ? [facing] : n === 2 ? [facing + 40, facing - 40] : [facing + 70, facing, facing - 70])
  /** внешние электроны донора: отдаваемые — неспаренными к партнёрам, остальные — парами сзади (Pb: пара остаётся) */
  const donorSpec = (el: string, og: number, faces: number[], back: number): EGroup[] => {
    const rest = (shellsOf(el).at(-1) ?? 0) - og
    const sp: EGroup[] = faces.slice(0, og).map((a) => ({ a, n: 1 }))
    for (let i = 0; i < Math.floor(rest / 2); i++) sp.push({ a: back + (i ? 180 : 0), n: 2 })
    if (rest % 2) sp.push({ a: back + 90, n: 1 })
    return sp
  }
  const ogM = (M.gives ?? 0) - (M.fromInner ?? 0), penM = (M.fromInner ?? 0) > 0
  const mM = schemeAtom(S, M.el, { mode: M.mode === 'valence' ? 'full' : M.mode, penult: penM, rBall: rpM, spec: donorSpec(M.el, ogM, singleFacings(ogM, 0), 180) })
  const nM = schemeAtom(S, N.el, { mode: N.mode === 'valence' ? 'full' : N.mode, facing: 180, rBall: rq })

  // ---------------------------------------------------------------- формульная единица (unit)
  type Slot = { sa: SchemeAtom; p: Vec2; role: 'm' | 'n'; ion: string }
  const metals: SchemeAtom[] = [], nonmetals: SchemeAtom[] = [], slots: Slot[] = []
  let UZ = 1.16
  let pairs: SharedPairs | null = null
  const donors: Donor[] = [], acceptors: Acceptor[] = []
  if (mode === 'pair') {
    donors.push({ sa: mM, gives: M.gives ?? 0, fromInner: M.fromInner ?? 0, facing: 0 })
    acceptors.push(new AtomAcceptor(nM, N.takes))
  } else {
    const mList = [
      ...extra.flatMap((x) => Array.from({ length: x.n }, () => ({ el: elOf(x.f), gives: x.gives, fromInner: x.fromInner ?? 0, ion: x.f }))),
      ...Array.from({ length: M.n }, () => ({ el: M.el, gives: M.gives ?? 0, fromInner: M.fromInner ?? 0, ion: M.ion.f })),
    ]
    const nm = mList.length, nn = kept ? 0 : N.n
    let mP: Vec2[], nP: Vec2[] = [], mFace: number[][], nFace: number[] = []
    if (kept) {
      // пероксид / надпероксид: гантель O=O в центре, металлы по сторонам (KO₂ — один слева)
      mP = nm === 2 ? [[-3.75, 0.25], [3.75, 0.25]] : [[-3.0, 0.25]]
      mFace = nm === 2 ? [[0], [180]] : [[0]]
      UZ = 1.1
    } else if (nm === 1 && nn === 2) {
      mP = [[0, 0.25]]; nP = [[3.0, 0.25], [-3.0, 0.25]]; mFace = [[0, 180]]; nFace = [180, 0]; UZ = 1.12
    } else if (nm === 2 && nn === 1) {
      mP = [[-3.0, 0.25], [3.0, 0.25]]; nP = [[0, 0.25]]; mFace = [[0], [180]]; nFace = [NaN]; UZ = 1.12
    } else {
      const U = unitLayout(nm, nn, { cy: 0.35, dx: 2.5, gap: 2.2 })
      mP = U.left; nP = U.right; mFace = mP.map(() => [0]); nFace = nP.map(() => 180); UZ = Math.min(1.1, U.zoom)
      // два вида катионов (Fe²⁺ и Fe³⁺) — у обоих подписи в две строки: катионы во всю высоту столбца анионов,
      // иначе подпись верхнего иона ложится на соседний (ревью fe3o4)
      if (extra.length && nm >= 2 && nn > nm) mP = mP.map(([x, y]): Vec2 => [x, 0.35 + (y - 0.35) * (nn - 1) / (nm - 1)])
    }
    mList.forEach((m, i) => {
      const og = m.gives - m.fromInner, two = mFace[i].length > 1
      const faces = two ? mFace[i] : singleFacings(og, mFace[i][0])
      // предпоследний слой — у всех ионов элемента, если хоть один отдаёт из него (Fe²⁺ рядом с Fe³⁺: 14 и 13 точек)
      const sa = schemeAtom(S, m.el, { mode: 'valence', penult: mList.some((x) => x.el === m.el && x.fromInner > 0), spec: donorSpec(m.el, og, faces, two ? 90 : mFace[i][0] + 180) })
      metals.push(sa)
      slots.push({ sa, p: mP[i], role: 'm', ion: m.ion })
      donors.push({ sa, gives: m.gives, fromInner: m.fromInner, facing: two ? 180 : mFace[i][0] })
    })
    if (kept) {
      const ox: Vec2[] = nm === 2 ? [[-0.8, 0.25], [0.8, 0.25]] : [[0.1, 0.25], [1.7, 0.25]]
      const oa = schemeAtom(S, N.el, { mode: 'valence', facing: 0 }), ob = schemeAtom(S, N.el, { mode: 'valence', facing: 180 })
      nonmetals.push(oa, ob)
      slots.push({ sa: oa, p: ox[0], role: 'n', ion: N.ion.f }, { sa: ob, p: ox[1], role: 'n', ion: N.ion.f })
      pairs = sharedPairs(S, T, { a: oa, b: ob, order: 2, start: -10 })
      acceptors.push(keptBond(S, { pairs, takes: (N.takes ?? 1) * N.n === 1 ? 1 : 2 }))
    } else {
      nP.forEach((p, i) => {
        const sa = Number.isNaN(nFace[i]) && N.shells.at(-1) === 6
          ? schemeAtom(S, N.el, { mode: 'valence', spec: [{ a: 180 }, { a: 0 }, { a: 90, n: 2 }, { a: 270, n: 2 }] })
          : schemeAtom(S, N.el, { mode: 'valence', facing: Number.isNaN(nFace[i]) ? 180 : nFace[i] })
        nonmetals.push(sa)
        slots.push({ sa, p, role: 'n', ion: N.ion.f })
        acceptors.push(new AtomAcceptor(sa, N.takes))
      })
    }
  }
  const tx = electronTransfer(S, T, {
    donors, acceptors, start: { step: 'transfer', at: mode === 'pair' ? 1.4 : 1.55 },
    fly: mode === 'pair' ? (f.electrons === 1 ? 1.8 : 1.15) : 0.9,
    stagger: mode === 'pair' ? 1.65 : undefined,
    // последний электрон садится за ≥ 1,6 с до конца шага: итог «отдано n = принято n» успевают прочесть (О8)
    within: mode === 'unit' ? T.dur('transfer') - 3.15 : undefined,
    unfold: 0.9, groupGap: 0.35,
  })
  console.assert(tx.flights.length === f.electrons, `${sc.id}: летит ${tx.flights.length} e⁻, нужно ${f.electrons}`)
  console.assert(tx.t1 <= T.end('transfer', -0.3), `${sc.id}: электроны не успевают за шаг transfer`)

  // доска полуреакций и счётчик: везде, кроме 1 : 1 с одним электроном (как в эталоне NaCl)
  let board: BalanceBoard | null = null
  if (mode === 'unit' || f.electrons > 1) {
    const metIon = mode === 'pair' ? [M.ion.f] : slots.filter((s) => s.role === 'm').map((s) => s.ion)
    const rows: BalanceRow[] = f.halfReactions.map((h) => {
      const { text, mult } = parseHalf(h)
      const red = /−\s*\d*e⁻/.test(text)
      const di = metIon.findIndex((x) => x === (text.split('→')[1] ?? '').trim())
      return { text, mult, role: red ? 'reducer' : 'oxidizer', on: red ? tx.firstDepart(Math.max(0, di)) : tx.firstLand(0) }
    })
    board = balanceBoard(S, T, { rows, counter: { transfer: tx }, hide: T.end('transfer', -0.05) })
  }

  // ---------------------------------------------------------------- ионы, подписи, пометки
  const ionA = mode === 'pair' ? mM : metals[0], ionB = mode === 'pair' ? nM : nonmetals[0]
  const pull = attraction(S, ionA.atom, ionB.atom, { size: beat.bigPull ? 48 : 34 })
  const ghosts = mode === 'pair' ? [S.atom(M.el), S.atom(N.el)] : []
  const sumLab = beat.sumCharges ? S.label('', { cls: 'tag', size: 20 }) : null
  const ox: OxChips | null = beat.oxChips ? oxChips(T, mode === 'pair'
    ? [{ atom: mM.atom, from: zM }, { atom: nM.atom, from: zN }]
    : [{ atom: metals[0].atom, from: zM }, ...nonmetals.map((n) => ({ atom: n.atom, from: -1 }))],
  { show: { step: 'ions', at: 1.0 }, hide: T.end('ions', -0.1), dy: kept ? 0.95 : 0.12 }) : null
  const twin = beat.twin ? schemeAtom(S, beat.twin.el, { mode: 'full' }) : null
  const twinLab = beat.twin ? S.label(beat.twin.el === 'He' ? LIKE_HE : beat.twin.el, { cls: 'muted', size: 15 }) : null
  const cloud = beat.cloudPull ? S.glow() : null
  const countLab = beat.shellCount ? S.label(shellsCount(M.shells.length, M.shells.reduce((s, x) => s + x, 0)), { cls: 'muted', size: 16 }) : null
  const penN = shellsOf(M.el, zM).at(-1) ?? 0
  const penLab = beat.penultStays ? S.label(penultStays(penN), { cls: 'tag', size: 16 }) : null
  const pairGlow = beat.pairStays ? S.glow() : null

  // ---------------------------------------------------------------- решётка
  const lat = ionicLattice(S, {
    kind: fin.lattice, ions: fin.ions, cn: fin.cn,
    hlRole: fin.lattice === 'antifluorite' ? 'anion' : undefined,
    layers: beat.layers,
  })
  const roleOf = (pi: number): string => lat.parts[pi]?.role ?? ''
  const pick = (r: 'cation' | 'anion'): number => roleOf(lat.hlCenter) === r ? lat.hlCenter
    : lat.partner >= 0 && roleOf(lat.partner) === r ? lat.partner
      : lat.parts[lat.hlCenter]?.nb.find((j) => roleOf(j) === r) ?? lat.parts.findIndex((p) => p.role === r)
  const catPart = pick('cation'), anPart = pick('anion')
  const otherFull = lat.complete.find((i) => roleOf(i) !== roleOf(lat.hlCenter) && (roleOf(i) === 'cation' || roleOf(i) === 'anion')) ?? -1
  const showCN = fin.lattice !== 'schema' && fin.cn.some((x) => x !== null)
  const legend = S.label('', { fixed: true, ax: 0, size: 19 })
  const cnLab = S.label('', { cls: 'tag', size: 18 })
  console.assert(!showCN || lat.cnParts === (roleOf(lat.hlCenter) === 'cation' ? fin.cn[0] : fin.cn[1]), `${sc.id}: у подсвеченного иона ${lat.cnParts} соседей, по final.cn ${fin.cn.join(':')}`)
  const dimer = beat.dimer ? ionicLattice(S, { kind: 'dimerM2X6', ions: fin.ions, cn: [4, null] }) : null

  // ---------------------------------------------------------------- реквизит
  const samplePos: Vec2 = [9.05, -2.1]
  const sb = beat.sample ?? {}
  const smp = sample(S, { shape: sb.shape ?? (sc.cls === 'oxide' ? 'heap' : 'cubes'), tint: sb.from ?? fin.tint ?? 'white', metallic: sb.metallic, size: 1.45 })
  const fl: Flame | null = beat.flame ? flame(S, { color: FLAME[M.el] ?? 0xff9a3a }) : null
  const drops: Puffs | null = beat.drops ? puffs(S, { kind: 'drops', color: 0x6fb2f2, n: 5, seed: 3 }) : null
  const vapor: Puffs | null = beat.vapor ? puffs(S, { kind: 'vapor', color: beat.vapor, n: 7, seed: 9, size: 1.2 }) : null
  const smoke: Puffs | null = beat.smoke ? puffs(S, { kind: 'smoke', color: beat.smoke, n: 7, seed: 4, size: 1.1 }) : null
  const gas: Puffs | null = beat.gasOut ? puffs(S, { kind: 'bubbles', color: 0xdfe9f7, n: 9, seed: 6, period: 1.1 }) : null
  const gasDrop: Puffs | null = beat.gasOut ? puffs(S, { kind: 'drops', color: 0x6fb2f2, n: 1, seed: 2, period: 1.3 }) : null
  const gasLab = beat.gasOut ? S.label(`${beat.gasOut}&thinsp;↑`, { cls: 'tag', size: 18 }) : null
  const fx: Flash | null = beat.flash ? flash(S, { color: beat.flash.color }) : null
  const [eqL, eqR] = sc.equation.text.split('→').map((x) => x.trim())
  const revLab = beat.reverse && eqR ? S.label(`<b>t°↑</b>&nbsp;&nbsp;${rich(eqR)} → ${rich(eqL)}`, { cls: 'tag', size: 18 }) : null
  const pool = S.glow()
  // крупный магнит: восемь крупинок окалины прыгают с горки к полюсам и висят на них, магнит приподнимается с ними
  const mag: HorseMagnet | null = beat.magnet ? horseMagnet(S, { grains: 8, grainColor: S.theme === 'dark' ? 0x4a505c : 0x2a2d33 }) : null
  const dop = beat.doped ? sample(S, { shape: 'cubes', tint: beat.doped.tint, size: 0.95 }) : null
  const dopLab = beat.doped ? S.label(`+&thinsp;${rich(beat.doped.ion)}`, { cls: 'tag', size: 17 }) : null

  // подписи реагентов
  const plus = S.label('+', { cls: 'big', size: 54 })
  const rM = sc.reactants.find((r) => r.f.replace(/[₀-₉]/g, '') === M.el) ?? sc.reactants[0]
  const rN = sc.reactants.find((r) => r !== rM) ?? sc.reactants[1]
  const labM = S.label(rM?.label ?? M.el, { cls: 'muted', size: 17 })
  const labN = S.label(rN?.label ?? src.f, { cls: 'muted', size: 17 })
  // палочки неметалла
  const nonSticks = nonBonds.map(([i, j, o]) => ({ s: S.stick(i === MAIN_N ? nM.atom : nonAtom(i), j === MAIN_N ? nM.atom : nonAtom(j), o), main: i === MAIN_N || j === MAIN_N }))
  const minYm = Math.min(...hexM.map((p) => p[1])) - rpM, minYn = Math.min(...nonPos.map((p) => p[1])) - rq

  const ctx: IonicCtx = {
    S, sc, T, f, fin, beat, mode, mM, nM, metals, nonmetals, tx, board, lat, smp, samplePos,
    react: { metal: metalBalls, non: nonBalls, sticks: nonSticks.map((x) => x.s), gm: GM, gn: GN },
  }
  hooks.setup?.(ctx)

  // ---------------------------------------------------------------- места на кадре (чистые функции t)
  const tEndIons = T.end('ions')
  const lastLand = tx.t1
  /** главная пара (pair): из кусочков → схемы на ±3,15 → сближение до касания колец ионов */
  const pairPos = (t: number): { m: Vec2; n: Vec2 } => {
    const kS = T.seg(t, 'shells', 0, 1.2), kAtt = T.seg(t, 'ions', 2.8, 3.9)
    const pm0: Vec2 = [GM[0] + hexM[MAIN_M][0], GM[1] + hexM[MAIN_M][1]], pn0: Vec2 = [GN[0] + nonPos[MAIN_N][0], GN[1] + nonPos[MAIN_N][1]]
    const D = ringOut(M.el, zM, M.mode, penM) + ringOut(N.el, zN, N.mode, false) + 0.3
    return {
      m: [lerp(lerp(pm0[0], XM, kS), -D / 2 - 0.1, kAtt), lerp(pm0[1], Y0, kS)],
      n: [lerp(lerp(pn0[0], XN, kS), D / 2 - 0.1, kAtt), lerp(pn0[1], Y0, kS)],
    }
  }
  /** место в формульной единице (unit): сжатие к центру в шаге ions */
  const unitPos = (t: number, p: Vec2): Vec2 => {
    const k = lerp(1, kept ? 0.94 : 0.88, T.seg(t, 'ions', 2.8, 3.9))
    return [p[0] * k, 0.25 + (p[1] - 0.25) * k]
  }
  const slotOf = (sa: SchemeAtom): Slot | undefined => slots.find((s) => s.sa === sa)
  const ionOf = (sa: SchemeAtom): [string, number] => {
    if (sa === mM) return [M.el, zM]
    if (sa === nM) return [N.el, zN]
    const s = slotOf(sa)!
    return s.role === 'n' ? [N.el, zN] : [elOf(s.ion), chargeOf(s.ion)]
  }

  // ---------------------------------------------------------------- кадр
  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const kS = T.seg(t, 'shells', 0, 1.2)
      const kU = mode === 'unit' ? T.seg(t, 'transfer', 0, 1.1) : 0
      const kB = T.seg(t, 'ions', 4.0, 5.2)                       // схемы → шарики-ионы честных размеров
      const kLat = T.seg(t, 'lattice', 0, 1.4)
      S.view.zoom = lerp(lerp(RZ, mode === 'unit' ? lerp(1.16, UZ, kU) : 1.16, kS), FIT.zoom, kLat)
      const appM = T.seg(t, 'reactants', 0.1, 0.9), appN = T.seg(t, 'reactants', 0.7, 1.5)
      const away = T.seg(t, 'shells', 0, 0.8)

      // --- реагенты: кусочек металла и неметалл (кроме главных)
      hexM.forEach((p, i) => {
        if (i === MAIN_M) return
        const A = metalAtom(i), wob = liquidMetal ? 0.05 * Math.sin(t * 2.1 + i * 1.3) : 0, out = 1 + 0.5 * away
        A.at(GM[0] + p[0] * out - 0.7 * away + wob, GM[1] + p[1] * out + wob * 0.6, -0.05 * i)
        A.set({ a: appM * (1 - away), r: rpM * lerp(0.86, 1, appM) })
      })
      nonPos.forEach((p, i) => {
        if (i === MAIN_N) return
        const A = nonAtom(i), jig = src.kind === 'liquid' ? 0.05 * Math.sin(t * 1.9 + i * 1.1) : 0, out = 1 + 0.5 * away
        A.at(GN[0] + p[0] * out + 0.7 * away + jig, GN[1] + p[1] * out + jig * 0.7, src.kind === 'ring' ? (i % 2 ? -0.2 : 0.2) : -0.05 * i)
        A.set({ a: appN * (1 - away), r: rq * lerp(0.86, 1, appN) })
      })
      for (const x of nonSticks) x.s.a = x.main ? appN * (1 - T.seg(t, 'shells', 0, 0.5)) : appN * (1 - away)
      // лужица ртути / капля брома — мягкое пятно цвета под шариками
      if (liquidMetal || src.kind === 'liquid') {
        const g: Vec2 = liquidMetal ? GM : [GN[0] + 0.6, GN[1]]
        pool.x = g[0]; pool.y = g[1]; pool.z = -1; pool.s = 4.4; pool.a = (liquidMetal ? 0.16 * appM : 0.32 * appN) * (1 - away)
      }
      plus.x = (GM[0] + ddM + rpM + GN[0] + nonPos[MAIN_N][0] - rq) / 2; plus.y = 0.2; plus.a = T.win(t, 'reactants', 1.2, 1.7, 5.5, 5.9)
      labM.x = GM[0]; labM.y = GM[1] + minYm - 0.55; labM.a = T.win(t, 'reactants', 1.0, 1.6, 5.5, 5.9)
      labN.x = GN[0] + (Math.min(...nonPos.map((p) => p[0])) + Math.max(...nonPos.map((p) => p[0]))) / 2; labN.y = GN[1] + minYn - 0.55
      labN.a = T.win(t, 'reactants', 1.6, 2.2, 5.5, 5.9)

      // --- главные атомы: шарик → схема (в unit — уезжают на места первого металла и неметалла и гаснут)
      const pp = pairPos(t)
      if (mode === 'unit') {
        const m0 = slots.find((s) => s.role === 'm')!.p, n0 = slots.find((s) => s.role === 'n')!.p
        // к местам первого металла и неметалла (по высоте — не дальше ±0,6: большие схемы не уходят под шапку)
        pp.m = [lerp(pp.m[0], m0[0], kU), lerp(pp.m[1], clamp(m0[1], -0.6, 0.6), kU)]; pp.n = [lerp(pp.n[0], n0[0], kU), lerp(pp.n[1], clamp(n0[1], -0.6, 0.6), kU)]
      }
      const aMain = mode === 'unit' ? 1 - T.seg(t, 'transfer', 0.3, 0.85) : 1
      const kE = Math.min(kS, mode === 'unit' ? 1 - kU : 1 - kB)
      mM.at(pp.m[0], pp.m[1]).view(kE, appM * aMain)
      nM.at(pp.n[0], pp.n[1]).view(kE, appN * aMain)

      // --- формульная единица
      if (mode === 'unit') {
        const aU = T.seg(t, 'transfer', 0.45, 1.0)
        for (const s of slots) { const p = unitPos(t, s.p); s.sa.at(p[0], p[1]).view(seg(kU, 0.4, 1) * (1 - kB), aU) }
        pairs?.frame(t, aU)
      }

      // --- подписи слоёв, подсветка внешних e⁻
      const subOff = board ? T.seg(t, 'transfer', 0, 0.4) : T.seg(t, 'transfer', 3.8, 4.3)
      const shellA = (a: number): number => a * (1 - subOff) * (1 - kU)
      if (t < T.at('transfer', board ? 0.4 : 4.3)) {
        mM.sub(0, labelOuter(S, M.shells), shellA(T.seg(t, 'shells', 1.4, 2.0)))
        nM.sub(0, labelLack(S, N.shells), shellA(T.seg(t, 'shells', 1.8, 2.4)))
      }
      const tL = lastLand - T.at('transfer')
      mM.hot(Math.max(T.pulse(t, 'shells', 2.2, 3.8), mode === 'pair' ? T.win(t, 'transfer', 0.7, 1.2, 1.4, 1.8) : 0), mM.singles)
      nM.hot(Math.max(T.pulse(t, 'shells', 3.4, 5.0) * 0.85, mode === 'pair' ? T.pulse(t, 'transfer', tL, tL + 1.4) * 0.8 : 0))
      if (countLab) { countLab.x = mM.atom.x; countLab.y = mM.atom.y + mM.R + 0.45; countLab.a = shellA(T.win(t, 'shells', 2.4, 2.9, 5.5, 5.95)) }

      // --- переход электронов
      // a — пометки переноса (счётчик, «половина пары» и скобки O₂⁻ / O₂²⁻): гаснут, когда ионы уходят в решётку
      tx.frame(t, 1 - T.seg(t, 'lattice', 0.6, 1.2))
      // валентный режим с предпоследним слоем (Fe₃O₄): опустело внешнее кольцо — сразу виден слой из 14 (13) электронов;
      // иначе Fe²⁺ до раскрытия слоя у Fe³⁺ остаётся голым шариком «без оболочки» (polish 14.12)
      tx.donors.forEach((d, i) => {
        const A = d.sa.atom
        if (A.penRing < 0 || A.mode !== 'valence') return
        const tl = Math.max(...tx.flights.filter((x) => x.from === i && !x.inner).map((x) => x.t0))
        if (Number.isFinite(tl)) A.fold = Math.min(A.fold, 1 - seg(t, tl + 0.3, tl + 1.2))
      })
      board?.frame(t, 1)
      if (mode === 'pair' && !board) {
        // как в эталоне NaCl: «внешний слой завершён» у обоих после перехода
        const w = T.win(t, 'transfer', tL + 1.0, tL + 1.5, T.dur('transfer'), T.dur('transfer') + 0.4)
        mM.sub(1, labelComplete(S, shellsOf(M.el, zM)), w)
        nM.sub(1, labelComplete(S, shellsOf(N.el, zN)), w)
      }
      if (penLab) {
        const A = mode === 'pair' ? mM : metals[0]
        penLab.x = A.atom.x; penLab.y = A.atom.y + A.R + 0.5
        penLab.a = T.win(t, 'transfer', tL + 0.2, tL + 0.7, T.dur('transfer') - 0.5, T.dur('transfer'))
      }
      if (pairGlow) {
        const A = mode === 'pair' ? mM : metals[0], pr = A.pairs[0]
        if (pr) {
          const e1 = A.es[pr[0]], e2 = A.es[pr[1]]
          pairGlow.x = (e1.x + e2.x) / 2; pairGlow.y = (e1.y + e2.y) / 2; pairGlow.z = 1; pairGlow.s = 1.2
          pairGlow.a = 0.7 * T.win(t, 'transfer', tL + 0.2, tL + 0.7, T.dur('transfer') - 0.5, T.dur('transfer')) * A.eA
          A.hot(pairGlow.a, pr)
        }
      }

      // --- ионы: «2, 8 · 11 протонов, 10 электронов», притяжение, честные размеры
      const subOn = T.win(t, 'ions', 0.5, 1.0, 5.1, 5.5)
      if (t < T.at('ions')) { /* до ионов слот 0 занят подписями слоёв */ } else if (mode === 'pair') {
        mM.sub(0, labelIon(S, M.el, zM), subOn)
        nM.sub(0, labelIon(S, N.el, zN), subOn)
      } else {
        // по одной подписи на вид иона: у последнего атома этого вида
        const seen = new Set<string>()
        for (let i = slots.length - 1; i >= 0; i--) {
          const s = slots[i]
          if (seen.has(s.ion) || (kept && s.role === 'n')) continue
          seen.add(s.ion)
          const [el, z] = ionOf(s.sa)
          // атом в центре формульной единицы — подпись над ним (под ним — соседние подписи и сумма зарядов)
          s.sa.sub(0, labelIon(S, el, z), subOn, Math.abs(s.p[0]) < 0.01 && slots.length > 2 && !beat.oxChips)
        }
      }
      // «→ ←» — посередине зазора между видимыми краями ионов (с кольцами), пока ионы ещё не сблизились
      pull.frame(T.win(t, 'ions', 1.0, 1.5, 2.6, 3.0), (ionA.atom.extent(true) - ionB.atom.extent(true)) / 2)
      const honest = (sa: SchemeAtom): void => {
        if (kB <= 0) return
        const [el, z] = ionOf(sa)
        sa.atom.r = lerp(sa.atom.r, honestR(el, z), seg(kB, 0.25, 1))
      }
      if (mode === 'pair') {
        honest(mM); honest(nM)
        // рядом с ионом — бледный шарик атома того же элемента: катион меньше атома, анион больше
        const gw = T.win(t, 'ions', 4.4, 4.9, 5.2, 5.5)
        ghosts.forEach((g, i) => {
          const sa = i ? nM : mM
          g.at(sa.atom.x, sa.atom.y, i ? 0.9 : -0.9).set({ a: 0.24 * gw, r: honestR(i ? N.el : M.el, 0), labA: 0 })
        })
      } else for (const s of slots) if (!(kept && s.role === 'n')) honest(s.sa)
      if (sumLab) {
        const zs = mode === 'pair' ? [zM, zN] : slots.map((s) => ionOf(s.sa)[1])
        sumLab.html = zs.map((z, i) => (i ? (z > 0 ? ' + ' : ' − ') : z > 0 ? '+' : '−') + Math.abs(z)).join('') + ' = 0'
        sumLab.x = 0; sumLab.y = mode === 'pair' ? 2.7 : -1.9; sumLab.a = T.win(t, 'ions', 1.6, 2.1, 5.0, 5.4)
      }
      ox?.frame(t)
      if (twin && twinLab && beat.twin) {
        const A = beat.twin.near === 'metal' ? ionA : ionB, side = beat.twin.near === 'metal' ? -1 : 1
        const k = T.win(t, 'ions', 0.6, 1.1, 3.6, 4.1)
        twin.at(A.atom.x + side * (A.R + 1.9), A.atom.y + 0.9, -0.4).view(1, 0.55 * k)
        twinLab.x = twin.atom.x; twinLab.y = twin.atom.y - twin.R - 0.4; twinLab.a = 0.9 * k
      }
      if (cloud) {
        cloud.x = lerp(ionA.atom.x, ionB.atom.x, 0.6); cloud.y = ionA.atom.y; cloud.z = -0.6; cloud.s = 2.6
        cloud.a = 0.5 * T.win(t, 'ions', 3.4, 4.0, 5.0, 5.5)
      }

      // --- решётка: главные ионы въезжают в затравку и растворяются в ней; фрагмент растёт по оболочкам
      if (t >= T.at('lattice') - 0.001) {
        const tl = T.local(t, 'lattice')
        const hl1 = showCN ? T.win(t, 'lattice', 4.7, 5.3, beat.hlOther ? 5.7 : 6.6, beat.hlOther ? 6.0 : 7.1) : 0
        const hl2 = showCN && beat.hlOther && otherFull >= 0 ? T.win(t, 'lattice', 6.0, 6.35, 6.75, 7.1) : 0
        lat.pose({ ...lat.turn(Math.max(0, tl)), a: 1, grow: T.lin(t, 'lattice', 1.0, 4.4), fly: 0.55, hl: Math.max(hl1, hl2), hlPart: hl2 > 0 ? otherFull : undefined })
        const aSeed = T.seg(t, 'lattice', 0.55, 1.2)
        for (const pi of [catPart, anPart]) for (const ai of lat.parts[pi]?.atoms ?? []) lat.atoms[ai].a *= aSeed
        const kMove = T.seg(t, 'lattice', 0, 1.2), aOut = 1 - T.seg(t, 'lattice', 0.8, 1.3)
        const carry: Array<[SchemeAtom, Atom]> = []
        const seedOf = (pi: number, j = 0): Atom => lat.atoms[lat.parts[pi].atoms[j] ?? lat.parts[pi].atoms[0]]
        if (mode === 'pair') carry.push([mM, seedOf(catPart)], [nM, seedOf(anPart)])
        else {
          carry.push([metals[0], seedOf(catPart)])
          if (kept) nonmetals.forEach((n, j) => carry.push([n, seedOf(anPart, j)]))
          else carry.push([nonmetals[0], seedOf(anPart)])
        }
        const pEnd = pairPos(tEndIons)
        for (const [sa, seed] of carry) {
          const p0: Vec2 = sa === mM ? pEnd.m : sa === nM ? pEnd.n : unitPos(tEndIons, slotOf(sa)!.p)
          const [el, z] = ionOf(sa), r0 = kept && slotOf(sa)?.role === 'n' ? sa.rNuc : honestR(el, z)
          sa.atom.at(lerp(p0[0], seed.x, kMove), lerp(p0[1], seed.y, kMove), lerp(0, seed.z, kMove))
          sa.atom.r = lerp(r0, seed.r, kMove); sa.atom.a = aOut
        }
        // остальные атомы формульной единицы — к центру и гаснут
        for (const s of slots) {
          if (carry.some(([sa]) => sa === s.sa)) continue
          const p0 = unitPos(tEndIons, s.p), k = T.seg(t, 'lattice', 0, 0.9)
          s.sa.atom.at(p0[0] * lerp(1, 0.4, k), p0[1] * lerp(1, 0.4, k)).set({ a: 1 - k })
        }
        if (pairs) pairs.frame(t, aOut)
        legend.html = lat.legend(S.theme) + (fin.lattice === 'schema' ? `&nbsp;&nbsp;=&nbsp;&nbsp;${fin.ions.map((i) => i.n).join(' : ')}` : '')
          + (lat.formulaNote ? `&nbsp;&nbsp;&nbsp;&nbsp;<b>${lat.formulaNote}</b>` : '')
        legend.x = 62; legend.y = 508; legend.a = T.seg(t, 'lattice', 1.7, 2.3)
        if (showCN) {
          const hp = hl2 > 0 ? otherFull : lat.hlCenter
          cnLab.html = S.tr(neighbours(lat.parts[hp]?.nb.length ?? 0))
          const w = lat.node(hp)
          cnLab.x = w[0]; cnLab.y = 4.15; cnLab.a = Math.max(hl1, hl2)
        }
        // «в паре — Al₂Cl₆» (ярлык сценария): модель димера на месте кусочка вещества
        if (dimer) dimer.pose({ c: [samplePos[0] - 0.1, samplePos[1] + 0.4, 0], scale: 0.4, yaw: 0.5 + 0.25 * T.local(t, 'final'), pitch: 0.35, a: T.win(t, 'final', 1.0, 1.6, 4.9, 5.4) })
      }

      // --- реквизит уникального момента
      const tf = T.local(t, 'final'), kSmp = T.seg(t, 'final', 0.8, 1.6)
      if (kSmp > 0 && !dimer) {
        const hot = sb.hot ? T.win(t, 'final', 1.9, 2.6, 3.7, 4.5) : 0
        smp.pose({ x: samplePos[0], y: samplePos[1], k: kSmp, t: tf, tintTo: sb.hot ?? (sb.from ? fin.tint : null), tintK: sb.hot ? hot : sb.from ? T.seg(t, 'final', 1.8, 3.2) : 0 })
      }
      mag?.pose({ x: samplePos[0], y: samplePos[1] + 2.45, k: T.seg(t, 'final', 1.6, 2.4), pull: T.lin(t, 'final', 2.5, 3.9), lift: T.seg(t, 'final', 4.0, 4.8), from: [samplePos[0], samplePos[1] + 0.22], spread: 1.0, size: 1.55 })
      fl?.pose({ x: samplePos[0], y: samplePos[1] + 0.7, t, k: T.win(t, 'final', 2.0, 2.6, 5.0, 5.5), h: 2.0 })
      drops?.pose({ x: samplePos[0], y: samplePos[1] + 0.45, t: tf, k: T.win(t, 'final', 1.8, 2.2, 4.8, 5.3), w: 1.4, h: 2.2 })
      smoke?.pose({ x: samplePos[0], y: samplePos[1] + 0.9, t: tf, k: T.win(t, 'final', 1.6, 2.2, 4.9, 5.5), w: 1.2, h: 2.2 })
      if (gas && gasDrop && gasLab) {
        gasDrop.pose({ x: samplePos[0], y: samplePos[1] + 0.55, t: tf, k: T.win(t, 'final', 1.6, 1.9, 2.8, 3.1), w: 0, h: 1.8 })
        const kg = T.win(t, 'final', 2.7, 3.2, 4.9, 5.4)
        gas.pose({ x: samplePos[0], y: samplePos[1] + 0.6, t: tf, k: kg, w: 1.3, h: 2.4 })
        gasLab.x = samplePos[0] + 1.4; gasLab.y = samplePos[1] + 2.4; gasLab.a = kg
      }
      if (dop && dopLab) {
        const k = T.seg(t, 'final', 2.4, 3.2)
        dop.pose({ x: samplePos[0] + 0.15, y: samplePos[1] + 2.05, k, t: tf })
        dopLab.x = samplePos[0] - 1.35; dopLab.y = samplePos[1] + 2.05; dopLab.a = k
      }
      if (revLab) { revLab.x = samplePos[0] - 0.3; revLab.y = samplePos[1] + 1.7; revLab.a = T.win(t, 'final', 2.4, 3.0, 5.0, 5.5) }
      vapor?.pose({ x: GN[0] + 1.0, y: GN[1] + 0.9, t, k: T.seg(t, 'reactants', 1.6, 2.6) * (1 - away), w: 2.6, h: 2.0 })
      if (fx && beat.flash) {
        const t0 = beat.flash.at === 'land' ? lastLand : T.at(beat.flash.step, beat.flash.at)
        const c: Vec2 = beat.flash.step === 'reactants' ? [(GM[0] + GN[0]) / 2, 0.3] : [lerp(ionA.atom.x, ionB.atom.x, 0.5), Y0]
        fx.pose({ x: c[0], y: c[1], f: clamp((t - t0 + 0.12) / 0.25) * (1 - seg(t, t0 + 0.25, t0 + 0.85)), size: beat.flash.size })
      }
      hooks.frame?.(t, ctx)
    },
  }
}

/** внешний радиус схемы иона (для сближения в шаге ions) */
function ringOut(el: string, z: number, mode: string, pen: boolean): number {
  if (mode === 'core') return 1.05 + 0.55 * (pen ? 2 : 1)
  return [1.0, 1.55, 2.1, 2.62, 3.12, 3.6][shellsOf(el, z).length - 1] ?? 2.1
}

const gen: SceneGenerator = (S, sc, T) => buildIonic(S, sc, T)
export default gen
