// Витрина режимов атома для проверки движка (только harness): node scripts/formation-school/render.mjs sheet @atoms
// Свёрнутая сердцевина (Z > 20), ионы переходных металлов, полная схема, «валентный», «шарик», уход электрона
// с предпоследнего слоя (Fe²⁺ → Fe³⁺).
import { arc, EL, lewisSpec } from '../engine'
import type { Atom, Scenario, SceneGenerator } from '../engine'

const L = (ru: string): { ru: string; uz: string; en: string } => ({ ru, uz: ru, en: ru })

export const atomModesScenario: Scenario = {
  v: 1, id: '@atoms', formula: 'Fe³⁺', name: L('Режимы атома'), cls: 'simple', archetype: '@atoms',
  equation: { text: 'Fe²⁺ − e⁻ → Fe³⁺', cond: null },
  reactants: [], products: [],
  steps: [
    { id: 'core', dur: 4, title: L('Свёрнутая сердцевина'), text: L('Z > 20: затенённый круг «2, 8, 14» + внешний слой (у Fe ещё предпоследний).') },
    { id: 'ions', dur: 4, title: L('Ионы переходных металлов'), text: L('Fe²⁺ 2, 8, 14 · Fe³⁺ 2, 8, 13 · Cu²⁺ 2, 8, 17 · Ag⁺ 2, 8, 18, 18.') },
    { id: 'full', dur: 4, title: L('Полная схема'), text: L('Z ≤ 20 и ионы: все слои; внешние электроны — по Льюису, парами.') },
    { id: 'valence', dur: 4, title: L('Валентный и шарик'), text: L('Формульные единицы из 4+ атомов: шарик и одно кольцо внешних электронов.') },
    { id: 'transfer', dur: 5, title: L('Электрон с предпоследнего слоя'), text: L('Fe²⁺ → Fe³⁺: электрон уходит с кольца 14, остаётся 13.') },
    { id: 'extras', dur: 5, title: L('Тон раствора, доска, пунктир, угол'), text: L('S.tint, S.board, S.dashed, S.angleArc — заявка режиссёра к движку.') },
  ],
  chips: [{ step: 'ions', at: 0.3, text: L('слои ионов — shellsOf(el, charge)') }],
  notes: [{ steps: ['core', 'transfer'], at: 0.2, text: L('Витрина движка: размеры условны') }],
  unique: { beat: '@atoms', text: L('витрина') },
}

const BALLS = ['Li', 'Be', 'F', 'Mg', 'Al', 'Si', 'P', 'K', 'V', 'Cr', 'Mn', 'Zn', 'Br', 'Ag', 'I', 'Au', 'Hg', 'Pb']

export const atomModesScene: SceneGenerator = (S, _sc, T) => {
  type Row = { a: Atom; x: number; cap: ReturnType<typeof S.label> }
  const mk = (el: string, o: Parameters<typeof S.atom>[1], x: number, cap: string): Row => ({ a: S.atom(el, o), x, cap: S.label(cap, { cls: 'muted', size: 16 }) })
  const rows: Record<string, Row[]> = {
    core: [
      mk('Fe', { mode: 'core', penult: true, outer: 'engine' }, -7.2, 'Fe · сердцевина + предпоследний'),
      mk('Cu', { mode: 'core', outer: 'engine' }, -2.4, 'Cu · 2, 8, 18 + 1'),
      mk('Ba', { mode: 'core', outer: 'engine' }, 2.4, 'Ba · 2, 8, 18, 18, 8 + 2'),
      mk('Pb', { mode: 'core', outer: 'engine' }, 7.2, 'Pb · …, 32, 18 + 4'),
    ],
    ions: [
      mk('Fe', { mode: 'core', charge: 2, outer: 'engine', sym: 'Fe' }, -7.2, 'Fe²⁺'),
      mk('Fe', { mode: 'core', charge: 3, outer: 'engine' }, -2.4, 'Fe³⁺'),
      mk('Cu', { mode: 'core', charge: 2, outer: 'engine' }, 2.4, 'Cu²⁺'),
      mk('Ag', { mode: 'core', charge: 1, outer: 'engine' }, 7.2, 'Ag⁺'),
    ],
    full: [
      mk('Cl', { mode: 'full', charge: -1, outer: 'engine' }, -7.2, 'Cl⁻ · 2, 8, 8'),
      mk('S', { mode: 'full', outer: 'engine' }, -2.4, 'S · 2, 8, 6'),
      mk('Na', { mode: 'full', charge: 1, outer: 'engine' }, 2.4, 'Na⁺ · 2, 8'),
      mk('Br', { mode: 'auto', outer: 'engine' }, 7.2, 'Br · auto (Z > 20)'),
    ],
    valence: [
      mk('C', { mode: 'valence', outer: 'engine' }, -7.2, 'C · валентный'),
      mk('O', { mode: 'valence', outer: 'engine' }, -4.0, 'O · валентный'),
      mk('N', { mode: 'valence', outer: 'engine' }, -0.8, 'N · валентный'),
      mk('H', { mode: 'valence', outer: 'engine' }, 2.0, 'H · валентный'),
    ],
  }
  // валентный режим с электронами сцены (как в формульной единице): Cl с 7 точками по Льюису
  const vCl = S.atom('Cl', { mode: 'valence' }), vClE = S.valence(vCl, vCl.outer, lewisSpec(7, 0))
  const vClCap = S.label('Cl · S.valence(lewisSpec(7))', { cls: 'muted', size: 16 })
  const balls = BALLS.map((el) => S.atom(el))
  // уход электрона с предпоследнего слоя: Fe²⁺ (2, 8, 14) в режиме core без сердцевины-кольца — последнее кольцо 14
  const fe = S.atom('Fe', { mode: 'core', charge: 2, outer: 'engine' })
  const outerIdx = fe.inOf(fe.outer - 1), k = outerIdx[0]
  const leave = S.electron()
  const feCap = S.label('', { cls: 'tag', size: 18 })
  console.assert(fe.shells.join(',') === '2,8,14' && outerIdx.length === 14, 'Fe²⁺: 2, 8, 14', fe.shells.join(','))
  console.assert(Object.keys(EL).length === 29, 'палитра: 29 элементов')

  // заявка режиссёра: тон раствора, «доска» баланса, пунктир водородной связи, дуга угла
  const wO = S.atom('O'), wH1 = S.atom('H'), wH2 = S.atom('H'), w2O = S.atom('O'), w2H1 = S.atom('H'), w2H2 = S.atom('H')
  const wb = [S.stick(wO, wH1), S.stick(wO, wH2), S.stick(w2O, w2H1), S.stick(w2O, w2H2)]
  const hb = S.dashed(wH1, w2O, 6)
  const ang = S.angleArc(wO, wH1, wH2)
  const board = S.board('Fe<sup>0</sup> − 2e<sup>−</sup> → Fe<sup>2+</sup><br>2H<sup>+</sup> + 2e<sup>−</sup> → H<sub>2</sub><sup>0</sup><br>отдано <b>2</b> = принято <b>2</b>')

  const show = (rs: Row[], id: string, t: number): void => {
    const a = T.win(t, id, 0.1, 0.6, T.dur(id) - 0.4, T.dur(id))
    for (const r of rs) {
      r.a.at(r.x, 0.6).set({ a, r: 0.5, zA: 1 })
      r.a.ringsA(a)
      r.cap.x = r.x; r.cap.y = -2.4; r.cap.a = a
    }
  }
  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      S.view.zoom = 0.82
      show(rows.core, 'core', t); show(rows.ions, 'ions', t); show(rows.full, 'full', t); show(rows.valence, 'valence', t)
      const va = T.win(t, 'valence', 0.1, 0.6, 3.6, 4)
      vCl.at(5.6, 0.6).set({ a: va, r: 0.5 }); vCl.ringsA(va); vClE.forEach((e) => e.go(va))
      vClCap.x = 5.6; vClCap.y = -2.4; vClCap.a = va
      balls.forEach((b, i) => b.at(-8.5 + (i % 9) * 2.1, i < 9 ? -3.6 : -4.9).set({ a: va, r: 0.42 }))
      // Fe²⁺ → Fe³⁺: k-й электрон кольца 14 улетает по дуге, на кольце остаётся 13
      const ta = T.win(t, 'transfer', 0.1, 0.6, 4.6, 5), kk = T.seg(t, 'transfer', 1.2, 3.0)
      fe.at(-2, 0.4).set({ a: ta, r: 0.5, zA: 1, q: kk > 0.5 ? '3+' : '2+', qA: 1 })
      fe.ringsA(ta)
      fe.inE[k].a = 0
      const p0 = fe.inPos(k), p = arc(p0, [4.5, 1.2], kk, 1.2)
      leave.x = p[0]; leave.y = p[1]; leave.a = ta; leave.hot = T.pulse(t, 'transfer', 0.8, 3.4)
      feCap.html = kk > 0.5 ? 'Fe<sup>3+</sup>: 2, 8, 13' : 'Fe<sup>2+</sup>: 2, 8, 14'
      feCap.x = -2; feCap.y = -2.6; feCap.a = ta
      // тон раствора, вода с водородной связью, угол 104,5°, доска
      const xa = T.win(t, 'extras', 0.1, 0.6, 4.6, 5)
      S.tint.color = 'pale-blue'; S.tint.a = 0.35 * xa
      const h = (104.5 / 2) * (Math.PI / 180), dOH = 1.28
      wO.at(-2.5, 0.6).set({ a: xa })
      wH1.at(-2.5 + dOH * Math.sin(h), 0.6 - dOH * Math.cos(h)).set({ a: xa })
      wH2.at(-2.5 - dOH * Math.sin(h), 0.6 - dOH * Math.cos(h)).set({ a: xa })
      w2O.at(wH1.x + 1.9, wH1.y - 0.7).set({ a: xa })
      w2H1.at(w2O.x + 1.0, w2O.y + 0.8).set({ a: xa }); w2H2.at(w2O.x + 1.25, w2O.y - 0.35).set({ a: xa })
      for (const s of wb) s.a = 1
      hb.a = T.seg(t, 'extras', 1.0, 1.6)
      ang.a = T.seg(t, 'extras', 1.4, 2.0); ang.text = '104,5°'
      board.a = T.seg(t, 'extras', 0.6, 1.2)
    },
  }
}
