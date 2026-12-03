// Служебная сцена: витрина общих блоков «растворы, энергия, ионные уравнения» (acts/solution, energy, ionicEquation,
// finalSolution). Не вещество каталога (id «__acts2»). Каждый шаг показывает один блок на настоящем примере
// (CuSO₄ + NaOH, газ CO₂, CrO₄²⁻ → Cr₂O₇²⁻, выпаривание NaCl, фильтрование BaSO₄, лампочка, дым NH₄Cl, нагрев,
// разряд, финал «раствор»). Проверка глазами:
//   node scripts/formation-school/render.mjs sheet __acts2 [--theme dark] [--locale uz]
import { seg, win } from '../engine'
import type { FreeLabel, L10n, Scenario, SceneGenerator, Stage } from '../engine'
import {
  SolParticle, bubbles, conductivityBulb, crystals, precipitate, smoke, solution, steam,
} from '../acts/solution'
import type { Box } from '../acts/solution'
import { blink, catalystChip, heatGlow, sparkFlash } from '../acts/energy'
import { ionicEquation } from '../acts/ionicEquation'
import { finalSolution } from '../acts/finalSolution'

type StepDef = { id: string; dur: number; title: L10n; text: L10n }
const L = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })

const STEPS: StepDef[] = [
  { id: 'two', dur: 3.8, title: L('Два раствора', 'Ikki eritma', 'Two solutions'),
    text: L('solution: два «стакана»-облака с цветом раствора и ярлыками формул сливаются в один.',
      'solution: eritma rangidagi ikki «stakan»-bulut formula yorligʻi bilan bittaga qoʻshiladi.',
      'solution: two beaker-clouds with the solution colour and formula labels merge into one.') },
  { id: 'ions', dur: 4.0, title: L('Ионы среди молекул воды', 'Suv molekulalari orasida ionlar', 'Ions among water molecules'),
    text: L('Бледные молекулы воды — фон без подписей, ионы медленно движутся. Внизу — полное ионное уравнение.',
      'Xira suv molekulalari — yozuvsiz fon, ionlar sekin harakatlanadi. Pastda — toʻliq ionli tenglama.',
      'Pale water molecules are a background without labels; ions drift slowly. Below is the full ionic equation.') },
  { id: 'meet', dur: 4.2, title: L('Встреча ионов, «зрители»', 'Ionlar uchrashadi', 'Ions meet; spectators'),
    text: L('meet: Cu²⁺ и два OH⁻ сходятся, вода расступается. Ионы Na⁺ и SO₄²⁻ тускнеют и зачёркиваются.',
      'meet: Cu²⁺ va ikkita OH⁻ uchrashadi, suv chetga suriladi. Na⁺ va SO₄²⁻ ionlari xiralashadi va chiziladi.',
      'meet: Cu²⁺ and two OH⁻ come together, water moves aside. Na⁺ and SO₄²⁻ fade and are crossed out.') },
  { id: 'precip', dur: 4.2, title: L('Осадок ↓', 'Choʻkma ↓', 'Precipitate ↓'),
    text: L('precipitate: голубые хлопья падают и оседают на дно. Ионов Cu²⁺ в растворе не осталось — он бесцветный.',
      'precipitate: havorang parchalar tushib, tubga choʻkadi. Eritmada Cu²⁺ ionlari qolmadi — u rangsiz.',
      'precipitate: blue flakes fall and settle. No Cu²⁺ ions are left, so the solution is colourless.') },
  { id: 'lattice', dur: 3.4, title: L('Осадок крупно', 'Choʻkma yaqindan', 'The precipitate up close'),
    text: L('zoom: фрагмент решётки осадка из structures — ионы Cu²⁺ и OH⁻ в соотношении 1 : 2.',
      'zoom: structures dagi choʻkma panjarasining boʻlagi — Cu²⁺ va OH⁻ ionlari 1 : 2 nisbatda.',
      'zoom: a lattice fragment of the precipitate from structures — Cu²⁺ and OH⁻ ions in a 1 : 2 ratio.') },
  { id: 'net', dur: 3.8, title: L('Сокращённое уравнение', 'Qisqa ionli tenglama', 'Net ionic equation'),
    text: L('ionicEquation на «доске»: молекулярное, полное ионное (ионы-зрители зачёркнуты) и сокращённое.',
      'ionicEquation «doska»da: molekulyar, toʻliq ionli (ishtirok etmaydigan ionlar chizilgan) va qisqa tenglama.',
      'ionicEquation on the board: molecular, full ionic (spectators crossed out) and net equations.') },
  { id: 'gas', dur: 3.6, title: L('Газ ↑', 'Gaz ↑', 'Gas ↑'),
    text: L('bubbles: пузырьки CO₂ поднимаются и лопаются над раствором; в большом пузырьке — молекула CO₂.',
      'bubbles: CO₂ pufakchalari koʻtarilib, eritma ustida yoriladi; katta pufakchada — CO₂ molekulasi.',
      'bubbles: CO₂ bubbles rise and burst above the solution; the big bubble carries a CO₂ molecule.') },
  { id: 'color', dur: 3.8, title: L('Цвет раствора меняется', 'Eritma rangi oʻzgaradi', 'The colour changes'),
    text: L('tint → tintTo: два жёлтых иона CrO₄²⁻ и два H⁺ дают оранжевый ион Cr₂O₇²⁻ и молекулу воды.',
      'tint → tintTo: ikkita sariq CrO₄²⁻ ioni va ikkita H⁺ toʻq sariq Cr₂O₇²⁻ ioni va suv molekulasini beradi.',
      'tint → tintTo: two yellow CrO₄²⁻ ions and two H⁺ give an orange Cr₂O₇²⁻ ion and a water molecule.') },
  { id: 'evap', dur: 4.8, title: L('Выпаривание → кристаллы', 'Bugʻlatish → kristallar', 'Evaporation → crystals'),
    text: L('evap, steam, crystals: вода уходит паром, уровень падает, ионы Na⁺ и Cl⁻ собираются в кристаллики.',
      'evap, steam, crystals: suv bugʻ boʻlib chiqadi, sath pasayadi, Na⁺ va Cl⁻ ionlari kristallchalarga yigʻiladi.',
      'evap, steam, crystals: water leaves as steam, the level drops, Na⁺ and Cl⁻ ions gather into crystals.') },
  { id: 'filter', dur: 3.8, title: L('Фильтрование', 'Filtrlash', 'Filtration'),
    text: L('out: побочный осадок BaSO₄ уезжает вниз за кадр; остаётся бледно-зелёный раствор Fe²⁺ и NO₃⁻.',
      'out: qoʻshimcha BaSO₄ choʻkmasi kadrdan pastga ketadi; Fe²⁺ va NO₃⁻ ning och yashil eritmasi qoladi.',
      'out: the by-product BaSO₄ slides down out of the frame; the pale-green solution of Fe²⁺ and NO₃⁻ stays.') },
  { id: 'lamp', dur: 3.8, title: L('Лампочка гаснет', 'Lampochka oʻchadi', 'The bulb goes out'),
    text: L('conductivityBulb: Ba²⁺ и SO₄²⁻ уходят в осадок, H⁺ и OH⁻ — в воду. Ионов нет — тока нет.',
      'conductivityBulb: Ba²⁺ va SO₄²⁻ choʻkmaga, H⁺ va OH⁻ suvga oʻtadi. Ionlar yoʻq — tok yoʻq.',
      'conductivityBulb: Ba²⁺ and SO₄²⁻ go into the precipitate, H⁺ and OH⁻ into water. No ions, no current.') },
  { id: 'smoke', dur: 4.2, title: L('Белый дым', 'Oq tutun', 'White smoke'),
    text: L('smoke: мельчайшие кристаллы NH₄Cl висят в воздухе; один крупно — решётка типа CsCl, у иона 8 соседей.',
      'smoke: juda mayda NH₄Cl kristallari havoda turadi; bittasi yaqindan — CsCl turidagi panjara, ionning 8 qoʻshnisi.',
      'smoke: tiny NH₄Cl crystals hang in the air; one up close — a CsCl-type lattice, 8 neighbours per ion.') },
  { id: 'heat', dur: 3.4, title: L('Нагревание и катализатор', 'Qizdirish va katalizator', 'Heating and a catalyst'),
    text: L('heatGlow: тёплое свечение снизу и «выделяется тепло» вокруг продукта; catalystChip: значок V₂O₅.',
      'heatGlow: pastdan iliq yogʻdu va mahsulot atrofida «issiqlik ajraladi»; catalystChip: V₂O₅ belgisi.',
      'heatGlow: a warm glow from below and heat released around a product; catalystChip: the V₂O₅ badge.') },
  { id: 'spark', dur: 3.4, title: L('Охлаждение, разряд, УФ', 'Sovitish, razryad, UB', 'Cooling, discharge, UV'),
    text: L('heatGlow cool: голубоватое свечение снизу. sparkFlash: вспышка электрического разряда и УФ-света.',
      'heatGlow cool: pastdan havorang yogʻdu. sparkFlash: elektr razryadi va ultrabinafsha nur chaqnashi.',
      'heatGlow cool: a bluish glow from below. sparkFlash: a flash of an electric discharge and of UV light.') },
  { id: 'final', dur: 4.4, title: L('Финал: раствор', 'Xulosa: eritma', 'Final: solution'),
    text: L('finalSolution: HNO₃ — только ионы H⁺ и NO₃⁻; HNO₂ — в основном молекулы, одна то распадается, то собирается.',
      'finalSolution: HNO₃ — faqat H⁺ va NO₃⁻ ionlari; HNO₂ — asosan molekulalar, bittasi ajraladi va yana birikadi.',
      'finalSolution: HNO₃ is only H⁺ and NO₃⁻ ions; HNO₂ is mostly molecules, one splits and joins again.') },
]

export const scenario: Scenario = {
  v: 1, id: '__acts2', formula: 'acts 2', name: L('Блоки: растворы и энергия', 'Bloklar: eritmalar va energiya', 'Blocks: solutions and energy'),
  cls: 'salt', archetype: '__acts2', intro: 0.6,
  equation: { text: '', cond: null }, reactants: [], products: [],
  steps: STEPS.map((s) => ({ id: s.id, dur: s.dur, title: s.title, text: s.text })),
  notes: [{ steps: ['two', 'final'], text: L('Модель: частицы увеличены; цвета — справочные',
    'Model: zarrachalar kattalashtirilgan; ranglar — maʼlumotnomadan', 'Model: particles magnified; reference colours') }],
  unique: { beat: '__acts2', text: L('служебная витрина блоков', 'xizmat vitrinasi', 'service showcase') },
}

/** появление в начале шага и уход в конце (секунды внутри шага) */
const edge = (tl: number, dur: number, inn = true, out = true): number =>
  Math.min(inn ? seg(tl, 0, 0.35) : 1, out ? 1 - seg(tl, dur - 0.3, dur) : 1)

const acts2: SceneGenerator = (S: Stage, _sc, T) => {
  // ---------------------------------------------------------------- A. CuSO₄ + 2NaOH → Cu(OH)₂↓ + Na₂SO₄
  const MEET: [number, number] = [0.6, 0.45]
  const A = solution(S, {
    sources: [
      { f: 'CuSO₄', tint: 'blue', ions: [{ f: 'Cu²⁺', n: 1, tint: 'blue' }, { f: 'SO₄²⁻', n: 1 }] },
      { f: 'NaOH', tint: null, ions: [{ f: 'Na⁺', n: 2 }, { f: 'OH⁻', n: 2 }] },
    ],
    water: 12, seed: 3,
  })
  const FULL = 'Cu²⁺ + SO₄²⁻ + 2Na⁺ + 2OH⁻ → Cu(OH)₂↓ + 2Na⁺ + SO₄²⁻', SPECT = ['Na⁺', 'SO₄²⁻']
  const eqA = ionicEquation(S, { full: FULL, spectators: SPECT, place: 'bottom', titles: false })
  const boardA = ionicEquation(S, { molecular: 'CuSO₄ + 2NaOH → Cu(OH)₂↓ + Na₂SO₄', full: FULL, net: 'Cu²⁺ + 2OH⁻ → Cu(OH)₂↓', spectators: SPECT, place: 'board' })
  const preA = precipitate(S, {
    box: A.box, tint: 'blue', texture: 'jelly', from: MEET, n: 13, label: 'Cu(OH)₂↓',
    lattice: { kind: 'schema', ions: [{ f: 'Cu²⁺', n: 1 }, { f: 'OH⁻', n: 2 }], cn: [null, null] },
  })
  const legend: FreeLabel = S.label('', { fixed: true, ax: 0, size: 19 })
  const spectK = (k: number): Record<string, number> => ({ 'Na⁺': k, 'SO₄²⁻': k })

  // ---------------------------------------------------------------- B. газ: CO₃²⁻ + 2H⁺ → H₂O + CO₂↑
  const B = solution(S, { sources: [{ f: 'NaCl', label: null, tint: null, ions: [{ f: 'Na⁺', n: 2 }, { f: 'Cl⁻', n: 2 }] }], water: 12, seed: 8 })
  const bubB = bubbles(S, { box: B.box, f: 'CO₂', molecule: 'co2', n: 11 })
  const eqB = ionicEquation(S, { net: 'CO₃²⁻ + 2H⁺ → H₂O + CO₂↑', place: 'bottom' })

  // ---------------------------------------------------------------- C. цвет: 2CrO₄²⁻ + 2H⁺ ⇄ Cr₂O₇²⁻ + H₂O
  const MEET_C: [number, number] = [-0.4, 0.5], WAT_C: [number, number] = [2.0, -1.3]
  const C = solution(S, {
    sources: [{ f: 'K₂CrO₄', tint: 'yellow', label: null, ions: [{ f: 'CrO₄²⁻', n: 2, tint: 'yellow' }, { f: 'K⁺', n: 4 }, { f: 'H⁺', n: 2 }, { f: 'SO₄²⁻', n: 1 }] }],
    water: 9, seed: 11, reserve: [{ x: MEET_C[0], y: MEET_C[1], R: 1.4 }, { x: WAT_C[0], y: WAT_C[1], R: 0.9 }],
  })
  const dichromate = new SolParticle(S, 'Cr₂O₇²⁻', { tint: 'orange' }), waterC = new SolParticle(S, 'H₂O')
  const eqC = ionicEquation(S, { net: '2CrO₄²⁻ + 2H⁺ ⇄ Cr₂O₇²⁻ + H₂O', place: 'bottom' })

  // ---------------------------------------------------------------- D. выпаривание раствора NaCl → кристаллы
  const D = solution(S, { sources: [{ f: 'NaCl', tint: null, ions: [{ f: 'Na⁺', n: 3 }, { f: 'Cl⁻', n: 3 }] }], water: 12, seed: 21 })
  const stD = steam(S, { box: D.box })
  const crD = crystals(S, { box: D.box, tint: 'white', shape: 'cube', lattice: { kind: 'rocksalt', ions: [{ f: 'Na⁺', n: 1 }, { f: 'Cl⁻', n: 1 }], cn: [6, 6] } })

  // ---------------------------------------------------------------- E. фильтрование: BaSO₄↓ уходит, Fe(NO₃)₂ остаётся
  const E = solution(S, { sources: [{ f: 'Fe(NO₃)₂', tint: 'pale-green', label: null, ions: [{ f: 'Fe²⁺', n: 1, tint: 'pale-green' }, { f: 'NO₃⁻', n: 2 }] }], water: 12, seed: 31 })
  const preE = precipitate(S, { box: E.box, tint: 'white', texture: 'powder', n: 18, seed: 5, label: 'BaSO₄↓', filterLabel: true })

  // ---------------------------------------------------------------- F. лампочка: Ba(OH)₂ + H₂SO₄ → BaSO₄↓ + 2H₂O
  const MEET_F: [number, number] = [-1.6, 0.5], W1: [number, number] = [2.3, 1.4], W2: [number, number] = [2.0, -1.5]
  const F = solution(S, {
    sources: [{ f: 'Ba(OH)₂', label: null, tint: null, ions: [{ f: 'Ba²⁺', n: 1 }, { f: 'OH⁻', n: 2 }, { f: 'H⁺', n: 2 }, { f: 'SO₄²⁻', n: 1 }] }],
    water: 9, seed: 41, reserve: [MEET_F, W1, W2].map((p) => ({ x: p[0], y: p[1], R: 1.0 })),
  })
  const preF = precipitate(S, { box: F.box, tint: 'white', texture: 'powder', n: 14, seed: 9, from: MEET_F, label: 'BaSO₄↓' })
  const waterF = [new SolParticle(S, 'H₂O'), new SolParticle(S, 'H₂O')]
  const bulbF = conductivityBulb(S)

  // ---------------------------------------------------------------- G. «белый дым» NH₄Cl
  const G = smoke(S, { lattice: { kind: 'cscl', ions: [{ f: 'NH₄⁺', n: 1 }, { f: 'Cl⁻', n: 1 }], cn: [8, 8] }, n: 6 })

  // ---------------------------------------------------------------- H, I. энергия
  const BL: Box = { x: -3.6, y: 0.0, w: 5.2, h: 5.0 }, BR: Box = { x: 3.6, y: 0.0, w: 5.2, h: 5.0 }
  const Hs = solution(S, { sources: [{ f: 'H₂O', label: null, ions: [] }], box: BL, water: 7, seed: 61 })
  const hHeat = heatGlow(S, { mode: 'heat', box: BL, badge: true })
  const hRel = heatGlow(S, { mode: 'release', box: BR, badge: true })
  const product = new SolParticle(S, 'CO₂')
  const cat = catalystChip(S, { f: 'V₂O₅', at: [0, 2.7] })
  const no2 = [new SolParticle(S, 'NO₂'), new SolParticle(S, 'NO₂'), new SolParticle(S, 'NO₂')]
  const hCool = heatGlow(S, { mode: 'cool', box: BL, badge: true })
  const o2 = [new SolParticle(S, 'O₂'), new SolParticle(S, 'O₂')]
  const spark = sparkFlash(S, { kind: 'discharge', at: [1.9, 0.2], size: 3.0 })
  const uv = sparkFlash(S, { kind: 'uv', at: [5.4, 0.2], size: 3.0 })

  // ---------------------------------------------------------------- J. финал «раствор»: сильная и слабая кислоты
  const BL2: Box = { x: -3.4, y: 0.25, w: 6.1, h: 5.9 }, BR2: Box = { x: 3.4, y: 0.25, w: 6.1, h: 5.9 }
  const fStrong = finalSolution(S, { species: ['H⁺', 'NO₃⁻'], box: BL2, legend: false, seed: 51,
    label: L('HNO₃ — сильная кислота', 'HNO₃ — kuchli kislota', 'HNO₃ — a strong acid') })
  const fWeak = finalSolution(S, { species: ['HNO₂', 'H⁺', 'NO₂⁻'], weak: true, reversible: true, tint: 'pale-blue', box: BR2, legend: false, seed: 53,
    label: L('HNO₂ — слабая кислота', 'HNO₂ — kuchsiz kislota', 'HNO₂ — a weak acid') })

  /** простая поза отдельной частицы (tag — подпись формулы) */
  const put = (p: SolParticle, x: number, y: number, a: number, t: number, s = 1, tag = true): void => {
    p.x = x; p.y = y; p.z = 0.3; p.a = a; p.s = s; p.yaw = 0.5 + 0.3 * t; p.pitch = 0.35; p.hot = 0; p.strike = 0; p.labA = 1; p.tagA = tag ? 1 : 0; p.haloA = 1
    p.apply()
  }

  const frames: Record<string, (tl: number, t: number, dur: number) => void> = {
    two: (tl, t) => {
      A.pose({ t, a: seg(tl, 0, 0.4), merge: seg(tl, 2.0, 3.7), particles: 0, water: 0 })
    },
    ions: (tl, t) => {
      A.pose({ t, merge: 1, particles: seg(tl, 0, 0.9), water: seg(tl, 0, 0.9), labels: seg(tl, 0.7, 1.3) })
      eqA.pose({ full: seg(tl, 1.4, 2.0) })
    },
    meet: (tl, t) => {
      const k = seg(tl, 0.2, 2.4), sp = seg(tl, 2.0, 2.8)
      A.pose({
        t, merge: 1, labels: 1, meet: { ions: [{ f: 'Cu²⁺' }, { f: 'OH⁻', n: 2 }], at: MEET, k },
        part: { x: MEET[0], y: MEET[1], r: 2.3, k }, dim: spectK(sp), strike: spectK(seg(tl, 2.7, 3.5)),
      })
      eqA.pose({ full: 1, strike: seg(tl, 2.7, 3.5) })
    },
    precip: (tl, t) => {
      A.pose({
        t, merge: 1, labels: 1, meet: { ions: [{ f: 'Cu²⁺' }, { f: 'OH⁻', n: 2 }], at: MEET, k: 1, form: seg(tl, 0, 0.9) },
        part: { x: MEET[0], y: MEET[1], r: 2.3, k: 1 - seg(tl, 1.0, 2.5) }, dim: spectK(1), strike: spectK(1 - seg(tl, 2.6, 3.4)),
        tintTo: null, tintK: seg(tl, 1.0, 3.2),
      })
      preA.pose({ t, form: seg(tl, 0.3, 1.6), fall: seg(tl, 0.9, 3.6), label: 1 })
      eqA.pose({ full: 1 - seg(tl, 3.4, 4.0), strike: 1 })
    },
    lattice: (tl, t) => {
      const z = seg(tl, 0, 1.4)
      A.pose({ t, a: 1 - seg(tl, 0, 0.6), merge: 1, labels: 0, meet: { ions: [{ f: 'Cu²⁺' }, { f: 'OH⁻', n: 2 }], at: MEET, k: 1, form: 1 }, dim: spectK(1), tint: null })
      preA.pose({ t, form: 1, fall: 1, zoom: z, label: 1 - z, latticePose: { hl: win(tl, 1.6, 2.0, 3.0, 3.3) } })
      legend.html = preA.legend(S.theme); legend.x = 62; legend.y = 508; legend.a = seg(tl, 1.0, 1.5) * (1 - seg(tl, 3.1, 3.4))
    },
    net: (tl, t, dur) => {
      // доска занимает левый нижний угол — сцена отъезжает вправо и уменьшается
      S.view.zoom = 0.78; S.view.x = -3.6
      const e = edge(tl, dur, true, true)
      A.pose({ t, a: e, merge: 1, labels: 1, meet: { ions: [{ f: 'Cu²⁺' }, { f: 'OH⁻', n: 2 }], at: MEET, k: 1, form: 1 }, tint: null })
      preA.pose({ t, a: e, form: 1, fall: 1, label: 1 })
      boardA.pose({ a: e, molecular: seg(tl, 0.1, 0.5), full: seg(tl, 0.5, 0.9), strike: seg(tl, 1.0, 1.8), net: seg(tl, 1.8, 2.3), hl: seg(tl, 2.4, 2.9) })
    },
    gas: (tl, t, dur) => {
      const e = edge(tl, dur)
      B.pose({ t, a: e, labels: 1 })
      bubB.pose({ t: tl, a: e, rate: seg(tl, 0.1, 1.2), carrier: 1 })
      eqB.pose({ a: e, net: seg(tl, 0.5, 1.0), hl: 1 })
    },
    color: (tl, t, dur) => {
      const e = edge(tl, dur), k = seg(tl, 0.2, 1.6), fm = seg(tl, 1.6, 2.4)
      C.pose({ t, a: e, labels: 1, meet: { ions: [{ f: 'CrO₄²⁻', n: 2 }, { f: 'H⁺', n: 2 }], at: MEET_C, k, form: fm }, part: { x: MEET_C[0], y: MEET_C[1], r: 2.0, k }, tintTo: 'orange', tintK: seg(tl, 1.7, 3.2) })
      put(dichromate, MEET_C[0], MEET_C[1] + 0.1, e * seg(fm, 0.45, 1), t)
      put(waterC, WAT_C[0], WAT_C[1], e * seg(fm, 0.55, 1), t)
      eqC.pose({ a: e, net: seg(tl, 0.4, 0.9), hl: seg(tl, 2.4, 2.8) })
    },
    evap: (tl, t, dur) => {
      const e = edge(tl, dur), ev = seg(tl, 0.2, 2.8), level = 1 - 0.78 * seg(tl, 0.2, 3.0), z = seg(tl, 3.4, 4.6)
      D.pose({ t, a: e * (1 - seg(tl, 2.9, 3.6)), evap: ev, level, sink: seg(tl, 0.8, 3.0), labels: 0, clouds: 1 - z, cloudLabels: 1 - seg(tl, 0.6, 1.4) })
      stD.pose({ t: tl, a: e, k: win(tl, 0.1, 0.6, 3.0, 3.6), level, label: 1 })
      crD.pose({ t, a: e, grow: seg(tl, 2.2, 3.5), zoom: z })
      legend.html = crD.legend(S.theme); legend.x = 62; legend.y = 508; legend.a = e * seg(tl, 4.0, 4.4)
    },
    filter: (tl, t, dur) => {
      const e = edge(tl, dur), out = seg(tl, 2.0, 3.4)
      E.pose({ t, a: e, labels: 1 })
      preE.pose({ t, a: e, form: seg(tl, 0, 0.6), fall: seg(tl, 0.2, 1.8), out, label: 1 })
    },
    lamp: (tl, t, dur) => {
      // три встречи сразу: Ba²⁺ + SO₄²⁻ → осадок; каждая пара H⁺ + OH⁻ → молекула воды
      const e = edge(tl, dur), k = seg(tl, 0.2, 1.4), fm = seg(tl, 1.4, 2.1), fw = seg(tl, 1.3, 2.0)
      F.pose({
        t, a: e, labels: 1, part: { x: MEET_F[0], y: MEET_F[1], r: 2.0, k },
        meet: [
          { ions: [{ f: 'Ba²⁺' }, { f: 'SO₄²⁻' }], at: MEET_F, k, form: fm },
          { ions: [{ f: 'H⁺' }, { f: 'OH⁻' }], at: W1, k, form: fw },
          { ions: [{ f: 'H⁺', skip: 1 }, { f: 'OH⁻', skip: 1 }], at: W2, k, form: fw },
        ],
      })
      waterF.forEach((w, i) => put(w, (i ? W2 : W1)[0], (i ? W2 : W1)[1], e * seg(fw, 0.45, 1), t, 1, i === 0))
      preF.pose({ t, a: e, form: seg(tl, 1.5, 2.3), fall: seg(tl, 1.9, 3.5), label: 1 })
      bulbF.pose({ a: e, on: 1 - seg(tl, 1.8, 2.6) })
    },
    smoke: (tl, t, dur) => {
      const e = edge(tl, dur)
      G.pose({ t, a: e, k: seg(tl, 0, 1.4), zoom: seg(tl, 2.2, 3.6), label: 1, latticePose: { hl: win(tl, 3.4, 3.8, 4.4, 4.6) } })
      legend.html = G.legend(S.theme); legend.x = 62; legend.y = 508; legend.a = e * seg(tl, 3.2, 3.6)
    },
    heat: (tl, t, dur) => {
      const e = edge(tl, dur)
      Hs.pose({ t, a: e, labels: 0 })
      hHeat.pose({ t, k: e * seg(tl, 0.2, 1.0) })
      put(product, BR.x, BR.y + 0.1, e, t, 1.7)
      hRel.pose({ t, k: e * seg(tl, 0.6, 1.4) })
      cat.pose({ a: e * seg(tl, 0.9, 1.4), active: 0.5 + 0.5 * Math.sin(t * 2.2) })
    },
    spark: (tl, t, dur) => {
      const e = edge(tl, dur)
      no2.forEach((p, i) => put(p, BL.x - 1.7 + i * 1.7, BL.y + (i % 2 ? 0.9 : -0.5), e, t + i, 1, i === 0))
      hCool.pose({ t, k: e * seg(tl, 0.2, 1.0) })
      o2.forEach((p, i) => put(p, 1.0 + i * 1.8, -1.9 + i * 0.3, e, t + i * 2, 1, i === 0))
      spark.pose({ flash: Math.max(0.45, blink(tl, 1.2, 0.6)), k: e })
      uv.pose({ flash: 0.55 + 0.45 * Math.sin(tl * 3.1), k: e, a: e * seg(tl, 0.3, 0.8) })
    },
    final: (tl, t, dur) => {
      const e = edge(tl, dur, true, false)
      fStrong.pose({ t, a: e, labels: seg(tl, 0.5, 1.0) })
      fWeak.pose({ t, a: e, labels: seg(tl, 0.5, 1.0) })
    },
  }
  console.assert(STEPS.every((s) => frames[s.id]), '__acts2: у каждого шага есть кадр')

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const i = T.index(t)
      if (i < 0) return
      const s = STEPS[i]
      frames[s.id](T.local(t, s.id), t, s.dur)
    },
  }
}
export default acts2
