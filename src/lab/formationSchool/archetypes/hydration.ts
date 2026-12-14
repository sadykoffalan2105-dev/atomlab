// Архетип hydration (director §3.15, §6): кристаллогидраты, двойные соли, сильвинит (смесь!) и аммиачная вода.
// Три уровня по очереди:
//   salt   — частицы: безводная соль (фрагмент решётки + горка порошка, на неё капает вода) / раствор двух солей /
//            аммиак уходит в воду пузырьками;
//   water  — электроны: молекула воды — диполь (общие пары смещены к O, δ−/δ+, две неподелённые пары O), затем модель
//            «уголок» 104,5° (acts/water); у сильвинита — схемы ионов K⁺ (2, 8, 8) и Na⁺ (2, 8): K⁺ крупнее;
//   orient — вода поворачивается кислородом к катиону и встаёт вокруг него (квадрат у Cu²⁺, октаэдр у Fe²⁺ и Mg²⁺,
//            три молекулы у Mg²⁺ в каините, слои у гипса); у сильвинита — два зерна растут порознь; у NH₃·H₂O — H воды
//            тянется к неподелённой паре азота;
//   embed  — вещество: весь фрагмент кристаллогидрата (анионы, «лишняя» вода у SO₄²⁻ водородной связью, K⁺ и Cl⁻ без
//            воды) / зёрна срастаются, граница / водородная связь O–H···N;
//   color  — рядом безводная соль и кристаллогидрат (белый → синий у CuSO₄, бледно-зелёный у FeSO₄) / двойная соль:
//            оба катиона по очереди, легенда «1 : 1 : 3 · 6 H₂O» / у каждого иона 6 соседей / малая часть: H⁺ к азоту, ⇄;
//   final  — структура final + кусочек вещества / раствор (слабое основание, ⇄).
// Всё — из сценария: focus (salt, water, tintAfter, showInScene, kind), final, шаги, unique.beat.
// Особое — через buildHydration(S, sc, T, hooks) в scenes/<id>.ts.
import { chargeOf, clamp, ease, lerp, P, rich, seg, tintColor } from '../engine'
import type { Glow, L10n, Scenario, SceneGenerator, SceneRuntime, Stage, Timeline, Vec2 } from '../engine'
import { labelShells, schemeAtom } from '../acts/atoms'
import type { SchemeAtom } from '../acts/atoms'
import { sharedPairs } from '../acts/covalent'
import type { SharedPairs } from '../acts/covalent'
import { protonTransfer } from '../acts/proton'
import type { ProtonTransfer } from '../acts/proton'
import { hBond, ionBrackets, stateMark } from '../acts/marks'
import type { HBond, StateMark } from '../acts/marks'
import { SOL_BOX, boxBottom, bubbles, solution } from '../acts/solution'
import type { Bubbles, Solution } from '../acts/solution'
import { puffs, sample } from '../acts/props'
import type { Puffs, Sample } from '../acts/props'
import { finalSolution } from '../acts/finalSolution'
import type { FinalSolution } from '../acts/finalSolution'
import { WATER_DS, waterScheme } from '../acts/water'
import type { WaterScheme } from '../acts/water'
import { FIT, fromFinal, hydrate, ionicLattice } from '../structures'
import type { FinalBuilt, FinalSpec, Hydrate, IonicLattice, Mixture } from '../structures'

// ================================================================ данные сценария
type IonN = { f: string; n: number; shells?: number[] }
export type HydrationFocus = {
  salt: { f: string; ions?: IonN[]; tint?: string | null; kind?: string; atom?: string; lonePairs?: number }
  water: {
    n?: number; none?: boolean; shape?: string | null; extra?: { n: number; to: string; bond: string } | null
    shared?: boolean; layers?: boolean; around?: string; nearCation?: number; bond?: string; hbond?: string
    /** NH₃·H₂O: малая часть даёт ионы; индикатор итога */
    ionises?: { to?: string[]; share?: string; indicator?: { name: string; to: string } | null }
  }
  tintAfter?: string | null
  showInScene?: number
  heatBack?: boolean
  kind: 'hydrate' | 'doubleHydrate' | 'mixture' | 'hbondEquilibrium'
}
type HydFinal = FinalSpec & {
  tint?: string
  water?: { n: number; around?: string; nearCation?: number; shape?: string; shared?: boolean; layers?: boolean; extra?: { n: number } }
  species?: string[]; weak?: boolean; reversible?: boolean
}

/** механизмы уникального момента (по unique.beat) */
export type HydrationBeat = {
  /** color: безводная соль и кристаллогидрат рядом (цвет до и после) */
  sideBySide?: boolean
  /** color: оба катиона двойной соли подсвечиваются по очереди */
  hlCations?: boolean
  /** color/final: сумма зарядов в легенде */
  chargeSum?: string
  /** final: кристалл плавится в своей воде при этой температуре */
  melt?: string
}
const BEATS: Readonly<Record<string, HydrationBeat>> = {
  whiteToBlue: { sideBySide: true },
  sixAroundFe: { sideBySide: true },
  plasterSets: { sideBySide: true },
  meltsInOwnWater: { sideBySide: true, melt: '32 °C' },
  waterChoosesMg: { hlCations: true },
  fourIonKinds: { hlCations: true, chargeSum: '1 + 2 − 1 − 2 = 0' },
  twoLattices: {},
  hbondToN: {},
}

// ================================================================ подписи
const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
const neighbours = (n: number): L10n => L3(`соседей: ${n}`, `qoʻshnilar: ${n} ta`, `neighbours: ${n}`)
const totalWater = (n: number): L10n => L3(`всего на формулу: ${n} H₂O`, `formulaga jami: ${n} H₂O`, `per formula in all: ${n} H₂O`)

/** ионы простой соли раствора: «MgCl₂» → Mg²⁺ + 2Cl⁻, «MgSO₄» → Mg²⁺ + SO₄²⁻ */
const CAT: Readonly<Record<string, string>> = { K: 'K⁺', Na: 'Na⁺', Mg: 'Mg²⁺', Ca: 'Ca²⁺', Cu: 'Cu²⁺', Fe: 'Fe²⁺' }
const AN: Readonly<Record<string, string>> = { Cl: 'Cl⁻', 'SO₄': 'SO₄²⁻' }
function saltIons(f: string): IonN[] {
  const m = /^([A-Z][a-z]?)(.+)$/.exec(f)
  const cat = m ? CAT[m[1]] : undefined, an = m ? AN[m[2].replace(/[₂₃]$/, '')] : undefined
  console.assert(!!cat && !!an, `hydration: ионы соли ${f}`)
  if (!cat || !an) return []
  return [{ f: cat, n: 1 }, { f: an, n: chargeOf(cat) / -chargeOf(an) }]
}

// ================================================================ хуки особых сцен
export type HydrationCtx = {
  S: Stage; sc: Scenario; T: Timeline; f: HydrationFocus; fin: HydFinal; beat: HydrationBeat
  /** структура в кадре (кристаллогидрат сцены / смесь), структура финала */
  hyd: Hydrate | null
  finB: FinalBuilt | null
  samplePos: Vec2
}
export type HydrationHooks = {
  beat?: HydrationBeat
  setup?(c: HydrationCtx): void
  frame?(t: number, c: HydrationCtx): void
}

// ================================================================ генератор
export function buildHydration(S: Stage, sc: Scenario, T: Timeline, hooks: HydrationHooks = {}): SceneRuntime {
  const f = sc.focus as unknown as HydrationFocus
  const fin = sc.final as unknown as HydFinal
  const beat: HydrationBeat = { ...(BEATS[sc.unique.beat] ?? {}), ...hooks.beat }
  console.assert(['salt', 'water', 'orient', 'embed', 'color', 'final'].every((id) => T.has(id)), `${sc.id}: шаги архетипа hydration`)
  const isHyd = f.kind === 'hydrate' || f.kind === 'doubleHydrate'
  const isMix = f.kind === 'mixture'
  const isHB = f.kind === 'hbondEquilibrium'
  const solidSalt = sc.reactants.some((r) => r.state === 's')
  // --- наука
  if (isHyd) {
    console.assert(fin.kind === 'hydrate' && fin.water?.n === f.water.n, `${sc.id}: воды в final ${fin.water?.n}, в focus ${f.water.n}`)
    const q = (fin.ions ?? []).reduce((s, i) => s + chargeOf(i.f) * i.n, 0)
    console.assert(q === 0, `${sc.id}: заряд формульной единицы ${q}`)
    console.assert(!f.tintAfter || f.tintAfter === (fin.tint ?? 'white'), `${sc.id}: цвет кристаллогидрата ${f.tintAfter} ≠ final ${fin.tint}`)
  }
  if (isMix) console.assert(!!f.water.none && fin.kind === 'mixture' && (fin.parts ?? []).length === 2, `${sc.id}: сильвинит — смесь двух кристаллов, без воды`)
  if (isHB) console.assert(fin.kind === 'solution' && !!fin.weak && !!fin.reversible && ['NH₄⁺', 'OH⁻'].every((x) => fin.species?.includes(x)), `${sc.id}: слабое основание, обратимо, NH₄⁺ и OH⁻`)

  // ---------------------------------------------------------------- структуры (вещество)
  const finB: FinalBuilt | null = isHB ? null : fromFinal(S, sc.id, fin)
  const nW = f.water.n ?? 0
  const inScene = f.showInScene ?? nW
  let hyd: Hydrate | null = null
  if (isHyd && finB) {
    if (inScene === nW) hyd = finB.st as Hydrate
    else {
      // Na₂SO₄·10H₂O: в кадре один октаэдр Na(H₂O)₆⁺ и надпись «всего 10» (director §6), на «Итоге» — вся пара
      const around = fin.water?.around ?? f.water.around ?? ''
      const ions = (fin.ions ?? []).map((i) => (i.f === around ? { ...i, n: i.n - 1 } : i)).filter((i) => i.n > 0)
      hyd = hydrate(S, { cation: around, ions, water: { n: inScene, near: Math.min(inScene, fin.water?.nearCation ?? 6), shape: 'octahedron' } })
    }
    console.assert(hyd.waters.length === inScene * hyd.units, `${sc.id}: в кадре воды ${hyd.waters.length}, по сценарию ${inScene}`)
  }
  const mix: Mixture | null = isMix && finB ? (finB.st as Mixture) : null
  const around = f.water.around ?? fin.water?.around ?? ''
  // у катиона: вода «вокруг» и сам катион (у пары октаэдров — оба); «лишняя» вода (у аниона) — в конце списка
  const nearN = inScene - (f.water.extra?.n ?? 0)
  const orientParts: number[] = hyd ? [...hyd.parts.filter((p) => p.role === 'cation' && p.f === around).map((p) => p.i), ...hyd.waters.slice(0, nearN * hyd.units)] : []
  const catAtom = hyd ? hyd.atoms[hyd.parts.find((p) => p.role === 'cation' && p.f === around)?.atoms[0] ?? 0] : null

  // ---------------------------------------------------------------- частицы: безводная соль / раствор солей / аммиак и вода
  const labs = sc.reactants.map((r) => S.label(r.label ?? rich(r.f), { cls: 'muted', size: 17 }))
  const saltIonsAll: IonN[] = f.salt.ions ?? []
  const lat0: IonicLattice | null = isHyd && solidSalt ? ionicLattice(S, { kind: 'schema', ions: saltIonsAll.map((i) => ({ f: i.f, n: i.n })), cn: [null, null] }) : null
  const heap0: Sample | null = lat0 ? sample(S, { shape: 'heap', tint: f.salt.tint ?? 'white', size: 1.6 }) : null
  const drops: Puffs | null = lat0 ? puffs(S, { kind: 'drops', color: 0x6fb2f2, n: 6, seed: 4, size: 0.2 }) : null
  const box = { ...SOL_BOX }
  const saltSrc = sc.reactants.filter((r) => r.state === 'aq')
  const sol0: Solution | null = isHB
    ? solution(S, { sources: [{ f: 'NH₃', label: sc.reactants.find((r) => r.f === 'H₂O')?.label ?? null, sub: null, ions: [{ f: 'NH₃', n: 4 }] }], box, water: 12, seed: 7 })
    : !solidSalt && saltSrc.length
      ? solution(S, { sources: saltSrc.map((r) => ({ f: r.f, label: r.label ?? null, sub: null, ions: saltIons(r.f).map((i) => ({ f: i.f, n: i.n * 2 })) })), box, water: 12, seed: 9 })
      : null
  const nh3In: Bubbles | null = isHB ? bubbles(S, { box, f: 'NH₃', n: 8, seed: 5, molecule: 'nh3', label: null, origin: { x: box.x - box.w * 0.3, spread: 0.7, y: boxBottom(box) + 0.4 } }) : null

  // ---------------------------------------------------------------- электроны: вода — диполь / ионы K⁺ и Na⁺
  const W0: Vec2 = isHB ? [-3.4, 0.3] : [0, 0.75]
  const wat: WaterScheme | null = isMix ? null : waterScheme(S, T, { rot: isHB ? -52.25 : -90, shiftAt: { step: 'water', at: 1.4 } })
  const lpLab = S.label(P.lonePairs(), { cls: 'tag', size: 16 })
  const lpLabN = isHB ? S.label(P.lonePair(), { cls: 'tag', size: 16 }) : null
  // сильвинит: ионы K⁺ и Na⁺ схемой «все слои»
  const ionSch: SchemeAtom[] = isMix ? saltIonsAll.filter((i) => i.f.endsWith('⁺')).map((i) => schemeAtom(S, i.f.replace(/[⁺⁰-⁹]/g, ''), { mode: 'full', charge: chargeOf(i.f) })) : []
  const ionShells = isMix ? saltIonsAll.filter((i) => i.f.endsWith('⁺')).map((i) => i.shells ?? []) : []
  const IP: Vec2[] = [[-3.1, 0.25], [3.3, 0.25]]
  // NH₃·H₂O: молекула аммиака схемой, пара азота — к воде; перенос H⁺ малой части; скобки [NH₄]⁺
  const nAt: SchemeAtom | null = isHB ? schemeAtom(S, 'N', { mode: 'full', spec: [{ a: 0 }, { a: 90 }, { a: -90 }, { a: 180, n: 2 }] }) : null
  const nHs: SchemeAtom[] = nAt ? [0, 90, -90].map((a) => schemeAtom(S, 'H', { mode: 'full', facing: a + 180 })) : []
  const nPairs: SharedPairs[] = nAt ? nHs.map((h, i) => sharedPairs(S, T, { a: nAt, b: h, order: 1, dir: [0, 90, -90][i], start: -10 })) : []
  /** H воды, что смотрит на азот (направление 0°) */
  const hi: 0 | 1 = wat && Math.abs(wat.dirs[1]) < Math.abs(wat.dirs[0]) ? 1 : 0
  const hb: HBond | null = nAt && wat ? hBond(S, wat.h[hi].atom, nAt.atom, { label: true }) : null
  const NX = W0[0] + WATER_DS + 3.1
  let pt: ProtonTransfer | null = null
  let br: ReturnType<typeof ionBrackets> | null = null
  if (nAt && wat) {
    const sl = wat.pairs[hi].slots[0], lp = nAt.pairs[0]
    pt = protonTransfer(S, T, {
      h: wat.h[hi].atom, start: { step: 'color', at: 0.9 }, fly: 1.4,
      from: { atom: wat.o.atom, angle: wat.dirs[hi], dist: WATER_DS, R: 1.55, pair: [sl.ea, sl.eb], cap: sl.cap, q: ['', '−'] },
      // заряд иона — только у скобки [NH₄]⁺ (не «N⁺» на шарике и «]⁺» сразу, О4)
      to: { atom: nAt.atom, angle: 180, dist: WATER_DS, R: 1.55, pair: [nAt.es[lp[0]], nAt.es[lp[1]]], q: ['', ''] },
    })
    br = ionBrackets(S, [nAt.atom, ...nHs.map((h) => h.atom), wat.h[hi].atom], '+', { pad: 0.22, rings: true })
  }
  const eqMark: StateMark | null = isHB ? stateMark(S, 'eq') : null
  const ohLab = isHB ? S.label('OH<sup>−</sup>', { cls: 'tag', size: 18 }) : null

  // ---------------------------------------------------------------- цвет: безводная соль и кристаллогидрат рядом
  const side = beat.sideBySide && isHyd
  const smpA: Sample | null = side ? sample(S, { shape: 'heap', tint: f.salt.tint ?? 'white', size: 1.9 }) : null
  const smpB: Sample | null = side ? sample(S, { shape: 'cubes', tint: f.salt.tint ?? 'white', size: 1.9 }) : null
  const sideLab = side ? [S.label(rich(f.salt.f), { cls: 'muted', size: 19 }), S.label(rich(sc.formula), { cls: 'muted', size: 19 })] : []
  const arrow = side ? S.label('→', { cls: 'big', size: 50 }) : null
  const plusW = side ? S.label(rich(`+ ${nW}H₂O`), { cls: 'tag', size: 17 }) : null
  const glow: Glow | null = isHyd && fin.tint ? S.glow(tintColor(fin.tint)) : null
  const legend = S.label('', { fixed: true, ax: 0, size: 19 })

  // ---------------------------------------------------------------- итог
  // у смеси два широких зерна — кусочек руды ниже и правее
  const samplePos: Vec2 = isMix ? [8.7, -3.4] : [6.6, -2.0]
  const smpF: Sample | null = isHyd || isMix ? sample(S, { shape: 'cubes', tint: fin.tint ?? 'white', size: 1.3 }) : null
  const meltLab = beat.melt ? S.label(beat.melt, { cls: 'tag', size: 18 }) : null
  const melt: Puffs | null = beat.melt ? puffs(S, { kind: 'drops', color: 0x6fb2f2, n: 5, seed: 8, size: 0.16 }) : null
  const fsol: FinalSolution | null = isHB ? finalSolution(S, { species: fin.species ?? [], weak: true, reversible: true, seed: 5 }) : null
  // NH₃·H₂O: капля фенолфталеина в начале «Итога» — раствор розовеет (бледнее, чем у KOH: основание слабое; О3)
  const ind = isHB ? f.water.ionises?.indicator ?? null : null
  const indDrop = ind ? S.atom('H', { color: 0xd6408f, sym: '' }) : null
  const indLab = ind ? S.label(L3('фенолфталеин', 'fenolftalein', 'phenolphthalein'), { cls: 'tag', size: 17 }) : null

  // легенда: ионы + соотношение (в порядке легенды: катион с водой первым) + вода; вторая строка — сумма зарядов /
  // «всего на формулу 10 H₂O», когда в кадре меньше (Na₂SO₄·10H₂O)
  const ions0 = fin.ions ?? []
  const ratio = [...ions0.filter((i) => i.f === around), ...ions0.filter((i) => i.f !== around)].map((i) => i.n).join(' : ')
  const hydLegend = (total = false): string => {
    if (!finB?.legend) return ''
    let s = finB.legend(S.theme)
    if (isHyd) s += (f.kind === 'doubleHydrate' ? `&nbsp;&nbsp;=&nbsp;&nbsp;${ratio}` : '') + `&nbsp;&nbsp;·&nbsp;&nbsp;${rich(`${nW}H₂O`)}`
    if (beat.chargeSum) s += `<br>${beat.chargeSum}`
    if (total) s += `<br>${S.tr(totalWater(nW))}`
    return s
  }
  // смесь: центральная частица каждого зерна (у неё 6 соседей)
  const grainCenter = (g: number): number => {
    if (!mix) return 0
    const list = mix.grains[g] ?? []
    return list.reduce((best, pi) => (mix.parts[pi].nb.length > mix.parts[best].nb.length ? pi : best), list[0] ?? 0)
  }
  const gc = [grainCenter(0), grainCenter(1)]
  if (mix) console.assert(gc.every((pi) => mix.parts[pi].nb.length === (fin.parts?.[0]?.cn?.[0] ?? 6)), `${sc.id}: у иона в зерне ${gc.map((pi) => mix.parts[pi].nb.length)} соседей`)

  // двойная соль: фрагмент чуть меньше и правее — длинная легенда слева внизу не ложится на ионы
  const dblGeo = f.kind === 'doubleHydrate' && finB ? { scale: finB.st.fit * 0.88, c: [FIT.c[0] + 0.6, FIT.c[1], FIT.c[2]] } : {}
  // шаг orient — крупнее (у катиона пока только вода); у слоёв гипса и у Na(H₂O)₆⁺ вода выше — чуть меньше
  const zOrient = f.water.layers || inScene < nW ? 1.3 : 1.55
  const ctx: HydrationCtx = { S, sc, T, f, fin, beat, hyd, finB, samplePos }
  hooks.setup?.(ctx)

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const tl = T.local(t, 'salt')
      const appear = T.seg(t, 'salt', 0.1, 1.2)
      const saltOut = 1 - T.seg(t, 'water', 0, 0.8)
      const kv = T.seg(t, 'water', 0.2, 1.4)
      const toStruct = T.seg(t, 'orient', 0, 1.0)        // электроны → вещество (кристаллогидрат / смесь)
      const kM = isHB || isMix ? 0 : T.seg(t, 'water', 3.8, 5.0)
      const sideK = side ? T.seg(t, 'color', 0, 0.9) : 0  // структура → два кусочка рядом
      const inFinal = t >= T.at('final') - 0.001
      const finIn = T.seg(t, 'final', 0, 0.9)
      // --- камера
      let zoom = 1.0
      if (!isHB) {
        zoom = lerp(1.0, isMix ? 1.0 : 1.12, kv)
        zoom = lerp(zoom, 1.45, kM)
        zoom = lerp(zoom, isHyd ? FIT.zoom * lerp(zOrient, 1, T.seg(t, 'embed', 0.2, 1.6)) : FIT.zoom, toStruct)
        zoom = lerp(zoom, 1.0, sideK * (1 - finIn))
      }
      S.view.zoom = zoom

      // --- частицы
      if (lat0 && heap0) {
        lat0.pose({ ...lat0.turn(tl), c: [-2.6, 0.35, 0], scale: lat0.fit * 0.62, a: appear * saltOut })
        heap0.pose({ x: 3.4, y: -1.0, k: T.seg(t, 'salt', 0.6, 1.6) * saltOut, t: tl })
        drops?.pose({ x: 3.4, y: -0.2, t: tl, k: T.win(t, 'salt', 2.2, 2.8, 5.0, 5.5), w: 1.4, h: 2.0 })
        labs[0].x = -2.6; labs[0].y = -2.9; labs[0].a = T.win(t, 'salt', 0.9, 1.5, 5.1, 5.5)
        if (labs[1]) { labs[1].x = 3.4; labs[1].y = 2.4; labs[1].a = T.win(t, 'salt', 2.2, 2.8, 5.1, 5.5) }
      } else if (sol0) {
        const kIn = T.seg(t, 'salt', 0.2, 1.0)
        sol0.pose({ t, a: saltOut, particles: kIn, water: kIn, merge: isHB ? 0 : T.seg(t, 'salt', 1.6, 3.2), labels: T.win(t, 'salt', 3.0, 3.6, 5.1, 5.5),
          cloudLabels: isHB ? T.win(t, 'salt', 0.9, 1.5, 5.1, 5.5) : T.win(t, 'salt', 0.9, 1.5, 2.4, 2.9), drift: 0.6 })
        nh3In?.pose({ t: tl, a: saltOut, rate: T.seg(t, 'salt', 1.8, 2.8) * saltOut, label: 0, carrier: 1 })
        const nl = labs[sc.reactants.findIndex((r) => r.f === 'NH₃')]
        if (isHB && nl) { nl.x = box.x - box.w / 2 - 0.9; nl.y = boxBottom(box) + 0.9; nl.a = T.win(t, 'salt', 2.0, 2.6, 5.1, 5.5) }
      }

      // --- электроны: вода — диполь
      const elOut = isHB ? 1 - T.seg(t, 'final', 0, 0.8) : 1 - T.seg(t, 'orient', 0, 0.7)
      if (wat) {
        wat.frame(t, { x: W0[0], y: W0[1], kv: Math.min(kv, isHB ? 1 : 1 - kM), kM, a: Math.min(seg(kv, 0, 0.6), elOut), yaw: 0.5 * Math.sin(Math.max(0, T.local(t, 'water') - 4.6) * 0.8), pitch: 0.12,
          angle: T.win(t, 'water', 4.6, 5.1, T.dur('water') + 0.3, T.dur('water') + 0.6) })
        const hot = T.pulse(t, 'water', 2.4, 4.0)
        wat.o.hot(hot, wat.o.pairs.flat())
        const pairDir = (((isHB ? -52.25 : -90) + 180) * Math.PI) / 180
        lpLab.x = W0[0] + Math.cos(pairDir) * 2.3 + (isHB ? -0.9 : 2.1); lpLab.y = W0[1] + Math.sin(pairDir) * 2.0
        lpLab.a = T.win(t, 'water', 2.6, 3.1, 3.7, 4.0) * (isHB ? 1 : 1 - kM)
      }
      // --- сильвинит: ионы K⁺ (2, 8, 8) и Na⁺ (2, 8)
      ionSch.forEach((A, i) => {
        A.at(IP[i][0], IP[i][1]).view(1, kv * elOut)
        A.atom.q = '+'; A.atom.qA = kv * elOut
        A.atom.sub[0] = labelShells(S, ionShells[i] ?? [])
        A.atom.subA[0] = T.win(t, 'water', 1.4, 2.0, T.dur('water') + 0.2, T.dur('water') + 0.6)
      })

      // --- NH₃·H₂O: аммиак подъезжает, пара азота к H воды; водородная связь; перенос H⁺ малой части
      if (nAt && wat) {
        const kIn = T.seg(t, 'orient', 0.2, 2.0), nx = lerp(NX + 4.5, NX, kIn), ny = W0[1]
        const nA = seg(kIn, 0, 0.4) * elOut
        nAt.at(nx, ny).view(1, nA)
        nHs.forEach((h, i) => { const d = ([0, 90, -90][i] * Math.PI) / 180; h.at(nx + WATER_DS * Math.cos(d), ny + WATER_DS * Math.sin(d)).view(1, nA) })
        nPairs.forEach((p) => p.frame(t, nA))
        nAt.hot(T.pulse(t, 'orient', 2.4, 4.6), nAt.pairs[0])
        if (t >= T.at('color')) pt?.frame(t, elOut)
        hb?.frame(T.seg(t, 'embed', 0.6, 1.8) * (1 - T.seg(t, 'color', 0.4, 0.9)), elOut, -0.75)
        // на шаге color δ± уступают место зарядам ионов NH₄⁺ и OH⁻
        for (const at of [wat.o.atom, wat.h[0].atom, wat.h[1].atom]) at.dqA *= 1 - T.seg(t, 'color', 0.2, 0.7)
        if (br) br.a = elOut * seg(t, (pt?.t1 ?? 0) + 0.3, (pt?.t1 ?? 0) + 0.9)
        if (ohLab) { ohLab.x = W0[0] - 0.4; ohLab.y = W0[1] + 2.2; ohLab.a = elOut * seg(t, (pt?.t1 ?? 0) + 0.2, (pt?.t1 ?? 0) + 0.8) }
        eqMark?.frame((W0[0] + NX) / 2, W0[1] - 2.5, T.seg(t, 'color', 3.4, 4.0), elOut)
        // подпись «неподелённая пара» у азота (шаг orient)
        if (lpLabN) { lpLabN.x = nx - 2.35; lpLabN.y = ny - 1.45; lpLabN.a = T.win(t, 'orient', 2.6, 3.2, 5.6, 6.2) }
      }

      // --- вещество: кристаллогидрат
      if (hyd && t >= T.at('orient') - 0.001) {
        const tO = T.local(t, 'orient')
        const embed = T.seg(t, 'orient', 0.4, 4.8)
        const showAll = T.seg(t, 'embed', 0.3, 1.6)
        const a = toStruct * (1 - sideK) * (1 - (hyd === finB?.st ? 0 : finIn))
        if (!inFinal || hyd !== finB?.st) {
          // двойная соль на шаге color: оба вида катионов по очереди (остальное приглушено)
          const cat2 = !!beat.hlCations && t >= T.at('color')
          const h2 = cat2 ? Math.max(T.win(t, 'color', 0.5, 1.0, 2.2, 2.6), T.win(t, 'color', 2.8, 3.3, 4.6, 5.0)) : 0
          hyd.pose({
            ...hyd.turn(tO * 0.5), embed, a, labels: 1, tags: 0, ...dblGeo,
            ...(cat2 ? { hl: h2, hlSpecies: T.local(t, 'color') < 2.7 ? 'K⁺' : around } : { hl: 1 - showAll, hlParts: orientParts, dim: 0 }),
          })
          // молекула воды видна, когда уже на подлёте (издалека не влетает в край кадра и в подписи)
          if (embed < 1) {
            hyd.waters.forEach((pi, k) => {
              const vis = seg(ease(clamp((embed - k * 0.04) / 0.8)), 0.45, 0.75)
              for (const ai of hyd.parts[pi].atoms) hyd.atoms[ai].a *= vis
            })
          }
        }
        if (glow && catAtom) {
          glow.x = catAtom.x; glow.y = catAtom.y; glow.z = catAtom.z - 0.8; glow.s = 3.2 / zoom; glow.a = 0.7 * T.win(t, 'embed', 4.6, 5.4, T.dur('embed') + 0.6, T.dur('embed') + 1.0)
        }
        // легенда ионов (заряды — в ней, а не над шариками: у тесного фрагмента «2−» ложится на воду)
        legend.html = hydLegend(inScene < nW); legend.x = 62; legend.y = 508; legend.a = T.seg(t, 'embed', 1.2, 1.8) * (1 - sideK)
      }
      // --- вещество: смесь (два зерна растут порознь, срастаются, у иона 6 соседей)
      if (mix && t >= T.at('orient') - 0.001) {
        const tO = T.local(t, 'orient')
        const hlK = t >= T.at('color') ? Math.max(T.win(t, 'color', 0.5, 1.0, 2.2, 2.6), T.win(t, 'color', 2.8, 3.3, 4.6, 5.0)) * (1 - finIn) : 0
        mix.pose({
          ...mix.turn(tO * 0.5), a: toStruct, grow: T.seg(t, 'orient', 0.6, 5.2), links: T.seg(t, 'orient', 4.2, 5.6), join: T.seg(t, 'embed', 0.3, 2.6),
          boundary: T.win(t, 'embed', 2.8, 3.6, T.dur('embed') + 0.2, T.dur('embed') + 0.8), hl: hlK, hlPart: T.local(t, 'color') < 2.7 ? gc[0] : gc[1], labels: hlK,
        })
        legend.html = finB?.legend?.(S.theme) ?? ''
        if (hlK > 0.01) legend.html += `&nbsp;&nbsp;·&nbsp;&nbsp;${S.tr(neighbours(mix.parts[gc[0]].nb.length))}`
        legend.x = 62; legend.y = 508; legend.a = T.seg(t, 'embed', 0.4, 1.0)
      }
      // --- цвет: безводная соль и кристаллогидрат рядом
      if (smpA && smpB && t >= T.at('color') - 0.001) {
        const tc = T.local(t, 'color'), k = T.seg(t, 'color', 0.5, 1.3) * (1 - finIn)
        smpA.pose({ x: -3.0, y: -0.1, k, t: tc })
        smpB.pose({ x: 3.0, y: -0.1, k, t: tc, tintTo: fin.tint ?? null, tintK: T.seg(t, 'color', 1.4, 2.8) })
        sideLab.forEach((L, i) => { L.x = i ? 3.0 : -3.0; L.y = -2.0; L.a = k })
        if (arrow) { arrow.x = 0; arrow.y = 0.1; arrow.a = T.seg(t, 'color', 1.0, 1.6) * (1 - finIn) }
        if (plusW) { plusW.x = 0; plusW.y = 0.95; plusW.a = T.seg(t, 'color', 1.0, 1.6) * (1 - finIn) }
      }

      // --- итог
      if (inFinal) {
        const tf = T.local(t, 'final')
        if (finB) {
          // та же структура, что в кадре, — без вспышки; отдельная (Na₂SO₄: пара октаэдров) или после «двух кусочков» — проявляется
          const same = hyd === finB.st || !!mix
          finB.pose({
            tl: tf, a: side || (hyd !== null && hyd !== finB.st) ? finIn : 1,
            // та же структура: поворот и место продолжаются без скачка
            ...(same ? finB.st.turn(T.local(t, 'orient') * 0.5) : {}), ...dblGeo,
          })
          legend.html = hydLegend(); legend.x = 62; legend.y = 508; legend.a = Math.max(legend.a, T.seg(t, 'final', 0.4, 1.0))
        }
        if (smpF) {
          smpF.pose({ x: samplePos[0], y: samplePos[1], k: T.seg(t, 'final', 0.8, 1.6), t: tf })
          if (meltLab) { meltLab.x = samplePos[0]; meltLab.y = samplePos[1] + 1.35; meltLab.a = T.seg(t, 'final', 1.8, 2.4) }
          melt?.pose({ x: samplePos[0], y: samplePos[1] - 0.9, t: tf, k: T.seg(t, 'final', 2.2, 2.8), w: 1.0, h: 0.9 })
        }
        fsol?.pose({ t, a: finIn, labels: T.seg(t, 'final', 0.6, 1.2), ...(ind ? { tintTo: 'pale-pink', tintK: 0.7 * T.seg(t, 'final', 1.9, 3.0) } : {}) })
        if (indDrop && indLab) {
          // посередине сверху: между шапкой и уравнением HUD
          const dx = SOL_BOX.x + 0.9, top = SOL_BOX.y + SOL_BOX.h / 2
          // капля падает в «стакан» и тает, раствор розовеет
          const fall = ease(T.seg(t, 'final', 1.0, 1.7)), sink = T.seg(t, 'final', 1.65, 2.2)
          indDrop.at(dx, top + 0.5 - 1.1 * fall, 1.6).set({ a: T.seg(t, 'final', 0.95, 1.1) * (1 - sink) * 0.95, r: 0.2 * (1 - 0.6 * sink), labA: 0 })
          indLab.x = dx + 1.75; indLab.y = top - 0.05; indLab.a = T.win(t, 'final', 0.9, 1.4, T.dur('final') - 0.6, T.dur('final'))
        }
      }
      hooks.frame?.(t, ctx)
    },
  }
}

const gen: SceneGenerator = (S, sc, T) => buildHydration(S, sc, T)
export default gen
