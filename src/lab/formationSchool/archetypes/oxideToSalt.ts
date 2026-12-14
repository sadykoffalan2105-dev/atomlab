// Архетип oxideToSalt (director §3.7): оксид → соль. Три механизма (focus.mechanism):
//   pairToCenter  (CaO, NaOH, KOH + CO₂ / SO₂; CaCO₃ + CO₂ + H₂O): кислород иона O²⁻ / OH⁻ отдаёт пару атому C / S (δ+),
//                 одна двойная связь раскрывается в одинарную — получается многоатомный ион с зарядом на всём ионе;
//                 второй OH⁻ снимает H⁺ → вода (Na₂CO₃, K₂CO₃, Na₂SO₃, K₂SO₃); у NaHCO₃ водород остаётся; у Ca(HCO₃)₂
//                 угольная кислота отдаёт H⁺ карбонат-иону камня → два HCO₃⁻, камень уходит в раствор;
//   protonToOxide (ZnO, CuO, MnO, PbO + кислота): ион O²⁻ на поверхности крупинки забирает два H⁺ → вода; анион кислоты
//                 не меняется; катион уходит в раствор и красит его (Cu²⁺ — голубой, Mn²⁺ — едва розовый); выпаривание;
//   breakBridges  (расплав: SiO₂ + NaOH / CaO, Al₂O₃ / ZnO + NaOH): OH⁻ / O²⁻ рвёт мостик E–O–E; каркас → цепи
//                 тетраэдров (силикаты), каркас тетраэдров AlO₄ с Na⁺ в пустотах (NaAlO₂), анион ZnO₂²⁻.
// Шаги: reactants (вещества) → particles (частицы; у pairToCenter — и электроны) → attack (электроны: пара → центр /
// два H⁺ → O²⁻ / мостик рвётся) → anion (ион целиком: форма, угол, скобки, заряд) → lattice (кристалл / выпаривание /
// раствор) → final. Всё — из сценария: focus, final, chips, notes; уникальный момент — BEATS по unique.beat; особое —
// hooks (setup / frame).
import { chargeOf, D, lerp, P, pose, rad, rich, seg } from '../engine'
import type { Atom, L10n, Scenario, SceneGenerator, SceneRuntime, Stage, Stick, Timeline, Vec2 } from '../engine'
import { ionRadius } from '../acts/atoms'
import { angleMark, ionBrackets } from '../acts/marks'
import { lonePetals } from '../acts/covalent'
import { boxBottom, bubbles, solution, steam } from '../acts/solution'
import type { Box, SolIon } from '../acts/solution'
import { heatGlow } from '../acts/energy'
import { puffs } from '../acts/props'
import { finalSolution } from '../acts/finalSolution'
import { Pair, around, specimen, vessel } from '../acts/bench'
import type { SpecimenKind } from '../acts/bench'
import { FIT, chain, fromFinal, ion3d, ionLegend, ionicLattice, ionTpl, molecule3d, network, parseElems, qText, speciesRow } from '../structures'
import type { FinalBuilt, FinalSpec, IonSpec, Struct } from '../structures'

// ================================================================ данные сценария
type Ion = { f: string; n: number }
export type OxideSaltFocus = {
  mechanism: 'pairToCenter' | 'protonToOxide' | 'breakBridges'
  donor: { f: string; particle: string; n: number; cation?: Ion | null; tint?: string | null }
  acceptor: { f: string; center?: string; n?: number; kind?: string; bridge?: string; withWater?: number; givesProton?: number; protons?: number; anion?: string; lonePairOnCenter?: boolean }
  anion: { f: string; n?: number; shape?: string; angle?: number; lonePairOnCenter?: boolean; polymer?: { unit: string; links: number; shared?: number } | null; via?: string; keepsH?: number; unchanged?: boolean }
  water: number
  medium: 'solid' | 'solution' | 'melt'
  colorChange?: { from: string; to: string | null } | null
  note?: string | null
}
type OSFinal = FinalSpec & { species?: string[]; tint?: string; habit?: string; onlySolution?: boolean }

/** уникальный момент (по unique.beat) */
export type OxideSaltBeat = {
  /** когда второй OH⁻ снимает H⁺: на шаге attack (по умолчанию) или в начале шага anion */
  second?: 'attack' | 'anion'
  /** вид вещества на «Итоге» (по умолчанию — по чипу итога: порошок / кристаллы / куски) */
  product?: SpecimenKind
  /** reactants: пузырьки газа в растворе щёлочи тают — газ поглощается */
  absorb?: boolean
  /** anion: водород, который остался в ионе, подсвечен (кислая соль) */
  hGlow?: boolean
  /** anion: неподелённая пара серы подсвечена */
  petalGlow?: boolean
}
const BEATS: Readonly<Record<string, OxideSaltBeat>> = {
  oxidePairToC: { product: 'lumps' },
  alkaliEatsCO2: { second: 'anion', absorb: true },
  potash: { second: 'anion', product: 'crystals' },
  bakingSoda: { hGlow: true, product: 'powder' },
  caveDissolve: {},
  lonePairStaysS: { petalGlow: true },
  scrubSO2: { absorb: true },
  oxideTakes2H: {},
  blackToBlue: {},
  palePinkMn2: {},
  solubleLead: {},
  liquidGlass: { product: 'lumps' },
  slag: { product: 'lumps' },
  znInAnion: {},
}

export type OxideSaltCtx = { S: Stage; sc: Scenario; T: Timeline; f: OxideSaltFocus; fin: OSFinal; beat: OxideSaltBeat; finB: FinalBuilt | null }
export type OxideSaltHooks = { beat?: OxideSaltBeat; setup?(c: OxideSaltCtx): void; frame?(t: number, c: OxideSaltCtx): void }

// ================================================================ помощники
type Act = { frame(t: number): void }
const STEPS = ['reactants', 'particles', 'attack', 'anion', 'lattice', 'final']
const dir = (c: readonly number[], r: number, deg: number): Vec2 => [c[0] + r * Math.cos(rad(deg)), c[1] + r * Math.sin(rad(deg))]
const lerp2 = (a: readonly number[], b: readonly number[], k: number): Vec2 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]
const elOf = (f: string): string => parseElems(f)[0]?.el ?? 'O'
const qOf = (f: string): string => qText(chargeOf(f))
/** ион-шарик схемы: катион с зарядом */
const ionBall = (S: Stage, f: string): Atom => S.atom(elOf(f), { r: ionRadius(elOf(f), chargeOf(f)) })
/** ионы оксида: катион по центральному элементу и заряду, O²⁻ — по формуле (Al₂O₃ → 2 Al³⁺, 3 O²⁻) */
function oxideIons(f: string, cation?: string): IonSpec[] {
  const els = parseElems(f), m = els.find((e) => e.el !== 'O'), o = els.find((e) => e.el === 'O')
  if (!m || !o) return []
  const z = (2 * o.n) / m.n, cat = cation ?? `${m.el}${z === 1 ? '' : z === 2 ? '²' : z === 3 ? '³' : '⁴'}⁺`
  return [{ f: cat, n: m.n }, { f: 'O²⁻', n: o.n }]
}
const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
const MELT = L3('расплав', 'suyuqlanma', 'melt')

// ================================================================ генератор
export function buildOxideToSalt(S: Stage, sc: Scenario, T: Timeline, hooks: OxideSaltHooks = {}): SceneRuntime {
  const f = sc.focus as unknown as OxideSaltFocus
  const fin = sc.final as unknown as OSFinal
  const beat: OxideSaltBeat = { ...(BEATS[sc.unique.beat] ?? {}), ...hooks.beat }
  const mech = f.mechanism
  const anF = f.anion.f, anN = f.anion.n ?? 1
  console.assert(STEPS.every((id) => T.has(id)), `${sc.id}: шаги архетипа oxideToSalt`)
  // --- наука: заряды сохраняются (O²⁻ / OH⁻ / CO₃²⁻ донора → заряд анионов), H⁺ на O²⁻ — ровно два, вода — по сценарию
  if (mech !== 'protonToOxide') console.assert(chargeOf(f.donor.particle) * f.donor.n === chargeOf(anF) * anN, `${sc.id}: заряд донора = заряду анионов`)
  else console.assert(f.acceptor.protons === 2 && f.water === 1, `${sc.id}: O²⁻ + 2H⁺ → H₂O`)
  console.assert(!(f.anion.keepsH ?? 0) || f.water === 0, `${sc.id}: водород остался в ионе — воды нет`)
  if (mech === 'pairToCenter' && f.donor.particle !== 'CO₃²⁻') {
    // атомы аниона = атомы кислотного оксида + кислород донора (+ H у кислой соли)
    const A = parseElems(anF), B = parseElems(f.acceptor.f), ce = f.acceptor.center ?? 'C'
    const nO = (A.find((e) => e.el === 'O')?.n ?? 0), nO0 = (B.find((e) => e.el === 'O')?.n ?? 0)
    console.assert(A.find((e) => e.el === ce)?.n === 1 && nO === nO0 + 1 && (A.find((e) => e.el === 'H')?.n ?? 0) === (f.anion.keepsH ?? 0), `${sc.id}: состав аниона`)
  }

  // ---------------- итог: решётка / цепь / каркас AlO₄ с Na⁺ / раствор
  const alFrame = mech === 'breakBridges' && (f.anion.polymer?.shared ?? 0) >= 4
  const finB: FinalBuilt | null = fin.kind === 'solution' || alFrame ? null : fromFinal(S, sc.id, fin)
  const fsol = fin.kind === 'solution' ? finalSolution(S, { species: fin.species ?? [], seed: 5, scale: 0.72, signDy: 1.75 }) : null
  const fw = alFrame ? framework(S, elOf(f.acceptor.f), f.donor.cation?.f ?? 'Na⁺') : null
  const finText = (sc.chips ?? []).find((c) => c.step === 'final')?.text.ru ?? ''
  const prodKind: SpecimenKind = beat.product ?? (/порош/.test(finText) ? 'powder' : /кристалл/.test(finText) ? 'crystals' : 'lumps')
  const prod = fin.kind === 'solution' ? null : specimen(S, { kind: prodKind, tint: fin.tint ?? 'white', n: prodKind === 'crystals' ? 5 : 4, seed: 11, size: 1.7 })
  const legend = S.label('', { fixed: true, ax: 0, size: 19 })
  const ctx: OxideSaltCtx = { S, sc, T, f, fin, beat, finB }
  const tL0 = T.at('lattice')
  /** поза итоговой структуры (шаги lattice и final — одна непрерывная поза) */
  const poseFinal = (t: number, o: { a: number; grow?: number; hl?: number }): void => {
    const tl = t - tL0
    if (finB) {
      // подсветка: частица в центре и два её соседа (ионная связь катион — анион), подписи — только у них
      const c = finB.st.hlCenter, hlParts = [c, ...(finB.st.parts[c]?.nb ?? []).slice(0, 2)]
      finB.pose({ tl, a: o.a, grow: o.grow, hl: o.hl, hlParts, labels: 0, tags: 0 })
      // заряды многоатомных ионов — в легенде; ярлыки-заряды у подсвеченных ионов налезают на соседей
      for (const L of finB.st.tagLabels) if (L) L.a = 0
      if (finB.legend) { legend.html = finB.legend(S.theme); legend.x = 62; legend.y = 508; legend.a = o.a }
    }
    if (fw) {
      fw.pose(tl, o.a, o.grow ?? 1, o.hl ?? 0)
      legend.html = ionLegend([f.donor.cation?.f ?? 'Na⁺', anF], S.theme); legend.x = 62; legend.y = 508; legend.a = o.a
    }
  }

  // ---------------- акты
  const acts: Act[] = [reactantsAct(S, T, sc, f, beat), particlesAct(S, T, f)]
  if (mech === 'pairToCenter') acts.push(f.donor.particle === 'CO₃²⁻' ? carbonateScheme(S, T, f) : pairScheme(S, T, f, beat))
  else if (mech === 'protonToOxide') acts.push(protonScheme(S, T, f))
  else acts.push(bridgeScheme(S, T, f))
  // шаг anion у breakBridges: цепь / каркас / анион ZnO₂²⁻
  const polyAnion = mech === 'breakBridges' ? bridgeAnion(S, T, f, fw) : null
  if (polyAnion) acts.push(polyAnion)
  // шаг lattice: выпаривание / выпадение кристаллов / растворение камня — или сразу решётка
  const iso: IsoMode | null = mech === 'protonToOxide' ? 'dissolve' : mech === 'pairToCenter' && f.medium === 'solution'
    ? (fin.kind === 'solution' ? 'stone' : (f.anion.keepsH ?? 0) > 0 ? 'precipitate' : 'evaporate') : null
  const isoAct = iso ? isolateAct(S, T, f, fin, iso) : null
  if (isoAct) acts.push(isoAct)
  const latIn = iso ? 3.0 : 0.1   // когда в кадре появляется решётка (чип ② — на 3,4 с)
  hooks.setup?.(ctx)

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      for (const A of acts) A.frame(t)
      // решётка: шаг lattice (рост, подсветка аниона под чип ②) и «Итог»
      if (t >= T.at('lattice', latIn) && (finB || fw)) {
        const kIn = T.seg(t, 'lattice', latIn, latIn + 0.6)
        S.view.zoom = lerp(S.view.zoom, FIT.zoom, T.seg(t, 'lattice', latIn - 0.2, latIn + 0.8))
        const grow = iso ? 1 : T.seg(t, 'lattice', 0.2, 2.8)
        const hl = T.win(t, 'lattice', 3.2, 3.8, T.dur('lattice') - 0.4, T.dur('lattice'))
        poseFinal(t, { a: kIn, grow, hl })
      }
      if (t >= T.at('final') - 0.001) {

        if (prod) prod.pose({ x: 6.5, y: -2.6, k: T.seg(t, 'final', 0.8, 1.6) })
        if (fsol) {
          S.view.zoom = lerp(S.view.zoom, 1.0, T.seg(t, 'final', 0, 1.0))
          fsol.pose({ t, a: T.seg(t, 'final', 0.3, 1.2), labels: T.seg(t, 'final', 0.6, 1.2) })
        }
      }
      hooks.frame?.(t, ctx)
    },
  }
}

// ================================================================ reactants: вещества, как их видит школьник
function reactantsAct(S: Stage, T: Timeline, sc: Scenario, f: OxideSaltFocus, beat: OxideSaltBeat): Act {
  const labs = sc.reactants.map((r) => S.label(r.label ?? rich(r.f), { cls: 'muted', size: 17 }))
  const out = (t: number): number => 1 - T.seg(t, 'particles', 0, 0.7)
  const mech = f.mechanism
  const gasF = mech === 'pairToCenter' ? f.acceptor.f : ''
  const gasId = gasF === 'SO₂' ? 'so2' : 'co2'
  const labPos = (L: { x: number; y: number; a: number }, x: number, y: number, a: number): void => { L.x = x; L.y = y; L.a = a }
  const labIdx = (x: string): number => sc.reactants.findIndex((r) => r.f.replace(/\s/g, '') === x)

  // ---- твёрдое + газ (CaO + CO₂) и камень + вода + газ (CaCO₃)
  if (mech === 'pairToCenter' && (f.medium === 'solid' || f.donor.particle === 'CO₃²⁻')) {
    const lump = specimen(S, { kind: 'lumps', tint: 'white', n: 4, seed: 4, size: 2.3 })
    const mols = [0, 1, 2].map(() => molecule3d(S, gasId))
    const drops = f.donor.particle === 'CO₃²⁻' ? puffs(S, { kind: 'drops', color: 0x6fb2f2, n: 7, seed: 6, size: 0.2 }) : null
    const MP: Vec2[] = [[1.4, 1.5], [3.4, 0.6], [2.0, -0.6]]
    const iD = labIdx(f.donor.f), iG = labIdx(gasF), iW = labIdx('H₂O')
    return {
      frame(t) {
        if (t > T.at('particles', 0.8)) return
        const tl = T.local(t, 'reactants'), o = out(t)
        lump.pose({ x: -2.6, y: -1.9, k: T.seg(t, 'reactants', 0.1, 1.0) * o })
        mols.forEach((m, i) => {
          const c = MP[i]
          m.pose({ ...m.turn(tl + i * 2.1), c: [c[0] + 0.25 * Math.sin(tl * 0.5 + i), c[1] + 0.15 * Math.cos(tl * 0.6 + i), 0], scale: m.fit * 0.42, a: T.seg(t, 'reactants', 0.8 + 0.3 * i, 1.6 + 0.3 * i) * o, labels: 0 })
        })
        drops?.pose({ x: -2.6, y: 0.7, t: tl, k: T.win(t, 'reactants', 2.0, 2.6, 5.0, 5.5), w: 1.6, h: 1.6 })
        if (iD >= 0) labPos(labs[iD], -2.6, -2.75, T.seg(t, 'reactants', 0.6, 1.2) * o)
        if (iG >= 0) labPos(labs[iG], 2.4, -1.75, T.seg(t, 'reactants', 1.4, 2.0) * o)
        if (iW >= 0) labPos(labs[iW], -4.7, 0.7, T.win(t, 'reactants', 2.2, 2.8, 5.0, 5.5))
      },
    }
  }
  // ---- раствор щёлочи + газ пузырьками (NaOH, KOH + CO₂ / SO₂)
  if (mech === 'pairToCenter') {
    const box: Box = { x: -1.2, y: 0.1, w: 6.6, h: 5.4 }
    const cat = f.donor.cation?.f ?? 'Na⁺'
    const sol = solution(S, { sources: [{ f: f.donor.f, label: null, sub: null, ions: [{ f: cat, n: Math.max(2, f.donor.n) }, { f: 'OH⁻', n: Math.max(2, f.donor.n) }] }], box, water: 8, seed: 7 })
    const bub = bubbles(S, { box, f: gasF, n: 8, seed: 5, label: null, molecule: gasId, origin: { x: box.x + 1.6, spread: 0.5 } })
    const iD = labIdx(f.donor.f), iG = labIdx(gasF)
    return {
      frame(t) {
        if (t > T.at('particles', 0.8)) return
        const tl = T.local(t, 'reactants'), o = out(t), a = T.seg(t, 'reactants', 0.1, 0.9) * o
        sol.pose({ t, a, clouds: a, particles: a, water: a, labels: 0 })
        // поглощение: пузырьки тают на полпути (beat.absorb) — газ уходит в раствор
        bub.pose({ t: Math.max(0, tl - 1.4), a: o * (beat.absorb ? 1 - 0.5 * T.seg(t, 'reactants', 3.6, 5.2) : 1), rate: T.seg(t, 'reactants', 1.4, 2.6), label: 0, carrier: T.seg(t, 'reactants', 2.0, 2.8) })
        if (iD >= 0) labPos(labs[iD], box.x, boxBottom(box) - 0.45, T.seg(t, 'reactants', 0.6, 1.2) * o)
        if (iG >= 0) labPos(labs[iG], box.x + box.w / 2 + 1.5, 0.6, T.seg(t, 'reactants', 1.6, 2.2) * o)
      },
    }
  }
  // ---- порошок оксида + раствор кислоты: порошок всыпают
  if (mech === 'protonToOxide') {
    const box: Box = { x: 1.8, y: 0.15, w: 5.4, h: 5.2 }
    const an = f.acceptor.anion ?? f.anion.f
    const sol = solution(S, { sources: [{ f: f.acceptor.f, label: null, sub: null, ions: [{ f: 'H⁺', n: 2 }, { f: an, n: anN(f) }] }], box, water: 8, seed: 9 })
    const pw = specimen(S, { kind: 'powder', tint: f.donor.tint ?? 'white', seed: 5, size: 2.0 })
    const iD = labIdx(f.donor.f), iA = labIdx(f.acceptor.f)
    return {
      frame(t) {
        if (t > T.at('particles', 0.8)) return
        const o = out(t), a = T.seg(t, 'reactants', 0.1, 0.9) * o
        sol.pose({ t, a, clouds: a, particles: a, water: a, labels: 0 })
        // порошок всыпают в кислоту: переезжает к дну «стакана»
        const kIn = T.seg(t, 'reactants', 3.0, 4.6)
        const x = lerp(-3.6, box.x - 0.8, kIn), y = lerp(-1.9, boxBottom(box) + 0.15, kIn) + 0.9 * Math.sin(Math.PI * kIn)
        pw.pose({ x, y, k: T.seg(t, 'reactants', 0.4, 1.2) * o, size: lerp(2.0, 1.4, kIn) })
        if (iD >= 0) labPos(labs[iD], -3.6, -2.75, T.seg(t, 'reactants', 0.8, 1.4) * (1 - T.seg(t, 'reactants', 2.8, 3.2)))
        if (iA >= 0) labPos(labs[iA], box.x, boxBottom(box) - 0.45, T.seg(t, 'reactants', 1.4, 2.0) * o)
      },
    }
  }
  // ---- расплав: оксид + щёлочь / известь → тигель в печи
  const left = specimen(S, { kind: 'powder', tint: 'white', seed: 3, size: 2.0 })
  const rightKind: SpecimenKind = f.donor.f === 'CaO' ? 'lumps' : 'lumps'
  const right = specimen(S, { kind: rightKind, tint: 'white', n: f.donor.f === 'CaO' ? 4 : 5, seed: 8, size: 1.8 })
  const cru = vessel(S, 'crucible', 0.5)
  const CB: Box = { x: 0, y: -1.4, w: 3.0, h: 1.8 }
  const glow = heatGlow(S, { mode: 'heat', box: { x: CB.x, y: CB.y + 0.4, w: CB.w + 0.6, h: CB.h }, badge: [-3.3, -2.3], label: MELT })
  const iA = labIdx(f.acceptor.f), iD = labIdx(f.donor.f)
  return {
    frame(t) {
      if (t > T.at('particles', 0.8)) return
      const o = out(t), kIn = T.seg(t, 'reactants', 2.6, 3.8), kC = T.seg(t, 'reactants', 2.2, 2.8) * o
      left.pose({ x: lerp(-3.4, -0.5, kIn), y: lerp(-1.9, CB.y - 0.45, kIn), k: T.seg(t, 'reactants', 0.1, 0.9) * o, size: lerp(2.0, 1.2, kIn), melt: T.seg(t, 'reactants', 4.0, 5.2) })
      right.pose({ x: lerp(3.0, 0.6, kIn), y: lerp(-1.9, CB.y - 0.45, kIn), k: T.seg(t, 'reactants', 0.6, 1.4) * o, size: lerp(1.8, 1.1, kIn), melt: T.seg(t, 'reactants', 4.0, 5.2) })
      cru.pose({ x: CB.x, y: CB.y, w: CB.w, h: CB.h, a: kC, fillA: T.seg(t, 'reactants', 4.0, 5.0), tint: 'waxy-white' })
      glow.pose({ t, k: T.seg(t, 'reactants', 3.4, 4.4) * o, badge: T.seg(t, 'reactants', 3.6, 4.2) * o })
      if (iA >= 0) labPos(labs[iA], -3.4, -2.75, T.seg(t, 'reactants', 0.6, 1.2) * (1 - T.seg(t, 'reactants', 2.4, 2.8)))
      if (iD >= 0) labPos(labs[iD], 3.0, -2.75, T.seg(t, 'reactants', 1.0, 1.6) * (1 - T.seg(t, 'reactants', 2.4, 2.8)))
    },
  }
}
const anN = (f: OxideSaltFocus): number => (f.anion.n ?? 1)

// ================================================================ particles: частицы
function particlesAct(S: Stage, T: Timeline, f: OxideSaltFocus): Act {
  const mech = f.mechanism
  // у pairToCenter со второй половины шага — электроны (схема); у остальных — частицы весь шаг
  const until = mech === 'pairToCenter' && f.donor.particle !== 'CO₃²⁻' ? 2.0 : T.dur('particles') + 0.2
  const cat = f.donor.cation?.f ?? 'Na⁺'
  let left: Struct | null = null, right: Struct | null = null
  let leftKind: 'lattice' | 'row' | 'net' = 'lattice', rightKind: 'mol' | 'row' | 'lattice' = 'mol'
  if (mech === 'pairToCenter') {
    if (f.donor.particle === 'O²⁻') left = ionicLattice(S, { kind: 'schema', ions: oxideIons(f.donor.f, cat), cn: [null, null] })
    else if (f.donor.particle === 'CO₃²⁻') left = ionicLattice(S, { kind: 'schema', ions: [{ f: cat, n: 1 }, { f: 'CO₃²⁻', n: 1 }], cn: [null, null] })
    else { left = speciesRow(S, [cat, 'OH⁻', cat, 'OH⁻'], { cols: 2 }); leftKind = 'row' }
    right = molecule3d(S, f.donor.particle === 'CO₃²⁻' ? 'h2co3' : f.acceptor.f === 'SO₂' ? 'so2' : 'co2')
  } else if (mech === 'protonToOxide') {
    left = ionicLattice(S, { kind: 'schema', ions: oxideIons(f.donor.f, cat), cn: [null, null] })
    const an = f.acceptor.anion ?? f.anion.f
    right = speciesRow(S, anN(f) >= 2 ? ['H⁺', an, 'H⁺', an] : ['H⁺', an, 'H⁺'], { cols: 2 }); rightKind = 'row'
  } else {
    if (f.acceptor.kind === 'framework') { left = network(S, { units: 6 }); leftKind = 'net' }
    else left = ionicLattice(S, { kind: 'schema', ions: oxideIons(f.acceptor.f), cn: [null, null] })
    if (f.donor.particle === 'O²⁻') { right = ionicLattice(S, { kind: 'schema', ions: oxideIons(f.donor.f, cat), cn: [null, null] }); rightKind = 'lattice' }
    else { right = speciesRow(S, [cat, 'OH⁻', cat, 'OH⁻'], { cols: 2 }); rightKind = 'row' }
  }
  const pl = S.label('+', { cls: 'big', size: 48 })
  return {
    frame(t) {
      if (t < T.at('particles') - 0.001 || t > T.at('particles', until + 0.8)) return
      const tl = T.local(t, 'particles'), a = T.seg(t, 'particles', 0.1, 0.9) * (1 - T.seg(t, 'particles', until, until + 0.5))
      S.view.zoom = 1.0
      const L = left, R = right
      if (L) {
        // каркас в проекции и компактная решётка (слой 4 × 3) шире прежних — мельче, чтобы не заходить на «+»
        const sc = leftKind === 'row' ? 0.72 : leftKind === 'net' ? 0.62 : 0.6 * ((L as { compact?: boolean }).compact ? 0.8 : 1)
        L.pose({ ...L.turn(tl), c: [-2.9, 0.3, 0], scale: L.fit * sc, a, labels: 1, tags: leftKind === 'row' ? 1 : 0 })
        if (leftKind === 'row') for (const T2 of L.tagLabels) if (T2) { T2.x += 0.3; T2.y += 0.3 }
      }
      if (R) {
        const sc = rightKind === 'row' ? 0.72 : rightKind === 'lattice' ? 0.5 * ((R as { compact?: boolean }).compact ? 0.8 : 1) : 0.62
        R.pose({ ...R.turn(tl), c: [2.9, 0.3, 0], scale: R.fit * sc, a, labels: 1, tags: rightKind === 'row' ? 1 : 0 })
        // заряд иона — чуть дальше от вращающегося иона (у тетраэдра SO₄²⁻ кислород проходит под ярлыком)
        if (rightKind === 'row') for (const T2 of R.tagLabels) if (T2) { T2.x += 0.3; T2.y += 0.3 }
      }
      pl.x = 0; pl.y = 0.3; pl.a = a
    },
  }
}

// ================================================================ attack + anion: пара кислорода → центральный атом
/** схема «как на доске»: O²⁻ / OH⁻ слева, молекула CO₂ / SO₂ справа; пара — в общую, двойная связь раскрывается;
 *  второй OH⁻ снимает H⁺ → вода; затем ион целиком — модель (треугольник 120° / пирамида с парой серы) в скобках */
function pairScheme(S: Stage, T: Timeline, f: OxideSaltFocus, beat: OxideSaltBeat): Act {
  const ce = f.acceptor.center ?? 'C', isS = ce === 'S'
  const oxide = f.donor.particle === 'O²⁻'
  const keepH = (f.anion.keepsH ?? 0) > 0
  const two = !oxide && f.water > 0
  const second = beat.second ?? 'attack'
  const C0: Vec2 = [0.9, 0.25]
  const dDb = D(isS ? 1.43 : 1.16), dSg = D(isS ? 1.51 : 1.29), dH = D(0.97)
  const hAng = keepH ? 251 : 215
  // атомы
  const E = S.atom(ce), Oa = S.atom('O'), Ob = S.atom('O'), Od = S.atom('O')
  const H = oxide ? null : S.atom('H')
  const catF = f.donor.cation?.f ?? 'Ca²⁺'
  const cat = oxide ? ionBall(S, catF) : null
  const sA = S.stick(E, Oa, 2), sB = S.stick(E, Ob, 2), sD = S.stick(Od, E, 1)
  const sH: Stick | null = H ? S.stick(Od, H, 1) : null
  // пары: у донора (pD[0] — к центральному атому), новая пара на Oa, пара серы
  const pDang = oxide ? [0, 90, 180, 270] : [0, hAng / 2, (hAng + 360) / 2]
  const pD = pDang.map(() => new Pair(S))
  const pA = new Pair(S)
  const pS = isS ? new Pair(S) : null
  // второй OH⁻
  const O2 = two ? S.atom('O') : null, H2 = two ? S.atom('H') : null
  const s2: Stick | null = O2 && H2 ? S.stick(O2, H2, 1) : null
  const sHd: Stick | null = O2 && H ? S.stick(O2, H, 1) : null
  const p2ang = [35, 250, 320]
  const p2 = two ? p2ang.map(() => new Pair(S)) : []
  const pRet = new Pair(S)
  // стрелки, подписи, скобки, угол, лепесток серы
  const ar = S.arrow({ tone: 'accent', w: 2.5 }), ar2 = S.arrow({ tone: 'accent', w: 2.5 }), ar3 = S.arrow({ tone: 'accent', w: 2.5 })
  const lLp = S.label(P.lonePairs(), { cls: 'tag', size: 15 })
  const wL = S.label(rich('H₂O'), { cls: 'tag', size: 19 })
  const aL = S.label(rich(f.anion.f), { cls: 'tag', size: 21 })
  const ionAtoms = [E, Oa, Ob, Od, ...(keepH && H ? [H] : [])]
  const br = ionBrackets(S, ionAtoms, qOf(f.anion.f), { pad: 0.35 })
  const ang = angleMark(S, E, Oa, Od, f.anion.angle ?? (isS ? 106 : 120), { R: isS ? 1.45 : 0.75 })
  const pet = pS ? lonePetals(S, { atom: E, dirs: [[0, 0, 1]], es: [pS.e] }) : null
  const hGlow = keepH && beat.hGlow ? S.glow(0xffd36a) : null
  // модель: шаблон иона и соответствие атомов (треугольник: поворот 210° в плоскости; пирамида: вид сбоку → ¾)
  const tpl = ionTpl(f.anion.f)
  const map: Array<[Atom, number]> = isS ? [[E, 0], [Od, 1], [Oa, 2], [Ob, 3]] : [[E, 0], [Ob, 1], [Oa, 2], [Od, 3], ...(keepH && H ? [[H, 4] as [Atom, number]] : [])]
  console.assert(tpl.atoms.length === ionAtoms.length && map.every(([A, i]) => tpl.atoms[i]?.el === A.el), `pairScheme ${f.anion.f}: шаблон иона`, tpl.atoms.map((a) => a.el).join(''))
  const Lm = 1.6, Cm = [0.5, 0.35, 0]
  const tS0 = T.at('particles', 2.5)
  const t2 = second === 'anion' ? T.at('anion', 0.1) : T.at('attack', 4.2), d2 = second === 'anion' ? 2.6 : 2.2
  const m0 = two && second === 'anion' ? 2.8 : 0.3
  return {
    frame(t) {
      if (t < tS0 || t > T.at('lattice', 1.0)) return
      const kIn = seg(t, tS0, tS0 + 0.7), out = 1 - T.seg(t, 'lattice', 0, 0.8)
      S.view.zoom = lerp(1.0, 1.08, kIn)
      // время атаки
      const kAp = T.seg(t, 'attack', 0.6, 2.6), kBond = T.seg(t, 'attack', 2.4, 3.2), kOpen = T.seg(t, 'attack', 3.0, 4.2), kAng = T.seg(t, 'attack', 2.6, 4.2)
      // второй OH⁻: подход, перенос H⁺, вода уходит
      const k2 = two ? seg(t, t2, t2 + d2) : 0
      const kApp2 = seg(k2, 0, 0.45), kTr = seg(k2, 0.45, 0.75), kGo = seg(k2, 0.8, 1)
      // модель
      const kM = seg(t, T.at('anion', m0), T.at('anion', m0 + 1.6))
      const kBr = seg(t, T.at('anion', m0 + 1.0), T.at('anion', m0 + 1.6))
      // пирамида: из вида сбоку (пара серы — вправо, как на схеме) в вид, где пара смотрит вверх, а три O — веером внизу
      const sway = Math.sin(Math.max(0, t - T.at('anion', m0)) * 0.45)
      const yaw = isS ? lerp(Math.PI / 2, 0.22 * sway, kM) : 0.3 * sway * kM
      const pitch = isS ? -1.2 * kM : 0.5 * kM, roll = isS ? rad(-90) * kM : rad(210)
      const mp = (i: number): number[] => { const p = tpl.atoms[i].p; return pose([p[0] * Lm, p[1] * Lm, p[2] * Lm], Cm, yaw, pitch, roll) }
      const put = (A: Atom, p2: readonly number[]): void => {
        const m = map.find((x) => x[0] === A)
        if (!m || kM <= 0) { A.at(p2[0], p2[1], 0); return }
        const q = mp(m[1])
        A.at(lerp(p2[0], q[0], kM), lerp(p2[1], q[1], kM), q[2] * kM)
      }
      // ---- плоские места
      const a0A = isS ? 120.5 : 90, a1A = isS ? 112 : 60, a0B = isS ? 239.5 : 270, a1B = isS ? 248 : 300
      const pE = C0, pOa = dir(pE, lerp(dDb, dSg, kOpen), lerp(a0A, a1A, kAng)), pOb = dir(pE, dDb, lerp(a0B, a1B, kAng))
      const pOd: Vec2 = [lerp(C0[0] - 4.1, C0[0] - dSg, kAp), C0[1]]
      put(E, pE); put(Oa, pOa); put(Ob, pOb); put(Od, pOd)
      const aAll = kIn * out
      for (const A of [E, Oa, Ob, Od]) A.a = aAll
      sA.a = sB.a = 1
      sA.sp = 1 - kOpen; sA.la[1] = 1 - kOpen
      sD.a = kBond
      // ион-катион оксида (Ca²⁺) — сосед O²⁻ в решётке; уходит, когда ион собран
      if (cat) { cat.at(C0[0] - 6.1, C0[1], 0).set({ a: aAll * (1 - kM), q: qOf(catF), qA: 1 }) }
      // заряды донора и раскрытой связи
      const dq = T.win(t, 'particles', 2.9, 3.5, T.dur('particles') + 1.6, T.dur('particles') + 2.2)
      E.dq = 'δ+'; E.dqA = dq; E.dqDir = isS ? 60 : 0
      for (const O of [Oa, Ob]) { O.dq = 'δ−'; O.dqA = dq; O.dqDir = (Math.atan2(O.y - E.y, O.x - E.x) * 180) / Math.PI }
      const qBr = 1 - kBr
      if (oxide) { Od.q = kBond < 0.5 ? '2−' : '−'; Od.qA = qBr }
      else { const leftH = two ? kTr : 0; Od.q = '−'; Od.qA = Math.max(1 - kBond, leftH) * qBr }
      Oa.q = '−'; Oa.qA = kOpen * qBr
      // водород OH⁻: у Od, затем (второй OH⁻) — к O2
      let pH: Vec2 = dir(pOd, dH, hAng)
      if (H) {
        const O2end = dir(pOd, 3.0, hAng)
        const hTo = dir(O2end, dH, hAng + 180)
        pH = kTr > 0 ? lerp2(pH, hTo, kTr) : pH
        const go: Vec2 = [-1.3 * kGo, -0.5 * kGo]
        const pHf: Vec2 = kTr >= 1 ? [hTo[0] + go[0], hTo[1] + go[1]] : pH
        put(H, pHf)
        H.a = aAll * (two ? 1 - kGo : 1)
        if (sH) sH.a = 1 - kTr
        if (O2 && H2 && s2 && sHd) {
          const o2Start = dir(pOd, 5.0, hAng), pO2 = lerp2(o2Start, O2end, kApp2)
          const pO2g: Vec2 = [pO2[0] + go[0], pO2[1] + go[1]]
          O2.at(pO2g[0], pO2g[1], 0); H2.at(...dir(pO2g, dH, kTr > 0.5 ? hAng + 180 + 105 : hAng + 180 + 180), 0)
          const a2 = kApp2 > 0 ? aAll * Math.min(1, kApp2 * 3) * (1 - kGo) : 0
          O2.a = H2.a = a2
          s2.a = 1; sHd.a = kTr
          O2.q = '−'; O2.qA = 1 - kTr
          p2.forEach((p, i) => p.at(O2, p2ang[i] + hAng + 180 - 35, a2 * (i === 0 ? 1 - kTr : 1)))
          // перенос H⁺: стрелка от пары O2 к водороду
          ar3.x0 = pO2[0] + 0.6 * Math.cos(rad(hAng + 180)); ar3.y0 = pO2[1] + 0.6 * Math.sin(rad(hAng + 180))
          ar3.x1 = pH[0]; ar3.y1 = pH[1]; ar3.bend = 0.4; ar3.gap1 = 0.3
          ar3.k = seg(k2, 0.3, 0.5); ar3.a = a2 * (seg(k2, 0.3, 0.4) - seg(k2, 0.7, 0.8))
          wL.x = pO2g[0] - 0.2; wL.y = pO2g[1] - 1.35; wL.a = a2 * seg(k2, 0.75, 0.85)
          // пара, что держала H, возвращается к Od
          pRet.at(Od, hAng, aAll * kTr * (1 - kM))
        }
      }
      // пары донора: pD[0] едет в связь (сливается с палочкой), остальные — у атома
      pD.forEach((p, i) => {
        if (i === 0) {
          const from = around(Od, 0), to = lerp2([Od.x, Od.y], [E.x, E.y], 0.5)
          const k = kBond, pp = lerp2(from, to, Math.min(1, k * 1.2))
          p.place(pp[0], pp[1], 0, aAll * (1 - seg(k, 0.6, 1)) * (1 - kM), T.pulse(t, 'particles', 3.6, 5.6))
        } else p.at(Od, pDang[i], aAll * (1 - kM), T.pulse(t, 'particles', 3.6, 5.6))
      })
      // новая неподелённая пара на Oa (электроны раскрытой связи)
      const outA = (Math.atan2(Oa.y - E.y, Oa.x - E.x) * 180) / Math.PI
      pA.at(Oa, outA, aAll * kOpen * (1 - kM))
      // пара серы: справа (против атакующего), в модели — лепесток
      if (pS) {
        pS.at(E, 0, aAll * (1 - seg(kM, 0.3, 0.8)), beat.petalGlow ? T.pulse(t, 'anion', m0 + 2.0, m0 + 3.6) : 0, 0.92)
        pet?.frame(kM, { yaw, pitch, a: aAll })
      }
      // стрелки: пара O → центральный атом; электроны двойной связи → на атом O
      const pd0 = around(Od, 0)
      ar.x0 = pd0[0]; ar.y0 = pd0[1]; ar.x1 = E.x; ar.y1 = E.y; ar.bend = 0.7; ar.gap1 = 0.65
      ar.k = T.seg(t, 'attack', 0.4, 1.2); ar.a = aAll * T.win(t, 'attack', 0.4, 0.8, 2.6, 3.0)
      const mid = lerp2([E.x, E.y], [Oa.x, Oa.y], 0.5)
      ar2.x0 = mid[0]; ar2.y0 = mid[1]; ar2.x1 = Oa.x + 0.55 * Math.cos(rad(outA)); ar2.y1 = Oa.y + 0.55 * Math.sin(rad(outA)); ar2.bend = -0.45; ar2.gap1 = 0.1
      ar2.k = T.seg(t, 'attack', 2.9, 3.5); ar2.a = aAll * T.win(t, 'attack', 2.9, 3.2, 4.0, 4.4)
      // подписи: неподелённые пары донора; ион; вода
      lLp.x = Od.x; lLp.y = Od.y + (keepH ? 1.6 : -1.6); lLp.a = aAll * T.win(t, 'particles', 3.4, 3.9, T.dur('particles') - 0.2, T.dur('particles') + 0.3)
      const b = kM > 0 ? ionBox(ionAtoms) : null
      aL.x = b ? (b.x0 + b.x1) / 2 : 0; aL.y = b ? b.y0 - 0.85 : 0; aL.a = aAll * seg(t, T.at('anion', m0 + 1.2), T.at('anion', m0 + 1.8))
      br.a = aAll * kBr
      ang.frame(aAll * T.win(t, 'anion', m0 + 1.8, m0 + 2.3, T.dur('anion') - 0.2, T.dur('anion') + 0.3))
      if (hGlow && H) { hGlow.x = H.x; hGlow.y = H.y; hGlow.z = H.z + 0.1; hGlow.s = 1.1; hGlow.a = aAll * 0.8 * T.pulse(t, 'anion', m0 + 2.2, m0 + 4.6) }
    },
  }
}

/** рамка атомов (единицы сцены) — для подписи под ионом */
function ionBox(atoms: Atom[]): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const A of atoms) { x0 = Math.min(x0, A.x - A.r); x1 = Math.max(x1, A.x + A.r); y0 = Math.min(y0, A.y - A.r); y1 = Math.max(y1, A.y + A.r) }
  return { x0, y0, x1, y1 }
}

// ================================================================ attack + anion: H⁺ угольной кислоты → карбонат-иону камня
/** CO₃²⁻ (камень) слева и H₂CO₃ (вода + газ) справа; H⁺ переходит к паре O⁻ карбоната → два HCO₃⁻ (модели в скобках) */
function carbonateScheme(S: Stage, T: Timeline, f: OxideSaltFocus): Act {
  const dDb = D(1.22), dSg = D(1.33), dH = D(0.97)
  const CL: Vec2 = [-2.6, 0.2], CR: Vec2 = [2.5, 0.2]
  // слева CO₃²⁻: Oa1 (=, 120°), Ob1 (−, 240°), Ox (−, 0°, примет H⁺); справа H₂CO₃: Oh1 (180°, отдаст H), Oq (=, 60°), Oh2 (300°, с H2)
  const C1 = S.atom('C'), Oa1 = S.atom('O'), Ob1 = S.atom('O'), Ox = S.atom('O')
  const C2 = S.atom('C'), Oh1 = S.atom('O'), Oq = S.atom('O'), Oh2 = S.atom('O'), Hh = S.atom('H'), H2 = S.atom('H')
  const sticks: Array<[Stick, number]> = [
    [S.stick(C1, Oa1, 2), 1], [S.stick(C1, Ob1, 1), 1], [S.stick(C1, Ox, 1), 1],
    [S.stick(C2, Oh1, 1), 1], [S.stick(C2, Oq, 2), 1], [S.stick(C2, Oh2, 1), 1], [S.stick(Oh2, H2, 1), 1],
  ]
  const sOld = S.stick(Oh1, Hh, 1), sNew = S.stick(Ox, Hh, 1)
  const pX = new Pair(S), pH1 = new Pair(S)
  const ar = S.arrow({ tone: 'accent', w: 2.5 })
  const labL = S.label(rich('CO₃²⁻'), { cls: 'tag', size: 19 }), labR = S.label(rich('H₂CO₃'), { cls: 'tag', size: 19 })
  const labs2 = [0, 1].map(() => S.label(rich(f.anion.f), { cls: 'tag', size: 21 }))
  const ion1 = [C1, Oa1, Ob1, Ox, Hh], ion2 = [C2, Oq, Oh1, Oh2, H2]
  const brs = [ionBrackets(S, ion1, '−', { pad: 0.3 }), ionBrackets(S, ion2, '−', { pad: 0.3 })]
  const tpl = ionTpl('HCO₃⁻')
  console.assert(tpl.atoms.map((a) => a.el).join('') === 'COOOH', 'carbonateScheme: шаблон HCO₃⁻')
  // шаблон: 0 C, 1 O(=), 2 O, 3 O(H), 4 H; левый ион — поворот 30°, правый — −30°
  const maps: Array<Array<[Atom, number]>> = [[[C1, 0], [Oa1, 1], [Ob1, 2], [Ox, 3], [Hh, 4]], [[C2, 0], [Oq, 1], [Oh1, 2], [Oh2, 3], [H2, 4]]]
  const Lm = 1.35
  return {
    frame(t) {
      if (t < T.at('attack') - 0.001 || t > T.at('lattice', 1.0)) return
      const kIn = T.seg(t, 'attack', 0.0, 0.9), out = 1 - T.seg(t, 'lattice', 0, 0.8), a = kIn * out
      S.view.zoom = 0.92
      const kTr = T.seg(t, 'attack', 2.2, 3.4)
      const kM = T.seg(t, 'anion', 0.3, 1.9), kBr = T.seg(t, 'anion', 1.3, 1.9)
      const flat = new Map<Atom, Vec2>([
        [C1, CL], [Oa1, dir(CL, dDb, 120)], [Ob1, dir(CL, dSg, 240)], [Ox, dir(CL, dSg, 0)],
        [C2, CR], [Oh1, dir(CR, dSg, 180)], [Oq, dir(CR, dDb, 60)], [Oh2, dir(CR, dSg, 300)],
      ])
      flat.set(H2, dir(flat.get(Oh2)!, dH, 0))
      const hFrom = dir(flat.get(Oh1)!, dH, 150), hTo = dir(flat.get(Ox)!, dH, 40)
      flat.set(Hh, lerp2(hFrom, hTo, kTr))
      maps.forEach((mm, j) => {
        const c = j ? [2.9, 0.3, 0] : [-2.9, 0.3, 0]
        const yaw = 0.3 * Math.sin(Math.max(0, T.local(t, 'anion') - 0.3) * 0.45 + j) * kM
        for (const [A, i] of mm) {
          const p = tpl.atoms[i].p, q = pose([p[0] * Lm, p[1] * Lm, p[2] * Lm], c, yaw, 0.45 * kM, rad(j ? -30 : 30)), f2 = flat.get(A)!
          A.at(lerp(f2[0], q[0], kM), lerp(f2[1], q[1], kM), q[2] * kM).set({ a })
        }
      })
      for (const [s] of sticks) s.a = 1
      sOld.a = 1 - kTr; sNew.a = kTr
      // заряды: у карбоната два O⁻; после переноса — по одному O⁻ у каждого HCO₃⁻
      const qA = 1 - kBr
      Ob1.q = '−'; Ob1.qA = a * qA
      Ox.q = '−'; Ox.qA = a * (1 - kTr)
      Oh1.q = '−'; Oh1.qA = a * kTr * qA
      // пары: у Ox — пара, что примет H⁺; у Oh1 — пара, что остаётся после ухода H⁺
      pX.at(Ox, 40, a * (1 - seg(kTr, 0.5, 1)) * (1 - kM), T.pulse(t, 'attack', 1.0, 2.4))
      pH1.at(Oh1, 150, a * kTr * (1 - kM))
      ar.x0 = around(Ox, 40)[0]; ar.y0 = around(Ox, 40)[1]; ar.x1 = hFrom[0]; ar.y1 = hFrom[1]; ar.bend = 0.5; ar.gap1 = 0.3
      ar.k = T.seg(t, 'attack', 1.2, 1.9); ar.a = a * T.win(t, 'attack', 1.2, 1.5, 2.6, 3.0)
      labL.x = CL[0]; labL.y = CL[1] - 2.2; labL.a = a * (1 - T.seg(t, 'attack', 3.0, 3.6))
      labR.x = CR[0]; labR.y = CR[1] - 2.2; labR.a = a * (1 - T.seg(t, 'attack', 3.0, 3.6))
      ;[ion1, ion2].forEach((ion, j) => {
        const b = ionBox(ion)
        labs2[j].x = (b.x0 + b.x1) / 2; labs2[j].y = b.y0 - 0.8; labs2[j].a = a * T.seg(t, 'attack', 3.6, 4.2)
        brs[j].a = a * kBr
      })
    },
  }
}

// ================================================================ attack + anion: O²⁻ забирает два H⁺
function protonScheme(S: Stage, T: Timeline, f: OxideSaltFocus): Act {
  const catF = f.donor.cation?.f ?? 'Zn²⁺', an = f.acceptor.anion ?? f.anion.f
  const dH = D(0.97)
  // поверхность крупинки: нижний ряд (бледный) и верхний: M²⁺ — O²⁻ — M²⁺
  const Y0 = -0.9, Y1 = -2.6, X = [-3.4, -1.7, 0, 1.7, 3.4]
  const top = [ionBall(S, catF), S.atom('O'), ionBall(S, catF)]
  const low = X.map((_, i) => (i % 2 ? ionBall(S, catF) : S.atom('O')))
  const Hs = [S.atom('H'), S.atom('H')]
  const sOH = Hs.map((h) => S.stick(top[1], h, 1))
  const PA = [38, 142, 218, 322]
  const pO = PA.map(() => new Pair(S))
  const ars = [0, 1].map(() => S.arrow({ tone: 'accent', w: 2.5 }))
  const wL = S.label(rich('H₂O'), { cls: 'tag', size: 19 })
  const hStart: Vec2[] = [[3.6, 2.4], [4.4, 0.8]]
  // шаг anion: анион кислоты (модель в скобках) и катион уходит в раствор, вокруг — молекулы воды
  const ion: Struct = ion3d(S, an)
  const br = ionBrackets(S, ion.atoms, qOf(an), { pad: 0.3 })
  const aL = S.label(rich(an), { cls: 'tag', size: 21 })
  const aqua = [0, 1, 2, 3].map(() => { const o = S.atom('O', { r: 0.34 }), h1 = S.atom('H', { r: 0.2 }), h2 = S.atom('H', { r: 0.2 }); return { o, h1, h2, s: [S.stick(o, h1, 1), S.stick(o, h2, 1)] } })
  const halo = S.glow(0x7fb6ff)
  const cL = S.label(rich(catF), { cls: 'tag', size: 19 })
  return {
    frame(t) {
      if (t < T.at('attack') - 0.001 || t > T.at('lattice', 1.0)) return
      const a = T.seg(t, 'attack', 0.0, 0.8) * (1 - T.seg(t, 'lattice', 0, 0.8))
      S.view.zoom = 1.0
      const kH = [T.seg(t, 'attack', 0.9, 2.2), T.seg(t, 'attack', 2.2, 3.3)]
      const kUp = T.seg(t, 'attack', 4.2, 5.8), sOut = 1 - T.seg(t, 'anion', 0, 0.8)
      // решётка
      const Oc = top[1]
      top.forEach((A, i) => { A.at(X[i + 1], Y0, 0).set({ a: a * (i === 1 ? 1 : sOut * (i === 2 ? 1 : 1)) }) })
      low.forEach((A, i) => A.at(X[i], Y1, 0).set({ a: 0.45 * a * sOut }))
      top[0].q = top[2].q = qOf(catF); top[0].qA = top[2].qA = a
      for (const A of low) { A.q = A.el === 'O' ? '2−' : qOf(catF); A.qA = 0.45 * a * sOut }
      // O²⁻: пары; H⁺ по одному садятся на верхние пары → вода поднимается
      const pc: Vec2 = [X[2] + 0.4 * kUp, Y0 + 2.3 * kUp]
      Oc.at(pc[0], pc[1], 0)
      Oc.q = kH[1] > 0.5 ? '' : kH[0] > 0.5 ? '−' : '2−'; Oc.qA = a * (kH[1] > 0.5 ? 0 : 1)
      const aW = a * (1 - T.seg(t, 'anion', 0.2, 1.0))
      Oc.a = aW
      Hs.forEach((h, j) => {
        const land = dir(pc, dH, PA[j]), p = kH[j] < 1 ? (j === 0 ? arcP(hStart[0], land, kH[0]) : arcP(hStart[1], land, kH[1])) : land
        h.at(p[0], p[1], 0).set({ a: aW, q: '+', qA: aW * (1 - seg(kH[j], 0.7, 1)) })
        sOH[j].a = seg(kH[j], 0.75, 1)
        const pr = around({ x: pc[0], y: pc[1] }, PA[j])
        ars[j].x0 = hStart[j][0]; ars[j].y0 = hStart[j][1]; ars[j].x1 = pr[0]; ars[j].y1 = pr[1]; ars[j].bend = 0.6; ars[j].gap0 = 0.35; ars[j].gap1 = 0.2
        const w0 = j ? 1.6 : 0.4
        ars[j].k = T.seg(t, 'attack', w0, w0 + 0.6); ars[j].a = a * T.win(t, 'attack', w0, w0 + 0.3, w0 + 0.9, w0 + 1.2)
      })
      pO.forEach((p, i) => p.at({ x: pc[0], y: pc[1] }, PA[i], aW * (i < 2 ? 1 - seg(kH[i], 0.6, 1) : 1), i < 2 ? T.pulse(t, 'attack', 0.2, 1.4) : 0))
      wL.x = pc[0]; wL.y = pc[1] + 1.6; wL.a = aW * T.seg(t, 'attack', 4.6, 5.2)
      // шаг anion: модель аниона слева, катион справа уходит в раствор (окружают молекулы воды)
      const kA = T.seg(t, 'anion', 0.3, 1.3) * (1 - T.seg(t, 'lattice', 0, 0.8))
      if (kA > 0) {
        ion.pose({ ...ion.turn(T.local(t, 'anion')), c: [-2.4, 0.5, 0], scale: 1.25, a: kA, labels: 1, tags: 0 })
        br.a = kA * T.seg(t, 'anion', 0.8, 1.4)
        const b = ionBox(ion.atoms)
        aL.x = (b.x0 + b.x1) / 2; aL.y = b.y0 - 0.85; aL.a = kA * T.seg(t, 'anion', 1.0, 1.6)
      }
      const M = top[2], kGo = T.seg(t, 'anion', 2.2, 3.8), kAq = T.seg(t, 'anion', 3.4, 4.6)
      const pM = lerp2([X[3], Y0], [2.8, 0.6], kGo)
      M.at(pM[0], pM[1], 0).set({ a: a * Math.max(sOut, 1) })
      top[0].a = a * sOut
      if (t >= T.at('anion')) {
        const ka = (1 - T.seg(t, 'lattice', 0, 0.8))
        M.a = ka; M.q = qOf(catF); M.qA = ka
        aqua.forEach((w, i) => {
          const th = 45 + 90 * i, c = dir(pM, M.r + 0.75, th)
          w.o.at(c[0], c[1], 0).set({ a: kAq * ka, labA: 0 })
          const h1 = dir(c, 0.5, th + 52), h2 = dir(c, 0.5, th - 52)
          w.h1.at(h1[0], h1[1], 0).set({ a: kAq * ka, labA: 0 }); w.h2.at(h2[0], h2[1], 0).set({ a: kAq * ka, labA: 0 })
          for (const s of w.s) s.a = 1
        })
        const to = f.colorChange?.to
        halo.x = pM[0]; halo.y = pM[1]; halo.z = -0.2; halo.s = 2.2; halo.a = to && to !== 'white' ? 0.5 * kAq * ka : 0
        cL.x = pM[0]; cL.y = pM[1] - 1.75; cL.a = ka * kGo
      }
    },
  }
}
const arcP = (a: Vec2, b: Vec2, k: number): Vec2 => { const m: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.8]; const u = 1 - k; return [u * u * a[0] + 2 * u * k * m[0] + k * k * b[0], u * u * a[1] + 2 * u * k * m[1] + k * k * b[1]] }

// ================================================================ attack: OH⁻ / O²⁻ рвёт мостик E–O–E (расплав)
function bridgeScheme(S: Stage, T: Timeline, f: OxideSaltFocus): Act {
  const el = f.acceptor.center ?? elOf(f.acceptor.f)
  const oxide = f.donor.particle === 'O²⁻'
  const two = !oxide && f.water > 0
  const dE = D(el === 'Si' ? 1.61 : el === 'Al' ? 1.75 : 1.95), dH = D(0.97)
  const E1 = S.atom(el), E2 = S.atom(el), Ob = S.atom('O')
  const stubs = [0, 1, 2, 3, 4, 5].map(() => S.atom('O'))
  const sB1 = S.stick(E1, Ob, 1), sB2 = S.stick(E2, Ob, 1)
  const sSt = stubs.map((o, i) => S.stick(i < 3 ? E1 : E2, o, 1))
  const Oa = S.atom('O'), Ha = oxide ? null : S.atom('H')
  const sA = S.stick(E2, Oa, 1), sAH = Ha ? S.stick(Oa, Ha, 1) : null
  const pAang = oxide ? [0, 90, 180, 270] : [0, 80, 160]   // от направления на E2; у OH⁻ водород — на +240°
  const pA = pAang.map(() => new Pair(S))
  const pB = new Pair(S), pAo = new Pair(S)
  const O2 = two ? S.atom('O') : null, H2 = two ? S.atom('H') : null
  const s2 = O2 && H2 ? S.stick(O2, H2, 1) : null, s2H = O2 && Ha ? S.stick(O2, Ha, 1) : null
  const p2 = two ? [0, 1, 2].map(() => new Pair(S)) : []
  const ar = S.arrow({ tone: 'accent', w: 2.5 }), ar2 = S.arrow({ tone: 'accent', w: 2.5 })
  const wL = S.label(rich('H₂O'), { cls: 'tag', size: 19 })
  const steamP = two ? puffs(S, { kind: 'vapor', color: 0xd7e2f2, n: 5, seed: 3, size: 0.5 }) : null
  const glow = heatGlow(S, { mode: 'heat', box: { x: 0, y: 0.2, w: 9.6, h: 6.4 }, badge: false, label: null })
  const brL = S.label(rich(f.acceptor.bridge ?? `${el}–O–${el}`), { cls: 'tag', size: 18 })
  const bAng = el === 'Si' ? 144 : 130
  const half = dE * Math.sin(rad(bAng / 2)), hgt = dE * Math.cos(rad(bAng / 2))
  const P1: Vec2 = [-half - 0.4, 0.5], P2: Vec2 = [half - 0.4, 0.5], PB: Vec2 = [-0.4, 0.5 + hgt]
  const aB1 = (Math.atan2(PB[1] - P1[1], PB[0] - P1[0]) * 180) / Math.PI, aB2 = 180 - aB1
  const st1 = [aB1 + 90, aB1 + 180, aB1 + 270], st2 = [aB2 - 90, aB2 - 180, aB2 - 270]
  const atkAng = (st2[1] + st2[2]) / 2   // снизу справа — между концевыми O
  return {
    frame(t) {
      if (t < T.at('attack') - 0.001 || t > T.at('anion', 1.0)) return
      const a = T.seg(t, 'attack', 0.0, 0.8) * (1 - T.seg(t, 'anion', 0, 0.8))
      S.view.zoom = 1.0
      glow.pose({ t, k: 0.6 * a })
      const kAp = T.seg(t, 'attack', 0.6, 2.4), kBond = T.seg(t, 'attack', 2.2, 2.9), kBr = T.seg(t, 'attack', 2.8, 3.6)
      const k2 = two ? T.seg(t, 'attack', 3.8, 6.2) : 0, kApp2 = seg(k2, 0, 0.45), kTr = seg(k2, 0.45, 0.75), kGo = seg(k2, 0.8, 1)
      // фрагмент: E1–Ob–E2 и концевые O (бледные — каркас продолжается); после разрыва E2 отходит
      const sh: Vec2 = [0.5 * kBr, -0.25 * kBr]
      const pE2: Vec2 = [P2[0] + sh[0], P2[1] + sh[1]]
      E1.at(P1[0], P1[1], 0).set({ a }); E2.at(pE2[0], pE2[1], 0).set({ a }); Ob.at(PB[0], PB[1], 0).set({ a })
      stubs.forEach((o, i) => { const c = i < 3 ? P1 : pE2, ang = i < 3 ? st1[i] : st2[i - 3], p = dir(c, dE, ang); o.at(p[0], p[1], 0).set({ a: 0.5 * a, labA: 0.6 }) })
      sB1.a = 1; sB2.a = 1 - kBr; for (const s of sSt) s.a = 1
      // атакующий OH⁻ / O²⁻ снизу справа
      const pAt0 = dir(pE2, 2.8, atkAng), pAt1 = dir(pE2, dE, atkAng), pOa = lerp2(pAt0, pAt1, kAp)
      Oa.at(pOa[0], pOa[1], 0).set({ a })
      sA.a = kBond
      const back = atkAng + 180
      pA.forEach((p, i) => {
        const ang = back + pAang[i]
        if (i === 0) { const from = around(Oa, ang), to = lerp2([Oa.x, Oa.y], [E2.x, E2.y], 0.5), pp = lerp2(from, to, kBond); p.place(pp[0], pp[1], ang, a * (1 - seg(kBond, 0.6, 1))) }
        else p.at(Oa, ang, a)
      })
      // заряды: мостиковый O получает пару и заряд −; у атакующего O — − (или 2− → −)
      if (oxide) { Oa.q = kBond > 0.5 ? '−' : '2−'; Oa.qA = a } else { Oa.q = '−'; Oa.qA = a * Math.max(1 - kBond, kTr) }
      Ob.q = '−'; Ob.qA = a * kBr
      pB.at(Ob, 20, a * kBr)
      // водород: у Oa; второй OH⁻ снимает его → вода паром вверх
      if (Ha && sAH) {
        const hAng = atkAng + 60
        let pH = dir([Oa.x, Oa.y], dH, hAng)
        if (O2 && H2 && s2 && s2H) {
          const O2end = dir(pH, 1.6, hAng), pO2a = lerp2(dir(pH, 3.2, hAng), O2end, kApp2)
          const hTo = dir(O2end, dH, hAng + 180)
          pH = lerp2(pH, hTo, kTr)
          const go: Vec2 = [0.6 * kGo, 2.2 * kGo]
          const pO2: Vec2 = [pO2a[0] + go[0], pO2a[1] + go[1]]
          pH = [pH[0] + go[0] * kTr, pH[1] + go[1] * kTr]
          const a2 = a * Math.min(1, kApp2 * 3) * (1 - kGo)
          O2.at(pO2[0], pO2[1], 0).set({ a: a2, q: '−', qA: a2 * (1 - kTr) })
          const h2 = dir(pO2, dH, kTr > 0.5 ? hAng + 180 + 105 : hAng + 180 + 180)
          H2.at(h2[0], h2[1], 0).set({ a: a2 })
          s2.a = 1; s2H.a = kTr
          p2.forEach((p, i) => p.at(O2, hAng + 180 + [0, 120, 240][i], a2 * (i === 0 ? 1 - kTr : 1)))
          pAo.at(Oa, hAng, a * kTr)
          ar2.x0 = pO2a[0] + 0.6 * Math.cos(rad(hAng + 180)); ar2.y0 = pO2a[1] + 0.6 * Math.sin(rad(hAng + 180)); ar2.x1 = pH[0]; ar2.y1 = pH[1]; ar2.bend = 0.4; ar2.gap1 = 0.3
          ar2.k = seg(k2, 0.3, 0.5); ar2.a = a2 * (seg(k2, 0.3, 0.4) - seg(k2, 0.7, 0.8))
          wL.x = pO2[0] + 1.1; wL.y = pO2[1] + 0.2; wL.a = a2 * seg(k2, 0.7, 0.8)
          steamP?.pose({ x: pO2a[0], y: pO2a[1] + 1.8, t: T.local(t, 'attack'), k: a * seg(k2, 0.8, 1), w: 1.4, h: 1.6 })
          Ha.at(pH[0], pH[1], 0).set({ a: kTr > 0 ? a2 : a })
        } else Ha.at(pH[0], pH[1], 0).set({ a })
        sAH.a = 1 - kTr
      }
      // стрелка: пара атакующего O → E2
      const pr = around(Oa, back)
      ar.x0 = pr[0]; ar.y0 = pr[1]; ar.x1 = E2.x; ar.y1 = E2.y; ar.bend = 0.6; ar.gap1 = 0.6
      ar.k = T.seg(t, 'attack', 0.4, 1.2); ar.a = a * T.win(t, 'attack', 0.4, 0.8, 2.4, 2.8)
      brL.x = PB[0]; brL.y = PB[1] + 1.25; brL.a = a * T.win(t, 'attack', 0.2, 0.8, 2.6, 3.0)
    },
  }
}

// ================================================================ anion (расплав): цепь тетраэдров / каркас AlO₄ / ZnO₂²⁻
function bridgeAnion(S: Stage, T: Timeline, f: OxideSaltFocus, fw: Framework | null): Act {
  const poly = f.anion.polymer
  const ch: Struct | null = poly && (poly.shared ?? 2) < 4 ? chain(S, { unit: poly.unit, links: poly.links, side: 'O⁻' }) : null
  const one: Struct | null = !poly ? ion3d(S, f.anion.f) : null
  const br = one ? ionBrackets(S, one.atoms, qOf(f.anion.f), { pad: 0.3 }) : null
  return {
    frame(t) {
      if (t < T.at('anion') - 0.001 || t > T.at('lattice', 1.0)) return
      const tl = T.local(t, 'anion'), a = T.seg(t, 'anion', 0.3, 1.3) * (1 - T.seg(t, 'lattice', 0, 0.8))
      S.view.zoom = lerp(1.0, FIT.zoom, T.seg(t, 'anion', 0, 1.0))
      if (ch) ch.pose({ ...ch.turn(tl), c: FIT.c, scale: ch.fit, a, labels: 1, tags: 1 })
      if (one) { one.pose({ ...one.turn(tl), c: [0, 0.4, 0], scale: 1.6, a, labels: 1, tags: 0 }); if (br) br.a = a * T.seg(t, 'anion', 0.9, 1.5) }
      if (fw) fw.pose(tl, a, 1, 0, false)
    },
  }
}

// ================================================================ каркас AlO₄ с ионами Na⁺ в пустотах (NaAlO₂)
type Framework = { pose(tl: number, a: number, grow: number, hl: number, cations?: boolean): void }
function framework(S: Stage, el: string, catF: string): Framework {
  // объёмный фрагмент (не проекция): ионы Na⁺ сидят в пустотах каркаса
  const net = network(S, { el, units: 6, proj: false })
  // пустоты: точки модели, дальние от всех атомов; по одной на тетраэдр (Na : Al = 1 : 1)
  const ps = net.defs.map((d) => d.p)
  const lo = [0, 1, 2].map((k) => Math.min(...ps.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...ps.map((p) => p[k])))
  const cands: Array<{ p: number[]; d: number }> = []
  for (let x = lo[0]; x <= hi[0]; x += 0.3) for (let y = lo[1]; y <= hi[1]; y += 0.3) for (let z = lo[2]; z <= hi[2]; z += 0.3) {
    const d = Math.min(...ps.map((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z)))
    if (d > 1.3) cands.push({ p: [x, y, z], d })
  }
  cands.sort((a, b) => b.d - a.d)
  const voids: number[][] = []
  for (const c of cands) { if (voids.length >= 6) break; if (voids.every((v) => Math.hypot(v[0] - c.p[0], v[1] - c.p[1], v[2] - c.p[2]) > 2.0)) voids.push(c.p) }
  console.assert(voids.length >= 4, `framework ${el}: пустоты для ${catF}`, voids.length)
  const na = voids.map(() => S.atom(elOf(catF), { r: 0.5 }))
  return {
    pose(tl, a, grow, hl, cations = true) {
      const scale = net.fit * 0.95
      net.pose({ ...net.turn(tl), c: FIT.c, scale, a, labels: hl, tags: 0 })
      na.forEach((A, i) => {
        const w = net.world(voids[i])
        A.at(w[0], w[1], w[2]).set({ a: cations ? a * seg(grow, 0.3 + 0.1 * i, 0.6 + 0.1 * i) : 0, q: qOf(catF), qA: cations ? a * hl : 0, labA: hl })
        A.r = 0.48 * scale
      })
    },
  }
}

// ================================================================ lattice: выпаривание, выпадение кристаллов, растворение
type IsoMode = 'evaporate' | 'precipitate' | 'dissolve' | 'stone'
function isolateAct(S: Stage, T: Timeline, f: OxideSaltFocus, fin: OSFinal, mode: IsoMode): Act {
  const box: Box = { x: -0.4, y: 0.1, w: 7.2, h: 5.6 }
  const ionsFin: SolIon[] = mode === 'stone' ? [{ f: 'Ca²⁺', n: 1 }, { f: 'HCO₃⁻', n: 2 }] : (fin.ions ?? []).map((i) => ({ f: i.f, n: i.n }))
  const to = f.colorChange?.to ?? null
  const solTint = mode === 'dissolve' && to && to !== 'white' ? (to === 'blue' ? 'pale-blue' : to) : null
  const sol = solution(S, { sources: [{ f: '', label: null, sub: null, ions: ionsFin }], box, water: 9, seed: 13 })
  const heat = mode === 'evaporate' || mode === 'dissolve' ? heatGlow(S, { mode: 'heat', box, badge: true }) : null
  const stm = heat ? steam(S, { box }) : null
  const cry = mode === 'stone' ? null : specimen(S, { kind: 'crystals', tint: fin.tint ?? 'white', n: 5, seed: 17, size: 1.5 })
  const solid = mode === 'dissolve' ? specimen(S, { kind: 'powder', tint: f.donor.tint ?? 'white', seed: 5, size: 1.4 })
    : mode === 'stone' ? specimen(S, { kind: 'lumps', tint: 'white', n: 3, seed: 4, size: 1.8 }) : null
  const bot = boxBottom(box)
  return {
    frame(t) {
      if (t < T.at('lattice') - 0.001) return
      if (mode !== 'stone' && t > T.at('lattice', 3.8)) return
      if (mode === 'stone' && t > T.at('final', 0.8)) return
      const a = T.seg(t, 'lattice', 0.1, 0.7) * (mode === 'stone' ? 1 - T.seg(t, 'final', 0, 0.6) : 1 - T.seg(t, 'lattice', 2.6, 3.1))
      S.view.zoom = lerp(S.view.zoom, 1.0, T.seg(t, 'lattice', 0, 0.6))
      const e0 = mode === 'dissolve' ? 1.2 : 0.3
      const kHeat = heat ? T.seg(t, 'lattice', e0, e0 + 0.6) : 0
      const kEv = heat ? T.seg(t, 'lattice', e0 + 0.2, 2.6) : 0
      const kDis = mode === 'dissolve' ? T.seg(t, 'lattice', 0.1, 1.4) : mode === 'stone' ? T.seg(t, 'lattice', 0.3, 3.2) : 0
      sol.pose({
        t, a, clouds: a, particles: a * (mode === 'stone' ? 0.3 + 0.7 * kDis : 1), water: a * (1 - 0.6 * kEv), labels: mode === 'stone' ? a * T.seg(t, 'lattice', 3.0, 3.6) : 0,
        tint: null, tintTo: solTint, tintK: kDis, level: 1 - 0.45 * kEv, sink: mode === 'precipitate' ? 0.4 * T.seg(t, 'lattice', 0.6, 2.4) : kEv, evap: kEv,
      })
      heat?.pose({ t, k: kHeat * a, badge: kHeat * a })
      stm?.pose({ t: T.local(t, 'lattice'), k: kHeat * a, level: 1 - 0.45 * kEv, label: 0 })
      if (solid) solid.pose({ x: box.x - 1.6, y: bot + 0.12, k: a, melt: kDis })
      if (cry) {
        const kC = mode === 'precipitate' ? T.seg(t, 'lattice', 0.6, 2.2) : T.seg(t, 'lattice', e0 + 0.4, 2.2)
        cry.pose({ x: box.x + 1.4, y: bot + 0.12, k: kC * a })
      }
    },
  }
}

const gen: SceneGenerator = (S, sc, T) => buildOxideToSalt(S, sc, T)
export default gen
