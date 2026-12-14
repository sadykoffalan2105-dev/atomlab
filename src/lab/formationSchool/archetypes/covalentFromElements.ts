// Архетип covalentFromElements (director §3.2, эталоны scenes/co2.ts и scenes/nh3.ts): молекулярное вещество из
// простых — сцены группы G02. Три уровня по очереди: шарики (кусочек твёрдого вещества / молекулы / капля по focus.sources,
// связи рвутся) → электроны (полные схемы центра и лигандов, «2, 8, <b>6</b>», возбуждение — пара распаривается;
// лиганды подъезжают, общие пары по одной, донорно-акцепторная — пара донора уезжает целиком; смещение пар к более
// электроотрицательному атому, δ+ / δ−, значения ЭО) → вещество (модель карточки с настоящим углом, неподелённые пары
// «лепестками», итог: газ / жидкость / молекулярный кристалл по final).
// Всё — из сценария: focus (center, ligands, sources, excitation, pairs, shift, lonePairs, shape, angle, dipole,
// oddElectron), final, шаги, labels, unique.beat. Общие механизмы уникального момента — таблица BEATS; особое — в
// scenes/<id>.ts через buildCovalent(S, sc, T, hooks). Клетка P₄O₁₀ (shape: cage) — своя ветка buildCage.
import { D, P, clamp, elStyle, lerp, plural, rad, rot3, seg, shellsOf, win } from '../engine'
import type { Atom, FreeLabel, L10n, Scenario, SceneGenerator, SceneRuntime, Stage, Stick, Timeline, Vec2 } from '../engine'
import { covalentRadiusPm, getElement } from '../../../chemistry/data/atomicData'
import type { ElementSymbol } from '../../../chemistry/data/atomicData'
import { labelBig, labelShells, schemeAtom } from '../acts/atoms'
import type { EGroup, SchemeAtom } from '../acts/atoms'
import { dativePair, lonePetals, oddElectron, sharedPairs, toModel } from '../acts/covalent'
import type { DativePair, LonePetals, ModelSpec, OddElectron, SharedPairs, ToModel } from '../acts/covalent'
import { angleMark, hBond, stateMark } from '../acts/marks'
import type { HBond, StateMark } from '../acts/marks'
import { flame, flash, puffs } from '../acts/props'
import { sparkFlash } from '../acts/energy'
import type { SparkFlash } from '../acts/energy'
import type { Flame, Flash, Puffs } from '../acts/props'
import { fumingBottle } from '../acts/props2'
import type { FumingBottle } from '../acts/props2'
import { num } from '../acts/_util'
import { FIT, gas, hfZigzag, liquid, molModel, molecularCrystal } from '../structures'
import type { Gas, MolModel, Struct } from '../structures'
import { buildCage } from './_covalentCage'

// ================================================================ данные сценария
export type CovAtomSpec = { el: string; mode: 'full' | 'core' | 'valence'; shells: number[]; n: number }
export type CovSource = { f: string; kind: 'solid' | 'molecule' | 'liquid'; bondOrder?: number }
export type CovFocus = {
  center: CovAtomSpec
  ligands: CovAtomSpec[]
  sources: CovSource[]
  excitation: { el: string; unpaired: number } | null
  pairs: Array<{ a: string; b: string; order: number; count: number; donor: string | null }>
  shift: { to: string; dEN: number }
  lonePairs: { center: number; ligand: number }
  shape: 'diatomic' | 'linear' | 'bent' | 'pyramid' | 'triangle' | 'tetrahedron' | 'cage'
  angle: number | null
  dipole: 'none' | 'molecule'
  oddElectron: string | null
}
export type CovFinal = { kind: 'gas' | 'liquid' | 'molecularCrystal'; molecule?: string; count?: number; hbonds?: boolean; packing?: string; associates?: string; tint?: string }

const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })

// ================================================================ уникальные моменты: общие механизмы
export type CovBeat = {
  /** «Форма»: рядом — молекула-сравнение (её карточка): угол / длина связи / «двойник» */
  compare?: { id: string }
  /** «Форма»: к молекуле подходят ещё две — зигзаг с пунктиром водородных связей (HF) */
  zigzag?: boolean
  /** «Форма»: рядом обратимая реакция 2HI ⇄ H₂ + I₂ (молекулы распадаются и собираются) */
  reversible?: { back: string[] }
  /** «Итог»: рядом с газом на 1,5 с появляется бурая молекула (NO → NO₂ на воздухе) */
  airProduct?: { id: string; tint: number }
  /** «Итог»: белый туман / дым над газом (HCl во влажном воздухе, дым P₂O₅); bottle — туман над открытой склянкой
   *  с этой подписью: газ встречает пары воды воздуха, в тумане — капельки кислоты (ревью О3) */
  fog?: { color: number; smoke?: boolean; bottle?: string }
  /** реагенты: вспышка искры / электрического разряда между реагентами (label null — подпись по умолчанию: разряд) */
  spark?: { label: L10n | null }
  /** реагенты: пламя над твёрдым веществом (цвет) или яркая вспышка (горение фосфора) */
  burn?: { color: number; flash?: boolean }
}
const BEATS: Readonly<Record<string, CovBeat>> = {
  rottenEgg92: { compare: { id: 'h2o' } },
  longerThanHCl: { compare: { id: 'hcl' } },
  twinOfCO2: { compare: { id: 'co2' } },
  hbondZigzagHF: { zigzag: true },
  reversibleHI: { reversible: { back: ['tb_h2', 'tb_i2'] } },
  oddElectronNO: { spark: { label: null }, airProduct: { id: 'no2', tint: 0xa0522d } },
  bent1045: { spark: { label: L3('искра', 'uchqun', 'spark') } },
  tetraSiF4: { burn: { color: 0xffe08a } },
  pairShiftCl: { fog: { color: 0xdfe6ee, bottle: 'HCl' } },
  excitedS4: { burn: { color: 0x4f7dff } },
  whiteSmokeP: { burn: { color: 0xfff2c0, flash: true }, fog: { color: 0xf2f2f2, smoke: true } },
}

// ================================================================ подписи
/** «4 неспаренных электрона» */
const unpairedN = (n: number): L10n => L3(`${n} ${plural(n, 'неспаренный электрон', 'неспаренных электрона', 'неспаренных электронов')}`,
  `${n} ta juftlashmagan elektron`, `${n} unpaired electron${n === 1 ? '' : 's'}`)
/** ЭО по Полингу (atomicData) — «3,44» */
const enOf = (el: string): number => getElement(el as ElementSymbol).electronegativity ?? 2
const cov = (el: string): number => { try { return covalentRadiusPm(el as ElementSymbol) / 100 } catch { return 0.75 } }
const v3s = (a: readonly number[], b: readonly number[]): number[] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const v3a = (a: readonly number[], b: readonly number[]): number[] => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const v3d = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const v3x = (a: readonly number[], b: readonly number[]): number[] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const v3n = (a: readonly number[]): number[] => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
/** радиус шарика реагента */
const rR = (el: string): number => Math.min(0.62, elStyle(el).r)
const BOND_CH: Record<number, string> = { 1: '–', 2: '=', 3: '≡' }

// ================================================================ раскладка внешних электронов
/** связь атома: направление (°) и сколько своих электронов он в неё даёт */
export type BondSlot = { dir: number; own: number }
export type ELayout = {
  spec: EGroup[]
  /** номера электронов каждой связи (по порядку bonds) */
  bondE: number[][]
  /** неподелённые пары и неспаренный «лишний» электрон (NO) */
  lone: Array<[number, number]>
  odd: number[]
  /** возбуждение: электроны i, j до него — пара в направлении mid (°) */
  ex: { i: number; j: number; mid: number } | null
}
const SPREAD: Record<number, number[]> = { 1: [0], 2: [22, -22], 3: [38, 0, -38] }
const wrap = (d: number): number => ((d % 360) + 540) % 360 - 180

/**
 * Внешние электроны атома: свои электроны связей — к партнёрам (кратная связь — веером), неподелённые пары и нечётный
 * электрон — в самом широком промежутке между связями (нечётный — выше всех); excite — пара, которая распаривается
 * (два соседних по кольцу электрона связей с самым маленьким промежутком).
 */
export function layout(nOuter: number, bonds: readonly BondSlot[], odd: number, excite: boolean): ELayout {
  const spec: EGroup[] = [], bondE: number[][] = []
  let k = 0
  for (const b of bonds) {
    const ids: number[] = []
    for (const d of SPREAD[b.own] ?? []) { spec.push({ a: b.dir + d, n: 1 }); ids.push(k++) }
    bondE.push(ids)
  }
  const own = bonds.reduce((s, b) => s + b.own, 0), lp = (nOuter - own - odd) / 2
  console.assert(Number.isInteger(lp) && lp >= 0, `covalent: ${nOuter} внешних e⁻ не раскладываются на связи (${own}) и пары`)
  // самый широкий промежуток между направлениями связей
  const dirs = bonds.map((b) => ((b.dir % 360) + 360) % 360).sort((a, b) => a - b)
  let phi = 90, gap = 360
  if (dirs.length) {
    gap = -1
    dirs.forEach((d, i) => {
      const nx = i + 1 < dirs.length ? dirs[i + 1] : dirs[0] + 360, g = nx - d
      if (g > gap) { gap = g; phi = d + g / 2 }
    })
  }
  const items = lp + odd, step = dirs.length <= 1 ? 90 : Math.min(90, gap / (items + 1))
  const angs = Array.from({ length: items }, (_, i) => phi + (i - (items - 1) / 2) * step)
  const oddAt = odd ? angs.reduce((b, a, i) => (Math.sin(rad(a)) > Math.sin(rad(angs[b])) ? i : b), 0) : -1
  const lone: Array<[number, number]> = [], oddE: number[] = []
  angs.forEach((a, i) => {
    if (i === oddAt) { spec.push({ a, n: 1 }); oddE.push(k++) } else { spec.push({ a, n: 2 }); lone.push([k, k + 1]); k += 2 }
  })
  let ex: ELayout['ex'] = null
  if (excite) {
    const be = bondE.flat().map((i) => ({ i, a: spec[i].a })).sort((x, y) => ((x.a % 360) + 360) % 360 - ((y.a % 360) + 360) % 360)
    let best = Infinity
    be.forEach((x, n) => {
      const y = be[(n + 1) % be.length], g = ((y.a - x.a) % 360 + 360) % 360
      if (be.length > 1 && g < best) { best = g; ex = { i: x.i, j: y.i, mid: x.a + g / 2 } }
    })
  }
  return { spec, bondE, lone, odd: oddE, ex }
}
/**
 * Модель карточки, повёрнутая как схема: у уголка биссектриса вниз (лиганды 0 и 1 — внизу слева и справа), у тетраэдра
 * лиганды 0 и 1 вверху слева и справа, у линейной и двухатомной — ось x (лиганд 0 слева; flip — у двухатомной центр
 * справа); центр масс — в начале координат
 */
export function orientModel(m: MolModel, ci: number, li: readonly number[], shape: string, flip: boolean): MolModel {
  const c = m.atoms[ci].p, u = li.map((i) => v3n(v3s(m.atoms[i].p, c)))
  let xA: number[], yA: number[]
  if ((shape === 'bent' || shape === 'tetrahedron') && u.length >= 2) {
    const bis = v3n(v3a(u[0], u[1]))
    yA = shape === 'bent' ? bis.map((x) => -x) : bis
    xA = v3n(v3s(u[1], u[0]))
  } else {
    xA = u.length >= 2 ? v3n(v3s(u[1], u[0])) : flip ? u[0].map((x) => -x) : u[0]
    yA = v3n(v3x([0, 0, 1], xA)); if (Math.hypot(yA[0], yA[1], yA[2]) < 0.5) yA = v3n(v3x([0, 1, 0], xA))
  }
  xA = v3n(v3s(xA, yA.map((y) => y * v3d(xA, yA))))
  const zA = v3x(xA, yA)
  const P = m.atoms.map((a) => { const q = v3s(a.p, c); return [v3d(q, xA), v3d(q, yA), v3d(q, zA)] })
  const cm = [0, 1, 2].map((k) => P.reduce((sum, p) => sum + p[k], 0) / P.length)
  return { ...m, atoms: m.atoms.map((a, i) => ({ el: a.el, p: [P[i][0] - cm[0], P[i][1] - cm[1], P[i][2] - cm[2]] as [number, number, number] })) }
}

/** направление (°) подписи δ у схемы: дальше всего от своих электронов (и от первого слоя — вверху и внизу — у полных схем) */
export function freeDir(angs: readonly number[], inner: boolean): number {
  let best = 0, bs = -1
  for (let d = 0; d < 360; d += 5) {
    let m = Math.min(360, ...angs.map((a) => Math.abs(wrap(a - d))))
    if (inner) m = Math.min(m, Math.abs(wrap(90 - d)) + 12, Math.abs(wrap(270 - d)) + 12)
    if (m > bs + 0.01) { bs = m; best = d }
  }
  return best
}
/** неспаренных у атома в основном состоянии (школьная схема: s², затем p по одному) */
const groundSingles = (n: number): number => [0, 1, 0, 1, 2, 3, 2, 1, 0][n] ?? 0

// ================================================================ контекст и хуки
export type CovLig = { sa: SchemeAtom; dir: number; d: [number, number]; order: number; dative: boolean; lay: ELayout }
export type CovCtx = {
  S: Stage
  sc: Scenario
  T: Timeline
  f: CovFocus
  fin: CovFinal
  beat: CovBeat
  center: SchemeAtom
  ligs: CovLig[]
  pairs: SharedPairs[]
  dat: DativePair | null
  model: MolModel
  tm: ToModel
  /** поза модели на кадре t (центр, поворот) */
  posePose(t: number): { c: number[]; yaw: number; pitch: number }
}
export type CovHooks = {
  beat?: CovBeat
  setup?(c: CovCtx): void
  frame?(t: number, c: CovCtx): void
}

// ================================================================ генератор
export function buildCovalent(S: Stage, sc: Scenario, T: Timeline, hooks: CovHooks = {}): SceneRuntime {
  const f = sc.focus as unknown as CovFocus
  const fin = sc.final as unknown as CovFinal
  if (f.shape === 'cage') return buildCage(S, sc, T)
  const beat: CovBeat = { ...(BEATS[sc.unique.beat] ?? {}), ...hooks.beat }
  console.assert(['reactants', 'shells', 'pairs', 'polar', 'shape', 'final'].every((id) => T.has(id)), `${sc.id}: шаги архетипа`)
  const C = f.center, Lg = f.ligands[0], nL = Lg.n
  const pr = f.pairs[0], dativeFromLig = !!pr.donor && pr.donor === Lg.el, dativeFromCen = !!pr.donor && pr.donor === C.el
  const nNormal = pr.order - (pr.donor ? 1 : 0)
  console.assert(shellsOf(C.el).join() === C.shells.join() && shellsOf(Lg.el).join() === Lg.shells.join(), `${sc.id}: слои атомов = CONTRACT §2`)
  console.assert(pr.count === nL && f.ligands.length === 1, `${sc.id}: пар ${pr.count} на ${nL} лигандов`)

  // ---------------------------------------------------------------- места на уровне «электроны»
  const startsWithCenter = sc.formula.startsWith(C.el) && !sc.formula.startsWith(Lg.el + (Lg.el.length === 1 ? '' : ''))
  const DIRS: Record<string, number[]> = {
    diatomic: [startsWithCenter ? 0 : 180], linear: [180, 0], bent: [230, 310], pyramid: [180, 0, 270], triangle: [90, 210, 330],
    tetrahedron: [145, 35, 215, 325],
  }
  const dirs = DIRS[f.shape] ?? DIRS.linear
  console.assert(dirs.length === nL, `${sc.id}: форма ${f.shape} — ${dirs.length} лигандов, в focus ${nL}`)
  const oddC = f.oddElectron === C.el ? 1 : 0, oddL = f.oddElectron === Lg.el ? 1 : 0
  const excite = !!f.excitation && f.excitation.el === C.el
  const cBonds: BondSlot[] = dirs.map((d) => ({ dir: d, own: nNormal }))
  const cLay = layout(C.shells.at(-1)!, cBonds, oddC, excite)
  const center = schemeAtom(S, C.el, { mode: C.mode, spec: cLay.spec })
  const Rc = center.R
  const ligs: CovLig[] = dirs.map((dir) => {
    const back = dir + 180
    const lay = layout(Lg.shells.at(-1)!, [{ dir: back, own: nNormal }], oddL, false)
    const sa = schemeAtom(S, Lg.el, { mode: Lg.mode, spec: lay.spec })
    const dC = Rc + sa.R - (0.42 * Math.min(Rc, sa.R) + 0.05)
    return { sa, dir, d: [dC + 1.25, dC], order: pr.order, dative: !!pr.donor, lay }
  })
  // счёт: неподелённые пары = focus.lonePairs; у центра после связей 8 (у H — 2), если не расширенный слой
  console.assert(cLay.lone.length === f.lonePairs.center && ligs.every((l) => l.lay.lone.length === f.lonePairs.ligand + (dativeFromLig ? 1 : 0)),
    `${sc.id}: неподелённых пар у центра ${cLay.lone.length}, у лиганда ${ligs[0].lay.lone.length}`)
  if (excite) console.assert(cLay.bondE.flat().length === f.excitation!.unpaired && groundSingles(C.shells.at(-1)!) === f.excitation!.unpaired - 2,
    `${sc.id}: возбуждение — ${f.excitation!.unpaired} неспаренных`)
  const shared = (sa: SchemeAtom, lay: ELayout, nb: number): number => 2 * (nb * nNormal + (pr.donor ? nb : 0)) + 2 * lay.lone.length + lay.odd.length - (sa === center && dativeFromCen ? 2 : 0) - (sa !== center && dativeFromLig ? 2 : 0)
  const cCount = shared(center, cLay, nL), lCount = shared(ligs[0].sa, ligs[0].lay, 1)
  const target = (el: string): number => (el === 'H' ? 2 : 8)
  console.assert(lCount === target(Lg.el) && (cCount === target(C.el) || cCount === 7 || cCount > 8), `${sc.id}: после связей у лиганда ${lCount}, у центра ${cCount}`)

  const diat = f.shape === 'diatomic'
  const inner = (a: CovAtomSpec): boolean => a.mode === 'full' && a.shells.length > 1
  const dqC = freeDir(cLay.spec.map((g) => g.a), inner(C)), dqL = ligs.map((L) => freeDir(L.lay.spec.map((g) => g.a), inner(Lg)))
  const cy0 = f.shape === 'bent' ? 0.15 + 0.5 * ligs[0].d[1] * Math.sin(rad(50)) : 0.3
  /** положения центра и лигандов: k — 0 далеко (схемы), 1 — рядом (общие пары) */
  const place = (k: number): { c: Vec2; l: Vec2[] } => {
    if (diat) {
      const L = ligs[0], d = lerp(Math.max(6.4, L.d[0] + 1.2), L.d[1], k), ux = Math.cos(rad(L.dir))
      return { c: [-ux * d / 2, cy0], l: [[ux * d / 2, cy0]] }
    }
    return { c: [0, cy0], l: ligs.map((L) => { const d = lerp(L.d[0], L.d[1], k); return [Math.cos(rad(L.dir)) * d, cy0 + Math.sin(rad(L.dir)) * d] }) }
  }
  // zoom: всё (с кольцами и подписями) между шапкой и подписью шага
  const subUpC = f.shape === 'bent' || f.shape === 'tetrahedron'
  const fitZoom = (k: number): number => {
    const p = place(k)
    let x1 = 0, y0 = 0, y1 = 0
    const box = (q: Vec2, R: number, up: boolean, lab: boolean): void => {
      x1 = Math.max(x1, Math.abs(q[0]) + R + (lab ? 0.2 : 0))
      y1 = Math.max(y1, q[1] + R + (lab && up ? 1.15 : 0)); y0 = Math.min(y0, q[1] - R - (lab && !up ? 1.15 : 0))
    }
    box(p.c, Rc, subUpC, true)
    p.l.forEach((q, i) => box(q, ligs[i].sa.R, false, true))
    return clamp(Math.min(8.9 / x1, 3.2 / Math.max(0.1, y1), 3.65 / Math.max(0.1, -y0)), 0.55, 1.2)
  }
  const ZF = fitZoom(0), ZC = Math.max(ZF, fitZoom(1))

  // ---------------------------------------------------------------- общие пары, донорно-акцепторная, полярность
  const enC = enOf(C.el), enL = enOf(Lg.el), toLig = enL > enC
  const crowded = Lg.mode === 'valence' && f.lonePairs.ligand >= 3
  const dEN = Math.abs(f.shift?.dEN ?? Math.abs(enL - enC)), amount = clamp(0.19 * dEN, 0.03, 0.24), polarOn = dEN >= 0.1
  const pT = T.dur('pairs'), nTotal = nL * nNormal + (pr.donor ? nL : 0)
  const t0P = 1.7, tEndP = pT - 1.75
  const nDat = pr.donor ? 1.2 : 0
  const stride = nTotal > 1 ? clamp((tEndP - t0P - (pr.donor ? 1.2 : 0.9)) / (nTotal - 1), 0.5, 1.35) : 0
  const move = Math.min(0.9, Math.max(0.8, stride))
  const pairs: SharedPairs[] = ligs.map((L, i) => sharedPairs(S, T, {
    a: center, b: L.sa, order: nNormal as 1 | 2 | 3, dir: L.dir,
    ea: cLay.bondE[i].map((j) => center.es[j]), eb: L.lay.bondE[0].map((j) => L.sa.es[j]),
    start: { step: 'pairs', at: t0P + i * nNormal * stride }, move, gap: Math.max(-0.4, stride - move),
    offset: pr.donor ? -0.19 : 0,
    shift: { to: toLig ? 'b' : 'a', at: { step: 'polar', at: 1.1 }, amount, partial: polarOn && !crowded },
  }))
  let dat: DativePair | null = null
  if (pr.donor) {
    const L = ligs[0], donor = dativeFromLig ? L.sa : center, acc = dativeFromLig ? center : L.sa
    dat = dativePair(S, T, {
      donor, acceptor: acc, dir: dativeFromLig ? L.dir + 180 : L.dir,
      start: { step: 'pairs', at: t0P + (nTotal - 1) * stride }, move: nDat, offset: -0.37,
      chip: sc.labels?.donor ?? P.dative(), chipUntil: { step: 'polar', at: 0.2 }, chipAt: -2.25,
      shift: { to: (toLig === dativeFromLig) ? 'donor' : 'acceptor', at: { step: 'polar', at: 1.1 }, amount },
    })
    console.assert(dat.t1 <= T.end('pairs', -0.9), `${sc.id}: донорно-акцепторная пара не успевает за шаг pairs`)
  }
  const lastPair = dat ? dat.t1 : Math.max(...pairs.map((p) => p.t1))
  console.assert(lastPair <= T.end('pairs', -0.5), `${sc.id}: общие пары не успевают за шаг pairs`)
  const odd: OddElectron | null = f.oddElectron
    ? oddElectron(S, T, (oddC ? center.es[cLay.odd[0]] : ligs[0].sa.es[ligs[0].lay.odd[0]]), {
      at: lastPair - T.at('pairs') > 0 ? { step: 'pairs', at: lastPair - T.at('pairs') + 0.5 } : { step: 'pairs', at: 3 },
      until: { step: 'shape', at: T.dur('shape') - 0.2 }, label: sc.labels?.odd ?? P.oddElectron(), dy: 0.75,
    })
    : null

  // ---------------------------------------------------------------- модель (карточка) и переход «схема → модель»
  const orders = f.shape === 'diatomic' ? [pr.order] : undefined
  const model0 = molModel(sc.id, { orders })
  const mC = model0.atoms.findIndex((a) => a.el === C.el)
  const mL = model0.atoms.map((a, i) => ({ a, i })).filter((x) => x.i !== mC && x.a.el === Lg.el).map((x) => x.i)
  console.assert(mC >= 0 && mL.length === nL && model0.atoms.length === nL + 1, `${sc.id}: в модели карточки ${model0.atoms.length} атомов`)
  // поворот модели как у схемы: центр в начале, у уголка биссектриса вниз (лиганды внизу слева и справа), у линейной и
  // двухатомной — ось x (лиганд 0 слева), у тетраэдра — два лиганда вверху слева и справа
  const model = orientModel(model0, mC, mL, f.shape, diat && !startsWithCenter)
  const bentLike = f.shape === 'bent' || f.shape === 'pyramid'
  const yawAmp = f.shape === 'tetrahedron' ? 0 : bentLike ? 0.55 : 0.85
  const pitch0 = f.shape === 'tetrahedron' ? 0.3 : bentLike ? 0.12 : 0.2
  const MC = [0, 0.15, 0]
  const posePose = (t: number): { c: number[]; yaw: number; pitch: number } => {
    const tl = Math.max(0, T.local(t, 'shape') - 1.2)
    const yaw = f.shape === 'tetrahedron' ? -0.62 + 0.22 * Math.sin(tl * 0.6) : yawAmp * Math.sin(tl * 0.6)
    return { c: MC, yaw, pitch: pitch0 }
  }
  // схема → модель: каждый лиганд схемы — к ближайшему по направлению лиганду модели (в позе начала шага)
  const p0 = posePose(T.at('shape') + 1.2)
  const proj = (i: number): Vec2 => { const q = rot3(model.atoms[i].p, p0.yaw, p0.pitch); return [q[0], q[1]] }
  const order: number[] = []
  const free = [...mL]
  ligs.forEach((L) => {
    let bi = 0, bd = Infinity
    free.forEach((m, k) => { const q = proj(m), dd = Math.abs(wrap(Math.atan2(q[1], q[0]) * 180 / Math.PI - L.dir)); if (dd < bd) { bd = dd; bi = k } })
    order.push(free.splice(bi, 1)[0])
  })
  const mAtoms: Atom[] = model.atoms.map(() => center.atom)
  order.forEach((m, i) => { mAtoms[m] = ligs[i].sa.atom })
  const spec: ModelSpec = { atoms: model.atoms, bonds: model.bonds, angle: model.angle }
  const tm = toModel(S, mAtoms, spec, { angle: f.shape !== 'diatomic' && f.shape !== 'linear' })
  const ZM = clamp(3.7 / model.R, 1.15, 2.1)
  // неподелённые пары центра — «лепестки» против биссектрисы связей (две — ещё и из плоскости молекулы)
  let petals: LonePetals | null = null
  if (bentLike && cLay.lone.length) {
    const dd = cLay.lone.length === 1 ? [[0, 1, 0]] : [[0, 0.58, 0.82], [0, 0.58, -0.82]]
    petals = lonePetals(S, { atom: center.atom, dirs: dd, es: cLay.lone.map(([i, j]) => [center.es[i], center.es[j]]) })
  }
  const formula = (() => {
    const sym = (el: string): string => el
    const ch = BOND_CH[pr.order] ?? '–'
    if (diat) return startsWithCenter ? `${sym(C.el)}${ch}${sym(Lg.el)}` : `${sym(Lg.el)}${ch}${sym(C.el)}`
    if (f.shape === 'linear') return `${Lg.el}${ch}${C.el}${ch}${Lg.el}`
    return ''
  })()
  const formLab = formula ? S.label(formula, { size: 34 }) : null

  // ---------------------------------------------------------------- реагенты (шарики)
  type Grp = { el: string; src: CovSource; balls: Atom[]; pos: Vec2[]; used: Array<{ sa: SchemeAtom; at: number }>; sticks: Array<{ s: Stick }>; c: Vec2; lab: FreeLabel; minY: number; maxX: number; minX: number }
  const groups: Grp[] = []
  const eqOrder = f.sources.map((s) => s).sort((a, b) => sc.equation.text.indexOf(a.f) - sc.equation.text.indexOf(b.f))
  const needC = [center], needL = ligs.map((l) => l.sa)
  eqOrder.forEach((src, gi) => {
    const el = src.f.replace(/[₀-₉]/g, '')
    const need = el === C.el ? needC : needL
    const cx = gi === 0 ? -3.7 : 3.4, pos: Vec2[] = [], bonds: Array<[number, number, number]> = []
    // шарики реагентов не крупнее 0,62: у иода, брома, кремния кусочек иначе не помещается в кадр
    const r = rR(el), sh = r / elStyle(el).r
    if (src.kind === 'molecule') {
      // двухатомные молекулы стопкой (как H₂ в эталоне NH₃)
      const dm = D((cov(el) * 2) * (src.bondOrder === 3 ? 0.78 : src.bondOrder === 2 ? 0.87 : 1)) * sh
      const nm = Math.max(1, Math.ceil(need.length / 2))
      for (let m = 0; m < nm; m++) {
        const y = 0.2 + ((nm - 1) / 2 - m) * 1.45, x = cx + (nm > 1 && m % 2 ? 0.55 : 0)
        pos.push([x - dm / 2, y], [x + dm / 2, y]); bonds.push([2 * m, 2 * m + 1, src.bondOrder ?? 1])
      }
    } else if (src.kind === 'liquid') {
      // капля брома: четыре молекулы рядом, чуть покачиваются
      const dm = D(cov(el) * 2) * sh * 0.85
      for (const [x, y, an] of [[-0.95, 0.85, 0.4], [1.05, 1.0, -0.8], [-0.75, -0.85, -0.3], [1.2, -0.7, 0.9]]) {
        const i = pos.length
        pos.push([cx + 0.2 + x - Math.cos(an) * dm / 2, 0.2 + y - Math.sin(an) * dm / 2], [cx + 0.2 + x + Math.cos(an) * dm / 2, 0.2 + y + Math.sin(an) * dm / 2]); bonds.push([i, i + 1, 1])
      }
    } else if (el === 'I') {
      // кристаллик иода: молекулы I₂ «ёлочкой», два ряда по две
      const dm = D(cov(el) * 2) * sh * 0.9
      for (let rr = 0; rr < 2; rr++) for (let c = 0; c < 2; c++) {
        const i = pos.length, x = cx + 0.4 + (c - 0.5) * 2.2, y = 0.2 + (rr ? -0.9 : 0.9), a = (c ? -1 : 1) * 0.6
        pos.push([x - Math.cos(a) * dm / 2, y - Math.sin(a) * dm / 2], [x + Math.cos(a) * dm / 2, y + Math.sin(a) * dm / 2]); bonds.push([i, i + 1, 1])
      }
    } else if (el === 'C') {
      // уголь: шестиугольник, как слой графита (эталон CO₂)
      const dd = D(1.42)
      for (let i = 0; i < 6; i++) { pos.push([cx + dd * Math.cos(rad(60 * i)), 0.15 + dd * Math.sin(rad(60 * i))]); bonds.push([i, (i + 1) % 6, 1]) }
    } else if (el === 'S') {
      // сера: кольцо-«корона» S₈ (атомы поочерёдно выше и ниже)
      for (let i = 0; i < 8; i++) { const a = Math.PI + (i * Math.PI) / 4; pos.push([cx + 0.4 + Math.cos(a) * 2.0, 0.2 + Math.sin(a) * 1.0 + (i % 2 ? 0.16 : -0.16)]); bonds.push([i, (i + 1) % 8, 1]) }
    } else {
      // кусочек кремния / фосфора: плотная горстка
      const dd = 2 * r * 0.97
      for (const [x, y] of [[0, 0], [dd, 0], [-dd, 0], [dd / 2, dd * 0.87], [-dd / 2, dd * 0.87], [dd / 2, -dd * 0.87], [-dd / 2, -dd * 0.87]]) pos.push([cx + x, 0.2 + y])
    }
    // какие атомы станут главными: ближние к середине кадра (у молекул — оба атома молекулы по очереди)
    const idx = pos.map((p, i) => ({ i, k: src.kind === 'molecule' ? i : Math.abs(p[0]) + 0.3 * Math.abs(p[1] - 0.2) })).sort((a, b) => a.k - b.k).map((x) => x.i)
    const used = need.map((sa, k) => ({ sa, at: idx[k] }))
    const balls = pos.map((_, i) => used.find((u) => u.at === i)?.sa.atom ?? S.atom(el))
    const sticks = bonds.map(([i, j, o]) => ({ s: S.stick(balls[i], balls[j], o) }))
    const rl = sc.reactants.find((x) => x.f === src.f)
    const lab = S.label(rl?.label ?? src.f, { cls: 'muted', size: 17 })
    groups.push({ el, src, balls, pos, used, sticks, c: [cx, 0.2], lab, minY: Math.min(...pos.map((p) => p[1])) - r, maxX: Math.max(...pos.map((p) => p[0])) + r, minX: Math.min(...pos.map((p) => p[0])) - r })
  })
  const startOf = (sa: SchemeAtom): Vec2 => { for (const g of groups) { const u = g.used.find((x) => x.sa === sa); if (u) return g.pos[u.at] } return [0, 0] }
  const plus = S.label('+', { cls: 'big', size: 54 })
  const pool = S.glow(0xa0402a)

  // ---------------------------------------------------------------- подписи уровня «электроны»
  const count11 = sc.labels?.count11 ? S.label(sc.labels.count11, { cls: 'tag', size: 17 }) : null
  const each8 = sc.labels?.each8 ? S.label(sc.labels.each8, { cls: 'muted', size: 16 }) : null

  // ---------------------------------------------------------------- уникальные моменты: реквизит
  // сравнение (H₂S ↔ H₂O, HBr ↔ HCl, CS₂ ↔ CO₂): модель карточки, повёрнутая так же, как главная
  const cmp = beat.compare ? (() => {
    const m = molModel(beat.compare.id), ci = m.atoms.length === 2 ? (m.atoms[0].el === 'H' ? 1 : 0) : m.atoms.findIndex((_, i) => m.bonds.filter((b) => b[0] === i || b[1] === i).length > 1)
    const li = m.atoms.map((_, i) => i).filter((i) => i !== ci)
    return orientModel(m, ci, li, m.atoms.length === 2 ? 'diatomic' : f.shape, m.atoms.length === 2 && !startsWithCenter)
  })() : null
  const cmpAtoms = cmp ? cmp.atoms.map((a) => S.atom(a.el)) : []
  const cmpSticks = cmp ? cmp.bonds.map(([i, j, o]) => S.stick(cmpAtoms[i], cmpAtoms[j], o || 1)) : []
  const cmpArc = cmp?.angle && cmp.angle.deg < 179 ? angleMark(S, cmpAtoms[cmp.angle.c], cmpAtoms[cmp.angle.p], cmpAtoms[cmp.angle.q], cmp.angle.text) : null
  const cmpLab = cmp ? S.label(cmp.f, { cls: 'muted', size: 22 }) : null
  const mainLab = cmp ? S.label(model.f, { size: 22 }) : null
  // HF: зигзаг (HF)₃ — главная молекула становится средней, ещё две подходят по бокам; пунктир водородных связей
  const zz = beat.zigzag ? hfZigzag(3, sc.id) : null
  const mainF = center.el === 'F' ? center.atom : ligs[0].sa.atom, mainH = center.el === 'F' ? ligs[0].sa.atom : center.atom
  const zzAtoms: Atom[] = zz ? zz.atoms.map((a, i) => (i === 2 ? mainF : i === 3 ? mainH : S.atom(a.el))) : []
  const zzSticks: Stick[] = zz ? zz.bonds.filter(([i, j, o]) => o > 0 && !(i === 2 && j === 3)).map(([i, j, o]) => S.stick(zzAtoms[i], zzAtoms[j], o)) : []
  const zzHb: HBond[] = zz ? [hBond(S, zzAtoms[1], zzAtoms[2], { label: true }), hBond(S, zzAtoms[3], zzAtoms[4])] : []
  const zzHalf = zz ? [Math.max(...zz.atoms.map((a) => Math.abs(a.p[0]) + elStyle(a.el).r)), Math.max(...zz.atoms.map((a) => Math.abs(a.p[1]) + elStyle(a.el).r))] : [1, 1]
  // HI: 2HI ⇄ H₂ + I₂ — главная молекула и ещё одна HI слева, H₂ и I₂ справа
  const alongX = (m: MolModel): MolModel => orientModel(m, 0, [1], 'diatomic', false)
  const rev = beat.reversible ? {
    hi: [alongX(molModel(sc.id, { orders }))].map((m) => ({ m, at: m.atoms.map((a) => S.atom(a.el)) })),
    back: beat.reversible.back.map((id) => alongX(molModel(id))).map((m) => ({ m, at: m.atoms.map((a) => S.atom(a.el)) })),
    mark: stateMark(S, 'eq', { size: 40 }) as StateMark,
  } : null
  const revSticks = rev ? [...rev.hi, ...rev.back].map((x) => x.m.bonds.map(([i, j, o]) => S.stick(x.at[i], x.at[j], o || 1))) : []
  // куда уезжает главная молекула и какой нужен масштаб, чтобы всё влезло между шапкой и подписью
  const beatShift: Vec2 = cmp ? [2.5, 0] : rev ? [-2.4, 1.05] : [0, 0]
  const ZB = cmp ? Math.min(ZM, 7.2 / (2.5 + Math.max(model.R, cmp.R)), 2.7 / Math.max(model.R, cmp.R))
    : rev ? Math.min(ZM, 7.4 / (2.9 + rev.back[1].m.R), 2.6 / (1.05 + Math.max(rev.back[0].m.R, model.R)))
      : zz ? Math.min(ZM, 6.9 / zzHalf[0], 2.5 / zzHalf[1]) : ZM
  // итог: бурая молекула на воздухе, туман / дым, пламя у реагентов
  const air = beat.airProduct ? molModel(beat.airProduct.id) : null
  const airAtoms = air ? air.atoms.map((a) => S.atom(a.el)) : []
  const airSticks = air ? air.bonds.map(([i, j, o]) => S.stick(airAtoms[i], airAtoms[j], o || 1)) : []
  const airGlow = air ? S.glow(beat.airProduct!.tint) : null
  const airLab = air ? S.label(air.f, { cls: 'tag', size: 18 }) : null
  // туман HCl: на светлом фоне белёсые клубы не видны — серо-голубые и плотнее; подпись, что это (ревью О3)
  const mist = !!beat.fog && !beat.fog.smoke
  const bottle: FumingBottle | null = beat.fog?.bottle ? fumingBottle(S, { label: beat.fog.bottle }) : null
  const fog: Puffs | null = beat.fog && !bottle ? puffs(S, { kind: beat.fog.smoke ? 'smoke' : 'vapor', color: mist && S.theme !== 'dark' ? 0xa9b7c9 : beat.fog.color, n: 8, seed: 5, size: 1.4, alpha: mist ? 1.5 : 1 }) : null
  const fogLab = mist ? S.label(L3('туман — капельки кислоты', 'tuman — kislota tomchilari', 'mist — droplets of acid'), { cls: 'tag', size: 17 }) : null
  const fl: Flame | null = beat.burn && !beat.burn.flash ? flame(S, { color: beat.burn.color }) : null
  const fx: Flash | null = beat.burn?.flash ? flash(S, { color: beat.burn.color }) : null
  const spk: SparkFlash | null = beat.spark ? sparkFlash(S, { kind: 'discharge', at: [0, 0.2], size: 2.6, label: beat.spark.label ?? undefined }) : null

  // ---------------------------------------------------------------- итог
  const fk = fin.kind
  const gasSt: Gas | null = fk === 'gas' ? gas(S, beat.zigzag ? model : model, { n: fin.count ?? 6, associates: fin.associates === 'zigzag' ? 'zigzag' : undefined }) : null
  const bulk: Struct | null = fk === 'liquid' ? liquid(S, model, { hbonds: !!fin.hbonds })
    : fk === 'molecularCrystal' ? molecularCrystal(S, model, { packing: (fin.packing as 'rows') ?? 'rows' }) : null
  if (fin.tint && fk === 'gas') S.tint.color = fin.tint

  const ctx: CovCtx = { S, sc, T, f, fin, beat, center, ligs, pairs, dat, model, tm, posePose }
  hooks.setup?.(ctx)

  // ---------------------------------------------------------------- кадр
  const at = T.at
  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const kS = T.seg(t, 'shells', 0, 1.4), kA = T.seg(t, 'pairs', 0.4, 1.6), kM = T.seg(t, 'shape', 0, 1.4), kG = T.seg(t, 'final', 0, 1.4)
      const bulkK = bulk ? T.seg(t, 'final', 0.15, 1.2) : 0
      const zFin = fk === 'gas' ? FIT.gasZoom : FIT.zoom
      const kB = cmp || rev || zz ? T.seg(t, 'shape', 2.2, 3.2) * (1 - kG) : 0
      S.view.zoom = lerp(lerp(lerp(lerp(1.3, ZF, kS), ZC, kA), lerp(ZM, ZB, kB), kM), zFin, kG)
      const off = 1 - T.seg(t, 'shape', 0, 0.8)
      const fade = 1 - T.seg(t, 'shells', 0, 0.7)

      // --- реагенты: шарики, связи гаснут в начале shells; лишние атомы уезжают
      const appear = (gi: number): number => T.seg(t, 'reactants', 0.1 + 0.6 * gi, 0.9 + 0.6 * gi)
      groups.forEach((g, gi) => {
        const a = appear(gi), dir = g.c[0] < 0 ? -1 : 1
        g.balls.forEach((b, i) => {
          if (g.used.some((u) => u.sa.atom === b)) return
          const p = g.pos[i], wob = g.src.kind === 'liquid' ? 0.05 * Math.sin(t * 1.9 + i * 1.1) : 0
          b.at(p[0] + dir * 1.0 * (1 - fade) + wob, p[1] + wob * 0.6, -0.05 * i).set({ a: a * fade }); b.r = rR(g.el)
        })
        for (const x of g.sticks) x.s.a = a * (1 - T.seg(t, 'shells', 0, 0.5))
        g.lab.x = (g.minX + g.maxX) / 2; g.lab.y = g.minY - 0.55; g.lab.a = T.win(t, 'reactants', 1.0 + 0.6 * gi, 1.6 + 0.6 * gi, 5.5, 5.9)
        if (g.src.kind === 'liquid') { pool.x = g.c[0] + 0.2; pool.y = 0.4; pool.z = -1; pool.s = 4.6; pool.a = 0.3 * a * fade }
      })
      if (groups.length > 1) { plus.x = (groups[0].maxX + groups[1].minX) / 2; plus.y = 0.2; plus.a = T.win(t, 'reactants', 1.2, 1.7, 5.5, 5.9) * (spk ? 1 - T.win(t, 'reactants', 2.0, 2.3, 5.2, 5.6) : 1) }
      fl?.pose({ x: groups.find((g) => g.src.f.replace(/[₀-₉]/g, '') === C.el)?.c[0] ?? -3.7, y: 0.9, t, k: T.win(t, 'reactants', 2.2, 2.8, 5.3, 5.8), h: 1.9 })
      spk?.pose({ flash: T.pulse(t, 'reactants', 2.4, 3.4), k: T.win(t, 'reactants', 2.2, 2.7, 5.2, 5.7) })
      if (fx) {
        const g0 = groups.find((g) => g.src.f.replace(/[₀-₉]/g, '') === C.el) ?? groups[0]
        fx.pose({ x: g0.c[0], y: 0.4, f: T.win(t, 'reactants', 2.3, 2.6, 3.4, 4.2), size: 4.2 })
      }

      // --- главные атомы: шарик → схема (с места в реагентах), лиганды подъезжают
      const far = place(0), near = place(1), pc = [lerp(far.c[0], near.c[0], kA), lerp(far.c[1], near.c[1], kA)]
      const s0 = startOf(center)
      const kE = kS * off
      center.at(lerp(s0[0], pc[0], kS), lerp(s0[1], pc[1], kS)).view(kE, appear(groups.findIndex((g) => g.used.some((u) => u.sa === center))))
      const kR = 1 - seg(kS, 0, 0.5)
      center.atom.r -= (center.rBall - rR(C.el)) * kR
      ligs.forEach((L, i) => {
        const s = startOf(L.sa), q: Vec2 = [lerp(far.l[i][0], near.l[i][0], kA), lerp(far.l[i][1], near.l[i][1], kA)]
        L.sa.at(lerp(s[0], q[0], kS), lerp(s[1], q[1], kS)).view(kE, appear(groups.findIndex((g) => g.used.some((u) => u.sa === L.sa))))
        L.sa.atom.r -= (L.sa.rBall - rR(Lg.el)) * kR
      })
      // возбуждение: пара центра распаривается (0,8 с), подпись — «4 неспаренных электрона»
      const kEx = T.seg(t, 'shells', 3.3, 4.1)
      if (cLay.ex) {
        const ex = cLay.ex, dd = (0.15 / center.R) * 180 / Math.PI
        const ai = cLay.spec[ex.i].a, aj = cLay.spec[ex.j].a
        const lo = wrap(ai - ex.mid) < wrap(aj - ex.mid) ? ex.i : ex.j, hi = lo === ex.i ? ex.j : ex.i
        for (const [e, sgn] of [[lo, -1], [hi, 1]] as const) {
          const fa = cLay.spec[e].a, ga = ex.mid + sgn * dd
          center.es[e].ang = rad(ga + wrap(fa - ga) * kEx)
          center.es[e].go(center.eA)
        }
      }

      // --- подсветка внешних электронов (как в эталонах): центр, затем лиганды; при подсчёте — все
      const hC = T.pulse(t, 'shells', 2.6, 4.4), hL = T.pulse(t, 'shells', 4.0, 5.6), cnt = T.pulse(t, 'pairs', lastPair - T.at('pairs') + 0.2, lastPair - T.at('pairs') + 1.6) * 0.8
      center.hot(Math.max(hC, cnt)); ligs.forEach((L) => L.sa.hot(Math.max(hL, cnt)))
      if (cLay.ex) center.hot(T.pulse(t, 'shells', 3.1, 4.6), [cLay.ex.i, cLay.ex.j])

      // --- общие пары, донорно-акцепторная, нечётный электрон
      if (kM === 0) { center.atom.dqDir = dqC; ligs.forEach((L, i) => { L.sa.atom.dqDir = dqL[i] }) }
      pairs.forEach((p) => p.frame(t, off))
      dat?.frame(t, off)
      odd?.frame(t, off * (1 - kM))

      // --- подписи: слои → «8» → ЭО
      const early = t < at('polar', 0.1)
      const lblOuter = (sa: SchemeAtom, ex: boolean): string => sa.el === 'H' ? labelBig(S, 1, P.electronsWord(1))
        : labelShells(S, sa.shells, ex ? unpairedN(f.excitation!.unpaired) : P.outer(sa.shells.at(-1)!))
      const wS = win(t, at('shells', 2.0), at('shells', 2.6), at('pairs', 0.1), at('pairs', 0.5))
      const tCnt = lastPair - at('pairs') + 0.4
      const wCnt = win(t, at('pairs', tCnt), at('pairs', tCnt + 0.5), at('polar', -0.3), at('polar', 0))
      const wEN = T.win(t, 'polar', 0.5, 1.1, T.dur('polar') - 0.3, T.dur('polar'))
      const subs: Array<[SchemeAtom, boolean]> = [[center, true], ...ligs.map((L, i): [SchemeAtom, boolean] => [L.sa, ligLabel(i)])]
      center.atom.subUp = subUpC
      for (const [sa, show] of subs) {
        if (!show) continue
        const isC = sa === center
        if (early) {
          sa.sub(0, lblOuter(sa, isC && !!cLay.ex && kEx > 0.5), wS)
          const n = isC ? cCount : lCount
          const cntOk = !(isC && cCount > 8) && !(each8 && !isC) && !(each8 && isC)
          sa.sub(1, labelBig(S, n, P.electronsWord(n)), cntOk ? wCnt : 0)
        } else {
          const en = isC ? enC : enL
          sa.sub(0, `<b>${num(S, en.toFixed(2).replace('.', ','))}</b>` + (isC ? `<span class="s">${S.tr(P.en())}</span>` : ''), wEN)
        }
      }
      if (count11) {
        count11.x = (far.c[0] + far.l[0][0]) / 2; count11.y = cy0 + 2.2; count11.a = T.win(t, 'shells', 2.8, 3.4, T.dur('shells') - 0.3, T.dur('shells'))
      }
      if (each8) { each8.x = (near.c[0] + near.l[0][0]) / 2; each8.y = cy0 - Math.max(Rc, ligs[0].sa.R) - 0.75; each8.a = wCnt }

      // --- модель: схема → шаростержневая модель с настоящим углом; лепестки; δ у атомов диполя
      const pp = posePose(t)
      const keepModel = bulk ? 1 - T.seg(t, 'final', 0.1, 0.8) : 1
      const mc = [pp.c[0] + beatShift[0] * kB, pp.c[1] + beatShift[1] * kB, pp.c[2]]
      if (kM > 0) {
        tm.frame(kM, { c: mc, yaw: pp.yaw * (1 - kB), pitch: pp.pitch * (1 - kB), angle: T.win(t, 'shape', 2.0, 2.6, T.dur('shape') + 0.4, T.dur('shape') + 0.8), a: keepModel })
        if (keepModel < 1) for (const A of mAtoms) A.a *= keepModel
      }
      petals?.frame(kM, { yaw: pp.yaw * (1 - kB), pitch: pp.pitch * (1 - kB), a: (1 - kG) })
      if (kM > 0) {
        // δ у модели: у лигандов — снаружи по линии связи, у центра — в самом широком свободном промежутке
        if (T.local(t, 'shape') < 0.8) { center.atom.dqA *= off; ligs.forEach((L) => { L.sa.atom.dqA *= off }) } else if (polarOn) {
          const dq = T.seg(t, 'shape', 1.4, 2.0) * (1 - kG) * (zz ? 1 - kB : 1), A0 = center.atom
          const ld = ligs.map((L) => (Math.atan2(L.sa.atom.y - A0.y, L.sa.atom.x - A0.x) * 180) / Math.PI)
          ligs.forEach((L, i) => { const A = L.sa.atom; A.dq = toLig ? 'δ−' : 'δ+'; A.dqA = dq; A.dqDir = ld[i]; A.dqUp = 0 })
          A0.dq = toLig ? 'δ+' : 'δ−'; A0.dqA = dq; A0.dqUp = 0
          // вверху у уголка — лепестки, у тетраэдра — подпись угла
          A0.dqDir = diat ? ld[0] + 180 : freeDir(petals || f.shape === 'tetrahedron' ? [...ld, 90] : ld, false)
        }
      }
      if (formLab) {
        formLab.x = mc[0]; formLab.y = mc[1] - model.R - 0.15; formLab.a = win(t, at('shape', 1.8), at('shape', 2.4), at('final', -0.3), at('final', 0.1)) * (cmp || rev || zz ? 1 - T.seg(t, 'shape', 2.2, 2.7) : 1)
      }

      // --- уникальный момент «Формы»
      if (cmp && cmpLab && mainLab) {
        const k = T.seg(t, 'shape', 2.9, 3.7) * (1 - kG), cc = [-2.5, MC[1], 0]
        cmp.atoms.forEach((a, i) => cmpAtoms[i].at(cc[0] + a.p[0], cc[1] + a.p[1], a.p[2]).set({ a: k }))
        cmpSticks.forEach((s) => { s.a = k })
        cmpArc?.frame(k)
        cmpLab.x = cc[0]; cmpLab.y = cc[1] - cmp.R - 0.3; cmpLab.a = k
        mainLab.x = mc[0]; mainLab.y = mc[1] - model.R - 0.3; mainLab.a = k
      }
      if (zz) {
        // зигзаг (HF)₃: главная молекула встаёт на место средней, ещё две подходят по бокам
        const kOut = 1 - T.seg(t, 'final', 0.4, 1.0), k = T.seg(t, 'shape', 2.6, 3.6) * kOut, zc = [0, MC[1]]
        for (const [A, i] of [[mainF, 2], [mainH, 3]] as const) {
          const q = zz.atoms[i].p
          A.at(lerp(A.x, zc[0] + q[0], kB), lerp(A.y, zc[1] + q[1], kB), lerp(A.z, 0, kB))
        }
        zz.atoms.forEach((a, i) => {
          if (i === 2 || i === 3) return
          const side = i < 2 ? -1 : 1
          zzAtoms[i].at(zc[0] + a.p[0] + side * 2.2 * (1 - k), zc[1] + a.p[1], 0).set({ a: k })
        })
        zzSticks.forEach((s) => { s.a = k })
        const kh = T.seg(t, 'shape', 3.4, 4.2) * kOut
        zzHb[0].frame(kh, 1); zzHb[1].frame(kh, 1)
        // подпись — ниже и левее середины пунктира: над ним — водород, справа — фтор
        const hl = zzHb[0].label
        if (hl) { hl.x -= 0.95; hl.y -= 0.45 + 0.5 }
      }
      if (rev) {
        // 2HI ⇄ H₂ + I₂: главная молекула и ещё одна HI слева, H₂ и I₂ справа; молекулы покачиваются
        const k = T.seg(t, 'shape', 3.0, 3.8) * (1 - kG), y = MC[1]
        const put = (x: { m: MolModel; at: Atom[] }, cx: number, cy: number, ph: number): void => {
          const a = 0.25 * Math.sin(t * 0.9 + ph), c = Math.cos(a), s = Math.sin(a)
          x.m.atoms.forEach((q, i) => x.at[i].at(cx + q.p[0] * c - q.p[1] * s, cy + q.p[0] * s + q.p[1] * c, q.p[2]).set({ a: k }))
        }
        put(rev.hi[0], beatShift[0], y - 0.95, 2)
        put(rev.back[0], 2.9, y + 1.05, 1); put(rev.back[1], 2.9, y - 0.95, 3)
        revSticks.flat().forEach((s) => { s.a = k })
        rev.mark.frame(0.35, y + 0.05, k, k)
      }

      // --- итог
      if (kG > 0) {
        const tl = T.local(t, 'final')
        if (gasSt) gasSt.pose({ t: tl, a: kG })
        if (bulk) bulk.pose({ c: FIT.c, ...bulk.turn(tl), a: bulkK, grow: T.lin(t, 'final', 0.2, 1.8) })
        if (fin.tint) S.tint.a = 0.22 * kG
      }
      if (air && airGlow && airLab) {
        const k = T.win(t, 'final', 2.4, 2.9, 3.9, 4.4), c = [5.6, 1.9]
        air.atoms.forEach((a, i) => airAtoms[i].at(c[0] + a.p[0], c[1] + a.p[1], a.p[2]).set({ a: k }))
        airSticks.forEach((s) => { s.a = k })
        airGlow.x = c[0]; airGlow.y = c[1]; airGlow.z = -0.6; airGlow.s = 3.2; airGlow.a = 0.55 * k
        airLab.x = c[0]; airLab.y = c[1] - air.R - 0.35; airLab.a = k
      }
      fog?.pose({ x: beat.fog?.smoke ? 0 : 6.3, y: beat.fog?.smoke ? -2.4 : -1.6, t: T.local(t, 'final'), k: T.win(t, 'final', 1.6, 2.4, T.dur('final') + 1, T.dur('final') + 2), w: beat.fog?.smoke ? 8 : 4, h: 3.6 })
      // склянка справа от газа: туман над горлышком, капельки; подпись — над столбом тумана
      const BX: Vec2 = [8.3, -2.2]
      bottle?.pose({ x: BX[0], y: BX[1], size: 1.3, h: 2.6, t: T.local(t, 'final'), k: T.seg(t, 'final', 0.8, 1.6), fog: T.seg(t, 'final', 1.5, 2.6) })
      if (fogLab) {
        fogLab.x = bottle ? BX[0] : 7.4; fogLab.y = bottle ? 1.95 : -2.45
        fogLab.a = T.win(t, 'final', bottle ? 2.4 : 2.2, bottle ? 3.0 : 2.8, T.dur('final') + 1, T.dur('final') + 2)
      }
      hooks.frame?.(t, ctx)
    },
  }

  /** у каких лигандов подписи слоёв: у двухатомных и уголков — у всех; у тетраэдра — у нижних */
  function ligLabel(i: number): boolean {
    if (f.shape === 'tetrahedron') return i >= 2
    if (f.shape === 'linear' || diat || f.shape === 'bent') return true
    return i < 2
  }
}

const gen: SceneGenerator = (S, sc, T) => buildCovalent(S, sc, T)
export default gen
