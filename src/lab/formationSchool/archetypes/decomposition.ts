// Архетип decomposition (director §3.10, §3.15, §6): вещество при нагревании распадается (N₂O₄ — наоборот: на холоде
// две молекулы соединяются). Слева — «лабораторный стол» (пробирка / тигель, нагрев или лёд, проба газа), справа —
// частицы «как на доске». Шесть ходов (по варианту сценария):
//   permanganate-heat  (mno2, tb_k2mno4): 2KMnO₄ → K₂MnO₄ + MnO₂ + O₂. Один опыт — два героя: у mno2 разрушается ион
//                      MnO₄⁻ (две связи Mn–O рвутся, O²⁻ отдают 4 e⁻: три — своему Mn, один — соседнему иону), у
//                      tb_k2mno4 уцелевший ион принимает один e⁻ (тетраэдр цел, заряд 1− → 2−, фиолетовый → зелёный);
//   oxide-loses-oxygen (cu2o, tb_mn2o3, tb_mn3o4): слой ионов; два иона O²⁻ уходят и оставляют по два e⁻ катионам
//                      (Cu²⁺ → Cu⁺; Mn⁴⁺ → Mn³⁺; у Mn₃O₄ — неравно: один Mn²⁺ и два Mn³⁺); температура над стрелкой;
//   nitrate-heat       (salt_na_no2, salt_k_no2): в NO₃⁻ рвётся связь N–O⁻, её пара остаётся у азота (N⁺⁵ → N⁺³), ион
//                      сгибается в уголок NO₂⁻; лучинка в пробирке / уголёк в расплаве;
//   carbonate-heat     (bao): CO₃²⁻ → CO₂ + O²⁻ без перехода электронов; известковая вода мутнеет;
//   ammonium-nitrate-heat (n2o): N⁻³ отдаёт четыре e⁻ азоту N⁺⁵, атомы перестраиваются в N₂O и две H₂O; остатка нет;
//   dimerization-cool  (tb_n2o4): два нечётных электрона NO₂ → общая пара N–N на холоде, газ бледнеет; при нагревании
//                      связь рвётся, газ буреет снова (⇄).
// Шаги: reactant → heat → break → gas (⟶) → residue → final. Всё — из сценария: focus (source, breaks, redox, gas,
// residue, anionChange, condition, direction), final, chips, notes; уникальный момент — BEATS по unique.beat; особое —
// hooks (setup / frame).
import { chargeOf, D, lerp, rad, rich, seg } from '../engine'
import type { Atom, Electron, L10n, Scenario, SceneGenerator, SceneRuntime, Stage, Stick, Timeline, Vec2, Vec3 } from '../engine'
import { ionRadius } from '../acts/atoms'
import { angleMark, ionBrackets, stateMark } from '../acts/marks'
import { oxChips } from '../acts/redox'
import type { OxChipSpec } from '../acts/redox'
import { heatGlow } from '../acts/energy'
import { flame, puffs } from '../acts/props'
import { Pair, around, shake, specimen, splint, vessel } from '../acts/bench'
import type { SpecimenKind } from '../acts/bench'
import { Frag, alignRot, axisRot, flyE, mmul, mvec, yawPitch } from '../acts/frag'
import type { FragPlace, M3 } from '../acts/frag'
import { FIT, fromFinal, ionTpl, ionicLattice, molModel, parseElems, qText } from '../structures'
import type { FinalBuilt, FinalSpec, IonSpec, Struct } from '../structures'

// ================================================================ данные сценария
type Ion = { f: string; n: number }
export type DecoFocus = {
  source: { f: string; n: number; ions?: Ion[]; tint?: string | null; shape?: string; angle?: number; unpairedOn?: string; forms?: { bond: string; from: string } }
  direction: 'heat' | 'cool'
  condition?: string | null
  breaks: Array<{ in: string; bond: string; n: number; when?: string }>
  redox?: { halfReactions: string[]; focusEl: string; from: number; to: number } | null
  gas?: { f: string; n: number; test?: 'splint' | 'limewater' | 'none'; bubblesInMelt?: boolean; shape?: string; chain?: string } | null
  residue: Array<{ f: string; tint?: string | null; focus?: boolean; ions?: Ion[]; as?: string; state?: string }>
  anionChange?: { from: string; to: string; shapeFrom?: string; shapeTo?: string } | null
}
type DFinal = FinalSpec & { tint?: string; habit?: string }
type Kind = 'permanganate' | 'oxide' | 'nitrate' | 'carbonate' | 'ammonium' | 'dimer'

/** уникальный момент (по unique.beat) */
export type DecoBeat = {
  /** проба газа тлеющей лучинкой (по умолчанию — если gas.test = splint) */
  splint?: boolean
  /** уголёк, брошенный в расплав, вспыхивает и прыгает (селитра) */
  ember?: boolean
  /** residue: ион сгибается крупно, с дугой угла (NaNO₂) */
  bend?: boolean
  /** residue: у ионов одного элемента разные ореолы и подпись residue[].as (Mn₃O₄) */
  twoKinds?: boolean
}
const BEATS: Readonly<Record<string, DecoBeat>> = {
  splintFlares: { splint: true },
  greenResidue: { splint: false },
  blackToRed: { splint: false },
  about550: { splint: false },
  above900: { splint: true, twoKinds: true },
  triangleToBent: { splint: true, bend: true },
  saltpeterBubbles: { splint: false, ember: true },
  carbonateSplits: {},
  twoNitrogensMeet: {},
  brownFadesCold: {},
}

export type DecoCtx = { S: Stage; sc: Scenario; T: Timeline; f: DecoFocus; fin: DFinal; beat: DecoBeat; kind: Kind; finB: FinalBuilt | null }
export type DecoHooks = { beat?: DecoBeat; setup?(c: DecoCtx): void; frame?(t: number, c: DecoCtx): void }

// ================================================================ помощники
type Act = { frame(t: number): void }
const STEPS = ['reactant', 'heat', 'break', 'gas', 'residue', 'final']
const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
const LIMEWATER = L3('известковая вода', 'ohakli suv', 'limewater')
const dir = (c: readonly number[], r: number, deg: number): Vec2 => [c[0] + r * Math.cos(rad(deg)), c[1] + r * Math.sin(rad(deg))]
const lerp2 = (a: readonly number[], b: readonly number[], k: number): Vec2 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]
const elOf = (f: string): string => parseElems(f)[0]?.el ?? 'O'
/** ион-шарик схемы: радиус по заряду */
const ionBall = (S: Stage, f: string): Atom => S.atom(elOf(f), { r: ionRadius(elOf(f), chargeOf(f)) })
const setQ = (A: Atom, q: string, a: number): void => { A.q = q; A.qA = q ? a : 0 }

function kindOf(sc: Scenario, f: DecoFocus): Kind {
  const v = sc.variant ?? ''
  if (f.direction === 'cool' || v.startsWith('dimer')) return 'dimer'
  if (v.startsWith('ammonium') || /NH₄/.test(f.source.f)) return 'ammonium'
  if (v.startsWith('permanganate') || /MnO₄/.test(f.source.f)) return 'permanganate'
  if (f.anionChange?.from === 'NO₃⁻') return 'nitrate'
  if (f.anionChange?.from === 'CO₃²⁻') return 'carbonate'
  return 'oxide'
}

// ---------------- раскладка кадра (мир 20 × 11,25; центр сцены y ≈ +0,3)
const VX = -6.6          // «стол»: пробирка / тигель
const MC: Vec2 = [1.0, 0.45]   // частицы
const TUBE = { x: VX, y: -0.45, w: 1.05, h: 3.0 }
const CRUC = { x: VX, y: -1.45, w: 2.3, h: 1.35 }

// ================================================================ генератор
export function buildDecomposition(S: Stage, sc: Scenario, T: Timeline, hooks: DecoHooks = {}): SceneRuntime {
  const f = sc.focus as unknown as DecoFocus
  const fin = sc.final as unknown as DFinal
  const kind = kindOf(sc, f)
  const beat: DecoBeat = { splint: f.gas?.test === 'splint', ...(BEATS[sc.unique.beat] ?? {}), ...hooks.beat }
  console.assert(STEPS.every((id) => T.has(id)), `${sc.id}: шаги архетипа decomposition`)
  // --- наука: заряд источника = 0; у ОВР полуреакции героя записаны; у N₂O₄ и BaCO₃ электроны не переходят
  if (f.source.ions) console.assert(f.source.ions.reduce((s, i) => s + chargeOf(i.f) * i.n, 0) === 0, `${sc.id}: заряд ионов источника`)
  console.assert(!f.redox === (kind === 'carbonate' || kind === 'dimer'), `${sc.id}: переход электронов ↔ вариант`)
  if (f.redox) console.assert(f.redox.halfReactions.some((h) => h.includes(`${f.redox?.focusEl}`)), `${sc.id}: полуреакция героя`)

  // ---------------- итог
  const finB: FinalBuilt | null = fromFinal(S, sc.id, fin)
  const isGas = fin.kind === 'gas'
  const finText = (sc.chips ?? []).find((c) => c.step === 'final')?.text.ru ?? ''
  const prodKind: SpecimenKind = /порош/.test(finText) ? 'powder' : 'crystals'
  const hero = f.residue.find((r) => r.focus) ?? f.residue[0]
  const prod = isGas ? null : specimen(S, { kind: prodKind, tint: fin.tint ?? hero?.tint ?? 'white', n: 5, seed: 11, size: 1.6 })
  const side = f.residue.find((r) => !r.focus && r.f !== 'H₂O' && r.tint)
  const prod2 = !isGas && side ? specimen(S, { kind: 'crystals', tint: side.tint ?? 'white', n: 3, seed: 21, size: 0.9 }) : null
  const legend = S.label('', { fixed: true, ax: 0, size: 19 })
  const ctx: DecoCtx = { S, sc, T, f, fin, beat, kind, finB }

  const bench = benchAct(S, T, sc, f, kind, beat)
  const micro: Micro = (kind === 'permanganate' ? permanganate : kind === 'oxide' ? oxideLoses : kind === 'nitrate' ? nitrate
    : kind === 'carbonate' ? carbonate : kind === 'ammonium' ? ammonium : dimer)(S, T, sc, f, beat)
  // итоговая структура: со шага residue (latIn) — рост и подсветка соседей; газ — на «Итоге»
  const latIn = micro.latIn
  const cnKnown = (fin.cn ?? []).some((x) => x != null)
  hooks.setup?.(ctx)

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      S.view.zoom = 1.0
      bench.frame(t)
      micro.frame(t)
      if (finB && !isGas && t >= T.at('residue', latIn)) {
        const tl = t - T.at('residue', latIn)
        const kIn = seg(t, T.at('residue', latIn), T.at('residue', latIn + 0.7))
        S.view.zoom = lerp(1.0, FIT.zoom, seg(t, T.at('residue', latIn - 0.3), T.at('residue', latIn + 0.7)))
        const grow = seg(t, T.at('residue', latIn), T.at('residue', latIn + 2.2))
        const hl = seg(t, T.at('residue', latIn + 2.3), T.at('residue', latIn + 2.9)) * (1 - T.seg(t, 'final', 1.2, 1.8))
        const c = finB.st.hlCenter
        finB.pose({ tl, a: kIn, grow, hl, labels: 0, tags: 0, ...(cnKnown ? {} : { hlParts: [c, ...(finB.st.parts[c]?.nb ?? []).slice(0, 2)] }), ...(micro.finPose?.(t) ?? {}) })
        for (const L of finB.st.tagLabels) if (L) L.a = 0
        if (finB.legend) { legend.html = finB.legend(S.theme); legend.x = 62; legend.y = 508; legend.a = kIn }
      }
      if (finB && isGas && t >= T.at('final') - 0.001) {
        const kz = T.seg(t, 'final', 0, 1.0)
        S.view.zoom = lerp(1.0, FIT.gasZoom, kz)
        if (kind === 'dimer') { S.view.x = 1.5 * kz; S.view.y = 0.8 * kz }
        finB.pose({ tl: T.local(t, 'final'), a: T.seg(t, 'final', 0.3, 1.2), labels: 1 })
      }
      if (t >= T.at('final') - 0.001) {
        prod?.pose({ x: 6.5, y: -2.6, k: T.seg(t, 'final', 0.8, 1.6) })
        prod2?.pose({ x: 7.9, y: -2.6, k: T.seg(t, 'final', 1.2, 2.0) })
      }
      hooks.frame?.(t, ctx)
    },
  }
}

// ================================================================ «стол»: пробирка / тигель, нагрев / лёд, проба газа
function benchAct(S: Stage, T: Timeline, sc: Scenario, f: DecoFocus, kind: Kind, beat: DecoBeat): Act {
  const crucible = kind === 'oxide' || kind === 'carbonate'
  const gasSrc = kind === 'dimer'
  const B = crucible ? CRUC : TUBE
  const ves = vessel(S, crucible ? 'crucible' : 'tube', gasSrc ? 0.9 : 0.3)
  const tint0 = f.source.tint ?? 'white'
  const hero = f.residue.find((r) => r.focus) ?? f.residue[0]
  const tint1 = kind === 'ammonium' ? null : kind === 'nitrate' ? 'white' : hero?.tint ?? tint0
  const pw = crucible ? specimen(S, { kind: 'powder', tint: tint0, seed: 6, size: 1.35 }) : null
  const lab = S.label(sc.reactants[0]?.label ?? rich(f.source.f), { cls: 'muted', size: 17 })
  const glowBox = { x: B.x, y: B.y - (crucible ? 0.1 : 0.2), w: 2.6, h: B.h + 0.4 }
  const cond = f.condition && f.condition !== 't°' ? f.condition : null
  const heat = heatGlow(S, { mode: f.direction === 'cool' ? 'cool' : 'heat', box: glowBox, badge: [B.x - 1.25, -2.75], label: f.direction === 'cool' ? undefined : cond ?? undefined })
  const back = gasSrc ? heatGlow(S, { mode: 'heat', box: glowBox, badge: [B.x - 1.25, -2.75] }) : null
  const top = B.y + B.h / 2
  const sp = beat.splint ? splint(S) : null
  const o2puff = kind !== 'dimer' ? puffs(S, { kind: 'vapor', color: kind === 'ammonium' ? 0xd7e2f2 : 0xdfe8f5, n: 5, seed: 4, size: 0.5 }) : null
  const lime = f.gas?.test === 'limewater' ? vessel(S, 'tube', 0.55) : null
  const limeBub = lime ? puffs(S, { kind: 'bubbles', color: 0xbfd7f2, n: 6, seed: 9, size: 0.09 }) : null
  const limeLab = lime ? S.label(LIMEWATER, { cls: 'muted', size: 16 }) : null
  const LX = VX + 2.3
  const meltBub = f.gas?.bubblesInMelt ? puffs(S, { kind: 'bubbles', color: 0xcfe0f5, n: 7, seed: 12, size: 0.08 }) : null
  const ember = beat.ember ? S.glow(0xff6a1a) : null
  const emFl = beat.ember ? flame(S, { color: 0xffc04d }) : null
  const melts = kind === 'nitrate' || kind === 'ammonium'
  return {
    frame(t) {
      // стол виден до шага residue (там вещество перестраивается в итоговую структуру); у газов — до «Итога»
      const keep = gasSrc || kind === 'ammonium'
      if (t > (keep ? T.at('final', 1.0) : T.at('residue', 3.2))) return
      const a = T.seg(t, 'reactant', 0.1, 1.0) * (1 - (keep ? T.seg(t, 'final', 0, 0.8) : T.seg(t, 'residue', 2.0, 2.8)))
      const tl = T.local(t, 'reactant')
      // содержимое: цвет меняется на шаге residue (у N₂O₄ — бледнеет на gas и буреет снова на residue)
      const kTint = T.seg(t, 'residue', 0.2, 1.6)
      const melt = melts ? T.seg(t, 'heat', 1.2, 3.0) : 0
      let fillA = 1
      if (gasSrc) fillA = 1 - 0.8 * T.seg(t, 'gas', 0.6, 3.2) + 0.8 * T.seg(t, 'residue', 0.8, 3.0)
      if (kind === 'ammonium') fillA = 1 - T.seg(t, 'gas', 0.4, 3.6)
      if (melts) fillA *= 1 - 0.45 * melt
      ves.pose({ x: B.x, y: B.y, w: B.w, h: B.h, a, fillA: crucible ? 0 : fillA, tint: gasSrc ? 'brown' : tint0, tintTo: crucible ? null : tint1 && tint1 !== tint0 ? tint1 : null, tintK: kTint })
      pw?.pose({ x: B.x, y: B.y - B.h / 2 + 0.16, k: a, size: 1.35, tintTo: tint1 !== tint0 ? tint1 : null, tintK: kTint })
      lab.x = B.x; lab.y = -2.75; lab.a = T.seg(t, 'reactant', 0.6, 1.2) * (1 - T.seg(t, 'heat', 0, 0.5))
      // нагрев / лёд: с шага heat до конца шага gas
      const kH = T.seg(t, 'heat', 0.2, 1.2) * (1 - (gasSrc ? T.seg(t, 'residue', 0, 0.8) : T.seg(t, 'residue', 1.6, 2.4)))
      heat.pose({ t, k: kH * a, badge: T.seg(t, 'heat', 0.6, 1.2) * (1 - T.seg(t, 'break', 0.2, 0.8) * (gasSrc ? 1 : 0)) })
      back?.pose({ t, k: T.seg(t, 'residue', 0.3, 1.2) * a, badge: T.seg(t, 'residue', 0.6, 1.2) * a })
      // газ выходит из пробирки: лёгкий пар над горлышком
      o2puff?.pose({ x: B.x, y: top + 0.1, t: T.local(t, 'gas'), w: 0.5, h: 1.6, k: T.win(t, 'gas', 0.8, 1.4, T.dur('gas') - 0.4, T.dur('gas')) * a, rate: 0.8 })
      // проба: тлеющая лучинка у горлышка — вспыхивает, когда до неё доходит кислород
      sp?.pose({ x: B.x + 0.15, y: top + 0.35, t: T.local(t, 'gas'), k: T.win(t, 'gas', 0.4, 1.0, T.dur('gas') + 0.4, T.dur('gas') + 1.0) * a, flare: T.seg(t, 'gas', 2.2, 2.8), ang: 35, len: 2.2 })
      // известковая вода мутнеет
      if (lime && limeBub && limeLab) {
        const kl = T.win(t, 'gas', 0.3, 0.9, T.dur('gas') + 0.4, T.dur('gas') + 1.0) * a
        lime.pose({ x: LX, y: -0.85, w: 1.0, h: 2.5, a: kl, fillA: 1, tint: 'pale-blue', tintTo: 'white', tintK: T.seg(t, 'gas', 2.2, 4.2) })
        limeBub.pose({ x: LX, y: -1.8, t: T.local(t, 'gas'), w: 0.4, h: 0.9, k: kl * T.seg(t, 'gas', 1.6, 2.2) })
        limeLab.x = LX; limeLab.y = -2.75; limeLab.a = kl
      }
      // расплав селитры: пузырьки кислорода; уголёк падает и вспыхивает, прыгая по поверхности
      if (meltBub) meltBub.pose({ x: B.x, y: B.y - B.h / 2 + 0.25, t, w: 0.55, h: 0.75, k: a * T.seg(t, 'heat', 2.4, 3.2) * (1 - T.seg(t, 'residue', 0.4, 1.2)) })
      if (ember && emFl) {
        const kF = T.seg(t, 'gas', 1.2, 2.2), surf = B.y - B.h / 2 + 0.9
        const jump = 0.18 * Math.abs(Math.sin(T.local(t, 'gas') * 5.5)) * T.seg(t, 'gas', 2.3, 2.6)
        const ex = lerp(B.x + 1.6, B.x + 0.05, kF), ey = lerp(2.4, surf, kF) + 0.6 * Math.sin(Math.PI * kF) + jump
        const ke = T.win(t, 'gas', 0.6, 1.0, T.dur('gas') + 0.2, T.dur('gas') + 0.8) * a
        ember.x = ex; ember.y = ey; ember.z = 1.3; ember.s = 0.85 + 0.12 * Math.sin(tl * 9) + 0.5 * T.pulse(t, 'gas', 2.2, 3.4); ember.a = ke
        emFl.pose({ x: ex, y: ey + 0.1, t: T.local(t, 'gas'), k: ke * T.seg(t, 'gas', 2.3, 2.7), h: 1.5 })
      }
    },
  }
}

// ================================================================ частицы: общий каркас ходов
type Micro = Act & {
  /** с какой секунды шага residue в кадре итоговая структура */
  latIn: number
  /** добавка к позе итоговой структуры (подсветка вида ионов и т. п.) */
  finPose?(t: number): Record<string, unknown> | undefined
}
type MicroFn = (S: Stage, T: Timeline, sc: Scenario, f: DecoFocus, beat: DecoBeat) => Micro

/** решётка-схема источника на шаге reactant (с подсветкой одной частицы) — у твёрдых источников */
function sourceLattice(S: Stage, T: Timeline, f: DecoFocus): Act {
  const ions: IonSpec[] = (f.source.ions ?? []).map((i) => ({ f: i.f, n: i.n }))
  const lat: Struct | null = ions.length ? ionicLattice(S, { kind: 'schema', ions, cn: [null, null] }) : null
  return {
    frame(t) {
      if (!lat || t > T.at('heat', 1.0)) return
      const a = T.seg(t, 'reactant', 1.2, 2.2) * (1 - T.seg(t, 'heat', 0.1, 0.9))
      const tl = T.local(t, 'reactant')
      lat.pose({ ...lat.turn(tl), c: [MC[0], MC[1], 0], scale: lat.fit * 0.62, a, labels: 1, tags: 0, hl: T.seg(t, 'reactant', 3.0, 3.8) * 0.8 })
      for (const L of lat.tagLabels) if (L) L.a = 0
    },
  }
}
/** молекула O₂ собирается из двух атомов и улетает вверх (шаг gas) */
function o2Rise(S: Stage, T: Timeline, Oa: Atom, Ob: Atom, o: { up?: Vec2; m?: Vec2; join?: [number, number]; rise?: [number, number] } = {}): { st: Stick; mark: ReturnType<typeof stateMark>; frame(t: number, pa: Vec2, pb: Vec2, a: number): void } {
  const st = S.stick(Oa, Ob, 2)
  const mark = stateMark(S, 'up')
  const [j0, j1] = o.join ?? [0.2, 1.6], [r0, r1] = o.rise ?? [1.9, 4.6]
  return {
    st, mark,
    frame(t, pa, pb, a) {
      const kJ = T.seg(t, 'gas', j0, j1), kR = T.seg(t, 'gas', r0, r1)
      const m = o.m ?? lerp2(pa, pb, 0.5), d = D(1.21) / 2
      const up = o.up ?? [m[0] - 0.6, 3.1]
      const c = lerp2(m, up, kR)
      const qa: Vec2 = [c[0] - d, c[1]], qb: Vec2 = [c[0] + d, c[1]]
      const A = a * (1 - T.seg(t, 'gas', r1 - 0.5, r1))
      Oa.at(...lerp2(pa, qa, kJ), 0.2).set({ a: A, q: '', qA: 0 })
      Ob.at(...lerp2(pb, qb, kJ), 0.2).set({ a: A, q: '', qA: 0 })
      st.a = seg(kJ, 0.7, 1)
      mark.frame(c[0] + 1.1, c[1], T.seg(t, 'gas', r0, r0 + 0.5), A)
    },
  }
}

// ================================================================ 2KMnO₄ → K₂MnO₄ + MnO₂ + O₂ (mno2: разрушенный ион; tb_k2mno4: уцелевший)
const permanganate: MicroFn = (S, T, _sc, f) => {
  const r = f.redox!
  const toMnO2 = r.to === 4
  const lat = sourceLattice(S, T, f)
  const tpl = ionTpl('MnO₄⁻')
  const big = new Frag(S, tpl), small = new Frag(S, tpl, { r: 0.85 })
  const H = toMnO2 ? big : small, K = toMnO2 ? small : big     // H — разрушается, K — уцелеет
  const kIon = ionBall(S, 'K⁺'), kIon2 = ionBall(S, 'K⁺')
  const brB = ionBrackets(S, big.atoms, '−', { pad: 0.32 }), brS = ionBrackets(S, small.atoms, '−', { pad: 0.28 })
  const brH = toMnO2 ? brB : brS, brK = toMnO2 ? brS : brB
  const R0: M3 = yawPitch(0.62, 0.38)
  const scB = 1.5, scS = 1.05
  // места: герой — в середине; второй ион — справа внизу (mno2) или слева внизу (tb_k2mno4)
  const cB: Vec3 = [MC[0] - 0.2, MC[1] + 0.1, 0], cS: Vec3 = toMnO2 ? [MC[0] + 3.7, MC[1] - 1.5, 0] : [MC[0] - 3.9, MC[1] - 1.2, 0]
  const pB: FragPlace = { c: cB, scale: scB, R: R0 }, pS: FragPlace = { c: cS, scale: scS, R: R0 }
  // уходят два O разрушаемого иона: самые «верхние слева» на экране
  const pH = toMnO2 ? pB : pS
  const scoreO = [1, 2, 3, 4].map((i) => { const w = H.at(tpl.atoms[i].p, pH); return { i, s: 0.35 * w[1] - w[0] } }).sort((x, y) => y.s - x.s)
  const leave = [scoreO[0].i, scoreO[1].i]
  const es: Electron[] = [0, 1, 2, 3].map(() => S.electron())
  const ox: OxChipSpec[] = []
  const tE = (j: number): number => T.at('break', 2.0 + 0.75 * j)
  // переход: mno2 — 3 e⁻ к своему Mn, 1 — к соседнему; tb_k2mno4 — один e⁻ к герою (остальные — к своему Mn, за кадром)
  if (toMnO2) {
    ox.push({ atom: big.atoms[0], from: 7, to: 4, change: tE(2) + 0.9 }, { atom: small.atoms[0], from: 7, to: 6, change: tE(3) + 0.9 })
    for (const i of leave) ox.push({ atom: big.atoms[i], from: -2, to: 0, change: tE(i === leave[0] ? 1 : 3) + 0.45 })
  } else {
    ox.push({ atom: big.atoms[0], from: 7, to: 6, change: T.at('break', 3.4) })
  }
  const chips = oxChips(T, ox, { show: { step: 'break', at: 0.4 }, hide: { step: 'residue', at: 0.8 }, dy: 0.15 })
  const gas = o2Rise(S, T, H.atoms[leave[0]], H.atoms[leave[1]], toMnO2 ? { m: [cB[0] - 2.2, cB[1] + 2.0], up: [cB[0] - 4.2, cB[1] + 2.35] } : { up: [MC[0] - 3.8, 2.8] })
  const glowV = S.glow(0x9b4dd6), glowG = S.glow(0x2f8f4a)
  // уцелевший ион: одна двойная связь Mn=O становится одинарной (школьная формула MnO₄²⁻: две Mn=O, две Mn–O⁻)
  const opened = K.stickOf(0, 3)
  return {
    latIn: 2.4,
    frame(t) {
      lat.frame(t)
      if (t < T.at('heat') - 0.001 || t > T.at('residue', 3.0)) return
      const a = T.seg(t, 'heat', 0.3, 1.1) * (1 - T.seg(t, 'residue', 2.0, 2.8))
      const amp = 0.06 * T.seg(t, 'heat', 1.0, 3.5) * (1 - T.seg(t, 'gas', 0, 1.0))
      const yaw = 0.25 * Math.sin(T.local(t, 'heat') * 0.3)
      const R = mmul(yawPitch(yaw, 0), R0)
      big.place({ ...pB, R, a }); small.place({ ...pS, R, a: a * 0.7, labels: 0.8 })
      // дрожат ионы целиком
      const d1 = shake(t, 1, amp), d2 = shake(t, 2, amp)
      big.atoms.forEach((_, i) => big.shift(i, [d1[0], d1[1], 0])); small.atoms.forEach((_, i) => small.shift(i, [d2[0], d2[1], 0]))
      const kK = 1 - T.seg(t, 'break', 0, 0.6)
      const k1: Vec2 = toMnO2 ? [cB[0] - 2.6, cB[1] + 1.6] : [cB[0] + 2.7, cB[1] + 1.4], k2: Vec2 = toMnO2 ? [cS[0] + 1.6, cS[1] + 1.3] : [cB[0] + 3.0, cB[1] - 1.5]
      kIon.at(k1[0], k1[1], 0).set({ a: a * kK, q: '+', qA: a * kK })
      kIon2.at(k2[0], k2[1], 0).set({ a: a * 0.6 * kK, q: '+', qA: a * 0.6 * kK })
      // разрыв: у разрушаемого иона гаснут две связи, два атома O отходят
      const kOff = T.seg(t, 'break', 0.8, 2.0)
      const away = (i: number): Vec2 => { const h = H.home[i], c = H.home[0]; const u = [h[0] - c[0], h[1] - c[1]], l = Math.hypot(u[0], u[1]) || 1; return [h[0] + (u[0] / l) * 0.9 * kOff, h[1] + (u[1] / l) * 0.9 * kOff] }
      for (const i of leave) { const s = H.stickOf(0, i); if (s >= 0) H.sticks[s].a = 1 - kOff; const p = away(i); H.atoms[i].at(p[0], p[1], H.home[i][2]) }
      // электроны: от уходящих O
      const src = (j: number): Vec2 => { const A = H.atoms[leave[j < 2 ? 0 : 1]]; return [A.x, A.y] }
      if (toMnO2) {
        for (let j = 0; j < 4; j++) {
          const to = j < 3 ? big.atoms[0] : small.atoms[0]
          flyE(es[j], t, tE(j), tE(j) + 0.9, src(j), [to.x + 0.25 * (j - 1), to.y + 0.45], { alpha: a, keep: true, lift: j === 3 ? 0.4 : 0.8 })
          es[j].a *= 1 - T.seg(t, 'gas', 0, 0.6)
        }
      } else {
        // один электрон — к уцелевшему иону (со стороны разрушенного)
        flyE(es[0], t, T.at('break', 2.4), T.at('break', 3.4), src(0), [big.atoms[0].x - 0.3, big.atoms[0].y + 0.45], { alpha: a, keep: true, lift: 0.9 })
        es[0].a *= 1 - T.seg(t, 'gas', 0, 0.6)
        // связь Mn=O → Mn–O (тетраэдр цел)
        const kO = T.seg(t, 'break', 3.6, 4.6)
        if (opened >= 0) { K.sticks[opened].sp = 1 - kO; K.sticks[opened].la[1] = 1 - kO }
      }
      // скобки и заряды: разрушенный ион теряет скобки; уцелевший — заряд 2−
      const qHot = toMnO2 ? tE(3) + 0.9 : T.at('break', 3.4)
      brH.a = a * (toMnO2 ? 1 : 0.7) * (1 - T.seg(t, 'break', 1.4, 2.0))
      brK.a = a * (toMnO2 ? 0.7 : 1)
      brK.q = t < qHot ? '−' : '2−'
      chips.frame(t, a)
      for (const i of leave) H.atoms[i].oxA *= T.seg(t, 'break', 1.4, 1.9) * (1 - T.seg(t, 'gas', 0.1, 0.6))
      // газ: два освободившихся O → O₂ ↑
      if (t >= T.at('gas') - 0.001) gas.frame(t, away(leave[0]), away(leave[1]), a)
      else gas.st.a = 0
      // цвет уцелевшего иона: фиолетовый → тёмно-зелёный (residue); у mno2 — остаток MnO₂ без скобок
      const kG = T.seg(t, 'residue', 0.2, 1.6)
      const gK = K.atoms[0]
      glowV.x = gK.x; glowV.y = gK.y; glowV.z = -0.5; glowV.s = toMnO2 ? 2.4 : 3.6; glowV.a = a * 0.32 * (1 - kG) * T.seg(t, 'heat', 0.6, 1.4)
      glowG.x = gK.x; glowG.y = gK.y; glowG.z = -0.5; glowG.s = toMnO2 ? 2.4 : 3.6; glowG.a = a * 0.38 * kG
    },
  }
}

// ================================================================ оксид теряет кислород: слой ионов, электроны — катионам
const oxideLoses: MicroFn = (S, T, sc, f, beat) => {
  const lat = sourceLattice(S, T, f)
  const ions = f.source.ions ?? []
  const catF = ions.find((i) => i.f.endsWith('⁺'))?.f ?? 'Cu²⁺'
  const nCat = ions.find((i) => i.f === catF)?.n ?? 4, nO = ions.find((i) => i.f === 'O²⁻')?.n ?? 4
  const el = elOf(catF), z0 = chargeOf(catF)
  // раскладка: Cu²⁺/O²⁻ 1 : 1 — два ряда в шахматном порядке; Mn⁴⁺/O²⁻ 1 : 2 — ряд катионов между рядами O²⁻
  const dx = 1.75, dy = nO === nCat ? 0.9 : 1.6
  const cols = nO === nCat ? nCat : nCat
  const xs = Array.from({ length: cols }, (_, i) => MC[0] + (i - (cols - 1) / 2) * dx)
  const yc = nO === nCat ? MC[1] : MC[1] - 0.35
  type Slot = { A: Atom; p: Vec2; el: string }
  const cats: Slot[] = [], oxs: Slot[] = []
  if (nO === nCat) {
    xs.forEach((x, i) => { const top = i % 2 === 0; cats.push({ A: ionBall(S, catF), p: [x, yc + (top ? -dy : dy)], el }); oxs.push({ A: ionBall(S, 'O²⁻'), p: [x, yc + (top ? dy : -dy)], el: 'O' }) })
  } else {
    xs.forEach((x) => { cats.push({ A: ionBall(S, catF), p: [x, yc], el }) })
    xs.forEach((x) => { oxs.push({ A: ionBall(S, 'O²⁻'), p: [x, yc + dy], el: 'O' }); oxs.push({ A: ionBall(S, 'O²⁻'), p: [x, yc - dy], el: 'O' }) })
  }
  console.assert(cats.length === nCat && oxs.length === nO, `${sc.id}: ионы слоя ${cats.length}/${oxs.length}`)
  // уходят два O²⁻ верхнего ряда (у 1 : 1 — «каждый второй»): 0-й и 2-й по x
  const topO = oxs.map((o, i) => ({ o, i })).filter((x) => x.o.p[1] > yc).sort((p, q) => p.o.p[0] - q.o.p[0])
  const leave = [topO[0].i, topO[Math.min(2, topO.length - 1)].i]
  // кому электроны: 4 e⁻ по одному каждому катиону (Cu, Mn₂O₃) или 2 + 1 + 1 (Mn₃O₄)
  const near = (o: Slot): number[] => cats.map((c, i) => ({ i, d: Math.hypot(c.p[0] - o.p[0], c.p[1] - o.p[1]) })).sort((p, q) => p.d - q.d).map((x) => x.i)
  const plan: Array<{ from: number; to: number }> = []
  if (nCat === 4) {
    const used = new Set<number>()
    for (const li of leave) for (const ci of near(oxs[li]).filter((c) => !used.has(c)).slice(0, 2)) { used.add(ci); plan.push({ from: li, to: ci }) }
  } else {
    const c0 = near(oxs[leave[0]])[0], rest = cats.map((_, i) => i).filter((i) => i !== c0)
    plan.push({ from: leave[0], to: c0 }, { from: leave[0], to: c0 }, { from: leave[1], to: rest[0] }, { from: leave[1], to: rest[1] })
  }
  console.assert(plan.length === 4, `${sc.id}: 2O²⁻ − 4e⁻ → O₂`)
  const got = (ci: number, t: number): number => plan.filter((p, j) => p.to === ci && t >= tE(j) + 0.9).length
  const es = plan.map(() => S.electron())
  const tE = (j: number): number => T.at('break', 1.4 + 1.0 * j)
  const LIFT = nO === nCat ? 1 : 1.3
  const gas = o2Rise(S, T, oxs[leave[0]].A, oxs[leave[1]].A, { up: [MC[0] - 3.4, 3.0] })
  // Mn₃O₄: два вида ионов марганца — свои ореолы и подпись MnO·Mn₂O₃
  const asF = f.residue.find((r) => r.as)?.as
  const asL = asF ? S.label(rich(asF), { cls: 'tag', size: 22 }) : null
  const halos = cats.map((_, i) => S.glow(i === 0 ? 0xff9a3c : 0x5aa9ff))
  const hotG = [S.glow(0xffa340), S.glow(0xffa340)]
  return {
    latIn: beat.twoKinds ? 3.4 : 2.4,
    frame(t) {
      lat.frame(t)
      if (t < T.at('heat') - 0.001 || t > T.at('residue', 4.0)) return
      const a = T.seg(t, 'heat', 0.3, 1.1) * (1 - T.seg(t, 'residue', beat.twoKinds ? 3.0 : 2.0, beat.twoKinds ? 3.8 : 2.8))
      const amp = 0.06 * T.seg(t, 'heat', 1.0, 3.5) * (1 - T.seg(t, 'residue', 0, 1.0))
      // щель после ухода O²⁻ закрывается на шаге residue: ионы сдвигаются к середине
      const kClose = T.seg(t, 'residue', 0.2, 1.6)
      cats.forEach((c, i) => {
        const d = shake(t, i, amp), z = z0 - got(i, t)
        c.A.at(c.p[0] + d[0], c.p[1] + d[1], 0).set({ a, r: ionRadius(el, z) })
        setQ(c.A, qText(z), a)
      })
      oxs.forEach((o, i) => {
        if (leave.includes(i)) return
        const d = shake(t, i + 7, amp), y = lerp(o.p[1], yc + (o.p[1] - yc) * 0.85, kClose)
        o.A.at(o.p[0] + d[0], y + d[1], 0).set({ a })
        setQ(o.A, '2−', a)
      })
      // уходящие O²⁻: подсвечены, отдают по два e⁻, становятся атомами O (заряд 0) и поднимаются
      const kLift = T.seg(t, 'break', 5.0, 6.2) * LIFT
      leave.forEach((li) => {
        const o = oxs[li], left = plan.filter((p, j) => p.from === li && t >= tE(j) + 0.45).length
        if (t < T.at('gas')) {
          o.A.at(o.p[0], o.p[1] + 0.9 * kLift, 0.2).set({ a, r: lerp(ionRadius('O', -2), ionRadius('O', 0), left / 2) })
          const g = hotG[leave.indexOf(li)]; g.x = o.A.x; g.y = o.A.y; g.z = -0.3; g.s = 2.0; g.a = a * 0.6 * T.pulse(t, 'break', 0.3, 1.8)
          setQ(o.A, left >= 2 ? '' : left === 1 ? '−' : '2−', a)
        }
      })
      plan.forEach((p, j) => {
        const from = oxs[p.from].A, to = cats[p.to].A
        const n = plan.slice(0, j).filter((q) => q.to === p.to).length
        flyE(es[j], t, tE(j), tE(j) + 0.9, [from.x, from.y], [to.x + 0.22 * (n ? 1 : -1), to.y + to.r + 0.18], { alpha: a, keep: true, lift: 0.5 })
        es[j].a *= 1 - T.seg(t, 'break', 5.4, 6.2)
      })
      if (t >= T.at('gas') - 0.001) {
        const pa = oxs[leave[0]].p, pb = oxs[leave[1]].p
        gas.frame(t, [pa[0], pa[1] + 0.9 * LIFT], [pb[0], pb[1] + 0.9 * LIFT], a)
      } else gas.st.a = 0
      // residue: подписи видов ионов; у Mn₃O₄ — два ореола и запись MnO·Mn₂O₃
      const kK = T.win(t, 'residue', 0.4, 1.0, 2.8, 3.4) * a
      cats.forEach((c, i) => { const g = halos[i]; g.x = c.A.x; g.y = c.A.y; g.z = -0.4; g.s = 1.9; g.a = beat.twoKinds ? kK * 0.55 : 0 })
      if (asL) { asL.x = MC[0]; asL.y = yc - dy - 1.3; asL.a = kK }
    },
  }
}

// ================================================================ NO₃⁻ → NO₂⁻ + O: пара связи остаётся у азота
const nitrate: MicroFn = (S, T, _sc, f, beat) => {
  const lat = sourceLattice(S, T, f)
  const catF = f.source.ions?.find((i) => i.f.endsWith('⁺'))?.f ?? 'Na⁺'
  const r = f.redox!
  // герой: N, O1 (=, вверх), O2 (−, слева внизу), O3 (−, справа внизу; уходит); второй ион — меньше, справа внизу
  const L = D(1.25)
  const mk = (): { N: Atom; O: Atom[]; s: Stick[]; lp: Pair; bp: Pair } => {
    const N = S.atom('N'), O = [S.atom('O'), S.atom('O'), S.atom('O')]
    return { N, O, s: [S.stick(N, O[0], 2), S.stick(N, O[1], 1), S.stick(N, O[2], 1)], lp: new Pair(S), bp: new Pair(S) }
  }
  const A = mk(), B = mk()
  const cA: Vec2 = [MC[0] - 1.4, MC[1] - 0.2], cB: Vec2 = [MC[0] + 2.9, MC[1] - 1.3]
  const sB = 0.72
  const cat = ionBall(S, catF)
  const brA = ionBrackets(S, [A.N, ...A.O], '−', { pad: 0.32 }), brB = ionBrackets(S, [B.N, ...B.O], '−', { pad: 0.26 })
  const tBr = T.at('break', 2.8)
  const chips = oxChips(T, [{ atom: A.N, from: r.from, to: r.to, change: tBr }, { atom: A.O[2], from: -2, to: 0, change: tBr }], { show: { step: 'break', at: 0.4 }, hide: { step: 'residue', at: 0.6 }, dy: 0.1 })
  const gas = o2Rise(S, T, A.O[2], B.O[2], { m: [cA[0] + 2.9, cA[1] + 2.15], up: [cA[0] + 1.6, cA[1] + 2.75] })
  const ang = angleMark(S, A.N, A.O[0], A.O[1], 115, { R: 0.85 })
  const lpL = S.label(L3('неподелённая пара', 'taqsimlanmagan juft', 'lone pair'), { cls: 'tag', size: 15, ax: 0 })
  return {
    latIn: beat.bend ? 4.0 : 1.6,
    frame(t) {
      lat.frame(t)
      if (t < T.at('heat') - 0.001 || t > T.at('residue', beat.bend ? 4.8 : 2.4)) return
      const a = T.seg(t, 'heat', 0.3, 1.1) * (1 - T.seg(t, 'residue', beat.bend ? 3.8 : 1.2, beat.bend ? 4.6 : 2.0))
      const amp = 0.05 * T.seg(t, 'heat', 1.0, 3.5) * (1 - T.seg(t, 'gas', 0, 1.0))
      const kOff = T.seg(t, 'break', 1.4, 2.8), kSl = T.seg(t, 'break', 1.4, 2.6)
      // уголок: O1 и O2 сходятся до 115°, ион поворачивается — пара азота смотрит вниз вправо
      const kBend = beat.bend ? T.seg(t, 'residue', 0.4, 2.0) : 0
      const put = (I: typeof A, c: Vec2, s: number, aa: number, k: number, i0: number): void => {
        const d = shake(t, i0, amp)
        const C: Vec2 = [c[0] + d[0], c[1] + d[1]]
        const a0 = 150 + 2.5 * kBend, a1 = 270 - 2.5 * kBend
        I.N.at(C[0], C[1], 0).set({ a: aa })
        const p0 = dir(C, L * s, a0), p1 = dir(C, L * s, a1), p2 = dir(C, L * s + 1.0 * k, 30 + 8 * k)
        I.O[0].at(p0[0], p0[1], 0).set({ a: aa }); I.O[1].at(p1[0], p1[1], 0).set({ a: aa }); I.O[2].at(p2[0], p2[1], 0).set({ a: aa })
        I.s[0].a = 1; I.s[1].a = 1; I.s[2].a = 1 - k
        setQ(I.O[1], '−', aa * (1 - T.seg(t, 'gas', 0, 0.4)))
        setQ(I.O[2], k < 0.5 ? '−' : '', aa * (1 - k) * (1 - T.seg(t, 'gas', 0, 0.4)))
      }
      put(A, cA, 1, a, kOff, 1); put(B, cB, sB, a * 0.65, kOff, 2)
      // пара связи N–O3 скользит к азоту и становится неподелённой парой
      const pairOf = (I: typeof A, s: number, aa: number, hot: number): void => {
        const mid = lerp2([I.N.x, I.N.y], [I.O[2].x, I.O[2].y], 0.5)
        const home = around(I.N, 30, 0.78 * s)
        const p = kSl > 0 ? lerp2(mid, home, kSl) : mid
        I.bp.place(p[0], p[1], 30, aa * T.seg(t, 'break', 0.5, 1.0), hot)
      }
      pairOf(A, 1, a, T.pulse(t, 'break', 0.6, 3.2)); pairOf(B, sB, a * 0.65, 0)
      cat.at(cA[0] - 2.8, cA[1] + 0.9, 0).set({ a: a * (1 - T.seg(t, 'break', 0, 0.6)) }); setQ(cat, '+', a * (1 - T.seg(t, 'break', 0, 0.6)))
      brA.a = a * T.seg(t, 'heat', 0.6, 1.2); brB.a = a * 0.65 * T.seg(t, 'heat', 0.6, 1.2)
      chips.frame(t, a)
      // газ: два атома O от двух ионов → O₂ ↑
      if (t >= T.at('gas') - 0.001) gas.frame(t, dir(cA, L + 1.0, 38), dir(cB, L * sB + 1.0, 38), a)
      else gas.st.a = 0
      // уголок NO₂⁻: дуга угла и подпись пары
      ang.frame(a * T.win(t, 'residue', 1.6, 2.1, 3.6, 4.0) * (beat.bend ? 1 : 0))
      lpL.x = A.N.x + 1.2; lpL.y = A.N.y + 0.85; lpL.a = a * T.win(t, 'residue', 0.6, 1.1, 3.6, 4.0) * (beat.bend ? 1 : 0)
    },
  }
}

// ================================================================ CO₃²⁻ → CO₂ + O²⁻ (без перехода электронов)
const carbonate: MicroFn = (S, T, _sc, f) => {
  const lat = sourceLattice(S, T, f)
  const catF = f.source.ions?.find((i) => i.f.endsWith('⁺'))?.f ?? 'Ba²⁺'
  const C = S.atom('C'), O1 = S.atom('O'), O2 = S.atom('O'), O3 = S.atom('O')
  const s1 = S.stick(C, O1, 2), s2 = S.stick(C, O2, 2), s3 = S.stick(C, O3, 1)
  const cat = ionBall(S, catF)
  const br = ionBrackets(S, [C, O1, O2, O3], '2−', { pad: 0.32 })
  // пары у O3: три неподелённые + пара связи (переходит к O3)
  const p3 = [0, 1, 2].map(() => new Pair(S)), pb = new Pair(S)
  const c0: Vec2 = [MC[0] - 0.2, MC[1] + 0.2]
  const dS = D(1.29), dD = D(1.16)
  const gasM = stateMark(S, 'up')
  const co2L = S.label(rich('CO₂'), { cls: 'tag', size: 20 })
  const o2L = S.label(rich('O²⁻'), { cls: 'tag', size: 20 })
  return {
    latIn: 2.2,
    frame(t) {
      lat.frame(t)
      if (t < T.at('heat') - 0.001 || t > T.at('residue', 2.8)) return
      const a = T.seg(t, 'heat', 0.3, 1.1) * (1 - T.seg(t, 'residue', 1.8, 2.6))
      const amp = 0.05 * T.seg(t, 'heat', 1.0, 3.5) * (1 - T.seg(t, 'break', 0, 0.8))
      const d = shake(t, 3, amp)
      const kBr = T.seg(t, 'break', 1.2, 2.6), kLin = T.seg(t, 'break', 3.0, 4.6)
      const kUp = T.seg(t, 'gas', 0.8, 4.2), kAway = T.seg(t, 'residue', 0.2, 1.6)
      const up: Vec2 = [c0[0] - 1.6 * kUp, c0[1] + 0.9 * kUp]
      const cc: Vec2 = [c0[0] + d[0] + up[0] - c0[0], c0[1] + d[1] + up[1] - c0[1]]
      const aGas = a * (1 - T.seg(t, 'gas', 3.6, 4.4))
      // CO₂: O1 и O2 вытягиваются в линию (90° и 270°)
      const a1 = lerp(90, 90, kLin), a2 = lerp(210, 270, kLin)
      C.at(cc[0], cc[1], 0).set({ a: aGas })
      const q1 = dir(cc, lerp(dD, dD, kLin), a1), q2 = dir(cc, lerp(dS, dD, kLin), a2)
      O1.at(q1[0], q1[1], 0).set({ a: aGas }); O2.at(q2[0], q2[1], 0).set({ a: aGas })
      // O3 уходит со своими парами вправо вниз, потом — к иону бария
      const o3a = dir([c0[0] + d[0], c0[1] + d[1]], dS + 1.1 * kBr, -30), o3b: Vec2 = [cat.x + 1.65, cat.y]
      const o3 = lerp2(o3a, o3b, kAway)
      O3.at(o3[0], o3[1], 0).set({ a })
      s1.a = 1; s2.a = 1; s2.sp = kLin; s2.la[1] = kLin; s3.a = 1 - kBr
      setQ(O2, '−', aGas * (1 - kLin)); setQ(O3, kBr < 0.6 ? '−' : '2−', a)
      // пары O3: три — у атома (смотрят от углерода), пара связи переходит к O3
      const out = -30
      p3.forEach((p, i) => p.at(O3, out + [-90, 0, 90][i], a * T.seg(t, 'break', 0.3, 0.9) * (1 - T.seg(t, 'residue', 1.2, 1.8))))
      const mid = lerp2([C.x, C.y], [O3.x, O3.y], 0.5), home = around(O3, out + 180, 0.86)
      const pp = kBr > 0 ? lerp2(mid, home, kBr) : mid
      pb.place(pp[0], pp[1], out + 180, a * T.seg(t, 'break', 0.3, 0.9) * (1 - T.seg(t, 'residue', 1.2, 1.8)), T.pulse(t, 'break', 0.8, 3.0))
      br.a = a * (1 - kBr) * T.seg(t, 'heat', 0.6, 1.2)
      cat.at(MC[0] - 3.4, MC[1] - 1.5, 0).set({ a }); setQ(cat, '2+', a)
      gasM.frame(cc[0] + 1.2, cc[1] + 0.4, T.seg(t, 'gas', 0.8, 1.3), aGas)
      co2L.x = cc[0] - 1.25; co2L.y = cc[1]; co2L.a = aGas * T.win(t, 'break', 4.2, 4.8, T.dur('break') + 3.4, T.dur('break') + 4.0)
      o2L.x = o3[0]; o2L.y = o3[1] - 1.35; o2L.a = a * T.win(t, 'break', 2.6, 3.2, T.dur('break') + T.dur('gas') + 1.2, T.dur('break') + T.dur('gas') + 1.8)
    },
  }
}

// ================================================================ NH₄NO₃ → N₂O + 2H₂O: азот −3 и азот +5 встречаются на +1
const ammonium: MicroFn = (S, T, _sc, f) => {
  const lat = sourceLattice(S, T, f)
  const r = f.redox!
  const nh = new Frag(S, ionTpl('NH₄⁺'))
  const N2 = S.atom('N'), Ox = [S.atom('O'), S.atom('O'), S.atom('O')]
  const sNO = [S.stick(N2, Ox[0], 2), S.stick(N2, Ox[1], 1), S.stick(N2, Ox[2], 1)]
  const N1 = nh.atoms[0], Hs = nh.atoms.slice(1)
  // новые связи продуктов: N≡N, вода ×2
  const sNN = S.stick(N1, N2, 3)
  const sW = [S.stick(Ox[1], Hs[0], 1), S.stick(Ox[1], Hs[1], 1), S.stick(Ox[2], Hs[2], 1), S.stick(Ox[2], Hs[3], 1)]
  const brL = ionBrackets(S, nh.atoms, '+', { pad: 0.3 }), brR = ionBrackets(S, [N2, ...Ox], '−', { pad: 0.3 })
  const cL: Vec3 = [MC[0] - 2.3, MC[1] + 0.1, 0], cR: Vec2 = [MC[0] + 2.3, MC[1] + 0.1]
  const R0: M3 = yawPitch(0.5, 0.35)
  const es = [0, 1, 2, 3].map(() => S.electron())
  const tE = (j: number): number => T.at('break', 1.3 + 0.75 * j)
  const chips = oxChips(T, [{ atom: N1, from: r.from, to: r.to, change: tE(3) + 0.45 }, { atom: N2, from: 5, to: 1, change: tE(3) + 0.9 }], { show: { step: 'break', at: 0.4 }, hide: { step: 'gas', at: 1.4 }, dy: 0.2 })
  // места продуктов: N–N–O в ряд вверху; две молекулы воды внизу слева и справа (угол 104,5°)
  const dNN = D(1.13), dNO = D(1.19), dOH = D(0.96)
  const n2oC: Vec2 = [MC[0] - 0.2, MC[1] + 1.0]
  const tN1: Vec2 = [n2oC[0] - dNN, n2oC[1]], tN2: Vec2 = n2oC, tO1: Vec2 = [n2oC[0] + dNO, n2oC[1]]
  const wC: Vec2[] = [[MC[0] - 3.0, MC[1] - 1.5], [MC[0] + 3.0, MC[1] - 1.5]]
  const hT = (c: Vec2, s: number): Vec2 => dir(c, dOH, 270 + s * 52.25)
  const n2oL = S.label(rich('N₂O'), { cls: 'tag', size: 21 })
  const wL = wC.map(() => S.label(rich('H₂O'), { cls: 'tag', size: 18 }))
  const steamP = puffs(S, { kind: 'vapor', color: 0xd7e2f2, n: 6, seed: 5, size: 0.7 })
  const upM = stateMark(S, 'up')
  return {
    latIn: 9,
    frame(t) {
      lat.frame(t)
      if (t < T.at('heat') - 0.001 || t > T.at('residue', T.dur('residue') + 0.6)) return
      const a = T.seg(t, 'heat', 0.3, 1.1) * (1 - T.seg(t, 'residue', T.dur('residue') - 0.6, T.dur('residue')))
      const amp = 0.05 * T.seg(t, 'heat', 1.0, 3.5) * (1 - T.seg(t, 'gas', 0, 0.6))
      const yaw = 0.3 * Math.sin(T.local(t, 'heat') * 0.35)
      const R = mmul(yawPitch(yaw, 0), R0)
      nh.place({ c: cL, scale: 1.25, R, a })
      const dL = shake(t, 1, amp), dR = shake(t, 2, amp)
      nh.atoms.forEach((_, i) => nh.shift(i, [dL[0], dL[1], 0]))
      const C2: Vec2 = [cR[0] + dR[0], cR[1] + dR[1]], L = D(1.25)
      const tri = [dir(C2, L, 270), dir(C2, L, 150), dir(C2, L, 30)]
      // перестройка (шаг gas): все атомы едут на места продуктов
      const kM = T.seg(t, 'gas', 0.3, 2.6)
      const pN1 = lerp2([nh.atoms[0].x, nh.atoms[0].y], tN1, kM)
      const move = (A: Atom, from: readonly number[], to: Vec2, z = 0): void => { A.at(lerp(from[0], to[0], kM), lerp(from[1], to[1], kM), (from[2] ?? 0) * (1 - kM) + z) }
      // вода уходит паром (residue)
      const kW = T.seg(t, 'gas', 3.4, 5.6)
      const wUp = (j: number): Vec2 => [wC[j][0] + (j ? 0.5 : -0.5) * kW, wC[j][1] + 3.0 * kW]
      const aW = a * (1 - T.seg(t, 'gas', 4.8, 5.8))
      N1.at(pN1[0], pN1[1], nh.atoms[0].z * (1 - kM))
      move(N2, C2, tN2); move(Ox[0], tri[0], tO1)
      move(Ox[1], tri[1], wUp(0)); move(Ox[2], tri[2], wUp(1))
      const hTo = [hT(wUp(0), -1), hT(wUp(0), 1), hT(wUp(1), -1), hT(wUp(1), 1)]
      Hs.forEach((H, i) => { const h = nh.home[i + 1]; move(H, [h[0] + dL[0], h[1] + dL[1], h[2]], hTo[i]) })
      N2.a = a; Ox[0].a = a; Ox[1].a = aW; Ox[2].a = aW
      for (const H of Hs) H.a = aW
      // связи: старые гаснут, новые загораются
      const kOld = seg(kM, 0.05, 0.4), kNew = seg(kM, 0.55, 0.95)
      nh.sticks.forEach((s) => { s.a = 1 - kOld })
      sNO[0].a = 1; sNO[0].sp = 1 - kNew; sNO[0].la[1] = 1 - kNew; sNO[1].a = 1 - kOld; sNO[2].a = 1 - kOld
      sNN.a = kNew
      for (const s of sW) s.a = kNew
      brL.a = a * (1 - kOld) * T.seg(t, 'heat', 0.6, 1.2); brR.a = brL.a
      setQ(Ox[1], '−', a * (1 - kOld)); setQ(Ox[2], '−', a * (1 - kOld))
      // четыре электрона: от N аммония к N нитрата
      for (let j = 0; j < 4; j++) {
        flyE(es[j], t, tE(j), tE(j) + 0.9, [N1.x + 0.3, N1.y + 0.4], [N2.x - 0.25 + 0.17 * j, N2.y + 0.5], { alpha: a, keep: true, lift: 0.9 })
        es[j].a *= 1 - T.seg(t, 'gas', 0, 0.5)
      }
      chips.frame(t, a)
      n2oL.x = n2oC[0]; n2oL.y = n2oC[1] + 1.15; n2oL.a = a * T.seg(t, 'gas', 2.4, 3.0)
      wL.forEach((Lb, j) => { const p = wUp(j); Lb.x = p[0]; Lb.y = p[1] - 1.1; Lb.a = aW * T.seg(t, 'gas', 2.6, 3.2) })
      steamP.pose({ x: MC[0], y: MC[1] - 1.0, t: T.local(t, 'gas'), w: 6.0, h: 2.6, k: a * T.win(t, 'gas', 3.4, 4.0, T.dur('gas') + T.dur('residue') - 1.4, T.dur('gas') + T.dur('residue') - 0.6) })
      upM.frame(n2oC[0] + 2.4, n2oC[1], T.seg(t, 'gas', 2.8, 3.3), a)
    },
  }
}

// ================================================================ 2NO₂ ⇄ N₂O₄: нечётные электроны → пара N–N (холод); при нагреве — обратно
const dimer: MicroFn = (S, T) => {
  const m = molModel('no2')
  const ni = m.atoms.findIndex((x) => x.el === 'N')
  const oi = m.atoms.map((x, i) => (x.el === 'O' ? i : -1)).filter((i) => i >= 0)
  // уголок NO₂ в плоскости экрана, вершина N смотрит на соседа: у левой молекулы — вправо, у правой — влево
  const bis = [0, 1, 2].map((q) => (m.atoms[oi[0]].p[q] + m.atoms[oi[1]].p[q]) / 2 - m.atoms[ni].p[q])
  const Rl: M3 = alignRot([-bis[0], -bis[1], -bis[2]], [1, 0, 0]), Rr: M3 = alignRot([-bis[0], -bis[1], -bis[2]], [-1, 0, 0])
  const flat = (R: M3): M3 => { const o = oi.map((i) => { const p = m.atoms[i].p; return [R[0][0] * p[0] + R[0][1] * p[1] + R[0][2] * p[2], R[1][0] * p[0] + R[1][1] * p[1] + R[1][2] * p[2], R[2][0] * p[0] + R[2][1] * p[1] + R[2][2] * p[2]] }); const u = [o[0][0] - o[1][0], o[0][1] - o[1][1], o[0][2] - o[1][2]]; const tw = Math.atan2(u[2], u[1]); return mmul(axisRot([1, 0, 0], -tw), R) }
  const RL = flat(Rl), RR = flat(Rr)
  const A = new Frag(S, m), B = new Frag(S, m)
  const sNN = S.stick(A.atoms[ni], B.atoms[ni], 1)
  const eA = S.electron(), eB = S.electron(), cap = S.cap()
  const dNN = D(1.75)
  const odd = S.label(L3('нечётный электрон', 'toq elektron', 'odd electron'), { cls: 'tag', size: 15 })
  const eq = stateMark(S, 'eq')
  const n2o4L = S.label(rich('N₂O₄'), { cls: 'tag', size: 21 })
  const no2L = [0, 1].map(() => S.label(rich('NO₂'), { cls: 'tag', size: 19 }))
  const brownG = [0, 1].map(() => S.glow(0xb5651d))
  return {
    latIn: 9,
    frame(t) {
      if (t > T.at('final', 0.8)) return
      const a = T.seg(t, 'reactant', 1.0, 2.0) * (1 - T.seg(t, 'final', 0, 0.8))
      const tl = T.local(t, 'reactant')
      // расстояние между N: далеко → на холоде сближаются (break) → при нагреве расходятся (residue)
      const kJoin = T.seg(t, 'break', 0.6, 2.6), kSplit = T.seg(t, 'residue', 1.2, 3.4)
      const gap = lerp(lerp(4.6, dNN, kJoin), 4.2, kSplit)
      const drift = (1 - kJoin + kSplit) * (1 - 0.6 * T.seg(t, 'heat', 0.5, 3.0) * (1 - kSplit))
      const wob = (i: number): Vec2 => [0.18 * drift * Math.sin(tl * 0.9 + i * 2), 0.22 * drift * Math.cos(tl * 0.7 + i)]
      const c: Vec2 = [MC[0] - 0.3, MC[1] + 0.2]
      const yaw = 0.35 * Math.sin(T.local(t, 'gas') * 0.4) * T.seg(t, 'gas', 0.5, 1.5) * (1 - kSplit)
      const Ry = yawPitch(yaw, 0.15 * T.seg(t, 'gas', 0.5, 1.5) * (1 - kSplit))
      const nA: Vec2 = [c[0] - gap / 2, c[1]], nB: Vec2 = [c[0] + gap / 2, c[1]]
      const wa = wob(0), wb = wob(1)
      // позиции: N в точке nA/nB (от центра c), остальные атомы — по шаблону от N; затем вся пара поворачивается вокруг c
      const pl = (F: Frag, R: M3, nAt: Vec2, w: Vec2): void => {
        F.place({ c: [0, 0, 0], R, a })
        const base = F.home[ni]
        F.atoms.forEach((Atm, i) => {
          const h = F.home[i], q = [h[0] - base[0] + nAt[0] + w[0], h[1] - base[1] + nAt[1] + w[1], h[2] - base[2]]
          const r = mvec(Ry, q)
          Atm.at(c[0] + r[0], c[1] + r[1], r[2])
        })
      }
      pl(A, RL, [nA[0] - c[0], nA[1] - c[1]], wa); pl(B, RR, [nB[0] - c[0], nB[1] - c[1]], wb)
      // пара N–N: нечётные электроны съезжаются в «линзу», капсула → палочка связи
      const NA = A.atoms[ni], NB = B.atoms[ni]
      const mid = lerp2([NA.x, NA.y], [NB.x, NB.y], 0.5)
      const kPair = T.seg(t, 'break', 1.6, 3.2) * (1 - kSplit)
      const kBond = T.seg(t, 'break', 3.2, 4.2) * (1 - T.seg(t, 'residue', 0.6, 1.4))
      const oA = around(NA, 0, 0.62), oB = around(NB, 180, 0.62)
      const pA = lerp2(oA, [mid[0], mid[1] + 0.14], kPair), pB = lerp2(oB, [mid[0], mid[1] - 0.14], kPair)
      const ea = a * (1 - seg(kBond, 0.5, 1) * (1 - kSplit))
      eA.x = pA[0]; eA.y = pA[1]; eA.z = 1.2; eA.a = ea; eA.hot = T.pulse(t, 'reactant', 2.6, 4.6) + T.pulse(t, 'break', 0.6, 2.6)
      eB.x = pB[0]; eB.y = pB[1]; eB.z = 1.2; eB.a = ea; eB.hot = eA.hot
      cap.x = mid[0]; cap.y = mid[1]; cap.rot = 0; cap.w = 0.3; cap.h = 0.62; cap.a = a * seg(kPair, 0.7, 1) * (1 - seg(kBond, 0.4, 1)) * (1 - kSplit)
      sNN.a = Math.min(kBond, 1 - T.seg(t, 'residue', 0.6, 1.4))
      odd.x = c[0]; odd.y = c[1] - 1.7; odd.a = a * T.win(t, 'reactant', 2.8, 3.3, T.dur('reactant') + 2.0, T.dur('reactant') + 2.5)
      // цвет: бурые ореолы у NO₂ гаснут в димере и возвращаются при нагреве
      const kBrown = (1 - T.seg(t, 'gas', 0.4, 2.4)) + T.seg(t, 'residue', 1.4, 3.0)
      brownG.forEach((g, i) => { const N = i ? NB : NA; g.x = N.x + (i ? 0.5 : -0.5); g.y = N.y; g.z = -0.6; g.s = 2.6; g.a = a * 0.3 * Math.min(1, kBrown) })
      n2o4L.x = c[0]; n2o4L.y = c[1] - 2.55; n2o4L.a = a * T.win(t, 'gas', 1.0, 1.6, T.dur('gas') + 0.8, T.dur('gas') + 1.4)
      no2L.forEach((Lb, i) => { const N = i ? NB : NA; Lb.x = N.x + (i ? 0.9 : -0.9); Lb.y = N.y - 2.4; Lb.a = a * (T.win(t, 'reactant', 1.6, 2.2, T.dur('reactant') + 0.4, T.dur('reactant') + 0.9) + T.seg(t, 'residue', 3.0, 3.6)) })
      eq.frame(c[0], c[1] + 2.2, T.seg(t, 'residue', 3.2, 3.8), a)
    },
  }
}

const gen: SceneGenerator = (S, sc, T) => buildDecomposition(S, sc, T)
export default gen
