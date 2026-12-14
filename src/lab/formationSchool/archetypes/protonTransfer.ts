// Архетип protonTransfer (director §3.11, §6, записка G08): соли аммония и фосфин — ион H⁺ садится на неподелённую
// пару. Три уровня по очереди:
//   reactants — частицы: два газа летят навстречу (NH₄Cl) / «стакан» кислоты, через который идёт аммиак (пузырьки) /
//               кристалл Ca₃P₂ и капли воды (PH₃); строка pre — откуда берутся H⁺ (CO₂ + H₂O ⇄ H₂CO₃, CrO₃ + вода);
//   lonePair  — электроны: N (P³⁻) в валентном режиме, три общие пары и неподелённая (подсвечена); у донора H с δ+;
//   proton    — ион H⁺ (ядро без электрона) переходит к паре: пара донора остаётся у него, пара азота становится общей
//               (acts/proton), скобки [NH₄]⁺ — заряд на всём ионе; у PH₃ — три H⁺ по одному от трёх молекул воды;
//   cation    — вещество: тетраэдр NH₄⁺ 109,5°, четыре связи одинаковые (вспыхивают вместе), анион рядом;
//               у PH₃ — пирамида 93,5° с неподелённой парой;
//   lattice   — белый дым (кристаллики типа CsCl, один крупно, 8 соседей) / выпаривание или охлаждение → кристаллы →
//               фрагмент решётки «2 : 1» / Ca²⁺ и OH⁻ остаются мутью, пузырьки PH₃ уходят вверх;
//   final     — решётка + кусочек вещества своего цвета (у (NH₄)₂CO₃ — запах) / газ PH₃.
// Всё — из сценария: focus (acceptor, donor, transfers, cation, anion, pre, sign, ionicNet), final, шаги, unique.beat.
// Особое — через buildProton(S, sc, T, hooks) в scenes/<id>.ts.
import { chargeOf, D, elStyle, lerp, P, pose, rich, seg } from '../engine'
import type { Atom, FreeLabel, Glow, L10n, Scenario, SceneGenerator, SceneRuntime, Stage, Stick, Timeline, Vec2 } from '../engine'
import { labelShells, schemeAtom } from '../acts/atoms'
import type { SchemeAtom } from '../acts/atoms'
import { lonePetals, sharedPairs, toModel } from '../acts/covalent'
import type { LonePetals, SharedPairs, ToModel } from '../acts/covalent'
import { protonTransfer } from '../acts/proton'
import type { ProtonTransfer } from '../acts/proton'
import { ionBrackets } from '../acts/marks'
import { SOL_BOX, SolParticle, boxBottom, bubbles, clearSolid, crystals, precipitate, smoke, solution, steam } from '../acts/solution'
import type { Box, Bubbles, Crystals, Precipitate, Smoke, Solution } from '../acts/solution'
import { ionicEquation } from '../acts/ionicEquation'
import type { IonicEquation } from '../acts/ionicEquation'
import { heatGlow } from '../acts/energy'
import type { HeatGlow } from '../acts/energy'
import { flame, puffs, sample } from '../acts/props'
import type { Flame, Puffs, Sample } from '../acts/props'
import { FIT, fromFinal, ionicLattice, molModel } from '../structures'
import type { FinalBuilt, FinalSpec, IonSpec, IonicLattice, MolModel } from '../structures'

// ================================================================ данные сценария
export type ProtonFocus = {
  acceptor: { f: string; atom: string; lonePairs: number; n: number; kind: 'molecule' | 'ion'; from?: string; becomes?: { f: string; shape: string; angle: number; lonePairs: number } }
  donor: { f: string; protons: number; n: number; anion: string; medium: 'gas' | 'solution' | 'water' }
  transfers: number
  cation: { f: string; shape: string; angle: number; n: number; os?: Record<string, number> } | null
  anion: { f: string; n: number; remainsH?: number; os?: Record<string, number>; tint?: string; with?: string }
  pre: { eq: string; see?: string; tint?: string } | null
  sign: 'whiteSmoke' | 'crystals' | 'gasSmell'
  ionicFull?: string
  ionicNet?: string
}
type ProtonFinal = FinalSpec & { habit?: string; tint?: string }

/** механизмы уникального момента (по unique.beat) */
export type ProtonBeat = {
  /** lattice: подпись суммы зарядов «2 × (1+) + (2−) = 0» */
  sumCharges?: string
  /** final: волнистые струйки запаха над кристаллами */
  smell?: boolean
  /** reactants: красные кристаллы растворяются — раствор оранжевый */
  dissolveRed?: boolean
}
const BEATS: Readonly<Record<string, ProtonBeat>> = {
  whiteSmoke: {},
  twoNitrogens: {},
  twoProtonsTwoNH3: { sumCharges: '2 × (1+) + (2−) = 0' },
  p3minusTakes3H: {},
  smellingSalt: { smell: true },
  thirdHStays: {},
  ammoniaMeetsChromic: { dissolveRed: true },
}

// ================================================================ подписи
const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
const neighbours = (n: number): L10n => L3(`соседей: ${n}`, `qoʻshnilar: ${n} ta`, `neighbours: ${n}`)
const sup = (z: number): string => (z === 0 ? '0' : (z > 0 ? '+' : '−') + Math.abs(z))

// ================================================================ донор-молекула «плоской моделью» (как структурная формула из шариков)
type FlatAtom = { el: string; p: Vec2 }
type FlatAcid = { atoms: FlatAtom[]; bonds: Array<[number, number, number]>; /** H, которые уходят (слева направо), и O под ними */ go: Array<{ h: number; o: number }>; stay: number[] }
/** H₂CO₃ (треугольник), H₃PO₄ (тетраэдр в плане), H₂Cr₂O₇ (два тетраэдра с общим O): уходящие H — влево и вправо */
function flatAcid(f: string): FlatAcid | null {
  const L = 1.32, H = 0.95
  if (f === 'H₂CO₃') {
    const a: FlatAtom[] = [{ el: 'C', p: [0, 0] }, { el: 'O', p: [0, L * 0.95] }, { el: 'O', p: [-L * 0.87, -L * 0.5] }, { el: 'O', p: [L * 0.87, -L * 0.5] }]
    a.push({ el: 'H', p: [a[2].p[0] - H, a[2].p[1]] }, { el: 'H', p: [a[3].p[0] + H, a[3].p[1]] })
    return { atoms: a, bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [2, 4, 1], [3, 5, 1]], go: [{ h: 4, o: 2 }, { h: 5, o: 3 }], stay: [] }
  }
  if (f === 'H₃PO₄') {
    const a: FlatAtom[] = [{ el: 'P', p: [0, 0] }, { el: 'O', p: [0, L * 1.05] }, { el: 'O', p: [-L * 1.05, 0] }, { el: 'O', p: [L * 1.05, 0] }, { el: 'O', p: [0, -L * 1.05] }]
    a.push({ el: 'H', p: [a[2].p[0] - H, 0] }, { el: 'H', p: [a[3].p[0] + H, 0] }, { el: 'H', p: [H * 0.7, a[4].p[1] - H * 0.7] })
    return { atoms: a, bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [0, 4, 1], [2, 5, 1], [3, 6, 1], [4, 7, 1]], go: [{ h: 5, o: 2 }, { h: 6, o: 3 }], stay: [7] }
  }
  if (f === 'H₂Cr₂O₇') {
    const cx = 1.0, a: FlatAtom[] = [{ el: 'O', p: [0, -0.4] }, { el: 'Cr', p: [-cx, 0.15] }, { el: 'Cr', p: [cx, 0.15] }]
    for (const s of [-1, 1]) {
      const c = a[s < 0 ? 1 : 2].p
      a.push({ el: 'O', p: [c[0], c[1] + L * 0.9] }, { el: 'O', p: [c[0] + s * 0.3, c[1] - L * 0.88] }, { el: 'O', p: [c[0] + s * L * 0.88, c[1]] })
    }
    // 3 4 5 — у левого Cr (вверх, вниз, наружу), 6 7 8 — у правого
    a.push({ el: 'H', p: [a[5].p[0] - H * 0.88, a[5].p[1]] }, { el: 'H', p: [a[8].p[0] + H * 0.88, a[8].p[1]] })
    return {
      atoms: a,
      bonds: [[1, 0, 1], [2, 0, 1], [1, 3, 2], [1, 4, 2], [1, 5, 1], [2, 6, 2], [2, 7, 2], [2, 8, 1], [5, 9, 1], [8, 10, 1]],
      go: [{ h: 9, o: 5 }, { h: 10, o: 8 }], stay: [],
    }
  }
  return null
}

// ================================================================ хуки особых сцен
export type ProtonCtx = {
  S: Stage; sc: Scenario; T: Timeline; f: ProtonFocus; fin: ProtonFinal; beat: ProtonBeat
  /** акцепторы на уровне «электроны» (N или P³⁻) и переносы H⁺ */
  acc: SchemeAtom[]
  pts: ProtonTransfer[]
  /** где кусочек вещества на «Итоге» */
  samplePos: Vec2
}
export type ProtonHooks = {
  beat?: ProtonBeat
  setup?(c: ProtonCtx): void
  frame?(t: number, c: ProtonCtx): void
}

// ================================================================ генератор
export function buildProton(S: Stage, sc: Scenario, T: Timeline, hooks: ProtonHooks = {}): SceneRuntime {
  const f = sc.focus as unknown as ProtonFocus
  const fin = sc.final as unknown as ProtonFinal
  const beat: ProtonBeat = { ...(BEATS[sc.unique.beat] ?? {}), ...hooks.beat }
  console.assert(['reactants', 'lonePair', 'proton', 'cation', 'lattice', 'final'].every((id) => T.has(id)), `${sc.id}: шаги архетипа protonTransfer`)
  const ionAcc = f.acceptor.kind === 'ion'
  const med = f.donor.medium
  const nAcc = ionAcc ? 1 : f.acceptor.n
  /** переходов H⁺ в кадре: у NH₃ — по одному на молекулу; у P³⁻ — три на одном ионе (второй ион — «×2») */
  const nT = ionAcc ? Math.round(f.transfers / f.acceptor.n) : f.transfers
  const flat = med === 'solution' ? flatAcid(f.donor.f) : null
  const strong = med === 'solution' && !flat
  // --- наука: переносов = протонов донора × число доноров; у NH₃ — по одному H⁺ на молекулу; заряды сходятся
  console.assert(f.transfers === f.donor.protons * f.donor.n, `${sc.id}: переносов ${f.transfers}, у донора H⁺ ${f.donor.protons} × ${f.donor.n}`)
  console.assert(ionAcc || f.transfers === f.acceptor.n, `${sc.id}: у каждой молекулы NH₃ одна неподелённая пара — один H⁺`)
  console.assert(!ionAcc || nT === -chargeOf(f.acceptor.f), `${sc.id}: P³⁻ принимает ${-chargeOf(f.acceptor.f)} H⁺`)
  if (fin.kind === 'ionicLattice') {
    const q = (fin.ions ?? []).reduce((s, i) => s + chargeOf(i.f) * i.n, 0)
    console.assert(q === 0, `${sc.id}: заряд формульной единицы ${q}`)
    console.assert(!f.cation || (fin.ions ?? []).some((i) => i.f === f.cation?.f && i.n === f.cation.n), `${sc.id}: катионов в решётке = cation.n`)
  }

  // ---------------------------------------------------------------- раскладка уровня «электроны»
  const Y0 = 0.25
  // NH₃: 1 — слева, донор справа; 2 — по краям, донор посередине. P³⁻ — по центру, вода слева, сверху и справа
  /** полуширина донора по уходящим H: азот ставим так, чтобы H⁺ пролетел ≥ 1,2 до кольца */
  const donorHalf = flat ? Math.max(...flat.go.map((g) => Math.abs(flat.atoms[g.h].p[0]))) : 0
  const accX = Math.max(4.45, donorHalf + 1.25 + 1.55)
  const accPos: Vec2[] = ionAcc ? [[0, -0.55]] : nAcc === 1 ? [[-2.6, Y0]] : [[-accX, Y0], [accX, Y0]]
  const side = (k: number): number => (ionAcc ? 1 : k === 0 ? 1 : -1)
  const DS = 1.55                                   // центр–центр при перекрывании валентных колец
  const ZE = ionAcc ? 1.08 : nAcc === 1 ? 1.22 : Math.min(1.12, 10 / (accX + DS + 1.0 + 0.95))
  const acc: SchemeAtom[] = []
  const accH: SchemeAtom[][] = []
  const accPairs: SharedPairs[] = []
  const hDirs = (k: number): number[] => (side(k) > 0 ? [180, 90, -90] : [0, 90, -90])
  for (let k = 0; k < nAcc; k++) {
    if (ionAcc) {
      // P³⁻: восемь внешних электронов — четыре пары крестом; три из них примут H⁺ (слева, сверху, справа)
      acc.push(schemeAtom(S, f.acceptor.atom, { mode: 'valence', charge: chargeOf(f.acceptor.f), spec: [{ a: 180, n: 2 }, { a: 90, n: 2 }, { a: 0, n: 2 }, { a: -90, n: 2 }] }))
      accH.push([])
    } else {
      const s = side(k)
      const n = schemeAtom(S, 'N', { mode: 'valence', spec: [...hDirs(k).map((a) => ({ a })), { a: s > 0 ? 0 : 180, n: 2 }] })
      acc.push(n)
      const hs = hDirs(k).map((a) => schemeAtom(S, 'H', { mode: 'valence', facing: a + 180 }))
      accH.push(hs)
      hs.forEach((h, i) => accPairs.push(sharedPairs(S, T, { a: n, b: h, order: 1, dir: hDirs(k)[i], start: -10 })))
    }
  }
  /** неподелённая пара акцептора, которая примет H⁺ номер j (у NH₃ — единственная) */
  const accPair = (k: number, j: number): [number, number] => (ionAcc ? acc[0].pairs[j] : acc[k].pairs[0])
  /** направление от акцептора к садящемуся H⁺ */
  const landDir = (k: number, j: number): number => (ionAcc ? [180, 90, 0][j] : side(k) > 0 ? 0 : 180)
  const accOf = (j: number): number => (ionAcc ? 0 : j)

  // ---------------------------------------------------------------- донор(ы) H⁺
  type DonorEnd = { h: Atom; hs: SchemeAtom | null; from: Parameters<typeof protonTransfer>[2]['from']; start: Vec2; fromAtom: Atom | null; stick: Stick | null }
  const ends: DonorEnd[] = []
  // газ HCl: схема Cl–H (валентный режим), H⁺ уходит от хлора
  let clS: SchemeAtom | null = null, hclH: SchemeAtom | null = null
  // молекулы воды (PH₃): шарики O–H–H; H⁺ уходит, остаётся OH⁻
  const waters: Array<{ o: Atom; h1: Atom; h2: Atom; s1: Stick; s2: Stick; ho: Vec2; oP: Vec2 }> = []
  // молекула кислоты «плоской моделью»
  let flatAtoms: Atom[] = [], flatSticks: Stick[] = []
  const FC: Vec2 = nAcc === 1 ? [2.4, Y0] : [0, Y0 - 0.1]
  // ион-остаток сильной кислоты (NO₃⁻, SO₄²⁻) в кадре уровня «электроны»
  let anionE: SolParticle | null = null
  const AE: Vec2 = nAcc === 1 ? [3.4, Y0 - 0.2] : [0, Y0 - 0.9]
  const landAt = (j: number): Vec2 => {
    const k = accOf(j), d = landDir(k, j), A = accPos[k]
    return [A[0] + DS * Math.cos((d * Math.PI) / 180), A[1] + DS * Math.sin((d * Math.PI) / 180)]
  }
  const t0s: number[] = Array.from({ length: nT }, (_, j) => T.at('proton', nT === 1 ? 1.2 : nT === 2 ? 0.9 + 2.0 * j : 0.8 + 1.85 * j))
  if (med === 'gas') {
    hclH = schemeAtom(S, 'H', { mode: 'valence', facing: 0 })
    clS = schemeAtom(S, 'Cl', { mode: 'valence', facing: 180 })
    const st: Vec2 = [landAt(0)[0] + 2.0, Y0]
    ends.push({ h: hclH.atom, hs: hclH, start: st, fromAtom: clS.atom, stick: null,
      from: { atom: clS.atom, angle: 180, dist: DS, R: 1.0, pair: [clS.es[clS.singles[0]], hclH.es[0]], cap: S.cap(), q: ['', '−'] } })
  } else if (med === 'water') {
    for (let j = 0; j < nT; j++) {
      const d = landDir(0, j), u: Vec2 = [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)]
      const A = accPos[0], hs: Vec2 = [A[0] + u[0] * 2.45, A[1] + u[1] * 2.45], oP: Vec2 = [A[0] + u[0] * 3.38, A[1] + u[1] * 3.38]
      const o = S.atom('O'), h1 = S.atom('H', { mode: 'valence' }), h2 = S.atom('H')
      const w = { o, h1, h2, s1: S.stick(o, h1, 1), s2: S.stick(o, h2, 1), ho: hs, oP }
      waters.push(w)
      ends.push({ h: h1, hs: null, start: hs, fromAtom: o, stick: w.s1, from: { atom: o, angle: d + 180, dist: 0.93, stick: w.s1, q: ['', '−'] } })
    }
  } else if (flat) {
    flatAtoms = flat.atoms.map((a) => S.atom(a.el, a.el === 'H' ? { mode: 'valence' } : undefined))
    flatSticks = flat.bonds.map(([i, j, o]) => S.stick(flatAtoms[i], flatAtoms[j], o))
    flat.go.slice(0, nT).forEach((g) => {
      const st = flatSticks[flat.bonds.findIndex((b) => (b[0] === g.o && b[1] === g.h) || (b[0] === g.h && b[1] === g.o))]
      const hp = flat.atoms[g.h].p, op = flat.atoms[g.o].p
      const ang = (Math.atan2(hp[1] - op[1], hp[0] - op[0]) * 180) / Math.PI
      ends.push({ h: flatAtoms[g.h], hs: null, start: [FC[0] + hp[0], FC[1] + hp[1]], fromAtom: flatAtoms[g.o], stick: st,
        from: { atom: flatAtoms[g.o], angle: ang, dist: Math.hypot(hp[0] - op[0], hp[1] - op[1]), stick: st, q: ['', '−'] } })
    })
  } else {
    // сильная кислота: в растворе свободные ионы H⁺ (на деле H₃O⁺ — сноска сценария) и ион-остаток
    anionE = new SolParticle(S, f.donor.anion, { tint: f.anion.tint ?? null })
    for (let j = 0; j < nT; j++) {
      const p: Vec2 = nAcc === 1 ? [0.9, Y0 + 0.9] : [(j ? 1 : -1) * 1.45, Y0 + 0.75]
      ends.push({ h: S.atom('H', { mode: 'valence' }), hs: null, start: p, fromAtom: null, stick: null, from: { x: p[0], y: p[1] } })
    }
  }
  const pts: ProtonTransfer[] = ends.map((e, j) => {
    const k = accOf(j), pr = accPair(k, j), A = acc[k]
    return protonTransfer(S, T, {
      h: e.h, from: e.from, start: t0s[j], fly: 1.4, lift: ionAcc && j === 1 ? 0.4 : 0.6,
      to: { atom: A.atom, angle: landDir(k, j), dist: DS, R: 1.0, pair: [A.es[pr[0]], A.es[pr[1]]] },
    })
  })
  console.assert(pts.length === nT && pts[nT - 1].t1 <= T.end('proton', -0.4), `${sc.id}: переносы H⁺ успевают за шаг proton`)
  // [NH₄]⁺ — заряд на всём ионе (у P³⁻ заряд уменьшается с каждым H⁺: 3− → 2− → 1− → 0)
  const brs = ionAcc ? [] : acc.map((n, k) => ionBrackets(S, [n.atom, ...accH[k].map((h) => h.atom), ends[k].h], '+', { pad: 0.22, rings: true }))

  // ---------------------------------------------------------------- модели уровня «вещество»
  const T4 = [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]].map((v) => v.map((x) => (x / Math.sqrt(3)) * D(1.03)))
  // в модели NH₄⁺ пришедший H — один из четырёх (нижний правый), остальные три — где были
  const nh4Model = { atoms: [{ p: [0, 0, 0] }, ...T4.map((p) => ({ p }))], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]] as Array<[number, number, number]>, angle: { c: 0, p: 2, q: 4, deg: 109.5, text: '109,5' } }
  let ph3: MolModel | null = null
  const tms: ToModel[] = []
  let petals: LonePetals | null = null
  if (ionAcc) {
    ph3 = molModel(f.acceptor.becomes ? 'tb_ph3' : 'tb_ph3')
    const pi = ph3.atoms.findIndex((a) => a.el === 'P'), his = ph3.atoms.map((a, i) => (a.el === 'H' ? i : -1)).filter((i) => i >= 0)
    console.assert(pi >= 0 && his.length === 3, `${sc.id}: модель PH₃`)
    const order = [pi, ...his]
    const M = { atoms: order.map((i) => ({ p: ph3!.atoms[i].p })), bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]] as Array<[number, number, number]>, angle: ph3.angle ? { c: 0, p: 1, q: 2, deg: ph3.angle.deg, text: ph3.angle.text } : undefined }
    tms.push(toModel(S, [acc[0].atom, ...ends.map((e) => e.h)], M, { r: [elStyle('P').r * 0.78, 0.36, 0.36, 0.36] }))
    // неподелённая пара — против середины трёх H
    const c = [0, 1, 2].map((q) => his.reduce((s, i) => s + ph3!.atoms[i].p[q], 0) / 3 - ph3!.atoms[pi].p[q])
    const lp = accPair(0, 3)
    petals = lonePetals(S, { atom: acc[0].atom, dirs: [[-c[0], -c[1], -c[2]]], es: [[acc[0].es[lp[0]], acc[0].es[lp[1]]]] })
  } else {
    acc.forEach((n, k) => tms.push(toModel(S, [n.atom, ...accH[k].map((h) => h.atom), ends[k].h], nh4Model, { r: [elStyle('N').r * 0.92, 0.36, 0.36, 0.36, 0.36] })))
  }
  // «все четыре связи одинаковы» — четыре H вспыхивают вместе
  const hGlows: Glow[][] = tms.map((tm) => tm.atoms.slice(1).map(() => S.glow()))
  // анион крупно (шаг cation): Cl⁻ — сам атом хлора; остальные — частица раствора крупно
  const anionBig = med === 'gas' || ionAcc ? null : new SolParticle(S, f.anion.f, { tint: f.anion.tint ?? null })
  const anionBr = anionBig && anionBig.atoms.length > 1 ? ionBrackets(S, anionBig.atoms, qOf(f.anion.f), { pad: 0.2 }) : null
  const keepH = anionBig ? anionBig.atoms.filter((a) => a.el === 'H') : []
  const keepGlow = keepH.map(() => S.glow())
  // степени окисления одного элемента в двух ионах (NH₄NO₃: N −3 и +5)
  const osCat = f.cation?.os ? Object.entries(f.cation.os)[0] : null
  const osAn = f.anion.os ? Object.entries(f.anion.os)[0] : null
  const ohLabs: FreeLabel[] = waters.map(() => S.label('OH<sup>−</sup>', { cls: 'tag', size: 18 }))
  const lpLab = S.label(ionAcc ? P.lonePairs() : P.lonePair(), { cls: 'tag', size: 16 })
  const netP = ionAcc ? `${f.acceptor.f} + ${nT}H₂O → ${f.acceptor.becomes?.f ?? 'PH₃'} + ${nT}OH⁻` : ''
  const eqNet: IonicEquation | null = ionAcc ? ionicEquation(S, { net: netP, place: 'bottom' }) : null
  const timesLab = ionAcc && f.acceptor.n > 1 ? S.label(`×&thinsp;${f.acceptor.n}`, { cls: 'tag', size: 22 }) : null

  // ---------------------------------------------------------------- реагенты (частицы)
  const box: Box = { ...SOL_BOX, y: SOL_BOX.y - 0.15, h: SOL_BOX.h - 0.5 }
  const labs = sc.reactants.map((r) => S.label(r.label ?? rich(r.f), { cls: 'muted', size: 17 }))
  const plus = S.label('+', { cls: 'big', size: 54 })
  // газы навстречу: по три молекулы с каждой стороны (главные — схемы акцептора и донора)
  const bgL = med === 'gas' ? [0, 1].map(() => new SolParticle(S, 'NH₃')) : []
  const bgR = med === 'gas' ? [0, 1].map(() => new SolParticle(S, 'HCl')) : []
  const nh3M = molModel('nh3')
  // палочки главных молекул газа (NH₃ и HCl шариками), гаснут при переходе к схемам
  const ballSticks: Stick[] = med === 'gas' ? [...accH[0].map((h) => S.stick(acc[0].atom, h.atom, 1)), ...(clS && hclH ? [S.stick(clS.atom, hclH.atom, 1)] : [])] : []
  const mN = nh3M.atoms.findIndex((a) => a.el === 'N'), mHs = nh3M.atoms.map((a, i) => (a.el === 'H' ? i : -1)).filter((i) => i >= 0)
  // раствор кислоты (и вода с CO₂ / CrO₃) — «стакан»; аммиак входит пузырьками
  const donorIons = (): Array<{ f: string; n: number; tint?: string | null }> => {
    if (strong) return [{ f: 'H⁺', n: f.donor.protons * Math.max(1, f.donor.n) }, { f: f.donor.anion, n: 1, tint: f.anion.tint ?? null }]
    if (f.donor.f === 'H₂Cr₂O₇') return [{ f: 'H⁺', n: 2 }, { f: 'Cr₂O₇²⁻', n: 1, tint: f.anion.tint ?? 'orange' }]
    if (f.donor.f === 'H₂CO₃') return [{ f: 'H₂CO₃', n: 1 }, { f: 'CO₂', n: 2 }]
    return [{ f: f.donor.f, n: 2 }]
  }
  const sol: Solution | null = med === 'solution'
    ? solution(S, { sources: [{ f: f.donor.f, label: sc.reactants.find((r) => r.state !== 'g')?.label ?? null, sub: null, tint: f.pre?.tint ?? null, ions: donorIons() }], box, water: 11, seed: 5 + sc.id.length })
    : null
  const nh3In: Bubbles | null = med === 'solution' ? bubbles(S, { box, f: 'NH₃', n: 9, seed: 7, molecule: 'nh3', label: null, origin: { x: box.x - box.w * 0.3, spread: 0.7, y: boxBottom(box) + 0.4 } }) : null
  const preEq: IonicEquation | null = f.pre ? ionicEquation(S, { net: f.pre.eq, place: 'bottom' }) : null
  const redBed: Precipitate | null = beat.dissolveRed ? precipitate(S, { box, tint: 'dark-red', texture: 'crystals', n: 8, seed: 9 }) : null
  // Ca₃P₂: фрагмент кристалла и капли воды
  const ca3p2: IonicLattice | null = ionAcc && f.acceptor.from ? ionicLattice(S, { kind: 'schema', ions: [{ f: 'Ca²⁺', n: 3 }, { f: f.acceptor.f, n: 2 }], cn: [null, null] }) : null
  const drops: Puffs | null = ionAcc ? puffs(S, { kind: 'drops', color: 0x6fb2f2, n: 6, seed: 4, size: 0.2 }) : null

  // ---------------------------------------------------------------- решётка / дым / что осталось
  const latIons: IonSpec[] = fin.ions ?? []
  const legend = S.label('', { fixed: true, ax: 0, size: 19 })
  const cnLab = S.label('', { cls: 'tag', size: 18 })
  const sm: Smoke | null = fin.habit === 'smoke' ? smoke(S, { lattice: { kind: fin.lattice ?? 'cscl', ions: latIons, cn: fin.cn ?? null }, box, n: 7, seed: 3 }) : null
  const fromSol = fin.kind === 'ionicLattice' && fin.habit === 'crystalFromSolution'
  const cool = f.pre?.eq.includes('CO₂') ?? false
  const sol2: Solution | null = fromSol
    ? solution(S, { sources: [{ f: sc.formula, label: null, sub: null, tint: fin.tint && fin.tint !== 'white' ? fin.tint : null, ions: latIons.map((i) => ({ f: i.f, n: i.n, tint: i.f === f.anion.f ? f.anion.tint ?? null : null })) }], box, water: 11, seed: 11 })
    : null
  const cr: Crystals | null = fromSol ? crystals(S, { box, tint: fin.tint ?? 'white', glass: clearSolid(sc), shape: 'cube', n: 7, seed: 9, lattice: { kind: fin.lattice ?? 'schema', ions: latIons, cn: fin.cn ?? null } }) : null
  const stm = fromSol && !cool ? steam(S, { box }) : null
  const coolG: HeatGlow | null = fromSol && cool ? heatGlow(S, { mode: 'cool', box, badge: true }) : null
  // PH₃: что осталось — Ca²⁺ и OH⁻ мутью, фосфин пузырьками вверх
  const rest: Solution | null = ionAcc ? solution(S, { sources: [{ f: '', label: null, sub: null, ions: [{ f: 'Ca²⁺', n: 3 }, { f: 'OH⁻', n: 6 }] }], box, water: 9, seed: 17 }) : null
  const murk: Precipitate | null = ionAcc ? precipitate(S, { box, tint: 'white', texture: 'powder', n: 14, seed: 13 }) : null
  const ph3Up: Bubbles | null = ionAcc ? bubbles(S, { box, f: f.acceptor.becomes?.f ?? 'PH₃', n: 9, seed: 21, molecule: 'tb_ph3' }) : null
  // PH₃ (с примесью P₂H₄) вспыхивает сам, выходя из воды: огоньки над поверхностью (ревью О3)
  const ignite: Flame[] = ph3Up && sc.unique.beat === 'p3minusTakes3H' ? [0, 1].map(() => flame(S, { color: 0xff9a3a })) : []
  const finGas: FinalBuilt | null = fin.kind === 'gas' ? fromFinal(S, sc.id, fin) : null

  // ---------------------------------------------------------------- итог: кусочек вещества
  const samplePos: Vec2 = [6.6, -2.0]
  const smp: Sample | null = fin.kind === 'ionicLattice' ? sample(S, { shape: fin.habit === 'smoke' ? 'heap' : 'cubes', tint: fin.tint ?? 'white', size: 1.3 }) : null
  const smell: Puffs | null = beat.smell ? puffs(S, { kind: 'vapor', color: 0xb9c6dc, n: 6, seed: 5, size: 0.9 }) : null

  /** легенда решётки + соотношение ионов (+ сумма зарядов, если её просит beat) */
  const ratioLegend = (base: string): string =>
    base + `&nbsp;&nbsp;=&nbsp;&nbsp;${latIons.map((i) => i.n).join(' : ')}` + (beat.sumCharges ? `&nbsp;&nbsp;·&nbsp;&nbsp;${beat.sumCharges}` : '')
  const ctx: ProtonCtx = { S, sc, T, f, fin, beat, acc, pts, samplePos }
  hooks.setup?.(ctx)

  // ---------------------------------------------------------------- кадр
  const NHP = (k: number, t: number): { N: Vec2; H: Vec2[]; z: number[] } => {
    // молекула NH₃ шариками: пирамида, поворачивается; k-я — со своим центром
    const yaw = 0.6 + 0.35 * t + k * 1.7, c = reactPos(k, t)
    const pN = pose(nh3M.atoms[mN].p, [c[0], c[1], 0], yaw, 0.35)
    const pH = mHs.map((i) => pose(nh3M.atoms[i].p, [c[0], c[1], 0], yaw, 0.35))
    return { N: [pN[0], pN[1]], H: pH.map((p) => [p[0], p[1]] as Vec2), z: [pN[2], ...pH.map((p) => p[2])] }
  }
  function reactPos(k: number, t: number): Vec2 {
    // газы: молекулы влетают с краёв и сходятся; главная NH₃ — ближе к центру
    const fly = T.seg(t, 'reactants', 0.2, 4.6)
    return k === 0 ? [lerp(-5.6, -2.6, fly), 0.4] : [lerp(5.6, 2.6, fly), 0.4]
  }

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const tl = T.local(t, 'reactants')
      const appear = T.seg(t, 'reactants', 0.1, 1.2)
      const kS = T.seg(t, 'lonePair', 0, 1.2)               // частицы → схемы
      const kOff = T.seg(t, 'cation', 0, 0.9)               // схемы гаснут
      const kM = T.seg(t, 'cation', 0.2, 1.6)               // → модель
      const modelOut = T.seg(t, 'lattice', 0, 0.7)
      const inLat = t >= T.at('lattice') - 0.001
      const eLevel = Math.min(kS, 1 - kOff)
      const yawM = ionAcc ? 0.35 + Math.PI / 3 + 0.08 * Math.max(0, T.local(t, 'cation') - 1.0) : -0.3 + 0.12 * Math.max(0, T.local(t, 'cation') - 1.0), pitchM = ionAcc ? 0.62 : 0.3
      // --- камера
      const zModel = ionAcc ? 1.5 : nAcc === 1 ? 1.5 : 1.05
      let zoom = lerp(med === 'gas' ? 1.12 : 1.0, ZE, kS)
      zoom = lerp(zoom, zModel, kM)
      zoom = lerp(zoom, finGas ? FIT.gasZoom : 1.0, modelOut)
      S.view.zoom = zoom

      // --- реагенты: газы навстречу / «стакан» / кристалл Ca₃P₂
      const rA = 1 - T.seg(t, 'lonePair', 0, 0.8)
      if (med === 'gas') {
        bgL.forEach((p, i) => {
          const fly = T.seg(t, 'reactants', 0.3 + 0.3 * i, 4.8)
          p.x = lerp(-6.9, -4.7, fly) + 0.25 * Math.sin(t * 0.7 + i); p.y = (i ? -1.7 : 2.0) + 0.15 * Math.sin(t * 0.5 + i * 2)
          p.yaw = 0.4 * t + i; p.pitch = 0.3; p.s = 1.25; p.a = appear * rA; p.tagA = 0; p.apply()
        })
        bgR.forEach((p, i) => {
          const fly = T.seg(t, 'reactants', 0.5 + 0.3 * i, 4.8)
          p.x = lerp(6.9, 4.8, fly) + 0.25 * Math.sin(t * 0.6 + i); p.y = (i ? 1.9 : -1.6) + 0.15 * Math.sin(t * 0.45 + i)
          p.yaw = -0.5 * t + i; p.pitch = 0.2; p.s = 1.25; p.a = appear * rA; p.tagA = 0; p.apply()
        })
        labs[0].x = -4.8; labs[0].y = -3.0; labs[0].a = T.win(t, 'reactants', 1.0, 1.6, 5.2, 5.6)
        if (labs[1]) { labs[1].x = 4.8; labs[1].y = -3.0; labs[1].a = T.win(t, 'reactants', 1.6, 2.2, 5.2, 5.6) }
        plus.x = 0; plus.y = 0.35; plus.a = T.win(t, 'reactants', 1.2, 1.7, 5.2, 5.6)
      } else if (sol) {
        const kIn = T.seg(t, 'reactants', 0.2, 1.0)
        const preK = f.pre ? T.seg(t, 'reactants', 1.6, 3.4) : 0
        sol.pose({
          t, a: rA, particles: kIn, water: kIn, labels: T.win(t, 'reactants', 1.0, 1.5, 2.2, 2.6),
          cloudLabels: f.pre ? T.win(t, 'reactants', 0.9, 1.4, 1.6, 2.0) : T.win(t, 'reactants', 0.9, 1.5, 5.1, 5.5), drift: 0.6,
          tint: beat.dissolveRed ? null : f.pre?.tint ?? null, tintTo: beat.dissolveRed ? f.pre?.tint ?? 'orange' : undefined, tintK: preK,
        })
        redBed?.pose({ t, form: 1 - preK, fall: 1, label: 0, a: rA })
        nh3In?.pose({ t: tl, a: rA, rate: T.seg(t, 'reactants', 2.6, 3.6) * rA, label: 0, carrier: 1 })
        preEq?.pose({ net: T.win(t, 'reactants', 2.0, 2.5, 5.6, 6.0) })
        const nh3Lab = labs[sc.reactants.findIndex((r) => r.state === 'g' && r.f === 'NH₃')]
        if (nh3Lab) { nh3Lab.x = box.x - box.w / 2 - 0.9; nh3Lab.y = boxBottom(box) + 0.9; nh3Lab.a = T.win(t, 'reactants', 2.8, 3.4, 5.1, 5.5) }
      } else if (ca3p2) {
        ca3p2.pose({ ...ca3p2.turn(tl), c: [-2.2, 0.3, 0], scale: ca3p2.fit * 0.6, a: appear * rA })
        drops?.pose({ x: -2.2, y: 1.5, t: tl, k: T.win(t, 'reactants', 2.2, 2.8, 5.0, 5.5), w: 2.0, h: 1.8 })
        labs[0].x = -2.2; labs[0].y = -2.8; labs[0].a = T.win(t, 'reactants', 1.0, 1.6, 5.2, 5.6)
        if (labs[1]) { labs[1].x = -0.1; labs[1].y = 2.9; labs[1].a = T.win(t, 'reactants', 2.2, 2.8, 5.2, 5.6) }
      }

      // --- акцепторы: шарики (газ — пирамида NH₃) → схема → модель
      const eVis = med === 'gas' ? 1 : seg(kS, 0.35, 1)
      for (let k = 0; k < nAcc; k++) {
        const A = acc[k], P0 = accPos[k]
        if (ionAcc) {
          A.at(P0[0], P0[1]).view(eLevel, seg(kS, 0.4, 1))
        } else {
          const R = NHP(k, t)
          const usePose = med === 'gas' && k === 0
          const nx = usePose ? lerp(R.N[0], P0[0], kS) : P0[0], ny = usePose ? lerp(R.N[1], P0[1], kS) : P0[1]
          A.at(nx, ny, usePose ? R.z[0] * (1 - kS) : 0).view(eLevel, med === 'gas' ? appear : eVis)
          accH[k].forEach((h, i) => {
            const d = hDirs(k)[i], q: Vec2 = [P0[0] + DS * Math.cos((d * Math.PI) / 180), P0[1] + DS * Math.sin((d * Math.PI) / 180)]
            const hx = usePose ? lerp(R.H[i][0], q[0], kS) : q[0], hy = usePose ? lerp(R.H[i][1], q[1], kS) : q[1]
            h.at(hx, hy, usePose ? R.z[i + 1] * (1 - kS) : 0).view(eLevel, med === 'gas' ? appear : eVis)
          })
        }
      }
      for (const st of ballSticks) st.a = appear * (1 - T.seg(t, 'lonePair', 0, 0.5))
      accPairs.forEach((p) => p.frame(t, eLevel > 0 ? 1 : 0))

      // --- доноры
      const dA = med === 'gas' ? appear : seg(kS, 0.35, 1)
      if (clS && hclH) {
        const fly = T.seg(t, 'reactants', 0.2, 4.6), c0: Vec2 = [lerp(5.9, 3.3, fly), 0.4]
        const q0: Vec2 = ends[0].start, cl0: Vec2 = [q0[0] + DS, Y0]
        hclH.at(lerp(c0[0] - 0.65, q0[0], kS), lerp(c0[1], q0[1], kS)).view(eLevel, dA)
        clS.at(lerp(c0[0] + 0.65, cl0[0], kS), lerp(c0[1], cl0[1], kS)).view(eLevel, dA)
      }
      waters.forEach((w, j) => {
        const d = landDir(0, j), out = ((d + 180) * Math.PI) / 180
        // вода: O дальше, H1 — к иону P³⁻, H2 — наружу под углом 104,5°
        const oP = w.oP, h2a = out + ((j === 1 ? 1 : -1) * 104.5 * Math.PI) / 180
        w.o.at(oP[0], oP[1]).set({ a: dA, r: 0.5 })
        w.h2.at(oP[0] + 0.93 * Math.cos(h2a), oP[1] + 0.93 * Math.sin(h2a)).set({ a: dA, r: 0.34 })
        w.s2.a = 1
      })
      if (flat) {
        const gone = new Set(flat.go.slice(0, nT).map((g) => g.h))
        flat.atoms.forEach((a, i) => {
          const A = flatAtoms[i]
          A.at(FC[0] + a.p[0], FC[1] + a.p[1]).set({ a: dA * (gone.has(i) ? 1 : 1 - kOff), r: elStyle(a.el).r * (a.el === 'H' ? 0.78 : 0.74) })
          if (!gone.has(i)) A.qA *= 1 - kOff
        })
        for (const st of flatSticks) st.a = 1
      }
      // сильная кислота: свободные H⁺ и анион
      if (strong) {
        ends.forEach((e) => { e.h.at(e.start[0], e.start[1]).set({ a: dA, r: 0.3 }) })
        if (anionE) { anionE.x = AE[0]; anionE.y = AE[1]; anionE.s = 1.35; anionE.yaw = 0.3 + 0.2 * Math.sin(t * 0.4); anionE.pitch = 0.35; anionE.a = dA * (1 - kOff); anionE.tagA = 1; anionE.apply() }
      }
      // H⁺ без кольца, пока он у донора; после посадки — кольцо и общая пара
      ends.forEach((e, j) => {
        const pt = pts[j]
        if (!e.hs) {
          e.h.ringsA(t >= pt.t1 - 0.1 ? eLevel : 0)
          if (t < pt.t0) { e.h.q = '+'; e.h.qA = strong ? dA : 0 }
          if (t >= pt.t1) e.h.r = lerp(0.3, 0.32, 1)
        }
        if (e.h.a === 0) e.h.a = dA
        if (t >= pt.t0) e.h.a = 1 - kOff * 0
      })
      // перенос H⁺ (по одному)
      pts.forEach((pt) => pt.frame(t, Math.max(eLevel, 1 - kOff)))
      // заряд P³⁻ уменьшается с каждым пришедшим H⁺
      if (ionAcc) {
        const got = pts.filter((pt) => t >= pt.t1 - 0.05).length, z = chargeOf(f.acceptor.f) + got
        const A = acc[0].atom
        A.q = z === 0 ? '' : (Math.abs(z) === 1 ? '' : String(Math.abs(z))) + (z > 0 ? '+' : '−'); A.qA = z === 0 ? 0 : eLevel
        A.sub[0] = labelShells(S, [2, 8, 8], P.lonePairs())
        A.subA[0] = T.win(t, 'lonePair', 1.6, 2.2, 5.4, 5.9)
        waters.forEach((w, j) => {
          const on = T.win(t, 'proton', 0, 0, 999, 999) > 0 && t >= pts[j].t1 - 0.3
          const d = (landDir(0, j) * Math.PI) / 180
          ohLabs[j].x = w.oP[0] + Math.cos(d) * 1.05; ohLabs[j].y = w.oP[1] + Math.sin(d) * 0.85
          ohLabs[j].a = on ? (1 - seg(t, T.at('cation') - 0.7, T.at('cation') - 0.1)) * seg(t, pts[j].t1 - 0.3, pts[j].t1 + 0.3) : 0
        })
      }
      // подсветка неподелённой пары и δ+ у H донора (шаг lonePair)
      const hot = T.pulse(t, 'lonePair', 1.6, 3.6)
      for (let k = 0; k < nAcc; k++) acc[k].hot(Math.max(hot, ...pts.map((pt) => seg(t, pt.t0 - 1.3, pt.t0 - 0.7) * (1 - seg(t, pt.t1, pt.t1 + 0.8)))), ionAcc ? acc[k].pairs.slice(0, 3).flat() : acc[k].pairs[0])
      lpLab.x = accPos[0][0] + 2.15; lpLab.y = accPos[0][1] - 1.35
      lpLab.a = ionAcc ? 0 : T.win(t, 'lonePair', 1.8, 2.4, 5.6, 6.0)
      const dq = T.win(t, 'lonePair', 2.6, 3.2, T.dur('lonePair') + 0.4, T.dur('lonePair') + 0.9)
      ends.forEach((e, j) => { if (!strong) { e.h.dq = 'δ+'; e.h.dqA = dq * (t < pts[0].t0 ? 1 : 0); e.h.dqDir = ionAcc && landDir(0, j) === 90 ? 180 : 90 } })
      if (clS) { clS.atom.dq = 'δ−'; clS.atom.dqA = dq; clS.atom.dqDir = 45 }
      brs.forEach((b) => { b.a = 0 })
      if (eqNet) eqNet.pose({ net: T.win(t, 'proton', pts[nT - 1].t1 - T.at('proton') + 0.2, pts[nT - 1].t1 - T.at('proton') + 0.8, T.dur('proton') + 1.6, T.dur('proton') + 2.0) })
      if (timesLab) { timesLab.x = accPos[0][0] + 3.6; timesLab.y = accPos[0][1] - 2.2; timesLab.a = T.win(t, 'proton', 6.0, 6.5, T.dur('proton') + 1.6, T.dur('proton') + 2.0) }

      // --- вещество: тетраэдр NH₄⁺ / пирамида PH₃
      if (kM > 0) {
        const aM = 1 - modelOut
        tms.forEach((tm, k) => {
          const c = ionAcc ? [0, 0.2, 0] : nAcc === 1 ? [-2.3, 0.35, 0] : [(k ? 1 : -1) * 4.4, 0.35, 0]
          tm.frame(kM, { c, yaw: yawM + (k ? 0.9 : 0), pitch: pitchM, a: aM, angle: T.win(t, 'cation', 2.2, 2.8, 5.4, 5.9) * (k === 0 ? 1 : 0) })
          for (const at of tm.atoms) at.a *= aM
          // четыре связи одинаковые: все H вспыхивают вместе
          const pg = T.pulse(t, 'cation', 3.0, 4.6) * aM
          tm.atoms.slice(1).forEach((at, i) => { const g = hGlows[k][i]; g.x = at.x; g.y = at.y; g.z = at.z - 0.6; g.s = 1.3; g.a = 0.6 * pg })
          if (!ionAcc) brs[k].a = Math.max(brs[k].a, aM * seg(kM, 0.6, 1))
        })
        if (petals) petals.frame(seg(kM, 0.5, 1), { yaw: yawM, pitch: pitchM, a: 1 - modelOut })
      }
      // анион крупно
      const anA = T.seg(t, 'cation', 0.6, 1.6) * (1 - modelOut)
      if (anionBig) {
        anionBig.x = nAcc === 1 ? 2.6 : 0; anionBig.y = 0.35; anionBig.s = nAcc === 1 ? 1.5 : 1.35
        anionBig.yaw = 0.2 + 0.12 * Math.max(0, T.local(t, 'cation')); anionBig.pitch = 0.4; anionBig.a = anA; anionBig.tagA = 0; anionBig.apply()
        if (anionBr) anionBr.a = anA
        keepH.forEach((h, i) => { const g = keepGlow[i]; g.x = h.x; g.y = h.y; g.z = h.z - 0.6; g.s = 1.4; g.a = 0.7 * T.pulse(t, 'cation', 2.6, 5.4) * anA })
      }
      if (clS) {
        // Cl⁻: схема → шарик иона справа
        clS.atom.x = lerp(clS.atom.x, 2.6, kM); clS.atom.y = lerp(clS.atom.y, 0.35, kM)
        clS.atom.r = lerp(clS.atom.r, 0.78, kM); clS.atom.a = 1 - modelOut
        if (kM > 0) { clS.atom.q = '−'; clS.atom.qA = 1 - modelOut }
      }
      if (osCat && kM > 0) {
        acc.forEach((n, k) => { n.atom.ox = sup(osCat[1]); n.atom.oxA = T.win(t, 'cation', 1.8, 2.4, 5.6, 6.0) * (1 - modelOut); liftOx(n.atom, tms[k].atoms) })
      }
      if (osAn && anionBig) {
        const ci = anionBig.atoms.findIndex((a) => a.el === osAn[0])
        if (ci >= 0) { anionBig.atoms[ci].ox = sup(osAn[1]); anionBig.atoms[ci].oxA = T.win(t, 'cation', 2.2, 2.8, 5.6, 6.0) * (1 - modelOut); liftOx(anionBig.atoms[ci], anionBig.atoms) }
      }
      // вода → OH⁻ гаснет к модели PH₃
      if (ionAcc) waters.forEach((w) => { w.o.a *= 1 - kOff; w.o.qA *= 1 - kOff; w.h2.a *= 1 - kOff })

      // --- решётка / дым / что осталось
      if (inLat) {
        const tl2 = T.local(t, 'lattice')
        if (sm) {
          const kz = T.seg(t, 'lattice', 2.6, 3.8)
          const hl = T.win(t, 'lattice', 4.4, 5.0, 6.3, 6.8)
          sm.pose({ t, k: T.seg(t, 'lattice', 0.3, 1.8), zoom: kz, label: T.win(t, 'lattice', 1.0, 1.6, 2.4, 2.9), latticePose: { hl, tags: 0 } })
          // заряды NH₄⁺ в тесном фрагменте ложатся на соседние ионы — их несёт легенда
          for (const L of sm.lattice.tagLabels) if (L) L.a = 0
          legend.html = sm.legend(S.theme); legend.x = 62; legend.y = 508; legend.a = T.seg(t, 'lattice', 3.4, 4.0)
          const L = sm.lattice
          cnLab.html = S.tr(neighbours(L.parts[L.hlCenter]?.nb.length ?? 0)); cnLab.x = 0; cnLab.y = 3.85; cnLab.a = hl
          console.assert(!fin.cn || (L.parts[L.hlCenter]?.nb.length ?? 0) === fin.cn[0] || (L.parts[L.hlCenter]?.nb.length ?? 0) === fin.cn[1], `${sc.id}: у иона в дыме ${L.parts[L.hlCenter]?.nb.length} соседей`)
        } else if (sol2 && cr) {
          const kIn = T.seg(t, 'lattice', 0.3, 1.1)
          const evap = cool ? 0 : T.seg(t, 'lattice', 1.0, 2.8)
          const outSol = T.seg(t, 'lattice', 3.4, 4.0)
          sol2.pose({ t, a: 1 - outSol, particles: kIn * (1 - T.seg(t, 'lattice', 2.6, 3.2)), water: kIn, labels: kIn, drift: 0.6, evap, level: 1 - 0.72 * evap, sink: cool ? T.seg(t, 'lattice', 1.2, 2.8) : evap })
          stm?.pose({ t: tl2, k: T.win(t, 'lattice', 1.0, 1.5, 2.6, 3.2), level: 1 - 0.72 * evap, label: T.win(t, 'lattice', 1.3, 1.8, 2.5, 3.0) })
          coolG?.pose({ t, k: T.win(t, 'lattice', 0.9, 1.6, 3.2, 3.8), badge: T.win(t, 'lattice', 1.1, 1.7, 3.2, 3.7) })
          cr.pose({ t, grow: T.seg(t, 'lattice', 2.0, 3.4), zoom: T.seg(t, 'lattice', 3.4, 4.6) })
          legend.html = ratioLegend(cr.legend(S.theme))
          legend.x = 62; legend.y = 508; legend.a = T.seg(t, 'lattice', 4.2, 4.8)
        } else if (rest && murk && ph3Up) {
          const kIn = T.seg(t, 'lattice', 0.3, 1.1)
          rest.pose({ t, particles: kIn, water: kIn, labels: kIn, drift: 0.5, a: 1 - T.seg(t, 'final', 0, 0.6) })
          murk.pose({ t, form: T.seg(t, 'lattice', 1.2, 2.6), fall: T.seg(t, 'lattice', 3.0, 5.6), label: 0, a: 1 - T.seg(t, 'final', 0, 0.6) })
          ignite.forEach((F, i) => {
            const u = T.local(t, 'lattice') - 3.2 - 0.85 * i, ph = ((u % 1.7) + 1.7) % 1.7
            const on = u > 0 ? Math.min(1, Math.max(0, 1 - Math.abs(ph - 0.35) / 0.35) * 1.6) * (1 - T.seg(t, 'final', 0, 0.5)) : 0
            F.pose({ x: box.x + box.w * (i ? 0.18 : -0.12), y: box.y + box.h / 2 + 0.1, t, k: on, h: 1.25 })
          })
          ph3Up.pose({ t: tl2, rate: T.seg(t, 'lattice', 2.0, 3.0) * (1 - T.seg(t, 'final', 0, 0.6)), label: T.win(t, 'lattice', 2.6, 3.2, T.dur('lattice') + 0.2, T.dur('lattice') + 0.6), carrier: 1, a: 1 - T.seg(t, 'final', 0, 0.6) })
        }
      }

      // --- итог
      if (t >= T.at('final') - 0.001) {
        const tf = T.local(t, 'final')
        if (finGas) finGas.pose({ tl: tf, a: T.seg(t, 'final', 0.3, 1.2) })
        if (smp) {
          const k = T.seg(t, 'final', 0.8, 1.6)
          smp.pose({ x: samplePos[0], y: samplePos[1], k, t: tf })
          smell?.pose({ x: samplePos[0], y: samplePos[1] + 0.8, t: tf, k: T.win(t, 'final', 1.8, 2.4, 5.0, 5.5), w: 1.0, h: 2.0 })
        }
        if (sm) sm.pose({ t, k: 1, zoom: 1, latticePose: {} })
        if (cr) {
          cr.pose({ t, grow: 1, zoom: 1 })
          legend.html = ratioLegend(cr.legend(S.theme)); legend.x = 62; legend.y = 508; legend.a = 1
        } else if (sm) { legend.html = sm.legend(S.theme); legend.x = 62; legend.y = 508; legend.a = 1 }
      }
      hooks.frame?.(t, ctx)
    },
  }
}

/** подпись с.о. над атомом c — выше соседей, что стоят над ним (иначе ложится на их шарики) */
function liftOx(c: Atom, others: readonly Atom[], halfW = 0.34): void {
  let need = 0
  for (const o of others) {
    if (o === c || o.a < 0.05 || o.y <= c.y || Math.abs(o.x - c.x) > o.r + halfW) continue
    need = Math.max(need, o.y + o.r + 0.06 - (c.y + c.r + 0.16))
  }
  c.oxDy = need
}

/** заряд иона для скобок: «SO₄²⁻» → «2−» */
function qOf(f: string): string {
  const z = chargeOf(f)
  return z === 0 ? '' : (Math.abs(z) === 1 ? '' : String(Math.abs(z))) + (z > 0 ? '+' : '−')
}

const gen: SceneGenerator = (S, sc, T) => buildProton(S, sc, T)
export default gen
