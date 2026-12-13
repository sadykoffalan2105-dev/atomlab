// Архетип dehydration (director §3.9, §6): две группы H–O–E сходятся, ион H⁺ перескакивает с одной на другую, молекула
// воды уходит, остаётся мостик E–O–E (или ион O²⁻ у гидроксида). Слева — «лабораторный стол» (пробирка, нагрев или
// охлаждение), справа — частицы «как на доске». Три хода (по варианту сценария):
//   hydroxide-no-air  (feo, tb_cro, tb_mno): ион M²⁺ и два иона OH⁻ (у кислорода — три неподелённые пары); H⁺ одного
//                     иона садится на пару другого → H₂O уходит паром, остаётся O²⁻ (четыре пары) рядом с M²⁺; заряд
//                     металла не меняется (+2); нагрев без воздуха / в инертном газе; осадок темнеет до цвета оксида;
//   anhydride-by-p2o5 (n2o5, tb_cl2o7): две молекулы кислоты (модели карточек) повёрнуты группами O–H друг к другу;
//                     H⁺ перескакивает, вода уходит в горку P₂O₅ (там подпись HPO₃), остатки соединяет мостик E–O–E;
//                     затем — настоящая модель оксида с подсвеченным мостиком;
//   condensation      (tb_h4p2o7): то же у двух H₃PO₄ при 200 °C, вода улетает паром; в новой молекуле четыре O–H.
// Шаги: reactant → heat → approach → waterOut (⟶) → result → final. Всё — из сценария: focus (source, agent, heat,
// result, noAir), final, chips; уникальный момент — BEATS по unique.beat; особое — hooks (setup / frame).
import { chargeOf, D, lerp, rad, rich, seg } from '../engine'
import type { Atom, L10n, Scenario, SceneGenerator, SceneRuntime, Stage, Timeline, Vec2, Vec3 } from '../engine'
import { ionRadius } from '../acts/atoms'
import { oxChips } from '../acts/redox'
import { heatGlow } from '../acts/energy'
import { puffs } from '../acts/props'
import { Pair, shake, specimen, vessel } from '../acts/bench'
import type { SpecimenKind } from '../acts/bench'
import { Frag, alignRot, axisRot, mmul, mvec, yawPitch } from '../acts/frag'
import type { M3 } from '../acts/frag'
import { FIT, fromFinal, ionicLattice, molModel, molecule3d, parseElems, qText } from '../structures'
import type { FinalBuilt, FinalSpec, IonSpec, MolModel, Struct } from '../structures'
import { compoundById } from '../../../data/compounds'

// ================================================================ данные сценария
type Ion = { f: string; n: number }
export type DehydFocus = {
  source: { f: string; n: number; kind: 'hydroxide' | 'acid'; ions?: Ion[]; tint?: string | null; shape?: string; groupsOH?: number }
  groups: number
  waterOut: number
  agent: string | null
  heat: string | null
  result: { kind: 'oxideIon' | 'bridge'; cation?: string; anion?: string; bridge?: string; units?: string[]; flat?: boolean; groupsOH?: number }
  noAir: boolean
}
type DFinal = FinalSpec & { tint?: string; habit?: string; molecule?: string }
type Kind = 'hydroxide' | 'anhydride' | 'condensation'

/** уникальный момент (по unique.beat) */
export type DehydBeat = {
  /** чип степени окисления металла: «+2» до и после (электроны не переходят) */
  oxKeep?: boolean
  /** камера крупно на перескоке H⁺ */
  zoomHop?: boolean
}
const BEATS: Readonly<Record<string, DehydBeat>> = {
  noAirBlack: {},
  blackCrO: { oxKeep: true },
  protonHopsOH: { zoomHop: true },
  bridgeNON: {},
  p2o5StealsWater: {},
  bridgePOP: {},
}

export type DehydCtx = { S: Stage; sc: Scenario; T: Timeline; f: DehydFocus; fin: DFinal; beat: DehydBeat; kind: Kind; finB: FinalBuilt | null }
export type DehydHooks = { beat?: DehydBeat; setup?(c: DehydCtx): void; frame?(t: number, c: DehydCtx): void }

// ================================================================ помощники
type Act = { frame(t: number): void }
type Micro = Act & { /** с какого момента в кадре итоговая структура (секунды от начала сцены) */ finAt: number }
const STEPS = ['reactant', 'heat', 'approach', 'waterOut', 'result', 'final']
const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
const NO_AIR = L3('без воздуха', 'havosiz', 'without air')
const INERT = L3('в инертном газе', 'inert gazda', 'in inert gas')
const dir = (c: readonly number[], r: number, deg: number): Vec2 => [c[0] + r * Math.cos(rad(deg)), c[1] + r * Math.sin(rad(deg))]
const lerp2 = (a: readonly number[], b: readonly number[], k: number): Vec2 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]
const elOf = (f: string): string => parseElems(f)[0]?.el ?? 'O'
const setQ = (A: Atom, q: string, a: number): void => { A.q = q; A.qA = q ? a : 0 }
/** перескок по дуге: от p0 к p1, выгиб bend поперёк пути */
const hop = (p0: readonly number[], p1: readonly number[], k: number, bend = 0.45): Vec2 => {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy) || 1, b = bend * Math.sin(Math.PI * k)
  return [lerp(p0[0], p1[0], k) - (dy / l) * b, lerp(p0[1], p1[1], k) + (dx / l) * b]
}
const idOf = (formula: string): string | null => Object.values(compoundById).find((c) => c.formulaUnicode === formula)?.id ?? null

function kindOf(sc: Scenario, f: DehydFocus): Kind {
  const v = sc.variant ?? ''
  if (v.startsWith('hydroxide') || f.source.kind === 'hydroxide') return 'hydroxide'
  if (v.includes('p2o5') || f.agent) return 'anhydride'
  return 'condensation'
}

// ---------------- раскладка кадра (мир 20 × 11,25)
const VX = -6.6
const MC: Vec2 = [1.0, 0.45]
const TUBE = { x: VX, y: -0.45, w: 1.05, h: 3.0 }

// ================================================================ генератор
export function buildDehydration(S: Stage, sc: Scenario, T: Timeline, hooks: DehydHooks = {}): SceneRuntime {
  const f = sc.focus as unknown as DehydFocus
  const fin = sc.final as unknown as DFinal
  const kind = kindOf(sc, f)
  const beat: DehydBeat = { ...(BEATS[sc.unique.beat] ?? {}), ...hooks.beat }
  console.assert(STEPS.every((id) => T.has(id)), `${sc.id}: шаги архетипа dehydration`)
  // --- наука: две группы → одна вода; у гидроксида заряд ионов = 0 и металл остаётся +2; у мостика — E–O–E
  console.assert(f.groups === 2 && f.waterOut === 1, `${sc.id}: 2 группы → 1 H₂O`)
  if (f.source.ions) console.assert(f.source.ions.reduce((s, i) => s + chargeOf(i.f) * i.n, 0) === 0, `${sc.id}: заряд ионов источника`)
  if (kind === 'hydroxide') console.assert(chargeOf(f.result.cation ?? '') === chargeOf(f.source.ions?.find((i) => i.f.endsWith('⁺'))?.f ?? ''), `${sc.id}: заряд металла не меняется`)
  if (kind !== 'hydroxide') console.assert(/^[A-Z][a-z]?–O–[A-Z][a-z]?$/.test(f.result.bridge ?? ''), `${sc.id}: мостик E–O–E`)

  const finB: FinalBuilt | null = fromFinal(S, sc.id, fin)
  const legend = S.label('', { fixed: true, ax: 0, size: 19 })
  const ctx: DehydCtx = { S, sc, T, f, fin, beat, kind, finB }
  const bench = benchAct(S, T, sc, f, kind, beat)
  const micro = kind === 'hydroxide' ? hydroxide(S, T, sc, f, beat) : acids(S, T, sc, f, kind)
  // продукт на столе — в «Итоге»: порошок оксида / бесцветные кристаллы / жидкость в пробирке
  const liquid = fin.kind === 'liquid'
  const prodKind: SpecimenKind = kind === 'hydroxide' ? 'powder' : 'crystals'
  const prod = liquid ? null : specimen(S, { kind: prodKind, tint: fin.tint ?? 'white', n: 5, seed: 13, size: 2.0 })
  const prodV = liquid ? vessel(S, 'tube', 0.45) : null
  const cnKnown = (fin.cn ?? []).some((x) => x != null)
  hooks.setup?.(ctx)

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      S.view.zoom = 1.0
      bench.frame(t)
      micro.frame(t)
      if (finB && t >= micro.finAt) {
        const tl = t - micro.finAt
        const kIn = seg(t, micro.finAt, micro.finAt + 0.8)
        S.view.zoom = lerp(S.view.zoom, FIT.zoom, seg(t, micro.finAt - 0.3, micro.finAt + 0.8))
        const grow = seg(t, micro.finAt, micro.finAt + 2.2)
        const hl = seg(t, micro.finAt + 2.3, micro.finAt + 2.9) * (1 - T.seg(t, 'final', 2.4, 3.0))
        const c = finB.st.hlCenter
        finB.pose({ tl, a: kIn, grow, hl, labels: 0, tags: 0, ...(cnKnown || !finB.st.parts[c] ? {} : { hlParts: [c, ...(finB.st.parts[c]?.nb ?? []).slice(0, 2)] }) })
        for (const L of finB.st.tagLabels) if (L) L.a = 0
        if (finB.legend) { legend.html = finB.legend(S.theme); legend.x = 62; legend.y = 508; legend.a = kIn }
      }
      if (t >= T.at('final') - 0.001) {
        const k = T.seg(t, 'final', 0.8, 1.6)
        prod?.pose({ x: kind === 'hydroxide' ? 6.5 : 7.9, y: kind === 'hydroxide' ? -2.6 : -2.9, k })
        prodV?.pose({ x: 6.6, y: -1.6, w: 0.85, h: 2.2, a: k, fillA: 0.55, tint: 'pale-blue' })
      }
      hooks.frame?.(t, ctx)
    },
  }
}

// ================================================================ «стол»: пробирка, нагрев / холод, пар
function benchAct(S: Stage, T: Timeline, sc: Scenario, f: DehydFocus, kind: Kind, beat: DehydBeat): Act {
  const B = TUBE
  const ves = vessel(S, 'tube', kind === 'hydroxide' ? 0.35 : kind === 'anhydride' ? 0.45 : 0.3)
  const fin = sc.final as unknown as DFinal
  const tint0 = kind === 'hydroxide' ? f.source.tint ?? 'white' : kind === 'anhydride' ? 'pale-blue' : 'white'
  const tint1 = kind === 'hydroxide' ? fin.tint ?? tint0 : null
  const lab = S.label(sc.reactants[0]?.label ?? rich(f.source.f), { cls: 'muted', size: 17 })
  const glowBox = { x: B.x, y: B.y - 0.2, w: 2.6, h: B.h + 0.4 }
  const cool = kind === 'anhydride'
  const cond = f.heat && f.heat !== 't°' ? f.heat : null
  const heat = heatGlow(S, { mode: cool ? 'cool' : 'heat', box: glowBox, badge: [B.x - 1.25, -2.75], label: cool ? undefined : f.noAir ? (sc.unique.beat === 'blackCrO' ? INERT : NO_AIR) : cond ?? undefined })
  const top = B.y + B.h / 2
  const steamP = kind === 'anhydride' ? null : puffs(S, { kind: 'vapor', color: 0xd7e2f2, n: 6, seed: 7, size: 0.55 })
  return {
    frame(t) {
      if (t > T.at('result', 3.4)) return
      // крупный план перескока (tb_mno): стол уходит из кадра — гасим его
      const a = T.seg(t, 'reactant', 0.1, 1.0) * (1 - T.seg(t, 'result', 2.4, 3.2)) * (beat.zoomHop ? 1 - T.win(t, 'waterOut', 0, 0.5, 2.8, 3.3) : 1)
      const kTint = T.seg(t, 'result', 0.3, 2.0)
      const melt = kind === 'condensation' ? T.seg(t, 'heat', 1.2, 3.2) : 0
      ves.pose({ x: B.x, y: B.y, w: B.w, h: B.h, a, fillA: (kind === 'anhydride' ? 0.55 : 1) * (1 - 0.4 * melt), tint: tint0, tintTo: tint1 && tint1 !== tint0 ? tint1 : null, tintK: kTint })
      lab.x = B.x; lab.y = -2.75; lab.a = T.seg(t, 'reactant', 0.6, 1.2) * (1 - T.seg(t, 'heat', 0, 0.5))
      const kH = T.seg(t, 'heat', 0.2, 1.2) * (1 - T.seg(t, 'result', 1.6, 2.4))
      heat.pose({ t, k: kH * a, badge: T.seg(t, 'heat', 0.6, 1.2) })
      steamP?.pose({ x: B.x, y: top + 0.1, t: T.local(t, 'waterOut'), w: 0.5, h: 1.7, k: T.win(t, 'waterOut', 1.6, 2.4, T.dur('waterOut') + 0.6, T.dur('waterOut') + 1.4) * a, rate: 0.9 })
    },
  }
}

// ================================================================ гидроксид: OH⁻ + OH⁻ → O²⁻ + H₂O (у иона M²⁺)
function hydroxide(S: Stage, T: Timeline, _sc: Scenario, f: DehydFocus, beat: DehydBeat): Micro {
  const ions: IonSpec[] = (f.source.ions ?? []).map((i) => ({ f: i.f, n: i.n }))
  const lat: Struct | null = ions.length ? ionicLattice(S, { kind: 'schema', ions, cn: [null, null] }) : null
  const catF = f.result.cation ?? 'Fe²⁺', el = elOf(catF), z = chargeOf(catF)
  const M = S.atom(el, { r: ionRadius(el, z) })
  const OA = S.atom('O'), HA = S.atom('H'), OB = S.atom('O'), HB = S.atom('H')
  const rO = OA.r
  const sA = S.stick(OA, HA, 1), sB = S.stick(OB, HB, 1), sNew = S.stick(OB, HA, 1)
  // пары: у O_A три (+ четвёртая — пара связи O–H после перескока), у O_B три (одна из них примет H⁺)
  const pA = [0, 1, 2, 3].map(() => new Pair(S)), pB = [0, 1, 2].map(() => new Pair(S))
  const dOH = D(0.96)
  // места: M²⁺ слева; OH⁻(A) сверху, H смотрит вправо вниз; OH⁻(B) справа внизу, H — вправо вверх (угол воды ≈ 104,5°)
  const pM: Vec2 = [MC[0] - 2.8, MC[1] - 0.5]
  const oA0: Vec2 = [MC[0] - 0.6, MC[1] + 1.25], oA1: Vec2 = [MC[0] + 0.05, MC[1] + 0.85]
  const oB: Vec2 = [MC[0] + 1.75, MC[1] - 0.75]
  const angHA = -20, angHB = 15.5, angPB = 120   // H⁺ садится на пару O_B под 120° → H–O–H = 104,5°
  const pairsA = [70, 160, 250], pairsB = [angPB, 210, 300]
  const chips = beat.oxKeep ? oxChips(T, [{ atom: M, from: z }], { show: { step: 'result', at: 0.3 }, hide: { step: 'final', at: 0.6 }, dy: 0.1 }) : null
  const wL = S.label(rich('H₂O'), { cls: 'tag', size: 19 })
  const o2L = S.label(rich('O²⁻'), { cls: 'tag', size: 19 })
  const upGas = puffs(S, { kind: 'vapor', color: 0xd7e2f2, n: 5, seed: 3, size: 0.6 })
  const latFrame = (t: number): void => {
    if (!lat || t > T.at('heat', 1.0)) return
    const a = T.seg(t, 'reactant', 1.2, 2.2) * (1 - T.seg(t, 'heat', 0.1, 0.9))
    lat.pose({ ...lat.turn(T.local(t, 'reactant')), c: [MC[0], MC[1], 0], scale: lat.fit * 0.62, a, labels: 1, tags: 0, hl: T.seg(t, 'reactant', 3.0, 3.8) * 0.8 })
    for (const L of lat.tagLabels) if (L) L.a = 0
  }
  return {
    finAt: T.at('result', 2.0),
    frame(t) {
      latFrame(t)
      if (t < T.at('heat') - 0.001 || t > T.at('result', 2.9)) return
      const a = T.seg(t, 'heat', 0.3, 1.1) * (1 - T.seg(t, 'result', 2.0, 2.8))
      const amp = 0.05 * T.seg(t, 'heat', 1.0, 3.5) * (1 - T.seg(t, 'waterOut', 0, 0.6))
      const kAp = T.seg(t, 'approach', 0.6, 3.6)
      // перескок H⁺ (waterOut 0,6–1,8), вода уходит (2,2–4,6), O²⁻ встаёт к M²⁺ (result 0,2–1,8)
      const kHop = T.seg(t, 'waterOut', 0.6, 1.8), kW = T.seg(t, 'waterOut', 2.2, 4.6), kM = T.seg(t, 'result', 0.15, 1.4)
      const dA = shake(t, 1, amp), dB = shake(t, 2, amp), dM = shake(t, 3, amp * 0.6)
      M.at(pM[0] + dM[0], pM[1] + dM[1], 0).set({ a }); setQ(M, qText(z), a)
      // O_A: подходит к O_B; потом (O²⁻) — к иону металла
      const oAp = lerp2(oA0, oA1, kAp)
      const oAt: Vec2 = [pM[0] + ionRadius(el, z) + ionRadius('O', -2) + 0.15, pM[1]]
      const oa = lerp2([oAp[0] + dA[0], oAp[1] + dA[1]], oAt, kM)
      OA.at(oa[0], oa[1], 0).set({ a, r: lerp(rO, ionRadius('O', -2), seg(kM, 0.5, 1)) })
      const hA0 = dir(oa, dOH, angHA)
      // вода: O_B, H_B и H_A улетают вправо вверх
      const wUp: Vec2 = [oB[0] + 1.6 * kW, oB[1] + 3.0 * kW]
      const ob = lerp2([oB[0] + dB[0], oB[1] + dB[1]], wUp, kW)
      const aW = a * (1 - T.seg(t, 'waterOut', 3.8, 4.6))
      OB.at(ob[0], ob[1], 0).set({ a: aW })
      const hb = dir(ob, dOH, angHB), hA1 = dir(ob, dOH, angPB)
      HB.at(hb[0], hb[1], 0).set({ a: aW })
      const ha = kHop <= 0 ? hA0 : kHop >= 1 ? hA1 : hop(hA0, hA1, kHop, 0.5)
      HA.at(ha[0], ha[1], 0.2).set({ a: kHop >= 1 ? aW : a })
      setQ(HA, kHop > 0.05 && kHop < 0.95 ? '+' : '', a)
      sA.a = 1 - seg(kHop, 0, 0.3); sB.a = 1; sNew.a = seg(kHop, 0.8, 1)
      // заряды: OH⁻ / OH⁻ → O²⁻ / H₂O
      setQ(OA, kHop < 0.5 ? '−' : '2−', a)
      setQ(OB, kHop < 0.5 ? '−' : '', aW)
      // пары: у O_A пара связи остаётся (четвёртая); у O_B пара под 120° уходит в связь с H⁺
      const aPair = a * T.seg(t, 'heat', 0.8, 1.4) * (1 - seg(kM, 0.5, 0.9))
      const hot = T.pulse(t, 'approach', 3.0, 5.6)
      pairsA.forEach((d, i) => pA[i].at(OA, d, aPair))
      pA[3].at(OA, angHA, aPair * seg(kHop, 0.3, 0.8), seg(kHop, 0.3, 1) * (1 - kM))
      pairsB.forEach((d, i) => pB[i].at(OB, d, aW * T.seg(t, 'heat', 0.8, 1.4) * (i === 0 ? 1 - seg(kHop, 0.75, 1) : 1), i === 0 ? hot : 0))
      // крупно на перескоке (tb_mno)
      if (beat.zoomHop) {
        const kz = T.win(t, 'waterOut', 0.1, 0.7, 2.0, 2.8)
        const fc = lerp2(oA1, oB, 0.5)
        S.view.zoom = lerp(1, 1.5, kz); S.view.x = (fc[0] - 0.4) * kz; S.view.y = (fc[1] + 0.1) * kz
      }
      chips?.frame(t, a)
      wL.x = ob[0] + 0.2; wL.y = ob[1] - 1.15; wL.a = aW * T.seg(t, 'waterOut', 2.2, 2.8)
      upGas.pose({ x: ob[0], y: ob[1] + 0.6, t: T.local(t, 'waterOut'), w: 1.4, h: 1.6, k: aW * T.seg(t, 'waterOut', 2.6, 3.2) })
      o2L.x = oa[0] + 0.1; o2L.y = oa[1] - 1.3; o2L.a = a * T.win(t, 'result', 1.0, 1.5, 2.0, 2.5)
    },
  }
}

// ================================================================ кислоты: 2 H–O–E → E–O–E + H₂O (P₂O₅ или нагрев)
type AcidIdx = { E: number; O: number; H: number }
/** центральный атом, кислород группы O–H и её водород */
function acidIdx(m: MolModel, pick = 0): AcidIdx {
  const nb = (i: number): number[] => m.bonds.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []))
  const Hs = m.atoms.map((x, i) => (x.el === 'H' ? i : -1)).filter((i) => i >= 0)
  const H = Hs[Math.min(pick, Hs.length - 1)], O = nb(H)[0], E = nb(O).find((i) => m.atoms[i].el !== 'H') ?? 0
  return { E, O, H }
}
/** поворот: E→O(H) смотрит вдоль side (±x), атом H лежит в плоскости экрана (hDown — вниз, иначе вверх) */
function orient(m: MolModel, ix: AcidIdx, side: 1 | -1, hDown: boolean): M3 {
  const p = (i: number): readonly number[] => m.atoms[i].p
  const u = [p(ix.O)[0] - p(ix.E)[0], p(ix.O)[1] - p(ix.E)[1], p(ix.O)[2] - p(ix.E)[2]]
  const R0 = alignRot(u, [side, 0, 0])
  const h = mvec(R0, [p(ix.H)[0] - p(ix.O)[0], p(ix.H)[1] - p(ix.O)[1], p(ix.H)[2] - p(ix.O)[2]])
  // поворот вокруг оси x (она же E→O): атом H — в плоскость экрана, вниз или вверх
  const nb = (i: number): number[] => m.bonds.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []))
  const others = nb(ix.E).filter((i) => i !== ix.O)
  if (others.length < 3) return mmul(axisRot([1, 0, 0], (hDown ? Math.PI : 0) - Math.atan2(h[2], h[1])), R0)
  // тетраэдр (Cl, P): концевой O — за центром (φ = 270°), два других — вверху и внизу спереди (30° и 150°);
  // поворот вокруг вертикали уводит задний атом в сторону от центра — в проекции ничто не ложится друг на друга
  const back = [...others].sort((x, y) => nb(x).length - nb(y).length)[0]
  const w = mvec(R0, [p(back)[0] - p(ix.E)[0], p(back)[1] - p(ix.E)[1], p(back)[2] - p(ix.E)[2]])
  const R1 = mmul(axisRot([1, 0, 0], rad(270) - Math.atan2(w[2], w[1])), R0)
  return mmul(yawPitch(0.5 * side, 0), R1)
}

function acids(S: Stage, T: Timeline, sc: Scenario, f: DehydFocus, kind: Kind): Micro {
  const srcId = idOf(f.source.f) ?? 'hno3'
  const m = molModel(srcId)
  const ixA = acidIdx(m, 0), ixB = acidIdx(m, kind === 'condensation' ? 1 : 0)
  const A = new Frag(S, m), B = new Frag(S, m)
  const RA = orient(m, ixA, 1, true), RB = orient(m, ixB, -1, false)
  // новые связи: O_B–H_A (вода), E_B–O_A (мостик)
  const sW = S.stick(B.atoms[ixB.O], A.atoms[ixA.H], 1)
  const sBr = S.stick(B.atoms[ixB.E], A.atoms[ixA.O], 1)
  const prodF = (sc.final as unknown as DFinal).molecule ?? ''
  const prodId = idOf(prodF) ?? sc.id
  const prod = molecule3d(S, prodId)
  const pm = prod.model
  const nbP = (i: number): number[] => pm.bonds.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []))
  const bridge = pm.atoms.findIndex((x, i) => x.el === 'O' && nbP(i).filter((j) => pm.atoms[j].el !== 'O' && pm.atoms[j].el !== 'H').length === 2)
  console.assert(bridge >= 0, `${sc.id}: мостиковый кислород в модели ${prodId}`)
  const brG = S.glow(0xffb547)
  const brL = S.label(f.result.bridge ?? '', { cls: 'tag', size: 21 })
  const wL = S.label(rich('H₂O'), { cls: 'tag', size: 19 })
  const hpL = S.label(rich('HPO₃'), { cls: 'tag', size: 19 })
  const agL = f.agent ? S.label(rich(f.agent), { cls: 'tag', size: 19 }) : null
  const heap = f.agent ? specimen(S, { kind: 'powder', tint: 'white', seed: 9, size: 1.7 }) : null
  const steamP = kind === 'condensation' ? puffs(S, { kind: 'vapor', color: 0xd7e2f2, n: 5, seed: 6, size: 0.6 }) : null
  const heapP: Vec2 = [7.0, -2.3]
  // тетраэдрические кислоты (HClO₄, H₃PO₄) крупнее — чуть уменьшены и опущены, чтобы не задевать шапку и подпись шага
  const tet = m.bonds.filter(([x, y]) => x === ixA.E || y === ixA.E).length >= 4, sc0 = tet ? 0.85 : 1
  const oA0: Vec2 = [MC[0] - 1.0, MC[1] + (tet ? 0.05 : 0.35)]
  const dOH = D(0.96) * sc0
  // H_A смотрит вниз (на кислород O_B соседа), H_B — вниз влево; после перескока H_A садится под 145,5° → H–O–H = 104,5°
  const angHA = -75, angHB = -110, angHA1 = angHB + 255.5
  return {
    finAt: T.at('final', 0.2),
    frame(t) {
      if (t > T.at('final', 1.2)) return
      const a = T.seg(t, 'reactant', 1.0, 2.0)
      const tl = T.local(t, 'reactant')
      const kAp = T.seg(t, 'approach', 0.6, 3.8)
      const kHop = T.seg(t, 'waterOut', 0.6, 1.8), kOff = T.seg(t, 'waterOut', 2.0, 2.8), kW = T.seg(t, 'waterOut', 2.2, 4.4)
      const kJoin = T.seg(t, 'waterOut', 3.0, 4.8)
      const kX = T.seg(t, 'result', 0.2, 1.2)     // смена на модель оксида
      const aF = a * (1 - kX)
      const amp = 0.05 * T.seg(t, 'heat', 1.0, 3.5) * (1 - T.seg(t, 'waterOut', 0, 0.6))
      const sway = (i: number): M3 => yawPitch(0.16 * Math.sin(tl * 0.5 + i * 2) * (1 - kAp), 0.1 * Math.cos(tl * 0.4 + i) * (1 - kAp))
      const dA = shake(t, 1, amp), dB = shake(t, 2, amp)
      // A: кислород группы O–H — в точке oA (слева приезжает); B: его O_B — справа внизу от O_A (сближаются)
      A.place({ c: [0, 0, 0], scale: sc0, R: mmul(sway(0), RA), a: aF })
      const oA: Vec2 = [oA0[0] - 1.0 * (1 - kAp) + dA[0], oA0[1] + 0.3 * (1 - kAp) + dA[1]]
      const hOA = A.home[ixA.O], shA: Vec3 = [oA[0] - hOA[0], oA[1] - hOA[1], -hOA[2]]
      A.atoms.forEach((_, i) => A.shift(i, shA))
      B.place({ c: [0, 0, 0], scale: sc0, R: mmul(sway(1), RB), a: aF })
      const rel = lerp2([2.6, -2.0], [0.75, -1.65], kAp).map((x) => x * sc0) as Vec2
      const oB0: Vec2 = [oA[0] + rel[0] + dB[0] - dA[0], oA[1] + rel[1] + dB[1] - dA[1]]
      const hOB = B.home[ixB.O], shB: Vec3 = [oB0[0] - hOB[0], oB0[1] - hOB[1], -hOB[2]]
      // мостик: остаток B подъезжает — его E встаёт на длину связи от O_A (угол E–O–E ≈ 118°)
      const OA = A.atoms[ixA.O], EA = A.atoms[ixA.E]
      const eB0: Vec2 = [B.home[ixB.E][0] + shB[0], B.home[ixB.E][1] + shB[1]]
      const u = [EA.x - OA.x, EA.y - OA.y], ul = Math.hypot(u[0], u[1]) || 1
      const th = rad(-(180 - 118)), Lb = D(1.6)
      const v: Vec2 = [-(u[0] / ul), -(u[1] / ul)]
      const vr: Vec2 = [v[0] * Math.cos(th) - v[1] * Math.sin(th), v[0] * Math.sin(th) + v[1] * Math.cos(th)]
      const want: Vec2 = [OA.x + vr[0] * Lb, OA.y + vr[1] * Lb]
      const sj: Vec3 = [shB[0] + (want[0] - eB0[0]) * kJoin, shB[1] + (want[1] - eB0[1]) * kJoin, shB[2]]
      B.atoms.forEach((_, i) => B.shift(i, i === ixB.O || i === ixB.H ? shB : sj))
      // перескок H_A → O_B, затем вода (O_B, H_B, H_A) уходит: в горку P₂O₅ или паром вверх
      const OB = B.atoms[ixB.O], HB = B.atoms[ixB.H], HA = A.atoms[ixA.H]
      const wTo: Vec2 = f.agent ? [heapP[0] - 0.2, heapP[1] + 0.7] : [oB0[0] + 1.4, 3.0]
      const ob = lerp2(oB0, wTo, kW)
      const aW = aF * (1 - (f.agent ? T.seg(t, 'waterOut', 3.8, 4.4) : T.seg(t, 'waterOut', 3.8, 4.6)))
      // вода летит перед молекулами (ближе к зрителю)
      const zW = 1.2 * kW
      OB.at(ob[0], ob[1], zW).set({ a: kOff > 0 ? aW : aF })
      const hb = dir(ob, dOH, angHB)
      HB.at(hb[0], hb[1], zW).set({ a: kOff > 0 ? aW : aF })
      const ha0 = dir(oA, dOH, angHA), ha1 = dir(ob, dOH, angHA1)
      const ha = kHop <= 0 ? ha0 : kHop >= 1 ? ha1 : hop(ha0, dir(oB0, dOH, angHA1), kHop, 0.5)
      HA.at(ha[0], ha[1], 0.3 + 1.2 * kW).set({ a: kHop >= 1 ? aW : aF })
      setQ(HA, kHop > 0.05 && kHop < 0.95 ? '+' : '', aF)
      const sOH = A.stickOf(ixA.O, ixA.H); if (sOH >= 0) A.sticks[sOH].a = 1 - seg(kHop, 0, 0.3)
      const sEO = B.stickOf(ixB.E, ixB.O); if (sEO >= 0) B.sticks[sEO].a = 1 - kOff
      sW.a = seg(kHop, 0.8, 1); sBr.a = seg(kJoin, 0.75, 1)
      // P₂O₅: горка появляется на шаге heat, вода уходит в неё — там подпись HPO₃
      if (heap && agL) {
        const kh = T.seg(t, 'heat', 0.6, 1.6) * (1 - T.seg(t, 'result', 2.6, 3.4))
        heap.pose({ x: heapP[0], y: heapP[1], k: kh })
        agL.x = heapP[0]; agL.y = heapP[1] - 0.55; agL.a = kh * (1 - T.seg(t, 'waterOut', 2.6, 3.2))
        hpL.x = heapP[0]; hpL.y = heapP[1] - 0.55; hpL.a = kh * T.seg(t, 'waterOut', 4.4, 5.0)
      }
      steamP?.pose({ x: ob[0], y: ob[1] + 0.5, t: T.local(t, 'waterOut'), w: 1.3, h: 1.6, k: aW * T.seg(t, 'waterOut', 2.6, 3.2) })
      if (f.agent) { wL.x = ob[0] + 0.2; wL.y = ob[1] + 1.0; wL.a = aW * T.seg(t, 'waterOut', 3.0, 3.4) }
      else { wL.x = ob[0] + 1.05; wL.y = ob[1] + 0.1; wL.a = aW * T.seg(t, 'waterOut', 3.6, 4.0) }
      // модель оксида с мостиком (result) → итоговая структура (final)
      const mid = lerp2([EA.x, EA.y], [B.atoms[ixB.E].x, B.atoms[ixB.E].y], 0.5)
      const aP = kX * (1 - T.seg(t, 'final', 0, 0.8))
      if (aP > 0.003) {
        prod.pose({ ...prod.turn(T.local(t, 'result')), c: [mid[0], mid[1] + 0.2, 0], a: aP, labels: 1, tags: 0 })
        const Ob = prod.atoms[bridge]
        if (Ob) { brG.x = Ob.x; brG.y = Ob.y; brG.z = -0.3; brG.s = 1.6; brG.a = aP * 0.7 * T.seg(t, 'result', 1.2, 1.8) }
        brL.x = mid[0]; brL.y = mid[1] - 2.2; brL.a = aP * T.seg(t, 'result', 1.4, 2.0)
      }
    },
  }
}

const gen: SceneGenerator = (S, sc, T) => buildDehydration(S, sc, T)
export default gen
