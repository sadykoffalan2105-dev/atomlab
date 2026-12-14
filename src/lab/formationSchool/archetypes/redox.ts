// Архетип redox (director §3.6, §3.15, §6): окислительно-восстановительная реакция — сцены групп G11, G12. Три уровня
// по очереди: частицы (раствор с ионами и кусочком металла / газ / кусочек ионного кристалла; чипы степеней окисления
// над атомами, которые её меняют) → электроны (схемы героев, доска баланса, роли, полёт или смещение электронов —
// archetypes/_redoxMicro.ts) → вещество (газ ↑, цвет, ионы в растворе; итог по final: кристаллы из раствора и решётка,
// раствор, газ, жидкость). Всё — из сценария: focus (pattern, reducer, oxidizer, halfReactions, electrons, covalent,
// spectators, gas, colorChange, products, isolate, condition), final, шаги, unique.beat; HUD (уравнение, плашки,
// сноски) рисует mount. Особое — в scenes/<id>.ts через buildRedox(S, sc, T, hooks).
import { clamp, eqTokens, lerp, rich, seg, tintColor } from '../engine'
import type { Atom, L10n, Scenario, SceneGenerator, SceneRuntime, Stage, Timeline, Vec2 } from '../engine'
import { balanceBoard, oxChips } from '../acts/redox'
import type { BalanceBoard, BalanceRow, OxChipSpec } from '../acts/redox'
import { SOL_BOX, boxBottom, boxTop, bubbles, clearSolid, crystals, glassOf, mixHex, paint, poseGlass, quad, showQuad, solution, steam } from '../acts/solution'
import type { Box, Bubbles, Crystals, Glass, Painter, SolParticle, SolSource, Solution, Steam } from '../acts/solution'
import { finalSolution } from '../acts/finalSolution'
import type { FinalSolution } from '../acts/finalSolution'
import { FLAME, flame, puffs, sample } from '../acts/props'
import type { Flame, Puffs, Sample } from '../acts/props'
import { catalystChip, heatGlow, sparkFlash } from '../acts/energy'
import type { CatalystChip, HeatGlow, SparkFlash } from '../acts/energy'
import { GasCloud, Haze, IonPatch, MetalChunk } from '../acts/redoxKit'
import type { ChunkShape, GasSpecies } from '../acts/redoxKit'
import { FIT, fromFinal, ionTpl } from '../structures'
import type { FinalBuilt, FinalSpec } from '../structures'
import { buildMicro, parseHalf } from './_redoxMicro'
import type { Micro, MicroBeat, RedoxFocus } from './_redoxMicro'

export type { RedoxFocus, Micro } from './_redoxMicro'

// ================================================================ уникальные моменты
export type RedoxBeat = MicroBeat & {
  /** вид кусочка металла */
  chunk?: ChunkShape
  /** значок «без воздуха» (CrCl₂: раствор голубой, пока нет воздуха) */
  noAir?: boolean
  /** цвет кристаллов, что растут из раствора, если это кристаллогидрат другого цвета (FeSO₄·7H₂O — зеленоватый) */
  crystTint?: string
}
const BEATS: Readonly<Record<string, RedoxBeat>> = {
  violetFlameK: { chunk: 'lump' },
  calmLi: { chunk: 'lump' },
  twoWatersTwoE: { chunk: 'lump' },
  paleGreenFe2: { chunk: 'filings', crystTint: 'pale-green' },
  onlyTwoWithHCl: { chunk: 'nail', stays: true },
  ribbonFizz: { chunk: 'ribbon' },
  skyBlueCr2: { chunk: 'lump', noAir: true },
  brownGasAg: { chunk: 'lump' },
  sixElectronsNO: { chunk: 'granules' },
  breakOO: { breakFlash: true },
  minus1ToMinus2: { chipNote: true },
}

const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
const PHENOL = L3('фенолфталеин', 'fenolftalein', 'phenolphthalein')
const NO_AIR = L3('без воздуха', 'havosiz', 'no air')
const BOTH = (el: string): L10n => L3(`${el} — и восстановитель, и окислитель`, `${el} — ham qaytaruvchi, ham oksidlovchi`, `${el} is both the reducing and the oxidising agent`)
const ONLY_COLD = L3('синяя жидкость — только на сильном холоде', 'koʻk suyuqlik — faqat kuchli sovuqda', 'a blue liquid only when very cold')
const AT25 = L3('при 25 °C — смесь газов NO и NO₂', '25 °C da — NO va NO₂ gazlari aralashmasi', 'at 25 °C: a mixture of NO and NO₂ gases')
/** итог-решётка в узком кадре: сдвиг влево-вниз (ед. сцены) и масштаб — ниже столбика ярлыков HUD */
const NARROW_FIN = { dx: 1.6, dy: 1.1, k: 0.8 }
/** во сколько раз крупнее главный многоатомный ион соли в «стакане» (ClO₃⁻ рядом с K⁺ и Cl⁻ — не «мелочь») */
const BIG_ION = 1.75
const COOL_CRYST = L3('при охлаждении — кристаллы', 'sovitilganda — kristallar', 'crystals form on cooling')

// ================================================================ цветная жидкость в итоге (N₂O₃)
/** жидкость своего цвета вокруг молекул итога: заливка, яркая линия поверхности и тонкий контур сосуда — видна и в
 *  тёмной теме (раньше — мягкая дымка, на тёмном фоне синяя жидкость пропадала, ревью Fable О6) */
const poolP: Painter = (x, y) => [1, (1 - seg(Math.abs(x), 0.95, 0.995)) * (1 - seg(Math.abs(y), 0.94, 0.995)) * (0.8 + 0.2 * (1 - (y + 1) / 2))]
const lineP: Painter = (_x, y) => [1, Math.exp(-y * y * 6)]
class LiquidPool {
  private readonly S: Stage
  private readonly fill: ReturnType<typeof quad>
  private readonly surf: ReturnType<typeof quad>
  private readonly G: Glass
  constructor(S: Stage) {
    this.S = S
    this.fill = quad(S, paint(S, 'rx-pool', 128, 128, poolP))
    this.surf = quad(S, paint(S, 'rx-pool-line', 64, 16, lineP))
    this.G = glassOf(S)
  }
  pose(b: Box, tint: string, a: number): void {
    if (a <= 0.003) return
    const dark = this.S.theme === 'dark', c = tintColor(tint), top = boxTop(b)
    showQuad(this.fill, b.x, b.y, -9.4, b.w, b.h, dark ? mixHex(c, 0xffffff, 0.16) : c, a * (dark ? 0.5 : 0.38))
    showQuad(this.surf, b.x, top - 0.04, -9.3, b.w * 0.97, 0.16, dark ? mixHex(c, 0xffffff, 0.55) : mixHex(c, 0x0b1a33, 0.25), a * (dark ? 0.9 : 0.75))
    poseGlass(this.G, { ...b, h: b.h + 0.04 }, 1, a * (dark ? 1 : 0.85))
  }
}

// ================================================================ контекст «частицы»
type Sp = GasSpecies & { tint?: string | null }
type CtxSpec = {
  /** раствор в «стакане» или частицы без «стакана» */
  sol: boolean
  /** частицы реагентов и продуктов (ионы и молекулы раствора / газа) */
  A: Sp[]
  B: Sp[]
  /** кусочек ионного кристалла (реагент / продукт) */
  patchA?: GasSpecies[]
  patchB?: GasSpecies[]
  /** кусочек металла (или угля, серы, натрия): где лежит */
  chunk?: { el: string; shape: ChunkShape; place: 'bottom' | 'float' | 'side' }
  /** газ-продукт: пузырьки в растворе или облачко над твёрдым */
  gasOut?: { f: string; tint: string | null; molecule?: string }
  /** герои чипов на шаге states: [формула частицы, элемент, степень окисления]; «chunk» — главный атом кусочка;
   *  muted — степень не меняется, но текст шага её называет (бледный чип, частица не приглушается) */
  heroes: Array<{ f: string; el: string; ox: number; muted?: boolean }>
  /** цвет раствора / газа до и после (tintB не задан — как tintA; null — бесцветный) */
  tintA?: string | null
  tintB?: string | null
  /** индикатор в воде (металл + вода) */
  indicator?: boolean
}
const sp = (f: string, n: number, tint?: string | null): Sp => ({ f, n, tint })
/** атомы, чья степень окисления не меняется, но названа в тексте шага states числом — им тоже чип (О4) */
const KEEP_OX: Readonly<Record<string, Array<{ f: string; el: string; ox: number }>>> = {
  koh: [{ f: 'H₂O', el: 'O', ox: -2 }],
  hclo: [{ f: 'H₂O', el: 'O', ox: -2 }, { f: 'H₂O', el: 'H', ox: 1 }],
  no2: [{ f: 'NO', el: 'O', ox: -2 }],
  salt_fe2_cl: [{ f: 'Cl⁻', el: 'Cl', ox: -1 }],
  tb_crcl2: [{ f: 'Cl⁻', el: 'Cl', ox: -1 }],
  tb_cac2: [{ f: 'Ca²⁺', el: 'Ca', ox: 2 }, { f: 'O²⁻', el: 'O', ox: -2 }],
}

function ctxSpec(sc: Scenario, f: RedoxFocus, beat: RedoxBeat): CtxSpec {
  const id = sc.id, R = f.reducer, O = f.oxidizer, p = f.pattern
  const cc = f.colorChange ?? null
  const gas = f.gas ?? null
  const gasOut = gas ? { f: gas.f, tint: gas.tint ?? null } : undefined
  if (p === 'metalAcid') {
    const an = (f.spectators ?? [])[0] ?? 'Cl⁻', z = an === 'SO₄²⁻' ? 2 : 1
    return {
      sol: true, A: [sp('H⁺', 4), sp(an, 4 / z)], B: [sp(R.el + '²⁺', 2, cc?.to ?? null), sp(an, 4 / z)],
      chunk: { el: R.el, shape: beat.chunk ?? 'lump', place: 'bottom' }, gasOut, heroes: [{ f: 'chunk', el: R.el, ox: 0 }, { f: 'H⁺', el: 'H', ox: 1 }], tintB: cc?.to ?? null,
    }
  }
  if (p === 'metalWater') {
    const ion = R.el + (R.to === 2 ? '²⁺' : '⁺')
    return {
      sol: true, A: [sp('H₂O', 2)], B: [sp(ion, R.to === 2 ? 1 : 2), sp('OH⁻', 2)], indicator: true,
      chunk: { el: R.el, shape: 'lump', place: R.el === 'Ba' ? 'bottom' : 'float' }, gasOut, heroes: [{ f: 'chunk', el: R.el, ox: 0 }, { f: 'H₂O', el: 'H', ox: 1 }], tintB: 'crimson',
    }
  }
  if (p === 'metalHNO3') {
    const zn = R.n > 1
    return {
      sol: true, A: [sp('H⁺', zn ? 4 : 2), sp('NO₃⁻', zn ? 4 : 2)], B: zn ? [sp('Zn²⁺', 2), sp('NO₃⁻', 4), sp('H₂O', 1)] : [sp('Ag⁺', 1), sp('NO₃⁻', 1), sp('H₂O', 1)],
      chunk: { el: R.el, shape: beat.chunk ?? 'lump', place: 'bottom' }, gasOut: gasOut ? { ...gasOut, molecule: gasOut.f } : undefined,
      heroes: [{ f: 'chunk', el: R.el, ox: 0 }, { f: 'NO₃⁻', el: 'N', ox: 5 }],
    }
  }
  if (p === 'ionOxidation') {
    return {
      sol: true, A: [sp('K⁺', 4), sp('MnO₄²⁻', 2, 'dark-green'), sp('Cl₂', 1)], B: [sp('K⁺', 4), sp('MnO₄⁻', 2, 'violet'), sp('Cl⁻', 2)],
      heroes: [{ f: 'MnO₄²⁻', el: 'Mn', ox: 6 }, { f: 'Cl₂', el: 'Cl', ox: 0 }], tintA: 'dark-green', tintB: 'violet',
    }
  }
  if (p === 'disproportionation') {
    if (id === 'hclo') return { sol: true, A: [sp('Cl₂', 2), sp('H₂O', 1)], B: [sp('HClO', 1), sp('H⁺', 1), sp('Cl⁻', 1), sp('Cl₂', 1)], heroes: [{ f: 'Cl₂', el: 'Cl', ox: 0 }], tintA: 'pale-yellow-green', tintB: 'pale-yellow-green' }
    if (id === 'tb_caocl2') return { sol: false, A: [sp('Cl₂', 2)], B: [sp('H₂O', 1)], patchA: [{ f: 'Ca²⁺', n: 3 }, { f: 'OH⁻', n: 6 }], patchB: [{ f: 'Ca²⁺', n: 3 }, { f: 'Cl⁻', n: 3 }, { f: 'ClO⁻', n: 3 }], heroes: [{ f: 'Cl₂', el: 'Cl', ox: 0 }] }
    if (R.e > 1) return { sol: true, A: [sp('K⁺', 6), sp('OH⁻', 6), sp('Cl₂', 3)], B: [sp('K⁺', 6), sp('ClO₃⁻', 1), sp('Cl⁻', 5), sp('H₂O', 1)], heroes: [{ f: 'Cl₂', el: 'Cl', ox: 0 }], tintA: 'pale-yellow-green', tintB: null }
    return { sol: true, A: [sp('K⁺', 2), sp('OH⁻', 2), sp('Cl₂', 1)], B: [sp('K⁺', 2), sp('ClO⁻', 1), sp('Cl⁻', 1), sp('H₂O', 1)], heroes: [{ f: 'Cl₂', el: 'Cl', ox: 0 }], tintA: 'pale-yellow-green', tintB: null }
  }
  if (p === 'peroxideReduce' && id === 'salt_na_clo2') {
    return {
      sol: true, A: [sp('Na⁺', 2), sp('OH⁻', 2), sp('H₂O₂', 1), sp('ClO₂', 2)], B: [sp('Na⁺', 2), sp('ClO₂⁻', 2), sp('H₂O', 2)], gasOut,
      heroes: [{ f: 'H₂O₂', el: 'O', ox: -1 }, { f: 'ClO₂', el: 'Cl', ox: 4 }], tintA: 'yellow-green', tintB: null,
    }
  }
  if (p === 'peroxideReduce') {
    const M = R.el
    return { sol: false, A: [], B: [], patchA: [{ f: M + '⁺', n: 4 }, { f: 'O₂²⁻', n: 2 }], patchB: [{ f: M + '⁺', n: 6 }, { f: 'O²⁻', n: 3 }], chunk: { el: M, shape: 'lump', place: 'side' }, heroes: [{ f: 'chunk', el: M, ox: 0 }, { f: 'O₂²⁻', el: 'O', ox: -1 }] }
  }
  if (id === 'tb_bao2') return { sol: false, A: [sp('O₂', 3)], B: [], patchA: [{ f: 'Ba²⁺', n: 4 }, { f: 'O²⁻', n: 4 }], patchB: [{ f: 'Ba²⁺', n: 4 }, { f: 'O₂²⁻', n: 4 }], heroes: [{ f: 'O²⁻', el: 'O', ox: -2 }, { f: 'O₂', el: 'O', ox: 0 }] }
  if (p === 'oxidationO2') {
    const rf = R.f, n = id === 'hno3' ? 4 : 4
    const A = id === 'hno3' ? [sp('NO₂', 4), sp('O₂', 1), sp('H₂O', 2)] : [sp(rf, n), sp('O₂', 2)]
    const prod = f.products[0].f
    return { sol: false, A, B: [sp(prod, 4)], heroes: [{ f: rf, el: R.el, ox: R.from }, { f: 'O₂', el: 'O', ox: 0 }], tintA: cc?.from ?? null, tintB: cc?.to ?? null }
  }
  if (p === 'comproportionation') return { sol: false, A: [], B: [], patchA: [{ f: 'Fe²⁺', n: 4 }, { f: 'S²⁻', n: 4 }], patchB: [{ f: 'Fe²⁺', n: 4 }, { f: 'S₂²⁻', n: 4 }], chunk: { el: 'S', shape: 'lump', place: 'side' }, heroes: [{ f: 'S²⁻', el: 'S', ox: -2 }, { f: 'chunk', el: 'S', ox: 0 }] }
  if (p === 'carbothermic') return { sol: false, A: [], B: [], patchA: [{ f: 'Ca²⁺', n: 4 }, { f: 'O²⁻', n: 4 }], patchB: [{ f: 'Ca²⁺', n: 4 }, { f: 'C₂²⁻', n: 4 }], chunk: { el: 'C', shape: 'lump', place: 'side' }, gasOut: { f: 'CO', tint: null }, heroes: [{ f: 'chunk', el: 'C', ox: 0 }] }
  if (p === 'radicalPair') return { sol: false, A: [sp('NO', 3), sp('NO₂', 3)], B: [sp('N₂O₃', 3)], heroes: [{ f: 'NO', el: 'N', ox: 2 }, { f: 'NO₂', el: 'N', ox: 4 }], tintA: cc?.from ?? null, tintB: cc?.to ?? null }
  void O
  throw new Error(`redox: нет контекста для «${p}» (${id})`)
}

// ================================================================ хуки особых сцен
export type RedoxCtx = { S: Stage; sc: Scenario; T: Timeline; f: RedoxFocus; beat: RedoxBeat; micro: Micro; spec: CtxSpec }
export type RedoxHooks = {
  beat?: RedoxBeat
  setup?(c: RedoxCtx): void
  frame?(t: number, c: RedoxCtx): void
}

// ================================================================ генератор
export function buildRedox(S: Stage, sc: Scenario, T: Timeline, hooks: RedoxHooks = {}): SceneRuntime {
  const f = sc.focus as unknown as RedoxFocus
  const fin = sc.final as unknown as FinalSpec & { tint?: string; habit?: string; species?: string[]; weak?: boolean; reversible?: boolean; onlyCold?: boolean }
  const beat: RedoxBeat = { ...(BEATS[sc.unique.beat] ?? {}), ...hooks.beat }
  console.assert(['reactants', 'states', 'balance', 'transfer', 'products', 'final'].every((s) => T.has(s)), `${sc.id}: шаги архетипа redox`)
  // наука: «отдано = принято» по полуреакциям и focus
  const R = f.reducer, Ox = f.oxidizer
  const halves = f.halfReactions.map(parseHalf)
  console.assert(R.e * R.n === f.electrons || f.pattern === 'oxidationO2' || f.pattern === 'disproportionation', `${sc.id}: отдано ${R.e}×${R.n}, focus.electrons ${f.electrons}`)
  console.assert(halves.length === 2, `${sc.id}: две полуреакции`)

  const spec = ctxSpec(sc, f, beat)
  spec.heroes.push(...(KEEP_OX[sc.id] ?? []).map((h) => ({ ...h, muted: true })))
  const micro = buildMicro({ S, sc, T, f, beat })
  console.assert(micro.tEnd <= T.end('transfer', -0.1), `${sc.id}: главное событие не успевает за шаг transfer (${micro.tEnd.toFixed(2)} > ${T.end('transfer').toFixed(2)})`)

  // ---------------------------------------------------------------- контекст: «стакан» или свободное место
  // металл + вода: «стакан» ниже — пламя над водой не заходит на шапку
  const box: Box = f.pattern === 'metalWater' ? { x: 0, y: -0.35, w: 9.8, h: 5.6 } : { ...SOL_BOX }
  const cold = f.condition?.temp === 'cold', hot = f.condition?.temp === 'hot' || /t°/.test(sc.equation.cond ?? '') || !!f.condition?.furnace
  let solA: Solution | null = null, solB: Solution | null = null
  if (spec.sol) {
    const src = (list: Sp[], tint?: string | null): SolSource => ({ f: '', label: null, sub: null, tint: tint ?? null, ions: list.map((x) => ({ f: x.f, n: x.n, tint: x.tint ?? null })) })
    const nPart = Math.max(spec.A.reduce((s, x) => s + x.n, 0), spec.B.reduce((s, x) => s + x.n, 0))
    const scale = nPart > 11 ? 0.82 : nPart > 8 ? 0.9 : 1
    // места частиц: кусочку металла оставляем угол «стакана»
    const reserve = [
      ...(spec.chunk ? [{ x: spec.chunk.place === 'float' ? -2.4 : -2.6, y: spec.chunk.place === 'float' ? boxTop(box) - 0.85 : boxBottom(box) + 0.7, R: 1.6 }] : []),
      // подпись газа над пузырьками, «без воздуха», «фенолфталеин»
      ...(spec.gasOut ? [{ x: box.x + box.w * 0.3, y: boxTop(box) - 0.45, R: 0.9 }] : []),
      ...(spec.indicator ? [{ x: box.x + box.w / 2 - 1.7, y: boxBottom(box) + 0.4, R: 1.0 }] : []),
    ]
    solA = solution(S, { sources: [src(spec.A, spec.tintA)], box, water: spec.A.some((x) => x.f === 'H₂O') ? 9 : 10, seed: 5 + sc.id.length, reserve, scale })
    solB = solution(S, { sources: [src(spec.B, spec.tintB)], box, water: 0, seed: 11 + sc.id.length, reserve, scale })
  }
  // главный многоатомный ион соли в «стакане» продуктов — один (ClO₃⁻ в KClO₃): показываем крупно
  const finF = new Set(((sc.final as { ions?: Array<{ f: string }> }).ions ?? []).map((x) => x.f))
  const bigIons: SolParticle[] = solB && spec.B.some((x) => x.n === 1 && finF.has(x.f))
    ? solB.parts.filter((p) => p.kind === 'group' && p.charge < 0 && p.atoms.length >= 4 && finF.has(p.f) && spec.B.find((x) => x.f === p.f)?.n === 1) : []
  // без «стакана»: кусочек кристалла слева, газ / кусочек справа
  const FA: Box = spec.patchA ? { x: 3.3, y: 0.4, w: 5.4, h: 4.6 } : { x: 0, y: 0.35, w: 11.5, h: 5.6 }
  const gasA = !spec.sol && spec.A.length ? new GasCloud(S, { species: spec.A, box: FA, seed: 3 + sc.id.length }) : null
  const gasB = !spec.sol && spec.B.length && !spec.patchB ? new GasCloud(S, { species: spec.B, box: { x: 0, y: 0.35, w: 11.5, h: 5.6 }, seed: 9 }) : null
  const patchC: Vec2 = spec.chunk || spec.A.length ? [-3.3, 0.2] : [0, 0.2]
  const patchA = spec.patchA ? new IonPatch(S, { species: spec.patchA, c: patchC, step: 1.2 }) : null
  const patchB = spec.patchB ? new IonPatch(S, { species: spec.patchB, c: [-1.2, 0.2], step: 1.2 }) : null
  const chunk = spec.chunk ? new MetalChunk(S, spec.chunk.el, { shape: spec.chunk.shape, r: spec.chunk.el === 'C' || spec.chunk.el === 'S' ? 0.36 : 0.3 }) : null
  const chunkAt: Vec2 = !spec.chunk ? [0, 0] : spec.chunk.place === 'side' ? [3.4, 0.0] : spec.chunk.place === 'float' ? [-2.4, boxTop(box) - 0.85] : [-2.6, boxBottom(box) + 0.55]
  const chunkLab = chunk ? S.label(rich(spec.chunk!.el), { cls: 'tag', size: 19 }) : null
  // газ-продукт
  const floatC = spec.chunk?.place === 'float'
  const bub: Bubbles | null = spec.sol && spec.gasOut ? bubbles(S, { box, f: spec.gasOut.f, n: f.gas?.vigorous ? 22 : f.gas?.calm ? 10 : 13, seed: 4, tint: spec.gasOut.tint ?? undefined, molecule: spec.gasOut.molecule, origin: spec.chunk ? { x: chunkAt[0], y: chunkAt[1] + (floatC ? -1.1 : 0.2), spread: floatC ? 1.5 : 1.0 } : undefined }) : null
  const smoke: Puffs | null = !spec.sol && spec.gasOut ? puffs(S, { kind: 'vapor', color: 0xc9d2de, n: 6, seed: 5, size: 1.1 }) : null
  // угарный газ из печи — чёткая молекула C≡O, а не только дымка (tb_cac2)
  const coMol = f.pattern === 'carbothermic' ? (() => { const c = S.atom('C'), o = S.atom('O'); return { c, o, s: S.stick(c, o, 3) } })() : null
  const gasLab: ReturnType<typeof S.label> | null = !spec.sol && spec.gasOut ? S.label(`${rich(spec.gasOut.f)}&thinsp;↑`, { cls: 'tag', size: 20 }) : null
  const brown: Puffs | null = spec.gasOut?.tint === 'brown' && spec.sol ? puffs(S, { kind: 'vapor', color: 0xa0522d, n: 6, seed: 8, size: 1.3 }) : null
  const fl: Flame | null = f.gas?.ignites ? flame(S, { color: FLAME[R.el] ?? 0x9b6bff }) : null
  const phenol = spec.indicator ? S.label(PHENOL, { cls: 'muted', size: 16 }) : null
  const noAir = beat.noAir ? S.label(NO_AIR, { cls: 'tag', size: 16 }) : null
  // над газом и жидкостью — их цвет (бурый NO₂, синий N₂O₃); у кусочков кристалла дымки нет
  const haze: Haze | null = !spec.sol && !spec.patchA && (spec.tintA || spec.tintB) ? new Haze(S) : null
  // условия: нагрев / холод / катализатор / дуга
  const heatBox: Box = spec.sol ? box : { x: 0, y: 0.5, w: 12, h: 4.2 }
  const heat: HeatGlow | null = hot && !cold ? heatGlow(S, { mode: 'heat', box: heatBox, badge: [heatBox.x - heatBox.w / 2 + 0.2, boxBottom(heatBox) - 0.5] }) : null
  const cool: HeatGlow | null = cold || f.condition?.crystallizeOnCooling ? heatGlow(S, { mode: 'cool', box: heatBox, badge: [heatBox.x - heatBox.w / 2 + 0.2, boxBottom(heatBox) - 0.5] }) : null
  const cat: CatalystChip | null = f.condition?.catalyst ? catalystChip(S, { f: f.condition.catalyst, at: [0, -3.55] }) : null
  const arc: SparkFlash | null = f.condition?.furnace ? sparkFlash(S, { kind: 'discharge', at: [3.4, 1.0], badge: [3.4, 3.0], size: 3.4 }) : null
  // узкий кадр: подпись разряда — под дугой (над ней — столбик ярлыков HUD)
  const arcN: SparkFlash | null = f.condition?.furnace ? sparkFlash(S, { kind: 'discharge', at: [3.4, 1.0], badge: [3.8, -1.15], size: 3.4 }) : null

  // ---------------------------------------------------------------- чипы степеней окисления
  // частица-герой повёрнута так, чтобы над атомом с чипом не было других атомов (кадр — функция t: поворот постоянный)
  const heroPs: Array<{ p: SolParticle; yaw: number; pitch: number }> = []
  const orient = (P: SolParticle, A: Atom): { yaw: number; pitch: number } => {
    for (const pitch of [0.3, -0.3, 1.1, -1.1, 1.5, -1.5, Math.PI - 0.3]) for (let k = 0; k < 16; k++) {
      P.x = 0; P.y = 0; P.z = 0; P.s = 1; P.yaw = k * 0.3927; P.pitch = pitch; P.a = 0; P.apply()
      if (P.atoms.every((B) => B === A || !(Math.abs(B.x - A.x) < 0.5 && B.y > A.y - 0.1 && B.y - A.y < 1.35))) return { yaw: P.yaw, pitch }
    }
    return { yaw: 0.3, pitch: 0.3 }
  }
  const mutedPs: SolParticle[] = []
  const hero = (h: { f: string; el: string; muted?: boolean }): Atom | null => {
    if (h.f === 'chunk') return chunk ? chunk.balls[chunk.main] : null
    const pool: SolParticle[] = solA ? solA.all(h.f) : gasA ? gasA.all(h.f) : []
    const pp = pool.length ? pool : patchA ? patchA.all(h.f) : []
    // в кусочке кристалла — ион верхнего ряда (над ним никого), в растворе — не первый своего вида (у первого подпись);
    // бледный чип — на другой частице того же вида, если она есть (чтобы два чипа не теснились на одной молекуле)
    const used = new Set(heroPs.map((x) => x.p))
    const P = patchA && !pool.length ? [...pp].sort((x, y) => patchA.yOf(y) - patchA.yOf(x))[0]
      : h.muted ? pp.slice(1).find((x) => !used.has(x)) ?? pp[1] ?? pp[0] : pp[1] ?? pp[0]
    const A = P?.atoms.find((x) => x.el === h.el) ?? null
    if (P && A && P.atoms.length > 1 && !used.has(P)) heroPs.push({ p: P, ...orient(P, A) })
    if (P && h.muted) mutedPs.push(P)
    return A
  }
  const heroSpecs: OxChipSpec[] = spec.heroes.flatMap((h): OxChipSpec[] => { const atom = hero(h); return atom ? [{ atom, from: h.ox, muted: h.muted }] : [] })
  console.assert(heroSpecs.length === spec.heroes.length, `${sc.id}: герои чипов найдены не все`)
  const chipsA = oxChips(T, heroSpecs, { show: { step: 'states', at: 0.6 }, hide: { step: 'balance', at: 0.35 }, dy: 0.05 })
  // на схеме чип — над внешним кольцом атома (не на электронах); у шариков — над шариком
  const dyOf = (A: Atom): number => Math.round((A.nRings > 0 ? Math.max(0.05, A.ringRadius(A.outer) - 0.42) : 0.05) * 100) / 100
  const byDy = new Map<number, OxChipSpec[]>()
  for (const c of micro.chips) { const d = Math.round((dyOf(c.atom) + (micro.chipLift?.get(c.atom) ?? 0)) * 100) / 100; byDy.set(d, [...(byDy.get(d) ?? []), c]) }
  const chipsM = [...byDy].map(([dy, list]) => oxChips(T, list, { show: { step: 'balance', at: 1.5 }, hide: { step: 'products', at: 0.9 }, dy }))

  // ---------------------------------------------------------------- доска баланса и роли
  const tRow = [T.at('balance', 2.2), T.at('balance', 3.3)]
  const rows: BalanceRow[] = micro.rows
    ? micro.rows.map((r, i) => ({ ...r, on: tRow[i] }))
    : halves.map((h, i) => ({ text: h.text, mult: h.mult, role: /−\s*\d*e⁻/.test(h.text) ? 'reducer' : 'oxidizer', on: tRow[i] }))
  // доска гаснет в начале «продуктов», но итог счётчика держится ≥ 1,5 с после последнего электрона (О8)
  let tCnt = -Infinity
  if (micro.counter) {
    const c = micro.counter, nEnd = c.count(T.at('products'))
    for (let x = c.t0; x <= T.at('products'); x += 0.05) if (c.count(x) >= nEnd) { tCnt = x; break }
  }
  const board: BalanceBoard = balanceBoard(S, T, {
    rows,
    counter: micro.counter ? { transfer: micro.counter as unknown as import('../acts/transfer').ElectronTransfer } : undefined,
    hide: Math.min(T.at('products', 1.2), Math.max(T.at('products', 0.5), tCnt + 1.95)),
  })
  const roleOn = (role: 'reducer' | 'oxidizer'): number => {
    const i = rows.findIndex((r) => r.role === role)
    return i >= 0 ? tRow[i] : tRow[role === 'reducer' ? 0 : 1]
  }
  const roleLabs = micro.roles.map((r) => ({ r, lab: S.label(r.role === 'reducer' ? L3('восстановитель', 'qaytaruvchi', 'reducing agent') : L3('окислитель', 'oksidlovchi', 'oxidising agent'), { cls: 'tag', size: 16 }) }))
  const same = R.el === Ox.el && f.pattern !== 'radicalPair' ? S.label(BOTH(R.el), { cls: 'tag', size: 17, fixed: true, ax: 0, ay: 1 }) : null

  // ---------------------------------------------------------------- итог
  const evap = fin.kind === 'ionicLattice' && spec.sol
  const latOpts = fin.kind === 'ionicLattice' ? { kind: fin.lattice ?? 'schema', ions: fin.ions ?? [], cn: (fin.cn ?? null) as Array<number | null> | null } : null
  const cryst: Crystals | null = evap && latOpts ? crystals(S, { box, tint: beat.crystTint ?? fin.tint ?? 'white', glass: !beat.crystTint && clearSolid(sc), shape: 'cube', n: 7, seed: 9, lattice: latOpts }) : null
  const stm: Steam | null = evap && !f.condition?.crystallizeOnCooling ? steam(S, { box }) : null
  const finSol: FinalSolution | null = fin.kind === 'solution'
    ? finalSolution(S, { species: (fin.species ?? []) as never, tint: fin.tint ?? null, weak: !!fin.weak, reversible: !!fin.reversible || !!f.condition?.reversible, box })
    : null
  const built: FinalBuilt | null = !evap && !finSol ? fromFinal(S, sc.id, fin) : null
  const legend = S.label('', { fixed: true, ax: 0, size: 19 })
  const smp: Sample | null = built && fin.kind === 'ionicLattice' ? sample(S, { shape: 'heap', tint: fin.tint ?? 'white', size: 1.3, metallic: fin.tint === 'brass-yellow' }) : null
  const coldTag = fin.onlyCold || (cold && fin.kind === 'liquid') ? S.label(ONLY_COLD, { cls: 'tag', size: 17 }) : null
  const at25 = coldTag && sc.id === 'tb_n2o3' ? S.label(AT25, { cls: 'muted', size: 16 }) : null
  const coolTag = f.condition?.crystallizeOnCooling ? S.label(COOL_CRYST, { cls: 'tag', size: 17 }) : null
  const finHaze: Haze | null = built && built.kind === 'gas' && fin.tint ? new Haze(S) : null
  const pool: LiquidPool | null = built && built.kind === 'liquid' && fin.tint ? new LiquidPool(S) : null
  // сосуд вокруг молекул жидкости: границы — по положению частиц в начале итога (с запасом на покачивание)
  const poolBox: Box | null = pool && built ? ((): Box => {
    built.pose({ tl: 0, a: 1 })
    const xs = built.st.atoms.map((A) => A.x), ys = built.st.atoms.map((A) => A.y)
    const x0 = Math.min(...xs) - 0.75, x1 = Math.max(...xs) + 0.75, y0 = Math.min(...ys) - 0.6, y1 = Math.max(...ys) + 0.55
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 }
  })() : null
  const finCool: HeatGlow | null = coldTag ? heatGlow(S, { mode: 'cool', box: poolBox ?? { x: 0, y: -0.4, w: 9, h: 5 }, badge: false }) : null

  const ctx: RedoxCtx = { S, sc, T, f, beat, micro, spec }
  hooks.setup?.(ctx)

  // ---------------------------------------------------------------- уравнение: стрелка и продукты — на шаге products
  const toks = eqTokens(sc.equation.text), ai = toks.findIndex((x) => x.kind === 'arr'), tE = T.at('reactants')
  const tProd = T.at('products', 0.8)
  const eqOn = toks.map((_, i) => (ai >= 0 && i >= ai ? tProd : tE + 0.4 + 0.25 * i))
  const zoomCtx = spec.sol ? 1.0 : 0.95

  return {
    duration: T.total,
    steps: T.steps,
    hud: { eq: eqOn },
    frame(t) {
      if (t < T.at('reactants')) return
      // ---------------- доли шагов
      const appear = T.seg(t, 'reactants', 0.1, 1.0)
      const toMicro = T.seg(t, 'balance', 0.0, 0.9)
      const fromMicro = T.seg(t, 'products', 0.2, 1.1)
      const aM = T.seg(t, 'balance', 0.35, 1.2) * (1 - T.seg(t, 'products', 0.1, 0.9))
      const kV = T.seg(t, 'balance', 0.6, 1.9)
      const kF = T.seg(t, 'final', 0, 1.2)
      const aA = appear * (1 - toMicro)
      const aB = fromMicro * (evap ? 1 : 1 - kF)
      const dimK = T.win(t, 'states', 0.3, 0.9, 5.0, 5.5)
      const labK = T.seg(t, 'reactants', 0.9, 1.5)
      // ---------------- zoom: контекст → схемы → контекст → итог
      // узкий кадр (телефон): подписи HUD крупнее относительно сцены — схемы атомов чуть мельче, чипы верхних атомов не
      // заходят на название и уравнение
      const narrow = S.root.classList.contains('fs-compact')
      const zMic = lerp(zoomCtx, micro.zoom * (narrow ? 0.86 : 1), T.seg(t, 'balance', 0, 1.1))
      const zBack = lerp(zMic, zoomCtx, T.seg(t, 'products', 0.1, 1.0))
      S.view.zoom = evap ? zBack : lerp(zBack, built?.kind === 'gas' ? FIT.gasZoom : FIT.zoom, kF)

      // ---------------- контекст A (реагенты) и B (продукты)
      const heroF = new Set(spec.heroes.filter((h) => !h.muted).map((h) => h.f))
      const dim: Record<string, number> = {}, hl: Record<string, number> = {}
      for (const x of [...spec.A, ...(spec.patchA ?? [])]) { if (heroF.has(x.f)) hl[x.f] = 0.6 * dimK; else dim[x.f] = dimK }
      const tintK = T.seg(t, 'products', 1.0, 3.6)
      const evK = evap && !f.condition?.crystallizeOnCooling ? T.seg(t, 'final', 0.1, 1.8) : 0
      const zoomK = T.seg(t, 'final', 2.2, 3.3)
      if (solA && solB) {
        // «стакан» продуктов: вода — из «стакана» реагентов (он виден в шагах 1–2 и 5–6)
        const waterOn = Math.max(0, fromMicro) * (1 - zoomK)
        solA.pose({ t, a: aA + waterOn * (1 - aA), clouds: 1, particles: 1 - fromMicro, water: 1, labels: labK * (1 - toMicro), dim, hl, tint: spec.tintA ?? null, tintTo: spec.tintB !== undefined ? spec.tintB : spec.tintA ?? null, tintK, evap: evK, level: 1 - 0.7 * evK, drift: 0.6 })
        solB.pose({ t, a: aB * (1 - zoomK), clouds: 0, particles: 1 - T.seg(t, 'final', 0.4, 1.2), water: 0, labels: T.seg(t, 'products', 1.2, 1.8) * (1 - T.seg(t, 'final', 0, 0.5)), sink: T.seg(t, 'final', 0.3, 1.9), drift: 0.6 })
        // единственный многоатомный ион соли (ClO₃⁻): крупнее и в ракурсе, где видна форма — пирамида вершиной Cl вверх,
        // чуть сверху, один O к нам и два по бокам позади («тренога»); медленно поворачивается вокруг своей оси
        for (const p of bigIons) {
          p.s *= BIG_ION
          if (ionTpl(p.f).shape === 'pyramid') { p.yaw = 0; p.pitch = -1.36; p.roll = Math.PI / 6 + 0.35 * Math.sin(t * 0.45) }
          p.apply()
        }
      }
      if (haze) haze.pose({ x: 0, y: 0.35, w: 12.5, h: 6.6, a: Math.max(aA, aB * (1 - kF)), tint: spec.tintA ?? null, tintTo: spec.tintB !== undefined ? spec.tintB : spec.tintA ?? null, k: tintK })
      if (gasA) gasA.pose({ t, a: aA, labels: labK, dim, hl })
      if (gasB) gasB.pose({ t, a: aB, labels: T.seg(t, 'products', 1.2, 1.8) })
      if (patchA) patchA.pose({ t, a: aA, labels: labK, dim, hl })
      // у героя подпись вида гаснет, пока над ним чип
      for (const h of heroPs) { h.p.yaw = h.yaw; h.p.pitch = h.pitch; if (h.p.rep) h.p.tagA *= 1 - T.seg(t, 'states', 0.2, 0.6); h.p.apply() }
      // частица с бледным чипом не приглушается вместе со своим видом (чип виден на ней)
      if (dimK > 0) for (const P of mutedPs) for (const B of P.atoms) B.a = Math.max(B.a, aA * (1 - 0.15 * dimK))
      if (patchB) patchB.pose({ t, a: aB, labels: T.seg(t, 'products', 1.2, 1.8) })
      // кусочек металла: растворяется на шаге products (на 2 атома из 7–9)
      if (chunk) {
        const wob = spec.chunk!.place === 'float' ? 1 : 0
        const dis = spec.sol ? T.seg(t, 'products', 1.0, 4.5) * (f.gas?.vigorous ? 6 : 2) / chunk.balls.length : T.seg(t, 'products', 0.6, 2.0)
        chunk.pose({ x: chunkAt[0], y: chunkAt[1], t, a: Math.max(aA, spec.sol ? aB : 0) * (spec.sol ? 1 - T.seg(t, 'final', 0, 0.8) : 1), k: appear, dissolve: dis, wobble: wob, s: 1 })
        if (chunkLab) { chunkLab.x = chunkAt[0]; chunkLab.y = chunkAt[1] - 0.75; chunkLab.a = labK * aA }
        if (dimK > 0) chunk.balls.forEach((B, i) => { if (i !== chunk.main) B.a *= 1 - 0.6 * dimK })
      }
      // газ-продукт
      const gOn = T.seg(t, 'products', 1.0, 1.6) * (1 - T.seg(t, 'final', 0, 0.6))
      if (bub) bub.pose({ t: t - T.at('products', 1.0), a: gOn, rate: T.seg(t, 'products', 1.0, 2.2), label: T.seg(t, 'products', 1.6, 2.2), carrier: spec.gasOut?.molecule ? 1 : 0 })
      if (brown) brown.pose({ x: chunkAt[0] + 1.3, y: boxTop(box) - 0.25, t, w: 3.0, h: 0.9, k: gOn, rate: 1 })
      if (smoke && gasLab) {
        // CO уходит справа от дуги (подпись разряда — над ней)
        // в узком кадре — ниже: справа вверху столбик ярлыков HUD
        const lo = narrow ? 0.85 : 0
        smoke.pose({ x: arc ? 5.6 : 3.6, y: (arc ? 1.4 : 2.1) - lo, t, w: 2.4, h: 1.3 - lo * 0.4, k: gOn * (coMol ? 0.5 : 1), rate: 1 })
        gasLab.x = arc ? (narrow ? 5.5 : 6.4) : 4.6; gasLab.y = narrow && arc ? 0.2 : (arc ? 2.5 : 3.0) - lo
        gasLab.a = gOn * (narrow && coMol ? T.seg(t, 'products', 2.5, 3.0) : 1)
      }
      if (coMol) {
        // молекула CO выходит из расплава и уходит вверх вправо, под подпись «CO↑»
        const u = T.seg(t, 'products', 0.8, 2.8), e = u * u * (3 - 2 * u), bob = 0.06 * Math.sin(t * 2.2)
        const x = lerp(2.6, 4.9, e), y = lerp(0.1, narrow ? 0.95 : 1.75, e) + bob, w = 0.64
        coMol.c.at(x - w, y - 0.12, 0.4).set({ a: gOn, r: 0.42 })
        coMol.o.at(x + w, y + 0.12, 0.4).set({ a: gOn, r: 0.4 })
        coMol.s.a = gOn
      }
      if (fl) fl.pose({ x: chunkAt[0] + 0.2, y: chunkAt[1] + 0.8, t, k: T.seg(t, 'products', 1.8, 2.4) * (1 - T.seg(t, 'final', 0, 0.6)), h: 1.8 })
      if (phenol) { phenol.x = box.x + box.w / 2 - 1.7; phenol.y = boxBottom(box) + 0.4; phenol.a = labK * Math.max(aA, aB * (1 - kF)) }
      if (noAir) { noAir.x = box.x - 1.4; noAir.y = boxTop(box) + 0.2; noAir.a = labK * Math.max(aA, aB * (1 - kF)) }
      // условия опыта
      const condA = Math.max(aA, aB * (1 - kF), aM * 0.0)
      if (heat) heat.pose({ t, k: Math.max(aA, aB * (1 - kF)), badge: condA })
      if (cool && !f.condition?.crystallizeOnCooling) cool.pose({ t, k: Math.max(aA, aB * (1 - kF)), badge: condA })
      if (cool && f.condition?.crystallizeOnCooling) cool.pose({ t, k: T.seg(t, 'final', 0.2, 1.0) * (1 - zoomK), badge: T.seg(t, 'final', 0.2, 1.0) * (1 - zoomK) })
      if (cat) cat.pose({ a: Math.max(aA, aB * (1 - kF), aM), active: T.win(t, 'transfer', 0.4, 0.9, 3.5, 4.2) })
      if (arc && arcN) {
        const on = Math.max(aA, aB * (1 - kF)), fl0 = on * clamp(Math.sin(t * 5.3) * 1.6 - 0.4) * (0.6 + 0.4 * Math.sin(t * 17))
        // подпись под дугой — только с шага продуктов (раньше столбик ярлыков короче, а под дугой — кокс)
        const low = narrow ? T.seg(t, 'products', 0, 0.5) : 0
        arc.pose({ flash: fl0 * (1 - low), k: on * (1 - low), a: 1 }); arcN.pose({ flash: fl0 * low, k: on * low, a: 1 })
      }

      // ---------------- уровень «электроны»
      micro.frame(t, aM, kV)
      chipsA.frame(t, 1)
      for (const c of chipsM) c.frame(t, 1)
      board.frame(t, 1)
      // узкий кадр: подписи ролей под атомами налезают на доску баланса — роли и так стоят в её столбце
      for (const { r, lab } of roleLabs) {
        const p = r.at(), on = roleOn(r.role)
        lab.x = p[0]; lab.y = p[1]; lab.a = narrow ? 0 : aM * seg(t, on, on + 0.45)
      }
      // в узком кадре «Cl — и восстановитель, и окислитель» ложится на доску: там обе роли и так подписаны у строк
      if (same) { same.x = 46; same.y = 478; same.a = narrow ? 0 : T.win(t, 'balance', 3.6, 4.1, T.dur('balance') + T.dur('transfer') - 0.3, T.dur('balance') + T.dur('transfer') + 0.2) }

      // ---------------- итог
      // заряды многоатомных ионов в решётке не подписываем (гантели C₂²⁻, S₂²⁻, O₂²⁻ — в легенде)
      const latPose = { a: 1, tags: 0 }
      // итог проявляется, когда камера почти отъехала (зум до 1,2 с): иначе крупные частицы у краёв налезают на HUD
      const aFin = T.seg(t, 'final', 0.7, 1.5)
      if (cryst) {
        const grow = T.seg(t, 'final', f.condition?.crystallizeOnCooling ? 0.4 : 0.8, 2.3)
        cryst.pose({ t, grow, zoom: zoomK, zoomAt: [0, 0.25], latticePose: latPose })
        legend.html = cryst.legend(S.theme); legend.x = 62; legend.y = 508; legend.a = T.seg(t, 'final', 3.3, 3.9)
      }
      if (stm) stm.pose({ t, k: T.win(t, 'final', 0.1, 0.5, 1.8, 2.3), level: 1 - 0.7 * evK, label: T.win(t, 'final', 1.0, 1.3, 1.9, 2.2) })
      if (coolTag) { coolTag.x = box.x; coolTag.y = boxTop(box) - 0.5; coolTag.a = T.win(t, 'final', 0.4, 0.9, 2.0, 2.4) }
      if (finSol) finSol.pose({ t, a: kF, labels: T.seg(t, 'final', 0.8, 1.4), cloud: 1, water: 1 })
      if (built) {
        // узкий кадр (телефон): столбик ярлыков справа вверху занимает треть высоты — решётка мельче, ниже и левее,
        // чтобы не заходить под ярлыки (как подписи ролей на шаге электронов)
        const nf = narrow && built.kind === 'ionicLattice' ? { c: [FIT.c[0] - NARROW_FIN.dx, FIT.c[1] - NARROW_FIN.dy, FIT.c[2]], scale: built.st.fit * NARROW_FIN.k } : {}
        built.pose({ tl: t - T.at('final'), a: aFin, grow: aFin, labels: T.seg(t, 'final', 1.0, 1.6), tags: 0, ...nf })
        if (built.legend) { legend.html = built.legend(S.theme); legend.x = 62; legend.y = 508; legend.a = T.seg(t, 'final', 1.2, 1.8) }
      }
      if (smp) smp.pose({ x: 9.05, y: -2.1, k: T.seg(t, 'final', 1.4, 2.2), t })
      if (finCool) finCool.pose({ t, k: kF })
      if (finHaze) finHaze.pose({ x: 0, y: 0.1, w: 11, h: 6.4, a: aFin, tint: fin.tint ?? null })
      if (pool && poolBox && fin.tint) pool.pose(poolBox, fin.tint, aFin)
      // подписи холода — под сосудом жидкости (если он есть), не ближе 0,42 ед. к его дну
      const tagX = poolBox ? poolBox.x : 0, tagY = poolBox ? Math.min(-3.7, boxBottom(poolBox) - 0.45) : -3.7
      if (coldTag) { coldTag.x = tagX; coldTag.y = tagY; coldTag.a = T.seg(t, 'final', 1.0, 1.6) }
      if (at25) { at25.x = tagX; at25.y = tagY - 0.55; at25.a = T.seg(t, 'final', 2.2, 2.8) }
      hooks.frame?.(t, ctx)
    },
  }
}

const gen: SceneGenerator = (S, sc, T) => buildRedox(S, sc, T)
export default gen
