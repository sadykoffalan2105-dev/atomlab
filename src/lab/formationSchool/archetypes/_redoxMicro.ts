// Уровень «электроны» архетипа redox (director §3.6, §3.15, §6): схемы героев реакции, полёт / смещение электронов,
// чипы степеней окисления, роли. Каждый шаблон focus.pattern — своя функция; общий кадр, контекст «частицы» и итог —
// в archetypes/redox.ts. Кадр — функция t: шаблон получает a (прозрачность уровня) и k (шарик → схема).
import { chargeOf, clamp, lerp, seg, shellsOf } from '../engine'
import type { Atom, Electron, L10n, Scenario, Stage, Stick, Timeline, Vec2 } from '../engine'
import { schemeAtom } from '../acts/atoms'
import type { EGroup, SchemeAtom } from '../acts/atoms'
import { AtomAcceptor, electronTransfer, peroxideSplit } from '../acts/transfer'
import type { Acceptor, Donor, ElectronTransfer, PeroxideSplit } from '../acts/transfer'
import { sharedPairs } from '../acts/covalent'
import type { SharedPairs } from '../acts/covalent'
import type { OxChipSpec } from '../acts/redox'
import { flash } from '../acts/props'
import { ionBrackets } from '../acts/marks'
import { ElectronHops, HeteroSplit, PairJoin, PairShift, RingAcceptor } from '../acts/redoxKit'

// ================================================================ данные сценария
export type RX = {
  f: string; el: string; from: number; to: number; e: number; n: number
  atom?: { el: string; mode: 'full' | 'core' | 'valence'; shells: number[] }
  ion?: string
  fromShells?: { outer: number; nextToOuter: number }
  unpaired?: number
}
export type RedoxFocus = {
  pattern: string
  reducer: RX
  oxidizer: RX
  halfReactions: string[]
  electrons: number
  covalent: boolean
  spectators?: string[]
  gas?: { f: string; tint: string | null; n: number; ignites?: boolean; flame?: string; calm?: boolean; vigorous?: boolean } | null
  colorChange?: { from: string | null; to: string | null } | null
  products: Array<{ f: string; n: number; shape?: string }>
  isolate?: 'evaporate' | 'none' | 'solid'
  condition?: { temp?: 'cold' | 'hot'; catalyst?: string; reversible?: boolean; furnace?: string; crystallizeOnCooling?: boolean }
}
/** механизмы уникального момента (unique.beat), уровень «электроны» */
export type MicroBeat = {
  /** у железа светится электрон предпоследнего слоя, который остаётся (H⁺ — слабый окислитель) */
  stays?: boolean
  /** вспышка в месте разрыва связи O–O */
  breakFlash?: boolean
  /** чипы степени окисления у O подчёркнуты подписью «−1 → −2» */
  chipNote?: boolean
}
export type MicroCtx = { S: Stage; sc: Scenario; T: Timeline; f: RedoxFocus; beat: MicroBeat }
/** счётчик «отдано = принято» для доски (как ElectronTransfer: t0 и count) */
export type Counter = { t0: number; count(t: number): number }
export type RoleTag = { role: 'reducer' | 'oxidizer'; at: () => Vec2 }
export type Micro = {
  /** zoom сцены на шагах balance и transfer */
  zoom: number
  chips: OxChipSpec[]
  roles: RoleTag[]
  counter: Counter | null
  /** строки доски (по умолчанию — полуреакции сценария) */
  rows?: Array<{ text: string; mult?: number; role?: 'reducer' | 'oxidizer' | L10n }>
  /** когда закончилось главное событие (проверка: успеть до конца transfer) */
  tEnd: number
  /** чипы этих атомов выше обычного на столько единиц (электрон садится на верх кольца) */
  chipLift?: Map<Atom, number>
  /** подписи, которые сцена кладёт на свободное место (например, «в среднем +3») */
  frame(t: number, a: number, k: number): void
}

const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
const STAYS = L3('остаётся', 'qoladi', 'stays')
const AVG3 = L3('в среднем +3', 'oʻrtacha +3', 'on average +3')
const AVG = L3('в среднем', 'oʻrtacha', 'on average')

/** полуреакция «Cl⁰ + 1e⁻ → Cl⁻ | ×2» → текст и множитель */
export function parseHalf(s: string): { text: string; mult: number } {
  const m = /^(.*?)\s*\|\s*×\s*(\d+)\s*$/.exec(s)
  return m ? { text: m[1], mult: Number(m[2]) } : { text: s, mult: 1 }
}
const dirOf = (a: Vec2, b: Vec2): number => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
const mix = (a: Vec2, b: Vec2, k: number): Vec2 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]

// ================================================================ мелкие детали
/** вид «шарик → схема» для простого атома без своих электронов сцены (H⁺, ядро с пустым кольцом) */
function plainView(A: Atom, k: number, a: number, rBall: number, rNuc: number, rings = 1): void {
  A.a = a; A.r = lerp(rBall, rNuc, seg(k, 0, 0.5)); A.ringsA(seg(k, 0.25, 0.75) * rings); A.zA = seg(k, 0.4, 0.8)
}
/** шарик частицы (без колец) */
function ball(A: Atom, p: Vec2, a: number, r: number, z = 0): void { A.at(p[0], p[1], z); A.a = a; A.r = r }
const rOf = (el: string): number => (el === 'H' ? 0.3 : el === 'O' ? 0.46 : el === 'N' ? 0.5 : el === 'Cl' ? 0.56 : el === 'S' ? 0.56 : 0.6)

/** шаростержневая частица: атомы-шарики по местам (2D), палочки; места можно двигать по атомам */
export class BallMol {
  readonly atoms: Atom[]
  readonly sticks: Stick[]
  readonly local: Vec2[]
  constructor(S: Stage, atoms: Array<{ el: string; p: Vec2 }>, bonds: Array<[number, number, number]>) {
    this.local = atoms.map((a) => a.p)
    this.atoms = atoms.map((a) => S.atom(a.el))
    this.sticks = bonds.map(([i, j, o]) => S.stick(this.atoms[i], this.atoms[j], o))
  }
  /** место атома i при центре c и масштабе s */
  pt(i: number, c: Vec2, s = 1): Vec2 { return [c[0] + this.local[i][0] * s, c[1] + this.local[i][1] * s] }
  /** at — свои места атомов (переопределяют); sticks — прозрачность палочек по номеру */
  pose(c: Vec2, a: number, o: { s?: number; at?: Record<number, Vec2>; alpha?: Record<number, number>; sticks?: Record<number, number> } = {}): void {
    const s = o.s ?? 1
    this.atoms.forEach((A, i) => {
      const p = o.at?.[i] ?? this.pt(i, c, s)
      ball(A, p, a * (o.alpha?.[i] ?? 1), rOf(A.el) * s * 0.9, 0.05)
    })
    this.sticks.forEach((st, i) => { st.a = a * (o.sticks?.[i] ?? 1) })
  }
}

/** раскладка внешних электронов донора: отдаваемые — неспаренными к партнёрам (faces), остальные — парами сзади */
function donorSpec(el: string, og: number, faces: number[], back: number, charge = 0): EGroup[] {
  const rest = (shellsOf(el, charge).at(-1) ?? 0) - og
  const sp: EGroup[] = faces.slice(0, og).map((a) => ({ a, n: 1 }))
  for (let i = 0; i < Math.floor(rest / 2); i++) sp.push({ a: back + (i ? 180 : 0) + (Math.floor(rest / 2) > 1 && i === 0 ? 0 : 0), n: 2 })
  if (rest % 2) sp.push({ a: back + 90, n: 1 })
  return sp
}
/** главный металл: режим из focus.reducer.atom; предпоследний слой — если из него уходят электроны или его надо показать */
function metalAtom(S: Stage, R: RX, faces: number[], o: { penult?: boolean; mode?: 'full' | 'core' | 'valence'; rBall?: number } = {}): SchemeAtom {
  const inner = R.fromShells?.nextToOuter ?? 0
  const og = R.e - inner
  const mode = o.mode ?? R.atom?.mode ?? 'full'
  return schemeAtom(S, R.el, { mode: mode === 'valence' ? 'valence' : mode, penult: o.penult ?? inner > 0, rBall: o.rBall ?? 0.62, spec: donorSpec(R.el, og, faces, (faces[0] ?? 0) + 180) })
}
/** время смены чипа у донора i и приёмника j: в момент прихода электрона */
const landOf = (tx: { lastLand(j: number): number }, j: number): number => tx.lastLand(j)

// ================================================================ 1. металл + H⁺ (кислота) / вода
function metalH(c: MicroCtx): Micro {
  const { S, T, f, beat } = c
  const R = f.reducer, water = f.pattern === 'metalWater', nM = R.n, zM = R.to
  const inner = R.fromShells?.nextToOuter ?? 0
  const fly = 1.05
  // места: металл(ы), атомы H (на схеме — ядро и пустое кольцо), молекулы воды
  let mP: Vec2[], hP: Vec2[], oP: Vec2[] = [], h2At: Vec2, zoom = 0.92
  if (water && nM === 2) { mP = [[-4.6, 0.75], [4.5, -0.85]]; hP = [[-0.95, 1.5], [0.9, -1.45]]; oP = [[0.45, 2.45], [-0.1, -2.25]]; h2At = [0.2, 0.0]; zoom = 0.9 }
  else if (water) { mP = [[0, -0.35]]; hP = [[-3.15, -0.35], [3.15, -0.35]]; oP = [[-4.1, -0.9], [4.1, -0.9]]; h2At = [0, 2.85] }
  else { mP = [[-3.3, 0.35]]; hP = [[2.4, 1.85], [2.4, -1.35]]; h2At = [2.75, 0.25] }
  // металл: полная схема / сердцевина у первого атома, у второго (K, Li) — валентный режим
  const metals: SchemeAtom[] = mP.map((p, i) => {
    const faces = nM === 1 ? hP.map((h) => dirOf(p, h)) : [dirOf(p, hP[i])]
    const penult = inner > 0 || (R.el === 'Fe')
    return metalAtom(S, R, faces, i === 0 ? { penult } : { mode: 'valence' })
  })
  // атомы H: ядро и кольцо (электрона нет); в воде — связаны с O
  const Hs = hP.map(() => S.atom('H', { mode: 'full' }))
  const Os = water ? oP.map(() => S.atom('O')) : []
  const H2s = water ? oP.map(() => S.atom('H')) : []
  const stOH = water ? Os.map((O, i) => S.stick(O, Hs[i], 1)) : []
  const stOH2 = water ? Os.map((O, i) => S.stick(O, H2s[i], 1)) : []
  const acc = Hs.map((H, j) => new RingAcceptor(H, { angles: [dirOf(hP[j], nM === 1 ? mP[0] : mP[j]) + 8], R: () => H.ringRadius(1), q: water ? ['', ''] : ['+', ''] }))
  const donors: Donor[] = metals.map((m, i) => ({ sa: m, gives: nM === 1 ? R.e : 1, fromInner: i === 0 ? inner : 0, facing: nM === 1 ? 0 : dirOf(mP[i], hP[i]) }))
  const tx = electronTransfer(S, T, { donors, acceptors: acc, start: { step: 'transfer', at: 0.9 }, fly, stagger: 1.25, groupGap: 0.25, unfold: 0.8 })
  // H + H → H₂: атомы сходятся, два электрона — общая пара
  const tJoin = tx.t1 + 0.35
  const join = new PairJoin(S, T, { a: Hs[0], b: Hs[1], ea: tx.flights[0].e, eb: tx.flights[1].e, ra: 1.0, rb: 1.0, start: tJoin + 0.55, move: 0.8 })
  const h2Lab = S.label('H₂', { cls: 'tag', size: 20 })
  const ohLab = water ? Os.map(() => S.label('OH⁻', { cls: 'tag', size: 18 })) : []
  // Fe: электрон предпоследнего слоя, который остаётся (H⁺ его не забирает)
  const keep = beat.stays && metals[0].atom.penRing >= 0 ? metals[0].atom.inOf(metals[0].atom.penRing).sort((x, y) => Math.abs(metals[0].atom.inE[x].ang) - Math.abs(metals[0].atom.inE[y].ang))[0] : -1
  const keepGlow = keep >= 0 ? S.glow() : null
  const keepLab = keep >= 0 ? S.label(STAYS, { cls: 'tag', size: 16 }) : null
  const chips: OxChipSpec[] = [
    ...metals.map((m, i) => ({ atom: m.atom, from: 0, to: zM, change: nM === 1 ? tx.t1 : landOf(tx, i) })),
    ...Hs.map((H, j) => ({ atom: H, from: 1, to: 0, change: landOf(tx, j) })),
  ]
  return {
    zoom, chips, counter: tx, tEnd: join.t1,
    roles: [
      { role: 'reducer', at: () => [metals[0].atom.x, metals[0].atom.y - metals[0].R - 0.45] },
      { role: 'oxidizer', at: () => (water && nM === 2 ? [hP[1][0] + 1.9, hP[1][1] - 0.7] : water ? [oP[0][0], oP[0][1] - 1.2] : [hP[1][0], hP[1][1] - 1.45]) },
    ],
    frame(t, a, k) {
      const kj = seg(t, tJoin, tJoin + 0.9)
      metals.forEach((m, i) => m.at(mP[i][0], mP[i][1]).view(k, a))
      // атомы H: после прихода электрона уходят от воды и сходятся в H₂
      const off = 0.66
      Hs.forEach((H, j) => {
        const tl = tx.lastLand(j), kl = water ? seg(t, tl + 0.15, tl + 0.75) : 0
        const away: Vec2 = water ? [hP[j][0] + (hP[j][0] - oP[j][0]) * 0.45 * kl, hP[j][1] + (hP[j][1] - oP[j][1]) * 0.45 * kl] : hP[j]
        const fin: Vec2 = [h2At[0] + (j ? off : -off) * (nM === 2 && water ? 0.75 : 1), h2At[1] + (j ? -off : off) * (nM === 2 && water ? 0.75 : water ? 0 : 0.6)]
        const p = mix(away, fin, kj)
        H.at(p[0], p[1], 0.1)
        plainView(H, k, a, 0.32, 0.36)
      })
      if (water) {
        Os.forEach((O, i) => {
          ball(O, oP[i], a, 0.46)
          const tl = tx.lastLand(i), br = seg(t, tl + 0.15, tl + 0.6)
          const h2: Vec2 = [oP[i][0] + (oP[i][0] > 0 ? 0.62 : -0.62), oP[i][1] + (oP[i][1] > 0.5 ? 0.42 : oP[i][1] < -1 ? -0.42 : -0.5)]
          ball(H2s[i], h2, a, 0.27)
          stOH[i].a = a * (1 - br) * seg(k, 0, 0.3) + a * (1 - seg(k, 0, 0.3)) * (1 - br)
          stOH2[i].a = a
          O.q = '−'; O.qA = a * br
          const L = ohLab[i]
          L.x = oP[i][0] + (oP[i][0] >= 0 ? 0.25 : -0.25); L.y = oP[i][1] + (nM === 1 || oP[i][1] > 0 ? 0.85 : -0.95); L.a = a * br
        })
      }
      tx.frame(t, a)
      join.frame(t, a)
      h2Lab.x = h2At[0] + (water && nM === 2 ? 2.2 : 1.75); h2Lab.y = h2At[1] + (water && nM === 2 ? 0 : 0.15); h2Lab.a = a * seg(t, join.t1 - 0.2, join.t1 + 0.3)
      if (keepGlow && keepLab && keep >= 0) {
        const A = metals[0].atom, p = A.inPos(keep), w = a * seg(t, tx.t1 + 0.2, tx.t1 + 0.7)
        keepGlow.x = p[0]; keepGlow.y = p[1]; keepGlow.z = 1.2; keepGlow.s = 0.7; keepGlow.a = w
        keepLab.x = p[0] + 0.15; keepLab.y = p[1] + 0.55; keepLab.a = w
      }
    },
  }
}

// ================================================================ 2. металл + азотная кислота: электрон берёт N⁺⁵
function metalHNO3(c: MicroCtx): Micro {
  const { S, T, f } = c
  const R = f.reducer, nM = R.n, ox = f.oxidizer, nN = ox.n
  const zoom = nM > 1 ? 0.86 : 0.95
  const mP: Vec2[] = nM > 1 ? [[-3.9, 0.45], [-1.2, 3.0], [-1.0, -2.35]] : [[-3.4, 0.35]]
  const nP: Vec2[] = nN > 1 ? [[3.1, 1.75], [3.1, -1.75]] : [[2.6, 0.35]]
  // нитрат-ион: N в центре треугольника из трёх O
  const L = 1.25
  const nitr = nP.map(() => new BallMol(S, [{ el: 'N', p: [0, 0] }, { el: 'O', p: [L * 0.87, L * 0.5] }, { el: 'O', p: [-L * 0.87, L * 0.5] }, { el: 'O', p: [0, -L] }], [[0, 1, 2], [0, 2, 1], [0, 3, 1]]))
  const nitrLab = nP.map(() => S.label('NO₃⁻', { cls: 'tag', size: 18 }))
  const nitrS = 1.0
  const metals: SchemeAtom[] = mP.map((p, i) => {
    const faces = nN > 1 ? [dirOf(p, nP[0]), dirOf(p, nP[1])] : [dirOf(p, nP[0])]
    return metalAtom(S, R, faces.slice(0, R.e), i === 0 ? {} : { mode: 'valence' })
  })
  // электрон садится рядом с ядром азота (на схеме нитрат-иона только шарики)
  const accs = nitr.map((m, j) => new RingAcceptor(m.atoms[0], { takes: ox.e, angles: [168, 192, 215].map((d) => d + (j && nN > 1 ? 15 : nN > 1 ? -15 : 0)), R: () => m.atoms[0].r + 0.16 }))
  const tx = electronTransfer(S, T, {
    donors: metals.map((m) => ({ sa: m, gives: R.e, facing: 0 })), acceptors: accs,
    start: { step: 'transfer', at: 0.9 }, fly: nM > 1 ? 0.85 : 1.6, within: nM > 1 ? T.dur('transfer') - 2.2 : undefined, groupGap: 0.3,
  })
  const chips: OxChipSpec[] = [
    ...metals.map((m, i) => ({ atom: m.atom, from: 0, to: R.to, change: Math.max(...tx.flights.filter((fl) => fl.from === i).map((fl) => fl.t1)) })),
    ...nitr.map((m, j) => ({ atom: m.atoms[0], from: ox.from, to: ox.to, change: tx.lastLand(j) })),
  ]
  return {
    zoom, chips, counter: tx, tEnd: tx.t1,
    roles: [
      { role: 'reducer', at: () => [metals[0].atom.x, metals[0].atom.y - metals[0].R - 0.45] },
      { role: 'oxidizer', at: () => [nP[nP.length - 1][0], nP[nP.length - 1][1] - 2.05] },
    ],
    frame(t, a, k) {
      metals.forEach((m, i) => m.at(mP[i][0], mP[i][1]).view(k, a))
      nitr.forEach((m, j) => {
        m.pose(nP[j], a, { s: nitrS })
        const lb = nitrLab[j]
        lb.x = nP[j][0] + 2.05; lb.y = nP[j][1] + 0.1; lb.a = a * (1 - seg(t, tx.firstLand(j) - 0.1, tx.firstLand(j) + 0.4))
      })
      tx.frame(t, a)
    },
  }
}

// ================================================================ 3. пероксид-ион принимает два электрона (Na₂O, K₂O)
function peroxideReduce(c: MicroCtx): Micro {
  const { S, T, f, beat } = c
  const R = f.reducer, M = R.el
  const Oa = schemeAtom(S, 'O', { mode: 'valence', charge: -1, facing: 0 }), Ob = schemeAtom(S, 'O', { mode: 'valence', charge: -1, facing: 180 })
  const pairs = sharedPairs(S, T, { a: Oa, b: Ob, order: 1, start: -10 })
  const split = peroxideSplit(S, pairs, { brackets: true })
  const big = shellsOf(M).length > 3
  const mP: Vec2[] = [[big ? -5.0 : -4.6, big ? 0.55 : 1.0], [4.6, 1.25]]
  const oC: Vec2 = [0, 0.15]
  const metals = mP.map((p, i) => metalAtom(S, R, [dirOf(p, oC) - (i ? -12 : 12)], i === 0 ? {} : { mode: 'valence' }))
  const tx = electronTransfer(S, T, { donors: metals.map((m) => ({ sa: m, gives: 1 })), acceptors: [split], start: { step: 'transfer', at: 0.8 }, fly: 1.2, stagger: 1.5 })
  // ионы Na⁺ пероксида — зрители (тусклые)
  const spect = [S.atom(M), S.atom(M)]
  const spP: Vec2[] = [[-1.9, -2.55], [1.9, -2.55]]
  const fx = beat.breakFlash ? flash(S, { color: 0xffb347 }) : null
  const note = beat.chipNote ? S.label('−1 → −2', { cls: 'tag', size: 18 }) : null
  // K₂O (chipNote): число над каждым атомом O меняется в момент прихода «его» электрона; Na₂O — когда рвётся связь
  const tO = (i: number): number => (beat.chipNote ? tx.flights[i].t1 : split.splitAt + 0.5)
  const chips: OxChipSpec[] = [
    ...metals.map((m, i) => ({ atom: m.atom, from: 0, to: 1, change: tx.flights[i].t1 })),
    { atom: Oa.atom, from: -1, to: -2, change: tO(0) }, { atom: Ob.atom, from: -1, to: -2, change: tO(1) },
  ]
  return {
    zoom: 0.9, chips, counter: tx, tEnd: split.splitAt + 1.0,
    roles: [
      { role: 'reducer', at: () => [metals[0].atom.x, metals[0].atom.y - metals[0].R - 0.45] },
      { role: 'oxidizer', at: () => [0, -1.35] },
    ],
    frame(t, a, k) {
      metals.forEach((m, i) => m.at(mP[i][0], mP[i][1]).view(k, a))
      const s = split.split(t), dx = lerp(0.8, 1.75, s)
      Oa.at(oC[0] - dx, oC[1]).view(k, a); Ob.at(oC[0] + dx, oC[1]).view(k, a)
      pairs.frame(t, a)
      tx.frame(t, a)
      spect.forEach((A, i) => { ball(A, spP[i], a * 0.4, 0.5); A.q = '+'; A.qA = a * 0.6 })
      if (fx) fx.pose({ x: oC[0], y: oC[1], f: seg(t, split.splitAt - 0.05, split.splitAt + 0.25) * (1 - seg(t, split.splitAt + 0.3, split.splitAt + 0.9)), size: 2.4 })
      if (note) { note.x = 0; note.y = 2.25; note.a = a * seg(t, tx.flights[0].t1, tx.flights[0].t1 + 0.5) }
    },
  }
}

// ================================================================ 4. ион MnO₄²⁻ отдаёт электрон хлору
function ionOxidation(c: MicroCtx): Micro {
  const { S, T, f } = c
  const ox = f.oxidizer
  const Ca = schemeAtom(S, ox.el, { mode: 'valence', facing: 0 }), Cb = schemeAtom(S, ox.el, { mode: 'valence', facing: 180 })
  const pairs = sharedPairs(S, T, { a: Ca, b: Cb, order: 1, start: -10 })
  const split = peroxideSplit(S, pairs, { brackets: false })
  const cC: Vec2 = [3.0, 0.7]
  // тетраэдр: Mn и четыре O (проекция вдоль оси S₄: кислороды по углам «креста»), над Mn свободно — там чип
  const tet = (): BallMol => new BallMol(S, [{ el: 'Mn', p: [0, 0] }, { el: 'O', p: [0.8, 0.62] }, { el: 'O', p: [-0.8, 0.62] }, { el: 'O', p: [0.66, -0.76] }, { el: 'O', p: [-0.66, -0.76] }], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]])
  const ionP: Vec2[] = [[-5.3, 0.7], [-2.5, 0.7]]
  const ions = ionP.map(() => tet())
  const tags = ionP.map(() => S.label('', { cls: 'tag', size: 19 }))
  const halo = ionP.map(() => [S.glow(0x2f8f4e), S.glow(0x8e44ad)])
  const hops = new ElectronHops(S, T, { from: ions.map((m) => () => [m.atoms[0].x + 0.55, m.atoms[0].y]), to: [split], start: { step: 'transfer', at: 1.0 }, fly: 1.3, stagger: 1.5, lift: -1.0, showFrom: { step: 'transfer', at: 0.5 } })
  const chips: OxChipSpec[] = [
    ...ions.map((m, i) => ({ atom: m.atoms[0], from: 6, to: 7, change: hops.flights[i].t0 + 0.3 })),
    // каждый Cl меняет степень окисления, когда к нему прилетел «его» электрон (не оба после второго; polish)
    { atom: Ca.atom, from: 0, to: -1, change: Math.min(hops.flights[0].t1 + 0.2, split.splitAt + 0.5) },
    { atom: Cb.atom, from: 0, to: -1, change: Math.min((hops.flights[1] ?? hops.flights[0]).t1 + 0.2, split.splitAt + 0.5) },
  ]
  return {
    zoom: 0.95, chips, counter: hops, tEnd: split.splitAt + 1.0,
    roles: [{ role: 'reducer', at: () => [(ionP[0][0] + ionP[1][0]) / 2, ionP[0][1] - 2.15] }, { role: 'oxidizer', at: () => [cC[0], cC[1] - 1.6] }],
    frame(t, a, k) {
      const s = split.split(t), dx = lerp(0.8, 1.7, s)
      Ca.at(cC[0] - dx, cC[1]).view(k, a); Cb.at(cC[0] + dx, cC[1]).view(k, a)
      pairs.frame(t, a)
      ions.forEach((m, i) => {
        m.pose(ionP[i], a, { s: 0.95 })
        const kk = seg(t, hops.flights[i].t0, hops.flights[i].t0 + 0.6)
        tags[i].html = kk < 0.5 ? '[MnO₄]²⁻' : '[MnO₄]⁻'
        tags[i].x = ionP[i][0]; tags[i].y = ionP[i][1] - 1.55; tags[i].a = a * (1 - 0.8 * Math.sin(Math.PI * kk))
        const [g0, g1] = halo[i]
        for (const [g, w] of [[g0, 1 - kk], [g1, kk]] as Array<[typeof g0, number]>) { g.x = ionP[i][0]; g.y = ionP[i][1]; g.z = -0.8; g.s = 3.1; g.a = a * 0.42 * w }
      })
      hops.frame(t, a)
      split.frame(t, a)
      // у Cl после разрыва — заряд «−», а не «2−» (PeroxideSplit писан для O₂²⁻)
      const ks = seg(t, split.splitAt, split.splitAt + 1.0)
      if (ks > 0) for (const A of [Ca.atom, Cb.atom]) { A.q = '−'; A.qA = a * ks }
    },
  }
}

// ================================================================ 5. один элемент — и отдаёт, и принимает (Cl₂)
/** точка квадратичной кривой a → b через m */
const bez = (p: Vec2, m: Vec2, q: Vec2, u: number): Vec2 => [(1 - u) * (1 - u) * p[0] + 2 * u * (1 - u) * m[0] + u * u * q[0], (1 - u) * (1 - u) * p[1] + 2 * u * (1 - u) * m[1] + u * u * q[1]]
function heteroSplit(c: MicroCtx): Micro {
  const { S, T, sc } = c
  const Ca = schemeAtom(S, 'Cl', { mode: 'valence', facing: 0 }), Cb = schemeAtom(S, 'Cl', { mode: 'valence', facing: 180 })
  const pairs = sharedPairs(S, T, { a: Ca, b: Cb, order: 1, start: -10 })
  const hs = new HeteroSplit(T, { ea: pairs.slots[0].ea, eb: pairs.slots[0].eb, cap: pairs.slots[0].cap, a: Ca.atom, b: Cb.atom, R: Cb.R, to: 'b', start: { step: 'transfer', at: 1.0 }, dur: 1.3, q: ['', '−'] })
  const cC: Vec2 = [0.3, 0.7]
  // партнёры: молекула воды (хлорная вода) или ионы OH⁻ (щёлочь, известь)
  const water = sc.id === 'hclo'
  const pP: Vec2[] = water ? [[-4.0, -1.3]] : [[-4.2, -1.1], [4.4, -1.4]]
  const partners: BallMol[] = pP.map(() => (water
    ? new BallMol(S, [{ el: 'O', p: [0, 0] }, { el: 'H', p: [-0.58, -0.45] }, { el: 'H', p: [0.58, -0.45] }], [[0, 1, 1], [0, 2, 1]])
    : new BallMol(S, [{ el: 'O', p: [0, 0] }, { el: 'H', p: [0.62, -0.32] }], [[0, 1, 1]])))
  const pLab = pP.map(() => S.label(water ? 'H₂O' : 'OH⁻', { cls: 'tag', size: 18 }))
  // после разрыва Cl⁺ соединяется с кислородом партнёра (связь Cl–O); водород уходит ионом H⁺: у воды — в раствор,
  // у иона OH⁻ — ко второму иону OH⁻ (получается вода)
  const tJ = hs.t1 + 0.2, tB = tJ + 0.9, tH = tB + 0.3, tW = tH + 0.9
  const clo = S.stick(Ca.atom, partners[0].atoms[0], 1)
  const hw = water ? null : S.stick(partners[1].atoms[0], partners[0].atoms[1], 1)
  const counter: Counter = { t0: hs.t0, count: (t) => (t >= hs.t1 ? 1 : 0) }
  const chips: OxChipSpec[] = [{ atom: Ca.atom, from: 0, to: 1, change: hs.t1 }, { atom: Cb.atom, from: 0, to: -1, change: hs.t1 }]
  return {
    zoom: 0.95, chips, counter, tEnd: tW + 0.1,
    roles: [{ role: 'reducer', at: () => [Ca.atom.x + 0.5, Ca.atom.y - 1.5] }, { role: 'oxidizer', at: () => [Cb.atom.x + 0.5, Cb.atom.y - 1.9] }],
    frame(t, a, k) {
      const s = seg(t, hs.t1, hs.t1 + 1.0), dx = lerp(0.85, 1.9, s)
      Ca.at(cC[0] - dx, cC[1]).view(k, a); Cb.at(cC[0] + dx, cC[1]).view(k, a)
      pairs.frame(t, a)
      hs.frame(t, a)
      const kj = seg(t, tJ, tB), kh = seg(t, tH, tW), on = lerp(0.55, 1, seg(t, tJ - 0.3, tJ + 0.3))
      const p0 = mix(pP[0], [Ca.atom.x - Ca.R - 0.55, Ca.atom.y - 0.2], kj)
      const O0 = p0
      if (water) {
        // H воды, что ближе к хлору, уходит вниз ионом H⁺
        const h2: Vec2 = mix([O0[0] + 0.58, O0[1] - 0.45], [O0[0] + 0.3, O0[1] - 1.9], kh)
        partners[0].pose(O0, a * on, { at: { 2: h2 }, sticks: { 1: 1 - kh } })
        const H = partners[0].atoms[2]; H.q = '+'; H.qA = a * seg(t, tH + 0.3, tW)
      } else {
        // H иона OH⁻ — по дуге под атомами хлора ко второму иону OH⁻
        const P1 = pP[1], dst: Vec2 = [P1[0] - 0.62, P1[1] - 0.32]
        const hp = bez([O0[0] + 0.62, O0[1] - 0.32], [-3.0, -3.0], dst, kh)
        partners[0].pose(O0, a * on, { at: { 1: hp }, sticks: { 0: 1 - kh } })
        partners[1].pose(P1, a * lerp(0.55, 1, kh))
        partners.forEach((m) => { m.atoms[0].q = '−' })
        partners[0].atoms[0].qA = a * on
        partners[1].atoms[0].qA = a * 0.55 * (1 - seg(t, tW - 0.3, tW))
        if (hw) hw.a = a * seg(t, tW - 0.25, tW)
      }
      clo.a = a * seg(t, tB - 0.25, tB + 0.15)
      pLab.forEach((L, i) => {
        const P = i ? pP[1] : O0
        L.html = !water && i === 1 && t >= tW ? 'H₂O' : water ? 'H₂O' : 'OH⁻'
        L.x = P[0]; L.y = P[1] - 0.95; L.a = a * 0.6 * (i ? 1 : 1 - seg(t, tJ, tJ + 0.5))
      })
    },
  }
}

// ================================================================ 6. один атом Cl отдаёт пять электронов пяти другим
function fanFive(c: MicroCtx): Micro {
  const { S, T, f } = c
  const red = f.reducer, nAcc = f.oxidizer.n
  const C: Vec2 = [0.2, 0.15], Rr = 3.25
  const angs = Array.from({ length: nAcc }, (_, i) => 54 + (i * 360) / nAcc)
  const aP: Vec2[] = angs.map((d) => [C[0] + Rr * Math.cos((d * Math.PI) / 180), C[1] + Rr * 0.92 * Math.sin((d * Math.PI) / 180)])
  // центр: пять отдаваемых электронов смотрят на пять соседей, оставшаяся пара — между соседями слева (сверху — чип)
  const faces = aP.map((p) => dirOf(C, p))
  const keepA = 54 + 180 / nAcc + 360 / nAcc
  const center = schemeAtom(S, red.el, { mode: 'valence', spec: [...faces.map((a) => ({ a: a + 6, n: 1 })), { a: keepA, n: 2 }] })
  const accs = aP.map((p) => schemeAtom(S, red.el, { mode: 'valence', facing: dirOf(p, C) }))
  // центр уходит в ион ClO₃⁻ — не «Cl⁵⁺» на шарике (О4): +5 — чипом; соседи — настоящие ионы Cl⁻
  const tx = electronTransfer(S, T, { donors: [{ sa: center, gives: red.e }], acceptors: accs.map((sa) => new AtomAcceptor(sa, 1)), start: { step: 'transfer', at: 1.0 }, fly: 0.95, within: T.dur('transfer') - 2.1, donorCharges: false })
  const chips: OxChipSpec[] = [{ atom: center.atom, from: 0, to: red.to, change: tx.t1 }, ...accs.map((sa, j) => ({ atom: sa.atom, from: 0, to: -1, change: tx.lastLand(j) }))]
  return {
    // у нижнего соседа электрон садится на верх кольца — чипы соседей чуть выше
    zoom: 0.86, chips, counter: tx, tEnd: tx.t1, chipLift: new Map(accs.map((sa) => [sa.atom, 0.3])),
    roles: [{ role: 'reducer', at: () => [C[0] + 2.1, C[1] - 2.3] }, { role: 'oxidizer', at: () => [aP[2][0], aP[2][1] - 1.45] }],
    frame(t, a, k) {
      center.at(C[0], C[1]).view(k, a)
      accs.forEach((sa, j) => sa.at(aP[j][0], aP[j][1]).view(k, a))
      tx.frame(t, a)
    },
  }
}

// ================================================================ 7. ковалентный продукт: новые общие пары смещаются к O
/** направление (°), самое далёкое от занятых: свободное место у атома для неспаренного электрона */
function freeDir(occ: readonly number[]): number {
  let best = 0, bs = -1
  for (let d = 0; d < 360; d += 5) {
    const sc = Math.min(...occ.map((o) => Math.abs((((d - o) % 360) + 540) % 360 - 180)))
    if (sc > bs) { bs = sc; best = d }
  }
  return best
}
const pol = (d: number, r: number): Vec2 => [r * Math.cos((d * Math.PI) / 180), r * Math.sin((d * Math.PI) / 180)]
/** NO → NO₂, SO₂ → SO₃, NO₂ → HNO₃: к атому-восстановителю присоединяется новый атом O, пары смещаются к нему.
 *  Над центром частицы свободно (там чип степени окисления): углы связей подобраны так, что ни один O не стоит сверху */
function pairShift(c: MicroCtx): Micro {
  const { S, T, f, sc } = c
  const red = f.reducer, el = red.el
  const hno3 = sc.id === 'hno3'
  const e = red.e as 1 | 2
  const n = red.n
  const B = 1.12
  const molAt: Vec2[] = n === 4 ? [[-3.9, 1.6], [3.9, 1.6], [-3.6, -1.6], [3.6, -1.6]] : [[-3.5, 0.5], [3.5, 0.5]]
  // правая частица: старые O [угол, кратность] и угол нового O (у левой — зеркально)
  const geo: { old: Array<[number, number]>; nw: number } = el === 'S' ? { old: [[30, 2], [-90, 2]], nw: 150 }
    : red.from === 2 ? { old: [[20, 2]], nw: 154 } : { old: [[30, 2], [-104, 1]], nw: 150 }
  const sides = molAt.map((p) => (p[0] > 0 ? 1 : -1))
  const mir = (d: number, s: number): number => (s > 0 ? d : 180 - d)
  const mols = sides.map((s) => new BallMol(S, [{ el, p: [0, 0] }, ...geo.old.map(([d]) => ({ el: 'O', p: pol(mir(d, s), B) }))], geo.old.map(([, o], i) => [0, i + 1, o] as [number, number, number])))
  const newA = sides.map((s) => mir(geo.nw, s))
  // нечётный электрон у N (NO, NO₂) — на свободной стороне атома (не под чипом и не на связях)
  const oddA = sides.map((s, i) => freeDir([...geo.old.map(([d]) => mir(d, s)), newA[i], 90]))
  const odd = el === 'N' ? mols.map(() => S.electron()) : []
  // атомы O из O₂ (у HNO₃ ещё два атома O двух молекул воды) и атомы H воды
  const nO = n === 4 ? 4 : 2
  const Os = Array.from({ length: nO }, () => S.atom('O'))
  const Hh = hno3 ? Array.from({ length: 4 }, () => S.atom('H')) : []
  const stO2 = S.stick(Os[0], Os[1], 2)
  const surf = el === 'S'
  const o2c: Vec2 = hno3 ? [0, 0.75] : surf ? [0, -1.5] : [0, 0.4]
  const o2From: Vec2[] = hno3 ? [[-0.6, 0.75], [0.6, 0.75], [-1.0, -1.15], [1.0, -1.15]] : [[o2c[0] - 0.62, o2c[1]], [o2c[0] + 0.62, o2c[1]]]
  // вода: H[0], H[1] — у O[2]; H[2], H[3] — у O[3]; H[1] уходит к O[0], H[3] — к O[1] (группы O–H)
  const stW = hno3 ? [S.stick(Os[2], Hh[0], 1), S.stick(Os[2], Hh[1], 1), S.stick(Os[3], Hh[2], 1), S.stick(Os[3], Hh[3], 1)] : []
  const stOH = hno3 ? [S.stick(Os[0], Hh[1], 1), S.stick(Os[1], Hh[3], 1)] : []
  const ownerOf = [2, 0, 3, 1]
  const tSplit = T.at('transfer', 0.7), tArr = T.at('transfer', 2.1)
  const target = (i: number): Vec2 => { const d = pol(newA[i], B * 1.05); return [molAt[i][0] + d[0], molAt[i][1] + d[1]] }
  const newSt = mols.map((m, i) => S.stick(m.atoms[0], Os[i], e === 2 ? 2 : 1))
  const shifts = mols.map((m, i) => new PairShift(S, T, { a: m.atoms[0], b: Os[i], n: e, at: tArr + 0.1 + i * 0.12, shift: tArr + 0.9 + i * 0.12, dur: 1.1, to: 0.72, dq: false }))
  const counter: Counter = { t0: shifts[0].ts, count: (t) => shifts.reduce((s, x) => s + (t >= x.t1 ? e : 0), 0) }
  const chips: OxChipSpec[] = [
    ...mols.map((m, i) => ({ atom: m.atoms[0], from: red.from, to: red.to, change: shifts[i].t1 })),
    ...[0, 1].map((i) => ({ atom: Os[i], from: 0, to: -2, change: Math.max(shifts[i].t1, shifts[Math.min(i + 2, shifts.length - 1)].t1) })),
  ]
  return {
    zoom: n === 4 ? 0.88 : 0.95, chips, counter, tEnd: Math.max(...shifts.map((x) => x.t1)),
    roles: [
      { role: 'reducer', at: () => [molAt[0][0], molAt[0][1] - 1.75] },
      { role: 'oxidizer', at: () => [o2c[0], hno3 ? -0.2 : o2c[1] - 0.95] },
    ],
    frame(t, a, k) {
      const ks = seg(t, tSplit, tSplit + 0.6), kg = seg(t, tSplit + 0.5, tArr)
      mols.forEach((m, i) => {
        m.pose(molAt[i], a)
        newSt[i].a = a * seg(t, tArr - 0.15, tArr + 0.25)
        if (odd[i]) {
          const N = m.atoms[0], p = pol(oddA[i], 0.62), sh = shifts[i], gone = seg(t, sh.t0 - 0.1, sh.t0 + 0.3)
          // у NO нечётный электрон остаётся и в NO₂; у NO₂ он уходит в общую пару с новым O (HNO₃)
          const keepOdd = red.from === 2
          odd[i].x = N.x + p[0]; odd[i].y = N.y + p[1]; odd[i].z = 1.5; odd[i].a = a * seg(k, 0.5, 1) * (keepOdd ? 1 : 1 - gone); odd[i].hot = keepOdd ? 0 : 0.3 * (1 - gone)
        }
      })
      // O₂ распадается; у HNO₃ вода отдаёт по атому H атомам O из O₂ — получаются четыре группы O–H, они идут к атомам N
      Os.forEach((O, i) => {
        const from = o2From[i], to = target(i)
        const mid: Vec2 = hno3 && i < 2 ? [from[0] * 1.9, from[1] + 0.25] : hno3 ? [from[0] * 1.35, from[1] - 0.15] : [from[0] * 1.6, from[1]]
        const p = mix(mix(from, mid, ks), to, kg)
        ball(O, p, a, 0.44, 0.08)
      })
      stO2.a = a * (1 - ks)
      if (hno3) {
        // H — с внешней стороны своей группы O–H (дальше от N), под углом к связи N–O
        const kw = seg(t, tSplit, tSplit + 0.7)
        Hh.forEach((H, i) => {
          const m = ownerOf[i], O = Os[m], off = pol(newA[m] + 60 * sides[m], 0.55)
          const w = Os[i < 2 ? 2 : 3], wHome: Vec2 = [w.x + (i % 2 ? 0.46 : -0.46), w.y - 0.36]
          const home: Vec2 = [O.x + off[0], O.y + off[1]]
          ball(H, i % 2 ? mix(wHome, home, kw) : mix(wHome, home, seg(t, tSplit + 0.3, tSplit + 0.9)), a, 0.26, 0.1)
        })
        stW.forEach((st, i) => { st.a = a * (i % 2 ? 1 - kw : 1) })
        stOH.forEach((st) => { st.a = a * seg(t, tSplit + 0.5, tSplit + 0.8) })
      }
      shifts.forEach((x) => x.frame(t, a))
    },
  }
}

// ================================================================ 8. два неспаренных электрона — общая пара (N₂O₃)
function radicalPair(c: MicroCtx): Micro {
  const { S, T } = c
  const B = 1.12
  const no = new BallMol(S, [{ el: 'N', p: [0, 0] }, { el: 'O', p: [-B * 0.95, B * 0.45] }], [[0, 1, 2]])
  const no2 = new BallMol(S, [{ el: 'N', p: [0, 0] }, { el: 'O', p: pol(30, B) }, { el: 'O', p: pol(-100, B) }], [[0, 1, 2], [0, 2, 1]])
  const eA = S.electron(), eB = S.electron()
  const tMeet = T.at('transfer', 1.0), tNear = T.at('transfer', 2.2)
  const join = new PairJoin(S, T, { a: no.atoms[0], b: no2.atoms[0], ea: eA, eb: eB, start: tNear + 0.1, move: 1.0 })
  const nn = S.stick(no.atoms[0], no2.atoms[0], 1)
  const avg = S.label(AVG3, { cls: 'tag', size: 18 })
  const P0: Vec2[] = [[-3.6, 0.4], [3.6, 0.4]], P1: Vec2[] = [[-0.82, 0.4], [0.82, 0.4]]
  // электроны никуда не переходят (director §6): ни ролей, ни счётчика «отдано = принято» — только «в среднем +3»
  const chips: OxChipSpec[] = [{ atom: no.atoms[0], from: 2 }, { atom: no2.atoms[0], from: 4 }]
  return {
    zoom: 0.95, chips, counter: null, tEnd: join.t1 + 0.5,
    rows: [{ text: 'N⁺², N⁺⁴ → N⁺³', role: AVG }],
    roles: [],
    frame(t, a, k) {
      const kk = seg(t, tMeet, tNear)
      const pa = mix(P0[0], P1[0], kk), pb = mix(P0[1], P1[1], kk)
      no.pose(pa, a); no2.pose(pb, a)
      const Na = no.atoms[0], Nb = no2.atoms[0], w = a * seg(k, 0.5, 1)
      eA.x = Na.x + 0.62; eA.y = Na.y - 0.08; eA.a = w; eA.z = 1.5
      eB.x = Nb.x - 0.62; eB.y = Nb.y + 0.08; eB.a = w; eB.z = 1.5
      join.frame(t, a)
      nn.a = a * seg(t, join.t1 - 0.2, join.t1 + 0.3)
      avg.x = 0; avg.y = 2.25; avg.a = a * seg(t, join.t1, join.t1 + 0.5)
    },
  }
}

// ================================================================ 9. ион и атом делят электроны: [X–X]²⁻ (FeS₂, BaO₂)
function ionAtomBond(c: MicroCtx): Micro {
  const { S, T, f, sc } = c
  const el = f.oxidizer.el
  const n = f.reducer.n // пар ион + атом
  const fromO2 = sc.id === 'tb_bao2'
  const yRows = n === 2 ? [1.75, -1.65] : [0.45]
  const ions: SchemeAtom[] = [], atoms: SchemeAtom[] = []
  const iP: Vec2[] = [], aP: Vec2[] = []
  yRows.forEach((y) => {
    iP.push([-1.55, y]); aP.push([1.55, y])
    // ион X²⁻: четыре пары, первая — к атому; атом X: два неспаренных к иону
    ions.push(schemeAtom(S, el, { mode: 'valence', charge: -2, spec: [{ a: 4, n: 2 }, { a: 90, n: 2 }, { a: 180, n: 2 }, { a: 270, n: 2 }] }))
    atoms.push(schemeAtom(S, el, { mode: 'valence', spec: [{ a: 160 }, { a: 205 }, { a: 75, n: 2 }, { a: 295, n: 2 }] }))
  })
  const tx = electronTransfer(S, T, { donors: ions.map((sa) => ({ sa, gives: 1 })), acceptors: atoms.map((sa) => new AtomAcceptor(sa, 1)), start: { step: 'transfer', at: fromO2 ? 2.0 : 1.0 }, fly: 0.8, stagger: 0.9, charges: true })
  const bonds: SharedPairs[] = ions.map((ion, i) => sharedPairs(S, T, { a: ion, b: atoms[i], order: 1, ea: [ion.es[1]], eb: [atoms[i].es[atoms[i].singles[1]]], start: tx.flights[i].t1 + 0.35, move: 0.9 }))
  const br = ions.map((ion, i) => ionBrackets(S, [ion.atom, atoms[i].atom], '2−', { rings: true, pad: 0.12 }))
  // зрители: Fe²⁺ / Ba²⁺ — тусклые шарики
  const spEl = sc.id === 'fes2' ? 'Fe' : 'Ba'
  const spect = yRows.map(() => S.atom(spEl))
  const spP: Vec2[] = n === 2 ? [[-4.7, 0.05], [4.8, 0.05]] : [[-4.6, 0.45]]
  // O₂ → два атома (BaO₂): связь O=O рвётся до прихода к ионам
  const o2 = fromO2 ? S.stick(atoms[0].atom, atoms[1].atom, 2) : null
  const tO2 = T.at('transfer', 0.4)
  const chips: OxChipSpec[] = [
    ...ions.map((sa, i) => ({ atom: sa.atom, from: -2, to: -1, change: bonds[i].t1 })),
    ...atoms.map((sa, i) => ({ atom: sa.atom, from: 0, to: -1, change: bonds[i].t1 })),
  ]
  return {
    zoom: 0.95, chips, counter: tx, tEnd: Math.max(...bonds.map((b) => b.t1)) + 0.5,
    roles: [
      { role: 'reducer', at: () => [iP[iP.length - 1][0], iP[iP.length - 1][1] - 1.5] },
      { role: 'oxidizer', at: () => [aP[aP.length - 1][0] + 0.2, aP[aP.length - 1][1] - 1.5] },
    ],
    frame(t, a, k) {
      ions.forEach((sa, i) => {
        const kb = seg(t, bonds[i].t0 - 0.3, bonds[i].t0 + 0.4)
        sa.at(lerp(iP[i][0], -0.85, kb), iP[i][1]).view(k, a)
      })
      // атомы O из O₂: сначала молекула между рядами, потом атомы расходятся к ионам
      atoms.forEach((sa, i) => {
        const kb = seg(t, bonds[i].t0 - 0.3, bonds[i].t0 + 0.4)
        let p: Vec2 = [lerp(aP[i][0], 0.85, kb), aP[i][1]]
        let kv = k
        if (fromO2) {
          const ko = seg(t, tO2, tO2 + 1.1), mol: Vec2 = [3.2 + (i ? 0.42 : -0.42), 0.25]
          p = mix(mol, p, ko)
          kv = Math.min(k, ko)
        }
        sa.at(p[0], p[1]).view(kv, a)
      })
      if (o2) o2.a = a * (1 - seg(t, tO2, tO2 + 0.45))
      tx.frame(t, a)
      bonds.forEach((b) => b.frame(t, a))
      br.forEach((b, i) => {
        const kb = seg(t, bonds[i].t1, bonds[i].t1 + 0.5)
        b.a = a * kb
        for (const A of [ions[i].atom, atoms[i].atom]) A.qA *= 1 - kb
      })
      spect.forEach((A, i) => { ball(A, spP[i], a * 0.4, 0.5); A.q = '2+'; A.qA = a * 0.6 })
    },
  }
}

// ================================================================ 10. CaO + 3C: один C отдаёт два электрона двум другим
function carbothermic(c: MicroCtx): Micro {
  const { S, T } = c
  const C1 = schemeAtom(S, 'C', { mode: 'valence', spec: [{ a: 30 }, { a: -30 }, { a: 150 }, { a: 210 }] })
  const C2 = schemeAtom(S, 'C', { mode: 'valence', spec: [{ a: -35 }, { a: 0 }, { a: 35 }, { a: 180 }] })
  const C3 = schemeAtom(S, 'C', { mode: 'valence', spec: [{ a: 215 }, { a: 180 }, { a: 145 }, { a: 0 }] })
  const p1: Vec2 = [-2.6, 0.15], p2: Vec2 = [1.6, 2.0], p3: Vec2 = [2.9, -1.7]
  const q2: Vec2 = [1.5, 0.35], q3: Vec2 = [3.1, 0.35]
  // зарядов на шариках нет (B3, О4): C₁ уходит в молекулу CO — не ион «C²⁺», его +2 — только чипом; у гантели —
  // общий заряд скобкой «[C≡C]²⁻», а не «C⁻» на каждом атоме
  const tx = electronTransfer(S, T, { donors: [{ sa: C1, gives: 2 }], acceptors: [new AtomAcceptor(C2, 1, [205]), new AtomAcceptor(C3, 1, [335])], start: { step: 'transfer', at: 0.5 }, fly: 0.9, stagger: 1.0, charges: false, donorCharges: false })
  const tri = sharedPairs(S, T, { a: C2, b: C3, order: 3, ea: [C2.es[0], C2.es[1], C2.es[2]], eb: [C3.es[0], C3.es[1], C3.es[2]], start: tx.t1 + 0.6, move: 0.5, gap: 0.12 })
  const br = ionBrackets(S, [C2.atom, C3.atom], '2−', { rings: true, pad: 0.12 })
  // CaO: Ca²⁺ (тусклый) и O²⁻ — атом O уходит к C₁ (CO)
  const Ca = S.atom('Ca'), O = S.atom('O')
  const co = S.stick(C1.atom, O, 3)
  const tCO = tx.t1 + 0.2
  const chips: OxChipSpec[] = [{ atom: C1.atom, from: 0, to: 2, change: tx.t1 }, { atom: C2.atom, from: 0, to: -1, change: tx.lastLand(0) }, { atom: C3.atom, from: 0, to: -1, change: tx.lastLand(1) }]
  return {
    zoom: 0.92, chips, counter: tx, tEnd: tri.t1 + 0.4,
    roles: [{ role: 'reducer', at: () => [p1[0], p1[1] - 1.5] }, { role: 'oxidizer', at: () => [(C2.atom.x + C3.atom.x) / 2, Math.min(C2.atom.y, C3.atom.y) - 1.55] }],
    frame(t, a, k) {
      const kc = seg(t, tx.t1 + 0.05, tx.t1 + 0.55)
      C1.at(p1[0], p1[1]).view(k, a)
      const m2 = mix(p2, q2, kc), m3 = mix(p3, q3, kc)
      C2.at(m2[0], m2[1]).view(k, a); C3.at(m3[0], m3[1]).view(k, a)
      tx.frame(t, a)
      tri.frame(t, a)
      const kb = seg(t, tri.t1, tri.t1 + 0.5)
      br.a = a * kb
      for (const A of [C2.atom, C3.atom]) A.qA *= 1 - kb
      // O²⁻ извести подходит к C₁: CO
      const ko = seg(t, tCO, tCO + 1.0)
      ball(Ca, [-5.6, 2.4], a * 0.45, 0.62); Ca.q = '2+'; Ca.qA = a * 0.6
      const oP = mix([-4.3, 2.4], [p1[0] - 1.25, p1[1] + 1.25], ko)
      ball(O, oP, a, 0.5, 0.1); O.q = '2−'; O.qA = a * (1 - ko)
      co.a = a * seg(t, tCO + 0.7, tCO + 1.1)
    },
  }
}

// ================================================================ 11. H₂O₂ отдаёт электроны хлору ClO₂
function peroxideGives(c: MicroCtx): Micro {
  const { S, T, f } = c
  const ox = f.oxidizer
  const pc: Vec2 = [-3.0, 0.35]
  const L = 1.0
  const h2o2 = new BallMol(S, [{ el: 'O', p: [-0.7, 0] }, { el: 'O', p: [0.7, 0] }, { el: 'H', p: [-1.2, 0.68] }, { el: 'H', p: [1.2, -0.68] }], [[0, 1, 1], [0, 2, 1], [1, 3, 1]])
  const o2st = S.stick(h2o2.atoms[0], h2o2.atoms[1], 2)
  // уголок ClO₂ (117°): кислороды справа-сверху и снизу, над Cl свободно (чип), слева — нечётный электрон
  const clP: Vec2[] = [[2.6, 1.55], [2.6, -1.45]]
  const clo2 = clP.map(() => new BallMol(S, [{ el: 'Cl', p: [0, 0] }, { el: 'O', p: pol(30, L) }, { el: 'O', p: pol(-87, L) }], [[0, 1, 2], [0, 2, 2]]))
  const odd = clP.map(() => S.electron())
  const accs = clo2.map((m, j) => new RingAcceptor(m.atoms[0], { angles: [j ? 178 : 182], R: () => m.atoms[0].r + 0.18 }))
  const hops = new ElectronHops(S, T, { from: [0, 1].map((i) => () => { const O = h2o2.atoms[i]; return [O.x + (i ? 0.25 : 0.1), O.y + (i ? -0.5 : 0.5)] }), to: accs, order: [{ from: 0, to: 0 }, { from: 1, to: 1 }], start: { step: 'transfer', at: 1.0 }, fly: 1.2, stagger: 1.0, showFrom: { step: 'transfer', at: 0.5 } })
  const tag = clP.map(() => S.label('', { cls: 'tag', size: 18 }))
  const chips: OxChipSpec[] = [
    ...[0, 1].map((i) => ({ atom: h2o2.atoms[i], from: -1, to: 0, change: hops.flights[i].t0 + 0.4 })),
    ...clo2.map((m, j) => ({ atom: m.atoms[0], from: ox.from, to: ox.to, change: hops.lastLand(j) })),
  ]
  const tO2 = hops.t1 + 0.2
  return {
    zoom: 0.95, chips, counter: hops, tEnd: tO2 + 1.0,
    roles: [{ role: 'reducer', at: () => [pc[0], pc[1] - 1.4] }, { role: 'oxidizer', at: () => [clP[1][0] - 1.2, clP[1][1] - 1.35] }],
    frame(t, a, k) {
      const kh = seg(t, tO2, tO2 + 0.9)
      // H₂O₂ → O₂: атомы H уходят ионами H⁺, связь O–O становится двойной
      h2o2.pose(pc, a, { at: { 2: [pc[0] - 1.2 - 0.9 * kh, pc[1] + 0.68 + 0.6 * kh], 3: [pc[0] + 1.2 + 0.4 * kh, pc[1] - 0.68 - 0.9 * kh] }, sticks: { 0: 1 - kh, 1: 1 - kh, 2: 1 - kh } })
      o2st.a = a * kh
      for (const i of [2, 3]) { const H = h2o2.atoms[i]; H.q = '+'; H.qA = a * kh }
      clo2.forEach((m, j) => {
        m.pose(clP[j], a)
        const Cl = m.atoms[0], tl = hops.lastLand(j)
        // нечётный электрон хлора: после прихода второго — пара
        odd[j].x = Cl.x - Cl.r - 0.18; odd[j].y = Cl.y + (j ? -0.16 : 0.16) * seg(t, tl - 0.2, tl + 0.3) + 0.0; odd[j].a = a * seg(k, 0.5, 1); odd[j].z = 1.5
        tag[j].html = t < tl ? 'ClO₂' : 'ClO₂⁻'
        tag[j].x = clP[j][0] + 1.85; tag[j].y = clP[j][1] - 0.3; tag[j].a = a * (1 - 0.8 * Math.sin(Math.PI * seg(t, tl - 0.25, tl + 0.25)))
      })
      hops.frame(t, a)
    },
  }
}

// ================================================================ выбор шаблона
export function buildMicro(c: MicroCtx): Micro {
  const p = c.f.pattern, id = c.sc.id
  if (p === 'metalAcid' || p === 'metalWater') return metalH(c)
  if (p === 'metalHNO3') return metalHNO3(c)
  if (p === 'peroxideReduce') return id === 'salt_na_clo2' ? peroxideGives(c) : peroxideReduce(c)
  if (p === 'ionOxidation') return ionOxidation(c)
  if (p === 'disproportionation') return c.f.reducer.e > 1 ? fanFive(c) : heteroSplit(c)
  if (p === 'oxidationO2') return id === 'tb_bao2' ? ionAtomBond(c) : pairShift(c)
  if (p === 'comproportionation') return ionAtomBond(c)
  if (p === 'carbothermic') return carbothermic(c)
  if (p === 'radicalPair') return radicalPair(c)
  throw new Error(`redox: нет шаблона «${p}» (${id})`)
}

// заглушки для неиспользуемых импортов
void chargeOf; void clamp
export type { Acceptor, ElectronTransfer, PeroxideSplit, Electron }
