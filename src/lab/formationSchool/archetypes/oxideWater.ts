// Архетип oxideWater (director §3.8): оксид + вода. Эталоны стиля — scenes/h2so4.ts (кислота) и ca_oh_2.ts (щёлочь):
// у них свои сцены; здесь — остальные. Три механизма (focus.mechanism):
//   addWater      (CO₂, SO₂ → H₂CO₃, H₂SO₃): кислород воды атакует центральный атом (δ+), атом H переходит к соседнему O,
//                 двойная связь становится одинарной → H–O–E; модель (треугольник / пирамида с парой); в воде —
//                 честное равновесие: молекула распадается обратно (⇄), лишь немногие отщепляют H⁺; итог — раствор;
//   openCage      (P₄O₁₀ → H₃PO₄, HPO₃): вода разрезает мостик P–O–P: O воды — к одному P, H — к мостиковому O;
//                 модель H₃PO₄ (тетраэдр, три O–H) / цепь тетраэдров PO₄; в воде отщепляется H⁺;
//   protonToOxide (Na₂O → NaOH): ион O²⁻ (8 e⁻) забирает H⁺ у воды — из одного O²⁻ и одной H₂O два OH⁻ (acts/proton);
//                 решётка Na⁺ OH⁻; в воде ионы, фенолфталеин малиновый.
// Шаги: reactants (частицы) → charges (электроны: δ±, неподелённые пары) → attach → structure (вещество) → inWater → final.
// Всё — из сценария: focus (oxide, water, mechanism, product, ionsInWater, reversible, indicator), final, unique.beat.
import { arc, D, elStyle, lerp, P, pose, rad, rich, seg } from '../engine'
import type { Atom, Electron, L10n, Scenario, SceneGenerator, SceneRuntime, Stage, Stick, Timeline, Vec2 } from '../engine'
import { schemeAtom } from '../acts/atoms'
import { lonePetals } from '../acts/covalent'
import type { LonePetals } from '../acts/covalent'
import { protonTransfer } from '../acts/proton'
import type { ProtonTransfer } from '../acts/proton'
import { stateMark } from '../acts/marks'
import type { StateMark } from '../acts/marks'
import { SOL_BOX, bubbles, solution } from '../acts/solution'
import type { Bubbles, Solution } from '../acts/solution'
import { puffs, sample } from '../acts/props'
import type { Puffs, Sample } from '../acts/props'
import { litmusCup } from '../acts/props2'
import type { LitmusCup } from '../acts/props2'
import { finalSolution } from '../acts/finalSolution'
import type { FinalSolution } from '../acts/finalSolution'
import { WATER_DS, waterScheme } from '../acts/water'
import type { WaterScheme } from '../acts/water'
import { FIT, bestView, fromFinal, ionicLattice, molModel, molecule3d } from '../structures'
import type { FinalBuilt, FinalSpec, IonicLattice, Molecule } from '../structures'

// ================================================================ данные сценария
export type OxideWaterFocus = {
  oxide: { f: string; kind: 'basic' | 'acidic'; n: number; center: string; structure: 'ions' | 'molecule' | 'cage'; cage?: string }
  water: number
  mechanism: 'protonToOxide' | 'addWater' | 'openCage'
  product: { f: string; n?: number; center?: string; groupsOH?: number; doubleO?: number; shape?: string; lonePairs?: number; polymer?: boolean; cation?: string; hydroxides?: number }
  ionsInWater: string[]
  reversible: boolean
  heat?: boolean
  indicator?: { name: string; to: string }
}
type OWFinal = FinalSpec & { species?: string[]; weak?: boolean; reversible?: boolean; tint?: string; habit?: string }

/** механизмы уникального момента (по unique.beat) */
export type OxideWaterBeat = {
  /** final: газ выходит из раствора пузырьками (газировка) */
  fizz?: boolean
  /** reactants: капли дождя падают на молекулы газа */
  rain?: boolean
}
const BEATS: Readonly<Record<string, OxideWaterBeat>> = {
  sodaWater: { fizz: true },
  acidRain: { rain: true },
  twoOHfromOne: {},
  cageOpens: {},
  glassyChain: {},
}

const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
const PHENOL = L3('фенолфталеин', 'fenolftalein', 'phenolphthalein')
const BOIL = L3('при кипячении', 'qaynatilganda', 'on boiling')
const LITMUS = L3('лакмус', 'lakmus', 'litmus')
const dir = (c: readonly number[], r: number, deg: number): Vec2 => [c[0] + r * Math.cos(rad(deg)), c[1] + r * Math.sin(rad(deg))]
const sub = (f: string): string => rich(f)

export type OxideWaterCtx = { S: Stage; sc: Scenario; T: Timeline; f: OxideWaterFocus; fin: OWFinal; beat: OxideWaterBeat; finB: FinalBuilt | null }
export type OxideWaterHooks = { beat?: OxideWaterBeat; setup?(c: OxideWaterCtx): void; frame?(t: number, c: OxideWaterCtx): void }

// ================================================================ генератор
export function buildOxideWater(S: Stage, sc: Scenario, T: Timeline, hooks: OxideWaterHooks = {}): SceneRuntime {
  const f = sc.focus as unknown as OxideWaterFocus
  const fin = sc.final as unknown as OWFinal
  const beat: OxideWaterBeat = { ...(BEATS[sc.unique.beat] ?? {}), ...hooks.beat }
  console.assert(['reactants', 'charges', 'attach', 'structure', 'inWater', 'final'].every((id) => T.has(id)), `${sc.id}: шаги архетипа oxideWater`)
  const mech = f.mechanism
  // --- наука: кислотный оксид → кислота (H⁺ в воде), основный → щёлочь (OH⁻); обратимость — по сценарию
  console.assert((f.oxide.kind === 'acidic') === f.ionsInWater.includes('H⁺') && (f.oxide.kind === 'basic') === f.ionsInWater.includes('OH⁻'), `${sc.id}: кислотный оксид даёт H⁺, основный — OH⁻`)
  console.assert(!f.reversible || (fin.kind === 'solution' && !!fin.reversible && !!fin.weak), `${sc.id}: обратимая реакция — итог «раствор, ⇄»`)
  console.assert(mech !== 'protonToOxide' || f.product.hydroxides === 1, `${sc.id}: O²⁻ + H₂O → 2OH⁻`)

  const finB: FinalBuilt | null = fin.kind === 'solution' ? null : fromFinal(S, sc.id, fin)
  const fsol: FinalSolution | null = fin.kind === 'solution' ? finalSolution(S, { species: fin.species ?? [], weak: !!fin.weak, reversible: !!fin.reversible, seed: 5, scale: 0.72, signDy: 1.75 }) : null
  const fizz: Bubbles | null = beat.fizz && fsol ? bubbles(S, { box: SOL_BOX, f: f.oxide.f, n: 8, seed: 3, label: null }) : null
  const labs = sc.reactants.map((r) => S.label(r.label ?? rich(r.f), { cls: 'muted', size: 17 }))
  const plus = S.label('+', { cls: 'big', size: 54 })
  // у клетки подпись пар — от левого края, справа от пары внизу (узбекская подпись длинная)
  const lLp = S.label(P.lonePairs(), { cls: 'tag', size: 15, ax: f.mechanism === 'openCage' ? 0 : 0.5 })
  const d1 = S.label('', { cls: 'box', size: 20, fixed: true, ax: 0 })
  const d2 = S.label('', { cls: 'box', size: 20, fixed: true, ax: 0 })
  const smp: Sample | null = finB && fin.kind !== 'chain' ? sample(S, { shape: 'cubes', tint: fin.tint ?? 'white', size: 1.3 }) : finB ? sample(S, { shape: 'heap', tint: 'white', size: 1.3 }) : null
  const rain: Puffs | null = beat.rain ? puffs(S, { kind: 'drops', color: 0x6fb2f2, n: 7, seed: 6, size: 0.18 }) : null
  const legend = S.label('', { fixed: true, ax: 0, size: 19 })
  const ctx: OxideWaterCtx = { S, sc, T, f, fin, beat, finB }

  // неподелённые пары кислорода воды (как в эталоне h2so4): две пары у O, смотрят на атакуемый атом
  const lp = [0, 1, 2, 3].map(() => S.electron()), lpc = [S.cap(), S.cap()]
  const drawPairs = (c: Vec2, toward: number, a: number, hot: number): void => {
    ;[toward + 38, toward - 38].forEach((deg, k) => {
      const q = dir(c, 0.86, deg), n = [-Math.sin(rad(deg)), Math.cos(rad(deg))]
      lp[k * 2].x = q[0] + n[0] * 0.14; lp[k * 2].y = q[1] + n[1] * 0.14; lp[k * 2 + 1].x = q[0] - n[0] * 0.14; lp[k * 2 + 1].y = q[1] - n[1] * 0.14
      lp[k * 2].a = lp[k * 2 + 1].a = a; lp[k * 2].hot = lp[k * 2 + 1].hot = hot
      lpc[k].x = q[0]; lpc[k].y = q[1]; lpc[k].rot = rad(deg); lpc[k].w = 0.3; lpc[k].h = 0.62; lpc[k].a = a
    })
  }
  const finalPose = (t: number): void => {
    const tf = T.local(t, 'final'), kF = T.seg(t, 'final', 0.3, 1.2)
    if (finB) {
      S.view.zoom = lerp(S.view.zoom, finB.gas ? FIT.gasZoom : FIT.zoom, T.seg(t, 'final', 0, 1.0))
      // цепь HPO₃ уже в кадре с шага structure — без повторного проявления
      finB.pose({ tl: tf, a: fin.kind === 'chain' && mech === 'openCage' ? 1 : kF })
      if (smp) smp.pose({ x: 6.6, y: -2.0, k: T.seg(t, 'final', 0.8, 1.6), t: tf })
      if (finB.legend) { legend.html = finB.legend(S.theme); legend.x = 62; legend.y = 508; legend.a = T.seg(t, 'final', 0.4, 1.0) }
    }
    if (fsol) {
      S.view.zoom = lerp(S.view.zoom, 1.0, T.seg(t, 'final', 0, 1.0))
      fsol.pose({ t, a: kF, labels: T.seg(t, 'final', 0.6, 1.2) })
      fizz?.pose({ t: tf, a: kF, rate: T.seg(t, 'final', 1.4, 2.4), label: 0, carrier: 0 })
    }
  }

  // ============================================================ щёлочь: O²⁻ + H₂O → 2OH⁻
  if (mech === 'protonToOxide') {
    const ions = [{ f: f.product.cation ?? 'Na⁺', n: 2 }, { f: 'O²⁻', n: 1 }]
    const lat0: IonicLattice = ionicLattice(S, { kind: 'schema', ions, cn: [null, null] })
    const heap0 = sample(S, { shape: 'heap', tint: 'white', size: 1.6 })
    const drops = puffs(S, { kind: 'drops', color: 0x6fb2f2, n: 6, seed: 4, size: 0.2 })
    const OX: Vec2 = [-2.7, 0.25], WX: Vec2 = [2.75, 0.25]
    // O²⁻: восемь внешних электронов — четыре пары; пара справа примет H⁺
    const ox = schemeAtom(S, 'O', { mode: 'valence', charge: -2, spec: [{ a: 0, n: 2 }, { a: 90, n: 2 }, { a: 180, n: 2 }, { a: -90, n: 2 }] })
    const wat: WaterScheme = waterScheme(S, T, { rot: 232.25, shiftAt: { step: 'charges', at: 1.6 } })
    const pr = ox.pairs[0], sl = wat.pairs[0].slots[0]
    const pt: ProtonTransfer = protonTransfer(S, T, {
      h: wat.h[0].atom, start: { step: 'attach', at: 1.6 }, fly: 1.5,
      from: { atom: wat.o.atom, angle: wat.dirs[0], dist: WATER_DS, R: 1.55, pair: [sl.ea, sl.eb], cap: sl.cap, q: ['', '−'] },
      to: { atom: ox.atom, angle: 0, dist: 1.55, R: 1.0, pair: [ox.es[pr[0]], ox.es[pr[1]]], q: ['2−', '−'] },
    })
    const ohL = [0, 1].map(() => S.label('OH<sup>−</sup>', { cls: 'tag', size: 20 }))
    const two = S.label(`O<sup>2−</sup> + H<sub>2</sub>O → 2OH<sup>−</sup>`, { cls: 'box', size: 20, fixed: true, ax: 0 })
    const sol: Solution = solution(S, { sources: [{ f: f.product.f, label: null, sub: null, ions: [{ f: f.product.cation ?? 'Na⁺', n: 4 }, { f: 'OH⁻', n: 4 }] }], box: SOL_BOX, water: 12, seed: 5 })
    const phen = S.label(PHENOL, { cls: 'tag', size: 18 })
    const st = finB?.st
    hooks.setup?.(ctx)
    return {
      duration: T.total,
      steps: T.steps,
      frame(t) {
        const tl = T.local(t, 'reactants'), appear = T.seg(t, 'reactants', 0.1, 1.2), rOut = 1 - T.seg(t, 'charges', 0, 0.8)
        const kv = T.seg(t, 'charges', 0.2, 1.4), eOut = 1 - T.seg(t, 'structure', 0, 0.8)
        const kL = T.seg(t, 'structure', 0.3, 1.3) * (1 - T.seg(t, 'inWater', 0, 0.7))
        const kSol = T.seg(t, 'inWater', 0.3, 1.1) * (1 - T.seg(t, 'final', 0, 0.6))
        S.view.zoom = lerp(lerp(lerp(1.0, 1.12, kv), FIT.zoom, T.seg(t, 'structure', 0, 1.0)), 1.0, T.seg(t, 'inWater', 0, 0.8))
        lat0.pose({ ...lat0.turn(tl), c: [-2.6, 0.35, 0], scale: lat0.fit * 0.62, a: appear * rOut })
        heap0.pose({ x: 3.4, y: -1.0, k: T.seg(t, 'reactants', 0.6, 1.6) * rOut, t: tl })
        drops.pose({ x: 3.4, y: -0.2, t: tl, k: T.win(t, 'reactants', 2.2, 2.8, 5.2, 5.7), w: 1.4, h: 2.0 })
        labs[0].x = -2.6; labs[0].y = -2.9; labs[0].a = T.win(t, 'reactants', 0.9, 1.5, 5.3, 5.7)
        if (labs[1]) { labs[1].x = 3.4; labs[1].y = 2.4; labs[1].a = T.win(t, 'reactants', 2.2, 2.8, 5.3, 5.7) }
        // электроны: O²⁻ и вода-диполь, перенос H⁺
        const ea = Math.min(seg(kv, 0, 0.6), eOut)
        ox.at(OX[0], OX[1]).view(kv, ea)
        ox.atom.q = '2−'; ox.atom.qA = ea
        wat.frame(t, { x: WX[0], y: WX[1], kv, a: ea })
        wat.h[0].atom.dqDir = 90; wat.h[1].atom.dqDir = -20
        for (const at of [wat.o.atom, wat.h[0].atom, wat.h[1].atom]) at.dqA *= 1 - T.seg(t, 'attach', 0.6, 1.2)
        ox.hot(T.pulse(t, 'charges', 2.4, 4.2), ox.pairs.flat())
        if (t >= T.at('attach')) pt.frame(t, ea)
        lLp.x = OX[0]; lLp.y = OX[1] - 1.6; lLp.a = T.win(t, 'charges', 2.6, 3.1, 5.4, 5.9) * ea
        ohL.forEach((L, i) => { L.x = i ? WX[0] : OX[0] + 0.4; L.y = i ? WX[1] + 2.25 : -1.75; L.a = ea * seg(t, pt.t1 + 0.2, pt.t1 + 0.8) })
        two.x = 500; two.y = 540; two.a = T.win(t, 'attach', 4.6, 5.2, T.dur('attach') + 0.2, T.dur('attach') + 0.6)
        // вещество: решётка Na⁺ / OH⁻; O–H внутри иона подсвечен
        if (st && t >= T.at('structure') - 0.001 && t < T.at('final')) {
          st.pose({ ...st.turn(T.local(t, 'structure')), a: kL, labels: 1, tags: 0, hl: T.win(t, 'structure', 3.6, 4.2, 5.4, 5.9), hlSpecies: 'OH⁻' })
          if (finB?.legend) { legend.html = finB.legend(S.theme); legend.x = 62; legend.y = 508; legend.a = kL }
        }
        // в воде: ионы Na⁺ и OH⁻, фенолфталеин малиновый
        if (t >= T.at('inWater') - 0.001) {
          sol.pose({ t, a: kSol, particles: kSol, water: kSol, labels: kSol, drift: 0.6, tint: null, tintTo: f.indicator ? 'pale-pink' : null, tintK: T.seg(t, 'inWater', 2.6, 4.0) })
          phen.x = SOL_BOX.x + SOL_BOX.w / 2 - 1.4; phen.y = SOL_BOX.y - SOL_BOX.h / 2 - 0.45; phen.a = f.indicator ? T.seg(t, 'inWater', 2.6, 3.2) * kSol : 0
        }
        if (t >= T.at('final') - 0.001) finalPose(t)
        hooks.frame?.(t, ctx)
      },
    }
  }

  // ============================================================ кислоты: шарики «как на доске» → модель
  const cage = mech === 'openCage'
  const ce = f.oxide.center
  const atoms: Atom[] = []
  const add = (el: string): Atom => { const A = S.atom(el); atoms.push(A); return A }
  const sticks: Stick[] = []
  const stick = (a: Atom, b: Atom, o: number): Stick => { const s = S.stick(a, b, o); sticks.push(s); return s }
  const dH = D(0.97)
  // ---------- addWater: E, Oa (получит H), Ob (останется двойной), вода Ow, Ha (перейдёт к Oa), Hb
  // ---------- openCage: P1–Obr–P2 (мостик), концевые O, «обрывки» клетки, вода
  const E = add(cage ? 'P' : ce)
  const Oa = add('O'), Ob = add('O'), Ow = add('O'), Ha = add('H'), Hb = add('H')
  const P2 = cage ? add('P') : null
  const Ot2 = cage ? add('O') : null
  const stubs = cage ? [add('O'), add('O'), add('O'), add('O')] : []
  // кратности: addWater — E=Oa (→ одинарная), E=Ob; openCage — P1–Obr(=Oa), P2–Obr (рвётся), P1=Ob, P2=Ot2
  const sA = stick(E, Oa, cage ? 1 : 2), sB = stick(E, Ob, 2), sW = stick(cage && P2 ? P2 : E, Ow, 1)
  const wa = stick(Ow, Ha, 1), wb = stick(Ow, Hb, 1), oa = stick(Oa, Ha, 1)
  const sBr = cage && P2 ? stick(P2, Oa, 1) : null
  const sT2 = cage && P2 && Ot2 ? stick(P2, Ot2, 2) : null
  const sSt = stubs.map((o, i) => stick(i < 2 ? E : (P2 as Atom), o, 1))
  // модель продукта по карточке: addWater — [E, O(=), O(H₄), O(H₅), H, H] → E, Ob, Oa, Ow, Ha, Hb
  const isS = ce === 'S'
  const mm = !cage ? molModel(sc.id) : null
  const mol: Molecule | null = cage && fin.kind === 'molecularCrystal' ? molecule3d(S, sc.id) : null
  // вид, где атомы не закрывают друг друга (клетка P₄O₁₀ — все четыре P; H₃PO₄ — O двойной связи не за P; О5):
  // поиск по сетке, худший из краёв покачивания ±0,22
  const clearView = (m: Molecule | null, heavy: string): { yaw: number; pitch: number } => !m ? { yaw: 0, pitch: 0 }
    : bestView(m.model.atoms.map((a) => ({ p: a.p, r: elStyle(a.el).r * (a.el === 'H' ? 0.75 : 1) })), { pitch: [-0.7, 0.7], sway: 0.22, w: m.model.atoms.map((a) => (a.el === heavy ? 2 : 1)) })
  const molV = clearView(mol, 'O')
  console.assert(!mm || (mm.atoms.map((a) => a.el).join('') === `${ce}OOOHH`), `${sc.id}: карточка ${mm?.atoms.map((a) => a.el).join('')}`)
  const MAP: Array<[Atom, number]> = mm ? [[E, 0], [Ob, 1], [Oa, 2], [Ow, 3], [Ha, 4], [Hb, 5]] : []
  // у H₂SO₃ у серы остаётся неподелённая пара (пирамида): лепесток против трёх связей
  const lpE: Electron[] = [S.electron(), S.electron()]
  const pet: LonePetals | null = mm && (f.product.lonePairs ?? 0) > 0 ? (() => {
    const c = [0, 1, 2].map((q) => (mm.atoms[1].p[q] + mm.atoms[2].p[q] + mm.atoms[3].p[q]) / 3 - mm.atoms[0].p[q])
    return lonePetals(S, { atom: E, dirs: [[-c[0], -c[1], -c[2]]], es: [lpE] })
  })() : null
  const eqM: StateMark | null = f.reversible ? stateMark(S, 'eq') : null
  const net1 = f.ionsInWater.length >= 2 ? `${sub(f.product.f)} ${f.reversible || f.product.f === 'H₃PO₄' ? '⇄' : '→'} H<sup>+</sup> + ${sub(f.ionsInWater[1])}` : ''
  const boil = cage && fin.kind === 'chain' ? `${sub('HPO₃')} + ${sub('H₂O')} → ${sub('H₃PO₄')}` : ''
  const boilL = boil ? S.label(BOIL, { cls: 'tag', size: 16, fixed: true, ax: 0 }) : null
  // реагенты: клетка P₄O₁₀ шариками (частицы)
  const cageMol: Molecule | null = cage ? molecule3d(S, 'tb_p4o10') : null
  const cageV = clearView(cageMol, 'P')
  const drops: Puffs | null = cage ? puffs(S, { kind: 'drops', color: 0x6fb2f2, n: 5, seed: 4, size: 0.2 }) : null
  // «Почему это кислота» (H₃PO₄): молекула в воде — голубой фон, один H⁺ уходит, лакмус краснеет (focus.indicator)
  const inWaterOH = cage && !!mol && !f.reversible
  // лакмус — в стаканчике раствора кислоты (ревью О3): опущенная часть полоски краснеет, в растворе — ионы H⁺
  const lit: LitmusCup | null = inWaterOH && f.indicator?.name === 'litmus' ? litmusCup(S, { from: 'violet', to: f.indicator.to || 'red', label: LITMUS, ions: 2 }) : null
  const waterGlow = inWaterOH ? S.glow(0x6fb2f2) : null
  const anionTag = inWaterOH && f.ionsInWater[1] ? S.label(sub(f.ionsInWater[1]), { cls: 'tag', size: 19 }) : null
  hooks.setup?.(ctx)

  // плоские места (единицы сцены)
  const C0: Vec2 = cage ? [-1.9, -0.2] : [-1.5, 0.2]
  const dEd = D(isS ? 1.43 : cage ? 1.45 : 1.16), dEs = D(isS ? 1.57 : cage ? 1.57 : 1.34)
  const P2X: Vec2 = [C0[0] + 3.3, C0[1]]
  const C0m = [-0.4, 0.3, 0]

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const tl = T.local(t, 'reactants')
      const inOx = T.seg(t, 'reactants', 0.1, 0.9), inW = T.seg(t, 'reactants', 0.7, 1.5)
      // присоединение (в воде у обратимых — идёт назад и снова вперёд: ⇄)
      const rev = f.reversible ? T.win(t, 'inWater', 1.0, 2.4, 3.2, 4.4) : 0
      const kW = T.seg(t, 'attach', 0.8, 2.6) * (1 - rev), kH = T.seg(t, 'attach', 3.6, 5.3) * (1 - rev)
      const kM = mm ? T.seg(t, 'structure', 0, 1.6) * (1 - T.seg(t, 'inWater', 0, 0.9)) : 0
      const kX = cage ? T.seg(t, 'structure', 0, 1.0) : 0                  // обрывок клетки → модель / цепь
      // ион H⁺ уходит (у H₃PO₄ — в начале шага, чтобы ион и лакмус держались на экране ≥ 2 с)
      const kD = (inWaterOH ? T.seg(t, 'inWater', 1.3, 2.5) : T.seg(t, 'inWater', 4.4, 5.4)) * (1 - T.seg(t, 'final', 0, 0.6))
      const flatOut = cage ? 1 - kX : 1 - T.seg(t, 'final', 0, 0.8)
      const yaw = 0.45 * Math.sin(Math.max(0, T.local(t, 'structure') - 0.8) * 0.5) + 0.15, pitch = 0.2
      S.view.zoom = cage ? lerp(lerp(1.0, 1.05, T.seg(t, 'charges', 0, 1.0)), FIT.zoom, kX) : lerp(1.15, 1.35, kM)
      const mp = (i: number): number[] => (mm ? pose(mm.atoms[i].p, C0m, yaw, pitch) : [0, 0, 0])
      const put = (A: Atom, p2: readonly number[], extra?: readonly number[]): void => {
        const m = MAP.find((x) => x[0] === A), q = m ? mp(m[1]) : [p2[0], p2[1], 0], e = extra ?? [0, 0, 0]
        A.at(lerp(p2[0], q[0], kM) + e[0], lerp(p2[1], q[1], kM) + e[1], q[2] * kM + e[2])
      }
      if (!cage) {
        // E с двумя O; вода справа подходит, O воды — к E (0°), Ha по дуге — к Oa
        const aA = lerp(isS ? 120 : 90, 120, kW), aB = lerp(isS ? 240 : 270, 240, kW)
        const pE = C0, pOa = dir(pE, lerp(dEd, dEs, kH), aA), pOb = dir(pE, dEd, aB)
        const pOw: Vec2 = [lerp(C0[0] + 5.3, C0[0] + dEs, kW), C0[1]]
        const haW = dir(pOw, dH, 95), haO = dir(pOa, dH, 60), pHa = arc(haW, haO, kH, 0.5)
        const pHb = dir(pOw, dH, lerp(-9.5, 0, kH))
        put(E, pE); put(Oa, pOa); put(Ob, pOb); put(Ow, pOw)
        put(Ha, pHa); put(Hb, pHb, [1.6 * kD, -1.0 * kD, 0])
        drawPairs(pOw, 197, T.win(t, 'charges', 1.6, 2.3, T.dur('charges') + 2.0, T.dur('charges') + 2.8), T.pulse(t, 'charges', 3.0, 5.0))
        lLp.x = pOw[0] + 0.7; lLp.y = pOw[1] - 1.55
      } else if (P2 && Ot2) {
        // мостик P1–O–P2: вода подходит к P2 справа, её H — к мостиковому O, связь P2–O рвётся
        const pP1 = C0, pP2 = P2X
        const pBr = lerp2([(pP1[0] + pP2[0]) / 2, C0[1] + 0.8], dir(pP1, dEs, 40), kH)
        const pOw = lerp2(dir(pP2, 3.6, 25), dir(pP2, dEs, 60), kW)
        const haW = dir(pOw, dH, 150), haO = dir(pBr, dH, 85), pHa = arc(haW, haO, kH, 0.5)
        put(E, pP1); put(P2, pP2); put(Oa, pBr); put(Ob, dir(pP1, dEd, 115)); put(Ot2, dir(pP2, dEd, -10)); put(Ow, pOw)
        put(Ha, pHa); put(Hb, dir(pOw, dH, 45.5))
        put(stubs[0], dir(pP1, dEs, 205)); put(stubs[1], dir(pP1, dEs, 265)); put(stubs[2], dir(pP2, dEs, 220)); put(stubs[3], dir(pP2, dEs, 280))
        drawPairs(pOw, 240, T.win(t, 'charges', 1.6, 2.3, T.dur('charges') + 2.0, T.dur('charges') + 2.8), T.pulse(t, 'charges', 3.0, 5.0))
        lLp.x = pOw[0] + 0.55; lLp.y = pOw[1] - 0.75
      }
      lLp.a = T.win(t, 'charges', 2.6, 3.2, 5.4, 5.9)
      // прозрачность: оксид и вода появляются; обрывки клетки — бледнее
      // у клетки шаг reactants — молекула P₄O₁₀ целиком; обрывок с мостиком проявляется на шаге charges
      const aOx = cage ? T.seg(t, 'charges', 0.3, 1.2) : inOx, aW = cage ? aOx : inW
      for (const A of [E, Oa, Ob, P2, Ot2]) if (A) A.a = aOx * flatOut
      for (const A of [Ow, Ha, Hb]) A.a = aW * flatOut
      stubs.forEach((A) => { A.a = 0.45 * aOx * flatOut })
      // связи
      sA.a = sB.a = 1; sA.sp = cage ? 1 : 1 - T.seg(t, 'attach', 4.2, 5.3) * (1 - rev); sA.la[1] = cage ? 1 : 1 - T.seg(t, 'attach', 4.6, 5.3) * (1 - rev)
      sW.a = T.seg(t, 'attach', 2.2, 3.0) * (1 - rev)
      wa.a = 1 - kH
      oa.a = seg(kH, 0.75, 1)
      wb.a = 1 - Math.min(1, kD * 1.6)
      if (sBr) sBr.a = 1 - seg(kH, 0.35, 0.8)
      if (sT2) sT2.a = 1
      sSt.forEach((s) => { s.a = 1 })
      // заряды: δ+ на центральном атоме, δ− на кислороде; ион H⁺ уходит в воде
      const dq = T.win(t, 'charges', 0.6, 1.3, T.dur('charges') + 1.6, T.dur('charges') + 2.2)
      for (const A of cage && P2 ? [E, P2] : [E]) { A.dq = 'δ+'; A.dqA = dq; A.dqDir = A === E ? (cage ? 160 : 180) : 315 }
      for (const O of [Oa, Ob]) { O.dq = 'δ−'; O.dqA = dq; O.dqDir = (Math.atan2(O.y - E.y, O.x - E.x) * 180) / Math.PI }
      Ow.dq = 'δ−'; Ow.dqA = dq; Ow.dqDir = cage ? 0 : 290
      if (!cage) { Hb.q = '+'; Hb.qA = kD; Ow.q = '−'; Ow.qA = kD }
      // модель: у серы неподелённая пара
      if (pet) {
        pet.frame(kM, { yaw, pitch, a: E.a })
        for (const e of lpE) e.a *= kM
      }
      // ⇄ и ионные строки
      eqM?.frame(C0[0] + 1.6, C0[1] - 2.6, T.win(t, 'inWater', 1.2, 1.7, T.dur('inWater') + 0.0, T.dur('inWater') + 0.4), flatOut)
      // у цепи HPO₃ строки — внизу справа (сверху справа цепь)
      d1.html = net1; d1.x = 820; d1.y = fin.kind === 'chain' ? 476 : 250
      d1.a = net1 ? T.win(t, 'inWater', inWaterOH ? 2.4 : 4.6, inWaterOH ? 3.0 : 5.2, T.dur('inWater') + 0.2, T.dur('inWater') + 0.6) : 0
      d2.html = boil; d2.x = 820; d2.y = 552; d2.a = boil ? T.win(t, 'inWater', 3.0, 3.6, T.dur('inWater') + 0.2, T.dur('inWater') + 0.6) : 0
      if (boilL) { boilL.x = 822; boilL.y = 524; boilL.a = d2.a }
      // реагенты-частицы: клетка P₄O₁₀ и капли воды / подписи под молекулами
      if (cageMol) {
        const kC = T.seg(t, 'reactants', 0.1, 1.0) * (1 - T.seg(t, 'charges', 0, 0.8))
        cageMol.pose({ yaw: cageV.yaw + 0.22 * Math.sin(tl * 0.4), pitch: cageV.pitch, c: [-2.4, 0.3, 0], scale: cageMol.fit * 0.75, a: kC, labels: 0 })
        drops?.pose({ x: 3.0, y: -0.3, t: tl, k: T.win(t, 'reactants', 2.2, 2.8, 5.2, 5.7), w: 1.4, h: 2.4 })
        labs[0].x = -2.4; labs[0].y = -2.9; labs[0].a = T.win(t, 'reactants', 0.9, 1.5, 5.3, 5.7)
        if (labs[1]) { labs[1].x = 3.0; labs[1].y = 2.5; labs[1].a = T.win(t, 'reactants', 2.2, 2.8, 5.3, 5.7) }
      } else {
        plus.x = C0[0] + 2.7; plus.y = C0[1]; plus.a = T.win(t, 'reactants', 1.2, 1.7, 5.4, 5.8)
        labs[0].x = C0[0]; labs[0].y = C0[1] - 2.2; labs[0].a = T.win(t, 'reactants', 1.0, 1.6, 5.4, 5.8)
        if (labs[1]) { labs[1].x = C0[0] + 5.5; labs[1].y = C0[1] - 1.6; labs[1].a = T.win(t, 'reactants', 1.6, 2.2, 5.4, 5.8) }
        rain?.pose({ x: C0[0] + 4.2, y: C0[1] + 1.0, t: tl, k: T.win(t, 'reactants', 2.4, 3.0, 5.3, 5.8), w: 1.1, h: 2.0 })
      }
      // вещество (клетка → H₃PO₄ / цепь): модель молекулы, в воде уходит H⁺
      if (mol && t >= T.at('structure') - 0.001 && t < T.at('final') + 0.8) {
        const tS = T.local(t, 'structure')
        mol.pose({ yaw: molV.yaw + 0.22 * Math.sin(tS * 0.45), pitch: molV.pitch, a: T.seg(t, 'structure', 0.4, 1.4) * (1 - T.seg(t, 'final', 0, 0.8)), labels: 1 })
        const hi = mol.model.atoms.findIndex((a) => a.el === 'H')
        if (hi >= 0 && kD > 0) {
          const H = mol.atoms[hi]
          H.x += 1.8 * kD; H.y += 0.4 * kD; H.q = '+'; H.qA = kD
          for (const b of mol.bonds) if (b.a === hi || b.b === hi) {
            b.s.a *= 1 - Math.min(1, kD * 1.6)
            // кислород, отдавший H⁺, несёт заряд остатка H₂PO₄⁻
            if (inWaterOH) { const O = mol.atoms[b.a === hi ? b.b : b.a]; O.q = '−'; O.qA = seg(kD, 0.5, 1) }
          }
        }
      }
      if (inWaterOH && mol) {
        const kIn = T.seg(t, 'inWater', 0.1, 0.9) * (1 - T.seg(t, 'final', 0, 0.6))
        let cx = 0, cy = 0, yLow = 9
        const n = mol.atoms.length
        for (const A of mol.atoms) { cx += A.x / n; cy += A.y / n; yLow = Math.min(yLow, A.y) }
        if (waterGlow) { waterGlow.x = cx; waterGlow.y = cy; waterGlow.z = -1.5; waterGlow.s = 7.2; waterGlow.a = 0.32 * kIn }
        lit?.pose({ x: -5.0, y: -0.5, size: 1.25, k: kIn, turn: T.seg(t, 'inWater', 2.4, 3.6), ions: T.seg(t, 'inWater', 1.9, 2.6), t: T.local(t, 'inWater') })
        if (anionTag) { anionTag.x = cx - 0.3; anionTag.y = yLow - 0.7; anionTag.a = seg(kD, 0.6, 1) }
      }
      if (cage && fin.kind === 'chain' && finB && t >= T.at('structure') - 0.001 && t < T.at('final')) {
        finB.pose({ tl: T.local(t, 'structure'), a: T.seg(t, 'structure', 0.4, 1.4) })
      }
      if (t >= T.at('final') - 0.001) finalPose(t)
      hooks.frame?.(t, ctx)
    },
  }
}

const lerp2 = (a: readonly number[], b: readonly number[], k: number): Vec2 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]

const gen: SceneGenerator = (S, sc, T) => buildOxideWater(S, sc, T)
export default gen
