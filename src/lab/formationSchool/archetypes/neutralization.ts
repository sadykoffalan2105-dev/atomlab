// Архетип neutralization (director §3.5, §6): кислота + основание → соль + вода — так, как её видит школьник.
// reactants — два «стакана»: раствор щёлочи (известковое молоко — взвесь, нерастворимое основание — осадок на дне) и
//             раствор кислоты; индикатор красит свой «стакан»; у BaSO₄ — электроды и лампочка (горит);
// ions      — ионы среди воды (у слабой кислоты — целые молекулы H₃PO₄), подсветка по тексту, «стаканы» сливаются,
//             внизу полное ионное уравнение;
// proton    — уровень электронов: схема «H⁺ + OH⁻ → H₂O» (неподелённая пара кислорода становится общей), затем остальные
//             H⁺ по одному находят свои OH⁻ (у слабой кислоты OH⁻ сам отрывает H⁺ от молекулы, подписи-ступени
//             H₃PO₄ → H₂PO₄⁻ → …); счётчик H⁺ / OH⁻ / H₂O; «зрители» тускнеют; сокращённое ионное уравнение;
// salt      — вода сливается с водой, ионы соли подсвечены, соотношение зарядов; индикатор меняет цвет; катионы
//             нерастворимого основания уходят в раствор и красят его; кислая соль — оставшийся H подсвечен;
// crystal   — выпаривание (пар, кристаллы на дне) или осадок; затем фрагмент решётки крупно;
// final     — решётка слева, справа пробирка / кристаллы; «послесловие» по уникальному моменту.
// Всё — из сценария: focus (acid, base, protons, stepwise, remainsH, salt, indicator, isolate, ionicFull, ionicNet,
// solutionTint), final, шаги, labels. Уникальный момент (BEATS по unique.beat) — параметрами; особое — hooks.
import { chargeOf, clamp, ease, eqTokens, lerp, rich, seg } from '../engine'
import type { Glow, L10n, Scenario, SceneGenerator, SceneRuntime, Stage, Timeline, Vec2 } from '../engine'
import { SOL_BOX, SolParticle, boxBottom, boxTop, clearSolid, conductivityBulb, crystals, precipitate, solution, splitBox, steam } from '../acts/solution'
import type { Box, Bulb, Crystals, PrecipTexture, Precipitate, SolSource, Solution } from '../acts/solution'
import { eqSides, ionicEquation } from '../acts/ionicEquation'
import { heatGlow } from '../acts/energy'
import { puffs } from '../acts/props'
import { electrodes, waterScheme } from '../acts/neutralize'

// ---------------------------------------------------------------- данные сценария
type NIon = { f: string; n: number; tint?: string | null; shape?: string }
export type NeutralFocus = {
  acid: { f: string; n: number; weak?: boolean; ions: NIon[] }
  base: { f: string; n: number; soluble: boolean | 'partly'; suspension?: boolean; tint?: string | null; ions: NIon[] }
  protons: number
  stepwise?: string[] | null
  remainsH?: number
  salt: { cation: NIon; anion: NIon; bulb?: { before: string; after: string }; habit?: string }
  indicator?: { name: string; from: string; to: string } | null
  isolate: 'evaporate' | 'precipitate' | 'both'
  ionicFull?: string
  ionicNet: string
  solutionTint?: { before: string | null; after: string | null } | null
}
type NFinal = { kind: string; lattice?: string; cn?: Array<number | null> | null; ions?: Array<{ f: string; n: number }>; habit?: string; tint?: string | null }

export type NeutralBeat = {
  /** кристаллы из раствора своего цвета (CuSO₄·5H₂O — синие), иначе final.tint */
  crystalTint?: string
  /** вид осадка (по умолчанию — иглы, если salt.habit = needles, иначе порошок) */
  texture?: PrecipTexture
  /** итог: рядом с безводной солью — кристаллогидрат с подписью */
  hydrate?: { f: string; tint: string }
  /** итог: избыток кислоты — лампочка снова горит (ключ подписи labels) */
  relight?: string
  /** итог: раствор при нагревании меняет цвет */
  heatTo?: string
  /** выпаривание без сильного нагрева */
  gentle?: boolean
  /** после упаривания раствор охлаждают */
  cool?: boolean
  /** смесь теплеет: «выделяется тепло» на шаге proton */
  heat?: boolean
  /** анион-«зритель» крупнее на шаге salt (видна форма) */
  watchAnion?: boolean
  /** итог: значок кости рядом с осадком */
  bone?: boolean
  /** раскладка частиц раствора */
  seed?: number
}
export type NeutralCtx = {
  S: Stage; sc: Scenario; T: Timeline; fx: NeutralFocus; fin: NFinal; beat: NeutralBeat
  sol: Solution; box: Box; precip: Precipitate | null; cryst: Crystals | null
}
export type NeutralHooks = {
  beat?: Partial<NeutralBeat>
  setup?: (c: NeutralCtx) => void
  frame?: (t: number, c: NeutralCtx) => void
}

// ---------------------------------------------------------------- уникальные моменты
const BEATS: Record<string, NeutralBeat> = {
  blueMelts: { crystalTint: 'blue', hydrate: { f: 'CuSO₄·5H₂O', tint: 'blue' } },
  twoToOne: {},
  litmusViolet: {},
  lampGoesOut: { relight: 'excess' },
  nitrateWatches: { watchAnion: true, heat: true },
  needleCrystals: { cool: true, seed: 5 },
  sixWaters: {},
  boneMineral: { bone: true },
  limeMilk: {},
  phenolphthaleinFades: {},
  brownToYellow: {},
  threeSteps: {},
  precipToVioletCr3: { gentle: true, heatTo: 'green' },
  halfNeutral: {},
  oneHperOH: {},
  paleVioletCrystals: { cool: true, seed: 7 },
  oneHStaysP: {},
}

// ---------------------------------------------------------------- помощники
const clean = (f: string): string => f.replace(/[↓↑\s]/g, '')
const STEPS = ['reactants', 'ions', 'proton', 'salt', 'crystal', 'final']
/** ионы-«зрители»: одинаковые частицы слева и справа полного ионного уравнения */
function spectatorsOf(full?: string): string[] {
  const s = full ? eqSides(full) : null
  if (!s) return []
  return s.left.filter((x) => s.right.some((y) => y.f === x.f && y.k === x.k)).map((x) => x.f)
}
/** заряд «2+» / «3−» по формуле иона */
const qStr = (f: string): string => { const z = chargeOf(f); return (Math.abs(z) === 1 ? '1' : String(Math.abs(z))) + (z > 0 ? '+' : '−') }
const dist = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1])
const homeOf = (p: SolParticle): Vec2 => [p.hx, p.hy]
/** поворот веера из n направлений (шаг 360°/n, первое — th0) так, чтобы ни одно не смотрело вверх (±50° от 90°) */
function upFree(th0: number, n: number): number {
  const off = (th: number): number => { let d = (th - Math.PI / 2) % 6.283; if (d > Math.PI) d -= 6.283; if (d < -Math.PI) d += 6.283; return d }
  for (let k = 0; k < 15; k++) {
    const th = th0 + Math.ceil(k / 2) * 0.17 * (k % 2 ? 1 : -1)
    const ok = Array.from({ length: Math.max(1, n) }, (_, i) => Math.abs(off(th + i * (6.283 / Math.max(1, n))))).every((d) => d > 0.87)
    if (ok) return th
  }
  return th0
}
const unitV = (a: Vec2, b: Vec2): Vec2 => { const d = dist(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d] }

/** кость (значок итога Ca₃(PO₄)₂) */
const boneSvg = '<svg width="96" height="40" viewBox="0 0 96 40" style="display:block"><path d="M14 8a8 8 0 0 1 12 4h44a8 8 0 1 1 8 10 8 8 0 1 1-8 10H26a8 8 0 1 1-12-4A8 8 0 1 1 14 8z" fill="#f1ead8" stroke="#b9ad8f" stroke-width="2.4" stroke-linejoin="round"/></svg>'

/** перенос одного H⁺: к какому OH⁻, от какого H⁺ (или молекулы кислоты), когда подход и встреча, где появится вода */
type Tr = { oh: SolParticle; h: SolParticle | null; mol: number; stage: number; tA: number; tB: number; dir: Vec2 }

export function buildNeutralization(S: Stage, sc: Scenario, T: Timeline, hooks: NeutralHooks = {}): SceneRuntime {
  const fx = sc.focus as unknown as NeutralFocus
  const fin = (sc.final ?? { kind: 'ionicLattice' }) as unknown as NFinal
  const beat: NeutralBeat = { ...(BEATS[sc.unique.beat] ?? {}), ...hooks.beat }
  const lab = (k: string): L10n | null => sc.labels?.[k] ?? null
  console.assert(STEPS.every((id) => T.has(id)), `${sc.id}: шаги архетипа neutralization`)
  const P = fx.protons
  const weak = !!fx.acid.weak
  const insol = fx.base.soluble === false
  const susp = !!fx.base.suspension
  const ind = fx.indicator ?? null
  const indBase = !!ind && ind.name === 'phenolphthalein'
  const tintAfter = fx.solutionTint?.after ?? null
  const both = fx.isolate === 'both'
  const precipFinal = fx.isolate !== 'evaporate' || fin.habit === 'precipitate'
  const needles = fx.salt.habit === 'needles'
  const box: Box = { ...SOL_BOX, y: SOL_BOX.y - 0.3, h: SOL_BOX.h - 0.6 }
  const M: Vec2 = [0.4, 0.45]
  const stages = weak ? fx.stepwise ?? [] : []

  // ---------------- «стаканы»: порядок — как в уравнении; индикатор — в своём «стакане»
  const acidFirst = clean(sc.reactants[0]?.f ?? '') === clean(fx.acid.f)
  const rlab = (f: string): L10n | null => sc.reactants.find((r) => clean(r.f) === clean(f))?.label ?? null
  const catF = clean(fx.salt.cation.f), anF = clean(fx.salt.anion.f)
  const baseSrc: SolSource = {
    f: fx.base.f, sub: rlab(fx.base.f), solid: insol, tint: indBase && ind ? ind.from : null,
    ions: fx.base.ions.map((i) => ({ f: i.f, n: i.n, tint: clean(i.f) === catF ? tintAfter : null })),
  }
  const acidSrc: SolSource = { f: fx.acid.f, sub: rlab(fx.acid.f), tint: ind && !indBase ? ind.from : null, ions: fx.acid.ions.map((i) => ({ f: i.f, n: i.n })) }
  const sources = acidFirst ? [acidSrc, baseSrc] : [baseSrc, acidSrc]
  const kBase = acidFirst ? 1 : 0
  // места, куда уходят катионы нерастворимого основания (вода и ионы их обходят)
  const REL: Vec2[] = [[1.0, 1.35], [3.1, 0.35], [0.5, -0.8], [3.4, 1.8]]
  const nCat = fx.salt.cation.n
  const reserve = insol ? REL.slice(0, nCat).map(([x, y]) => ({ x, y, R: 0.7 })) : []
  const nParts = sources.reduce((s, src) => s + (src.ions ?? []).reduce((x, i) => x + i.n, 0), 0)
  // много ионов (Fe₂(SO₄)₃, Al₂(SO₄)₃) — частицы мельче, чтобы кучка осадка и «стакан» кислоты не налезали друг на друга
  // (две крупные молекулы H₃PO₄ в одном «стакане» — тоже)
  const nAcidMol = weak ? fx.acid.ions.reduce((x, i) => x + i.n, 0) : 0
  const perBeaker = Math.max(...sources.map((src) => (src.ions ?? []).reduce((x, i) => x + i.n, 0)))
  const pScale = nParts >= 15 || nAcidMol >= 2 ? 0.84 : nParts >= 12 || perBeaker >= 6 ? 0.9 : 1
  const sol = solution(S, { sources, box, water: nParts > 11 ? 8 : nParts > 8 ? 10 : 12, seed: beat.seed ?? 3 + sc.id.length, mixTint: ind ? ind.from : undefined, reserve, scale: pScale })

  // ---------------- кто с кем: OH⁻ и H⁺ (или молекула слабой кислоты)
  const OHs = sol.all('OH⁻'), Hs = weak ? [] : sol.all('H⁺'), mols = weak ? sol.all(fx.acid.f) : []
  const nMol = mols.length
  console.assert(OHs.length === P && (weak ? nMol * stages.length >= P : Hs.length === P), `${sc.id}: H⁺ и OH⁻ — по ${P}`, OHs.length, Hs.length, nMol)
  const cats = sol.all(catF)
  console.assert(cats.length === nCat, `${sc.id}: катионы соли`)
  // порядок OH⁻: у осадка — сверху вниз (с поверхности), иначе — от центра
  const ohOrder = [...OHs].sort((a, b) => (insol ? b.hy - a.hy || a.hx - b.hx : dist(homeOf(a), [0, 0.3]) - dist(homeOf(b), [0, 0.3])))
  const freeH = [...Hs]
  const dP = T.dur('proton')
  // время шага proton: схема (вылет, посадка), возвращение в раствор, переносы частицами
  const SCH_START = 1.9, SCH_FLY = 1.3, BACK0 = 3.75, BACK1 = 4.55
  const PT0 = 4.4, APP = 0.85, PT1 = dP - 0.35
  const stg = P > 2 ? clamp((PT1 - PT0 - APP) / (P - 2), 0.42, 1.0) : 0
  const trs: Tr[] = []
  const usedOH = new Set<SolParticle>()
  for (let j = 0; j < P; j++) {
    const tA = j === 0 ? T.at('proton', SCH_START) : T.at('proton', PT0 + (j - 1) * stg)
    const tB = j === 0 ? T.at('proton', SCH_START + SCH_FLY) : tA + APP
    if (weak) {
      // слабая кислота: ступени по кругу (первые H⁺ у всех молекул, потом вторые …); OH⁻ — ближайший свободный
      const mi = j % nMol, m = mols[mi]
      const oh = OHs.filter((o) => !usedOH.has(o)).sort((a, b) => dist(homeOf(a), homeOf(m)) - dist(homeOf(b), homeOf(m)))[0]
      usedOH.add(oh)
      // направление подхода: первый OH⁻ — со своей стороны, следующие — повёрнуты на 120°, чтобы молекулы воды не слипались
      // (сверху — подпись молекулы и счётчик: туда не подходим)
      const stage = Math.floor(j / nMol) + 1, u0 = unitV(homeOf(m), homeOf(stage === 1 ? oh : trs[mi].oh))
      const th = upFree(Math.atan2(u0[1], u0[0]), stages.length) + (stage - 1) * (6.283 / stages.length)
      const dir: Vec2 = [Math.cos(th), Math.sin(th)]
      trs.push({ oh, h: null, mol: mi, stage, tA, tB, dir })
    } else {
      const oh = ohOrder[j]
      const h = freeH.sort((a, b) => dist(homeOf(a), homeOf(oh)) - dist(homeOf(b), homeOf(oh))).shift() as SolParticle
      trs.push({ oh, h, mol: -1, stage: 0, tA, tB, dir: [0, 1] })
    }
  }
  const tLast = trs[trs.length - 1].tB
  const doneAt = (t: number): number => trs.filter((r) => t >= r.tB).length
  const doneSm = (t: number): number => trs.reduce((s, r) => s + seg(t, r.tB - 0.2, r.tB + 0.3), 0)

  // ---------------- схема на уровне электронов (первый перенос)
  const centralEl = (f: string): string => (f.match(/[A-Z][a-z]?/g) ?? []).find((e) => e !== 'H' && e !== 'O') ?? 'P'
  const scheme = waterScheme(S, T, {
    at: weak ? [-2.6, 0.75] : [-0.6, 0.75],
    donor: weak ? { el: centralEl(fx.acid.f), f0: fx.acid.f, f1: stages[0] ?? fx.acid.f } : null,
    start: { step: 'proton', at: SCH_START }, fly: SCH_FLY,
  })

  // ---------------- частицы, которых нет в «стаканах»: вода-продукт, ступени слабой кислоты
  const waters = trs.map(() => new SolParticle(S, 'H₂O'))
  const stageP = mols.map(() => stages.map((f) => new SolParticle(S, f)))
  const ans: SolParticle[] = weak ? stageP.map((l) => l[l.length - 1]) : sol.all(anF)
  console.assert(ans.length === fx.salt.anion.n && clean(ans[0]?.f ?? '') === anF, `${sc.id}: анионы соли`, ans.map((a) => a.f).join(','))
  // оставшийся в анионе водород (кислые соли): свечение у атома H
  const hGlows: Glow[] = (fx.remainsH ?? 0) > 0 ? ans.map(() => S.glow()) : []

  // ---------------- реквизит
  const spect = spectatorsOf(fx.ionicFull)
  const latOpts = { kind: fin.lattice ?? 'schema', ions: fin.ions ?? [], cn: (fin.cn ?? null) as Array<number | null> | null }
  const pTex: PrecipTexture = beat.texture ?? (needles ? 'needles' : 'powder')
  const precip: Precipitate | null = precipFinal
    ? precipitate(S, { box, tint: fin.tint ?? 'white', texture: pTex, from: M, n: 14, seed: 7, label: clean(sc.formula) + '↓', lattice: latOpts })
    : null
  const cryst: Crystals | null = precipFinal ? null
    : crystals(S, { box, tint: beat.crystalTint ?? fin.tint ?? 'white', glass: !beat.crystalTint && clearSolid(sc), shape: needles ? 'needle' : 'cube', n: 7, seed: 9, lattice: latOpts })
  const stm = precipFinal ? null : steam(S, { box })
  const heatE = precipFinal ? null : heatGlow(S, { mode: 'heat', box, badge: false })
  const coolG = beat.cool ? heatGlow(S, { mode: 'cool', box, badge: [box.x - box.w / 2 + 0.2, boxTop(box) - 0.5] }) : null
  const heatR = beat.heat ? heatGlow(S, { mode: 'release', box, badge: [box.x - box.w / 2 + 0.2, boxTop(box) - 0.5] }) : null
  // нерастворимое основание: слой осадка на дне под кучкой частиц
  const halves = splitBox(box)
  const bedBox: Box = { x: halves[kBase].x, y: box.y, w: halves[kBase].w * 0.9, h: box.h }
  const baseTex: PrecipTexture = /^Fe/.test(fx.base.f) ? 'flakes' : 'jelly'
  const bed = insol ? precipitate(S, { box: bedBox, tint: fx.base.tint ?? 'white', texture: baseTex, n: 9, seed: 11 }) : null
  // взвесь (известковое молоко): крупинки в своём «стакане» и после слияния
  const grains = susp ? [precipitate(S, { box: halves[kBase], tint: fx.base.tint ?? 'white', texture: 'powder', n: 16, seed: 13 }), precipitate(S, { box, tint: fx.base.tint ?? 'white', texture: 'powder', n: 22, seed: 15 })] : []
  // лампочка и электроды (BaSO₄): слева — пока идёт реакция; справа у пробирки — в итоге
  const bulbL: Bulb | null = fx.salt.bulb ? conductivityBulb(S, { x: 196, y: 292 }) : null
  const bulbR: Bulb | null = fx.salt.bulb ? conductivityBulb(S, { x: 1090, y: 262, on: beat.relight ? lab(beat.relight) : undefined }) : null
  const elec = fx.salt.bulb ? electrodes(S) : null
  const BULB_L: Vec2 = [(196 - 640) / 64, (316 - 292 - 40) / 64], BULB_R: Vec2 = [(1090 - 640) / 64, (316 - 262 - 40) / 64]
  // уравнения внизу: полное ионное → «зрители» зачёркнуты → сокращённое
  const eqFull = fx.ionicFull && spect.length ? ionicEquation(S, { full: fx.ionicFull, spectators: spect, place: 'bottom', titles: false }) : null
  const eqNet = ionicEquation(S, { net: fx.ionicNet, place: 'bottom', titles: false })
  // счётчик и соотношение зарядов — столбиком слева от «стакана» (над ним — подписи ионов); у BaSO₄ слева лампочка — над «стаканом»
  const side = !fx.salt.bulb
  const counter = side ? S.label('', { cls: 'tag', size: 19, fixed: true, ax: 0, ay: 0 }) : S.label('', { cls: 'tag', size: 19 })
  const ratio = S.label('', { cls: 'tag', size: 19, fixed: true, ax: 0, ay: 0 })
  const legend = S.label('', { fixed: true, ax: 0, size: 19 })
  // итог: пробирка с осадком / кристаллы; кристаллогидрат; раствор при нагревании
  const two = !!beat.hydrate || !!beat.heatTo
  const TB: Box = two ? { x: 2.0, y: -0.95, w: 2.8, h: 3.7 } : { x: 3.3, y: -0.95, w: 3.4, h: 3.7 }
  const TB2: Box = { x: 5.3, y: -0.95, w: 2.8, h: 3.7 }
  const tubeSol = precipFinal ? solution(S, { sources: [{ f: '', label: null, ions: [] }], box: TB, water: 4, seed: 30 }) : null
  const tubeP = precipFinal ? precipitate(S, { box: TB, tint: fin.tint ?? 'white', texture: pTex, n: 9, seed: 40, label: clean(sc.formula) + '↓' }) : null
  const tubeCr = precipFinal ? null
    : beat.hydrate ? precipitate(S, { box: TB, tint: fin.tint ?? 'white', texture: 'powder', n: 10, seed: 42 })
      : null
  const tubeCr2 = precipFinal || beat.hydrate ? null : crystals(S, { box: TB, tint: fin.tint ?? 'white', glass: clearSolid(sc), shape: needles ? 'needle' : 'cube', n: 5, seed: 41 })
  const hydCr = beat.hydrate ? crystals(S, { box: TB2, tint: beat.hydrate.tint, shape: 'cube', n: 4, seed: 43 }) : null
  const hotSol = beat.heatTo ? solution(S, { sources: [{ f: '', label: null, tint: tintAfter, ions: [] }], box: TB2, water: 4, seed: 44 }) : null
  const hotG = beat.heatTo ? heatGlow(S, { mode: 'heat', box: TB2, badge: [TB2.x - 0.9, boxBottom(TB2) - 0.45] }) : null
  const tubeLab = precipFinal ? null : S.label(rich(clean(sc.formula)), { cls: 'tag', size: 20 })
  const hydLab = beat.hydrate ? S.label(rich(beat.hydrate.f), { cls: 'tag', size: 20 }) : null
  const drops = beat.relight ? puffs(S, { kind: 'drops', color: 0x8fb8ff, n: 3, size: 0.16, seed: 3 }) : null
  const bone = beat.bone ? S.label(boneSvg, { size: 16 }) : null

  // ---------------- проверки химии: заряды соли, ионы уравнения
  console.assert(nCat * chargeOf(fx.salt.cation.f) + fx.salt.anion.n * chargeOf(fx.salt.anion.f) === 0, `${sc.id}: заряды соли`)
  console.assert(!fin.ions || fin.ions.every((i) => cats.concat(ans).filter((p) => p.f === clean(i.f)).length === i.n), `${sc.id}: ионы соли = final.ions`)
  console.assert(!fx.remainsH || ans.every((a) => a.atoms.some((x) => x.el === 'H')), `${sc.id}: H остаётся в анионе`)

  const ctx: NeutralCtx = { S, sc, T, fx, fin, beat, sol, box, precip, cryst }
  hooks.setup?.(ctx)

  // ---------------- уравнение: стрелка и продукты — когда первый H⁺ сел на кислород
  const toks = eqTokens(sc.equation.text), ai = toks.findIndex((x) => x.kind === 'arr'), t1 = T.at('reactants')
  const eqOn = toks.map((_, i) => (ai >= 0 && i >= ai ? scheme.t1 : t1 + 0.4 + (i >= 1 ? 0.4 + 0.2 * (i - 1) : 0)))
  // соотношение зарядов соли
  const qc = qStr(fx.salt.cation.f), qa = qStr(fx.salt.anion.f), tot = nCat * Math.abs(chargeOf(fx.salt.cation.f))
  const ratioHtml = nCat === 1 && fx.salt.anion.n === 1
    ? `${rich(catF)} : ${rich(anF)} = 1 : 1<br>(${qc}) + (${qa}) = 0`
    : `${rich(catF)} &nbsp;${nCat} × (${qc}) = ${tot}+<br>${rich(anF)} &nbsp;${fx.salt.anion.n} × (${qa}) = ${tot}−`
  const ladder = weak ? [fx.acid.f, ...stages] : []
  // окружение иона крупно — только у решёток из одноатомных ионов (у SO₄²⁻ подписи зарядов налезают на атомы)
  const hlLat = latOpts.kind !== 'schema' && (anF.match(/[A-Z]/g) ?? []).length === 1
  const relAt = cats.map((_, i) => REL[i % REL.length])
  const topY = Math.max(...OHs.map((p) => p.hy))

  return {
    duration: T.total,
    steps: T.steps,
    hud: { eq: eqOn },
    frame(t) {
      if (t < T.at('reactants')) return
      const dS = T.dur('salt'), dC = T.dur('crystal')
      const appear = T.seg(t, 'reactants', 0, 0.6)
      const parts = T.seg(t, 'ions', 0, 1.0)
      const merge = T.seg(t, 'ions', 3.3, 5.1)
      const dimS = T.win(t, 'proton', 0, 0.6, BACK0, BACK1)
      const kSch = T.seg(t, 'proton', BACK0, BACK1)
      const d = doneAt(t), dsm = doneSm(t)
      // выпаривание / осадок, крупно решётка
      const zA = precipFinal ? (both ? 0.6 : 2.6) : 2.2
      const evapK = precipFinal ? 0 : T.seg(t, 'crystal', 0.1, 1.8)
      const sinkK = precipFinal ? 0 : T.seg(t, 'crystal', 0.3, 1.9)
      const zoomK = T.seg(t, 'crystal', zA, zA + 1.2)
      const solOut = T.seg(t, 'crystal', zA, zA + 0.7)
      const solA = appear * (1 - solOut)
      const kf = T.seg(t, 'final', 0, 1.0)
      const latPose = { hl: hlLat ? T.win(t, 'crystal', zA + 2.0, zA + 2.4, dC - 0.3, dC + 0.3) : 0, scale: t >= T.at('final') ? lerp(1, 0.9, kf) : undefined }
      const zoomAt: Vec2 = [lerp(0, -3.1, kf), 0.25]

      // ---- цвет раствора: индикатор, катионы нерастворимого основания
      let tint: string | null | undefined, tintTo: string | null | undefined, tintK = 0
      if (ind) {
        tint = ind.from; tintTo = ind.to === 'colourless' ? null : ind.to
        tintK = indBase ? 0.6 * (dsm / P) + 0.4 * T.seg(t, 'salt', 0.2, 1.2) : seg(t, tLast + 0.2, T.at('salt', 1.0))
      } else if (tintAfter && insol) { tintTo = tintAfter; tintK = T.seg(t, 'salt', 0.6, 3.0) }

      // ---- подсветки: ионы «стаканов» по очереди (как в тексте), ионы соли на шаге salt
      const hl: Record<string, number> = {}
      const hlA = T.win(t, 'ions', 1.0, 1.4, 2.0, 2.4), hlB = T.win(t, 'ions', 2.2, 2.6, 3.2, 3.6)
      sources.forEach((src, k) => {
        if (src.solid) return
        for (const i of src.ions ?? []) hl[clean(i.f)] = Math.max(hl[clean(i.f)] ?? 0, k ? hlB : hlA)
      })
      const hlSalt = T.win(t, 'salt', 0.8, 1.3, dS - 0.5, dS) * (both ? 0 : 1)
      hl[catF] = Math.max(hl[catF] ?? 0, hlSalt); hl[anF] = Math.max(hl[anF] ?? 0, hlSalt)
      const dimK = T.win(t, 'proton', BACK1 - 0.2, BACK1 + 0.4, dP - 0.2, dP + 0.4)
      const dim: Record<string, number> = Object.fromEntries(spect.map((f) => [clean(f), dimK]))
      const labK = T.seg(t, 'ions', 0.8, 1.4) * (1 - dimS) * (1 - T.seg(t, 'crystal', 0, 0.5))
      const fadeParts = precipFinal ? 0 : T.seg(t, 'crystal', 1.4, 2.1)
      sol.pose({
        t, a: solA, clouds: 1 - 0.4 * dimS, merge, cloudLabels: 1,
        particles: parts * (1 - 0.85 * dimS) * (1 - fadeParts), water: parts * (1 - 0.85 * dimS),
        labels: labK, hl, dim, tint, tintTo, tintK, evap: evapK, level: 1 - 0.75 * evapK, sink: sinkK, drift: 0.55,
      })

      // ---- поверхность осадка: ионы OH⁻ верхнего ряда
      if (insol) {
        const k = T.win(t, 'ions', 1.0, 1.4, 3.0, 3.4)
        if (k > 0) for (const p of OHs) if (p.hy > topY - 0.3) { p.hot = Math.max(p.hot, k); p.apply() }
      }
      // ---- переносы H⁺: первый — в схеме (пара «поднимается» в неё), остальные — частицами
      trs.forEach((tr, j) => {
        const oh = tr.oh
        if (j === 0) {
          const hide = T.seg(t, 'proton', 0.05, 0.45)
          if (hide > 0) { oh.a *= 1 - hide; oh.apply(); if (tr.h) { tr.h.a *= 1 - hide; tr.h.apply() } }
          return
        }
        const k = seg(t, tr.tA, tr.tB), gone = seg(t, tr.tB, tr.tB + 0.3)
        if (k <= 0) return
        const hot = Math.min(1, k * 3) * (1 - gone)
        if (weak) {
          // OH⁻ сам идёт к молекуле кислоты и отрывает H⁺
          const m = mols[tr.mol], u = tr.dir, r = (m.R + oh.R) * 0.55
          oh.x = lerp(oh.x, m.x + u[0] * r, ease(k)); oh.y = lerp(oh.y, m.y + u[1] * r, ease(k))
          oh.hot = Math.max(oh.hot, hot); oh.a *= 1 - gone; oh.apply()
        } else if (tr.h) {
          const h = tr.h, u = unitV([oh.x, oh.y], [h.hx, h.hy]), r = (oh.R + h.R) * 0.85
          h.x = lerp(h.x, oh.x + u[0] * r, ease(k)); h.y = lerp(h.y, oh.y + u[1] * r, ease(k))
          h.hot = Math.max(h.hot, hot); h.a *= 1 - gone; h.apply()
          oh.hot = Math.max(oh.hot, hot); oh.a *= 1 - gone; oh.apply()
        }
      })
      // ---- ступени слабой кислоты: молекула → H₂PO₄⁻ → HPO₄²⁻ → PO₄³⁻ (частица на месте молекулы)
      mols.forEach((m, mi) => {
        const mine = trs.filter((r) => r.mol === mi).sort((a, b) => a.stage - b.stage)
        const w = (s: number): number => {
          const on = s === 0 ? 1 : seg(t, mine[s - 1]?.tB ?? Infinity, (mine[s - 1]?.tB ?? Infinity) + 0.3)
          const off = s < mine.length ? seg(t, mine[s].tB, mine[s].tB + 0.3) : 0
          return on * (1 - off)
        }
        const a0 = m.a, hot0 = m.hot
        stageP[mi].forEach((p, s) => {
          p.x = m.x; p.y = m.y; p.z = m.z; p.a = a0 * w(s + 1); p.s = m.s; p.yaw = m.yaw; p.pitch = m.pitch
          p.hot = Math.max(hot0, 0.8 * seg(t, mine[s]?.tB ?? Infinity, (mine[s]?.tB ?? Infinity) + 0.2) * (1 - seg(t, (mine[s]?.tB ?? Infinity) + 0.4, (mine[s]?.tB ?? Infinity) + 1.0)))
          p.strike = 0; p.labA = 1; p.haloA = 1; p.tagA = labK
          p.apply()
        })
        m.a = a0 * w(0); m.apply()
      })
      // ---- вода-продукт: появляется на месте встречи (у осадка — всплывает), на шаге salt сливается с водой
      trs.forEach((tr, j) => {
        const w = waters[j], tIn = j === 0 ? T.at('proton', BACK1 - 0.25) : tr.tB
        const kin = seg(t, tIn - 0.05, tIn + 0.3)
        if (kin <= 0) return
        // где встретились: у молекулы кислоты (и отходит от неё) или там, где был OH⁻
        const m = weak ? mols[tr.mol] : null, kr = ease(seg(t, tIn, tIn + 1.2))
        const rw = m ? (m.R + w.R) * 0.55 + 0.7 * kr : 0
        let x = m ? m.x + tr.dir[0] * rw : tr.oh.x, y = m ? m.y + tr.dir[1] * rw : tr.oh.y
        if (insol) { y += 1.5 * kr; x += 0.4 * kr * (j % 2 ? 1 : -1) }
        x += 0.1 * Math.sin(0.5 * t + j); y = clamp(y + 0.08 * Math.sin(0.4 * t + 2 * j), boxBottom(box) + 0.6, boxTop(box) - 0.6)
        w.x = x; w.y = y; w.z = 0.1; w.s = pScale; w.yaw = 0.3 + 0.4 * t + j; w.pitch = 0.3
        w.a = kin * (1 - T.seg(t, 'salt', 0.2, 1.6)) * solA * (1 - 0.85 * dimS)
        w.hot = 0.8 * (1 - seg(t, tIn + 0.2, tIn + 1.0)); w.strike = 0; w.labA = 1; w.haloA = 0
        w.tagA = 0
        w.apply()
      })
      // ---- катионы нерастворимого основания уходят в раствор (осадок тает), при выпаривании — к дну
      if (insol) cats.forEach((p, i) => {
        const k = T.seg(t, 'salt', 0.3 + 0.35 * i, 1.9 + 0.35 * i)
        if (k <= 0) { p.haloA = 0; p.apply(); return }
        const r = relAt[i], dr = 0.12 * k
        let x = lerp(p.hx, r[0] + dr * Math.sin(0.4 * t + i), ease(k)), y = lerp(p.hy, r[1] + dr * Math.sin(0.33 * t + 2 * i), ease(k))
        if (sinkK > 0) { const ks = seg(sinkK, p.delay * 0.6, p.delay * 0.6 + 0.6); x = lerp(x, p.bx, ks); y = lerp(y, p.by, ks) }
        p.x = x; p.y = y; p.haloA = k; p.yaw = p.yaw0 + p.w * t; p.apply()
      })
      // ---- осадок соли: ионы сходятся к точке M и уходят в хлопья (BaSO₄ — сразу на шаге proton)
      if (precipFinal) {
        const conv = both ? T.seg(t, 'proton', BACK1 + 0.1, BACK1 + 1.1) : T.seg(t, 'crystal', 0.1, 1.1)
        const fade = both ? T.seg(t, 'proton', BACK1 + 0.9, BACK1 + 1.5) : T.seg(t, 'crystal', 0.7, 1.3)
        if (conv > 0) cats.concat(ans).forEach((p, i, all) => {
          const ang = (i / all.length) * 6.283 + 0.4, r = 0.5 + 0.12 * (all.length > 3 ? 1 : 0)
          p.x = lerp(p.x, M[0] + r * Math.cos(ang), ease(conv)); p.y = lerp(p.y, M[1] + r * Math.sin(ang), ease(conv))
          p.hot = Math.max(p.hot, Math.min(1, conv * 3) * (1 - fade)); p.a *= 1 - fade; p.s *= lerp(1, 0.75, fade); p.tagA *= 1 - conv
          p.apply()
        })
      }
      // ---- анион-«зритель» крупнее (видна форма), оставшийся водород кислой соли
      if (beat.watchAnion || hGlows.length) {
        const k = T.win(t, 'salt', 0.8, 1.6, dS - 0.4, dS + 0.3)
        if (k > 0) for (const p of ans) { p.s *= lerp(1, beat.watchAnion ? 1.5 : 1.35, k); p.apply() }
      }
      hGlows.forEach((g, i) => {
        const p = ans[i], hA = p.atoms.find((x) => x.el === 'H'), k = T.win(t, 'salt', 1.0, 1.5, dS - 0.2, dS + 0.3) * p.a
        if (!hA || k <= 0) return
        g.x = hA.x; g.y = hA.y; g.z = hA.z + 0.4; g.s = 0.9; g.a = 0.9 * k
      })

      // ---- схема H⁺ + OH⁻ → H₂O
      const schA = T.win(t, 'proton', 0.05, 0.5, BACK1, BACK1 + 0.05)
      if (schA > 0) scheme.frame(t, { a: schA, view: T.seg(t, 'proton', 0.2, 1.4), model: kSch, to: weak ? [mols[0].x + trs[0].dir[0] * (mols[0].R + waters[0].R) * 0.55, mols[0].y + trs[0].dir[1] * (mols[0].R + waters[0].R) * 0.55] : [trs[0].oh.x, trs[0].oh.y], labels: T.seg(t, 'proton', 1.0, 1.5) })

      // ---- осадок основания на дне и взвесь
      if (bed) bed.pose({ t, a: appear * (1 - 0.45 * parts) * (1 - 0.4 * (dsm / P)) * (1 - T.seg(t, 'salt', 0.4, 2.6)), form: 1, fall: 1 })
      if (grains.length) {
        const melt = 1 - T.seg(t, 'proton', BACK1, dP - 0.2)
        grains[0].pose({ t, a: appear * (1 - merge), form: 1, fall: 0.15 })
        grains[1].pose({ t, a: merge * melt * (1 - 0.6 * dimS), form: 1, fall: 0.15 })
      }
      // ---- осадок соли / кристаллы
      if (precip) {
        const form = both ? T.seg(t, 'proton', BACK1 + 0.9, BACK1 + 1.9) : T.seg(t, 'crystal', 0.7, 1.7)
        const fall = both ? T.seg(t, 'salt', 0.2, 2.4) : T.seg(t, 'crystal', 1.1, 2.6)
        precip.pose({ t, a: appear, form, fall, zoom: zoomK, label: 1 - zoomK, zoomAt, latticePose: latPose })
        legend.html = precip.legend(S.theme) + (latOpts.kind === 'schema' ? `&nbsp;&nbsp;=&nbsp;&nbsp;${(fin.ions ?? []).map((i) => i.n).join(' : ')}` : '')
      }
      if (cryst) {
        cryst.pose({ t, grow: T.seg(t, 'crystal', 1.0, 2.3), zoom: zoomK, zoomAt, latticePose: latPose })
        legend.html = cryst.legend(S.theme) + (latOpts.kind === 'schema' ? `&nbsp;&nbsp;=&nbsp;&nbsp;${(fin.ions ?? []).map((i) => i.n).join(' : ')}` : '')
      }
      legend.x = 62; legend.y = 508; legend.a = T.seg(t, 'crystal', zA + 1.0, zA + 1.5)
      if (stm) stm.pose({ t: Math.max(0, t - T.at('crystal')), k: T.win(t, 'crystal', 0.1, 0.5, 1.7, 2.2) * (beat.gentle ? 0.45 : 1), level: 1 - 0.75 * evapK, label: T.win(t, 'crystal', 1.1, 1.4, 1.8, 2.1) })
      if (heatE) heatE.pose({ t, k: T.win(t, 'crystal', 0, 0.5, 1.6, 2.2) * (beat.gentle ? 0.3 : 0.75) * solA, badge: 0 })
      if (coolG) coolG.pose({ t, k: T.win(t, 'crystal', 1.5, 2.0, zA + 0.6, zA + 1.1) * 0.8, badge: T.win(t, 'crystal', 1.6, 2.0, zA + 0.4, zA + 0.8) })
      if (heatR) heatR.pose({ t, k: T.win(t, 'proton', BACK1, BACK1 + 0.6, dP - 0.2, dP + 0.6) * 0.8, badge: T.win(t, 'proton', BACK1 + 0.2, BACK1 + 0.6, dP - 0.3, dP + 0.2) })

      // ---- уравнения внизу
      const NET0 = Math.min(dP - 1.0, BACK1 + 0.9)
      if (eqFull) eqFull.pose({ a: solA, full: T.seg(t, 'ions', 5.1, 5.6) * (1 - T.seg(t, 'proton', NET0, NET0 + 0.4)), strike: T.seg(t, 'proton', BACK1, BACK1 + 0.8) })
      eqNet.pose({ a: solA, net: (eqFull ? T.seg(t, 'proton', NET0 + 0.2, NET0 + 0.6) : T.seg(t, 'ions', 5.1, 5.6)) * (1 - T.seg(t, 'salt', 0.5, 1.0)), hl: T.seg(t, 'proton', NET0 + 0.6, NET0 + 1.0) })

      // ---- счётчик (или ступени слабой кислоты) и соотношение ионов соли — над «стаканом»
      const cA = T.win(t, 'proton', BACK0 + 0.3, BACK0 + 0.7, dP + 0.3, dP + 0.7)
      counter.a = cA * solA
      if (counter.a > 0.003) {
        if (ladder.length) {
          const cur = Math.min(ladder.length - 1, Math.floor(d / Math.max(1, nMol)))
          // «лесенка» ступеней сверху вниз: текущая — выделена
          counter.html = ladder.map((f, i) => (i === cur ? `<span style="color:var(--accent);font-weight:800">${rich(f)}</span>` : `<span style="opacity:0.5">${rich(f)}</span>`)).join('<br>↓<br>') + `<br><br>${rich('H₂O')} <b>${d}</b>`
        } else counter.html = side ? `${rich('H⁺')} <b>${P - d}</b><br>${rich('OH⁻')} <b>${P - d}</b><br>${rich('H₂O')} <b>${d}</b>` : `${rich('H⁺')} <b>${P - d}</b> &nbsp;·&nbsp; ${rich('OH⁻')} <b>${P - d}</b> &nbsp;→&nbsp; ${rich('H₂O')} <b>${d}</b>`
        if (side) { counter.x = 62; counter.y = 150 } else { counter.x = box.x; counter.y = boxTop(box) + 0.45 }
      }
      ratio.html = ratioHtml; ratio.x = 62; ratio.y = 150
      ratio.a = both ? 0 : T.win(t, 'salt', 0.6, 1.1, dS - 0.2, dS + 0.3) * solA

      // ---- лампочка и электроды
      if (bulbL && bulbR && elec) {
        const off = 0.5 * (dsm / P) + 0.5 * T.seg(t, 'salt', 1.6, 2.6)
        const aL = appear * (1 - solOut), aR = T.seg(t, 'final', 0.5, 1.0)
        if (aL > 0.003) bulbL.pose({ on: 1 - off, a: aL })
        if (aR > 0.003) bulbR.pose({ on: T.seg(t, 'final', 2.1, 2.7), a: aR, caption: T.seg(t, 'final', 1.0, 1.4) })
        const eA = appear * (1 - T.seg(t, 'crystal', 0, 0.5)) * (1 - 0.85 * dimS)
        if (t < T.at('crystal', 0.5)) elec.pose({ a: eA, x: halves[kBase].x, top: boxTop(box) + 0.3, bottom: boxBottom(box) + 1.5, to: BULB_L })
        else if (aR > 0.003) elec.pose({ a: aR, bend: 0.6, x: TB.x, gap: 0.8, top: boxTop(TB) + 0.3, bottom: boxBottom(TB) + 1.3, to: BULB_R })
        if (drops) drops.pose({ x: TB.x + 0.9, y: boxTop(TB) - 0.5, t: Math.max(0, t - T.at('final')), k: T.win(t, 'final', 1.2, 1.5, 2.3, 2.7), w: 0.4, h: 1.4 })
      }

      // ---- итог: справа пробирка с осадком / кристаллы; кристаллогидрат; нагрев раствора
      const kT = T.seg(t, 'final', 0.6, 1.3)
      if (kT > 0) {
        if (tubeSol && tubeP) { tubeSol.pose({ t, a: kT, particles: 0, water: kT }); tubeP.pose({ t, a: kT, form: 1, fall: 1, label: 1 }) }
        if (tubeCr) tubeCr.pose({ t, a: kT, form: 1, fall: 1 })
        if (tubeCr2) tubeCr2.pose({ t, a: kT, grow: T.seg(t, 'final', 0.6, 1.8) })
        if (tubeLab) { tubeLab.x = TB.x; tubeLab.y = boxBottom(TB) - 0.1; tubeLab.a = T.seg(t, 'final', 1.0, 1.5) }
        if (hydCr && hydLab) {
          const k2 = T.seg(t, 'final', 1.6, 2.3)
          hydCr.pose({ t, a: k2, grow: T.seg(t, 'final', 1.6, 2.8) })
          hydLab.x = TB2.x; hydLab.y = boxBottom(TB2) - 0.1; hydLab.a = k2
        }
        if (hotSol && hotG && beat.heatTo) {
          const k2 = T.seg(t, 'final', 2.0, 2.6)
          hotSol.pose({ t, a: k2, particles: 0, water: k2, tint: tintAfter, tintTo: beat.heatTo, tintK: T.seg(t, 'final', 2.9, 4.4) })
          hotG.pose({ t, k: k2 * T.seg(t, 'final', 2.6, 3.0), badge: T.seg(t, 'final', 2.6, 3.0) })
        }
        if (bone) { bone.x = TB.x + TB.w / 2 + 1.6; bone.y = TB.y + 0.6; bone.a = T.seg(t, 'final', 2.0, 2.6) }
      }
      hooks.frame?.(t, ctx)
    },
  }
}

const gen: SceneGenerator = (S, sc, T) => buildNeutralization(S, sc, T)
export default gen
