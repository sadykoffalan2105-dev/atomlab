// Служебная сцена: витрина общих блоков сцен, часть 1 (acts/atoms, covalent, transfer, proton, redox, marks).
// Не вещество каталога (id «__acts»). Шаги по очереди показывают блоки на настоящих примерах: атом шарик ↔ схема
// (S; Fe со свёрнутым предпоследним слоем), формульная единица Al₂O₃ и 6 e⁻ группами с доской баланса, FeCl₃ (электрон
// с предпоследнего слоя), NaH (H⁻ «как у гелия»), Na₂O₂ (связь O–O остаётся: 2 → 1,5 → 1), O₂²⁻ + 2e⁻ → 2O²⁻, CO (две пары по одной и
// донорно-акцепторная), H₂O (смещение пар, δ±, модель 104,5°, лепестки), NH₃ + H₂O (перенос H⁺, [NH₄]⁺), Zn + 2H⁺
// (степени окисления, баланс), пометки (↓ ↑ ⇄, [SO₄]²⁻, водородная связь, угол, «→ ←», нечётный электрон NO).
// Проверка глазами:
//   node scripts/formation-school/render.mjs sheet __acts [--theme dark] [--locale uz]
import { D, P, lerp, pose, pulse, rad, rich, seg } from '../engine'
import type { L10n, Scenario, SceneGenerator, Stage, Timeline } from '../engine'
import { labelBig, labelComplete, labelIon, labelLack, labelOuter, labelShells, schemeAtom, unitLayout } from '../acts/atoms'
import { dativePair, lonePetals, oddElectron, sharedPairs, toModel } from '../acts/covalent'
import { AtomAcceptor, electronTransfer, keptBond, peroxideSplit, planFlights } from '../acts/transfer'
import { protonTransfer } from '../acts/proton'
import { balanceBoard, oxChips } from '../acts/redox'
import { angleMark, attraction, hBond, ionBrackets, stateMark } from '../acts/marks'
import { num } from '../acts/_util'

const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
type StepDef = { id: string; dur: number; title: L10n; text: L10n; build: (S: Stage, T: Timeline) => (t: number) => void }

/** появление и уход всего шага */
const vis = (T: Timeline, t: number, id: string): number => T.win(t, id, 0.05, 0.4, T.dur(id) - 0.35, T.dur(id))
/** подпись, которая в момент sw сменяется другой: [прозрачность, вторая ли] */
function swap(T: Timeline, t: number, id: string, a0: number, sw: number, a1 = T.dur(id)): [number, boolean] {
  const a = T.win(t, id, a0, a0 + 0.4, a1 - 0.35, a1) * (1 - pulse(t, T.at(id, sw - 0.3), T.at(id, sw + 0.3)))
  return [a, t >= T.at(id, sw)]
}
/** точка на расстоянии d от (x, y) по направлению deg */
const dir = (x: number, y: number, d: number, deg: number): [number, number] => [x + d * Math.cos(rad(deg)), y + d * Math.sin(rad(deg))]

const STEPS: StepDef[] = [
  // ------------------------------------------------------------ 1. атом: шарик ↔ схема, подписи, предпоследний слой
  {
    id: 'atoms', dur: 5.0,
    title: L3('Атом: шарик ↔ схема', 'Atom: shar ↔ sxema', 'Atom: ball ↔ diagram'),
    text: L3('schemeAtom: шарик за 1,2 с становится схемой. Подписи слоёв и «до восьми не хватает 2»; у Fe разворачивается предпоследний слой.',
      'schemeAtom: shar 1,2 s da sxemaga aylanadi. Qavatlar yozuvi va «sakkiztagacha 2 ta yetishmaydi»; Fe da tashqaridan ikkinchi qavat ochiladi.',
      'schemeAtom: the ball becomes a diagram in 1.2 s. Shell labels and “2 short of eight”; Fe unfolds its next-to-outer shell.'),
    build: (S, T) => {
      const id = 'atoms'
      const s = schemeAtom(S, 'S', { mode: 'full', facing: 0 }), fe = schemeAtom(S, 'Fe', { mode: 'core', penult: true, facing: 180 })
      console.assert(fe.atom.coreTextFold === '2, 8, 14' && fe.atom.coreText === '2, 8' && fe.nOuter === 2, '__acts: Fe — сердцевина 2, 8 (+14), внешних 2')
      console.assert(s.nOuter === 6 && s.singles.length === 2 && s.pairs.length === 2, '__acts: S — 6 внешних (2 неспаренных, 2 пары)')
      return (t) => {
        const A = vis(T, t, id), k = T.seg(t, id, 0.3, 1.5)
        S.view.zoom = 0.95
        s.at(-3.7, 0.4).view(k, A); fe.at(3.7, 0.4).view(k, A)
        const hot = T.pulse(t, id, 1.8, 3.2)
        s.hot(hot); fe.hot(hot)
        const [aS, lack] = swap(T, t, id, 1.5, 3.4)
        s.sub(0, lack ? labelLack(S, s.shells) : labelOuter(S, s.shells), aS * A)
        fe.atom.fold = 1 - T.seg(t, id, 3.3, 4.3)
        const [aF, open] = swap(T, t, id, 1.5, 3.8)
        fe.sub(0, open ? `2, 8, <b>14</b>, 2<span class="s">${S.tr(P.penult())}</span>` : labelShells(S, [2, 8, 14, 2], P.outer(2)), aF * A)
      }
    },
  },
  // ------------------------------------------------------------ 2. формульная единица Al₂O₃, перенос группами, доска
  {
    id: 'transfer', dur: 7.6,
    title: L3('Формульная единица Al₂O₃', 'Al₂O₃ formula birligi', 'Formula unit Al₂O₃'),
    text: L3('unitLayout + electronTransfer: Al слева, O справа; 6 e⁻ летят группами по приёмнику. Доска баланса и «отдано = принято».',
      'unitLayout + electronTransfer: Al chapda, O oʻngda; 6 ta e⁻ qabul qiluvchi boʻyicha guruh-guruh uchadi. Balans doskasi.',
      'unitLayout + electronTransfer: Al on the left, O on the right; 6 e⁻ fly in groups per acceptor. Balance board, “lost = gained”.'),
    build: (S, T) => {
      const id = 'transfer', U = unitLayout(2, 3)
      const al = U.left.map(() => schemeAtom(S, 'Al', { mode: 'valence', facing: 0 }))
      const ox = U.right.map(() => schemeAtom(S, 'O', { mode: 'valence', facing: 180 }))
      const tx = electronTransfer(S, T, { donors: al, acceptors: ox, start: { step: id, at: 1.8 }, within: 4.6, fly: 0.85 })
      const board = balanceBoard(S, T, {
        rows: [
          { text: 'Al⁰ − 3e⁻ → Al³⁺', mult: 2, role: 'reducer', on: tx.firstDepart(0) },
          { text: 'O⁰ + 2e⁻ → O²⁻', mult: 3, role: 'oxidizer', on: tx.firstLand(0) },
        ],
        counter: { transfer: tx },
      })
      console.assert(tx.flights.length === 6 && tx.flights[0].to === 0 && tx.flights[1].to === 0 && tx.flights[0].from !== tx.flights[1].from,
        '__acts: Al₂O₃ — 6 e⁻, к первому O два подряд от разных Al')
      return (t) => {
        const A = vis(T, t, id), k = T.seg(t, id, 0.3, 1.5)
        S.view.zoom = U.zoom
        al.forEach((a, i) => a.at(U.left[i][0], U.left[i][1]).view(k, A))
        ox.forEach((o, i) => o.at(U.right[i][0], U.right[i][1]).view(k, A))
        tx.frame(t, A); board.frame(t, A)
      }
    },
  },
  // ------------------------------------------------------------ 3. FeCl₃: электрон с предпоследнего слоя
  {
    id: 'inner', dur: 7.0,
    title: L3('Электрон с предпоследнего слоя', 'Tashqaridan ikkinchi qavat elektroni', 'An electron from the next-to-outer shell'),
    text: L3('FeCl₃: сначала два внешних e⁻, потом сердцевина разворачивается и улетает e⁻ предпоследнего слоя: остаётся 2, 8, 13.',
      'FeCl₃: avval ikkita tashqi e⁻, keyin oʻzak ochiladi va tashqaridan ikkinchi qavat e⁻ uchadi: 2, 8, 13 qoladi.',
      'FeCl₃: first two outer e⁻, then the core unfolds and an e⁻ leaves the next-to-outer shell: 2, 8, 13 remain.'),
    build: (S, T) => {
      const id = 'inner'
      const fe = schemeAtom(S, 'Fe', { mode: 'core', penult: true, facing: 0 })
      const cl = [0, 1, 2].map(() => schemeAtom(S, 'Cl', { mode: 'valence', facing: 180 }))
      const tx = electronTransfer(S, T, {
        donors: [{ sa: fe, gives: 3, fromInner: 1 }], acceptors: cl, start: { step: id, at: 1.2 }, fly: 0.9, stagger: 1.0, groupGap: 0.3, unfold: 0.9,
      })
      const board = balanceBoard(S, T, {
        rows: [
          { text: 'Fe⁰ − 3e⁻ → Fe³⁺', role: 'reducer', on: tx.firstDepart(0) },
          { text: 'Cl⁰ + 1e⁻ → Cl⁻', mult: 3, role: 'oxidizer', on: tx.firstLand(0) },
        ],
        counter: { transfer: tx },
      })
      const ti = tx.firstInner(0)
      console.assert(tx.flights.length === 3 && tx.flights[2].inner && !tx.flights[0].inner && !tx.flights[1].inner, '__acts: FeCl₃ — 2 внешних, потом 1 с предпоследнего')
      return (t) => {
        const A = vis(T, t, id), k = T.seg(t, id, 0.3, 1.5)
        S.view.zoom = 0.86
        fe.at(-3.2, -0.1).view(k, A)
        cl.forEach((c, i) => c.at(3.3, 2.25 - i * 2.35).view(k, A))
        tx.frame(t, A); board.frame(t, A)
        // подпись Fe: внешний слой → предпоследний слой → ион Fe³⁺
        const ph = t < ti - 0.9 ? 0 : t < tx.t1 + 0.1 ? 1 : 2
        const html = ph === 0 ? labelShells(S, [2, 8, 14, 2], P.outer(2)) : ph === 1 ? `2, 8, <b>14</b><span class="s">${S.tr(P.penult())}</span>` : labelIon(S, 'Fe', 3)
        const sw = (x: number): number => 1 - pulse(t, x - 0.3, x + 0.3)
        fe.sub(0, html, A * T.win(t, id, 0.9, 1.3, T.dur(id) - 0.35, T.dur(id)) * sw(ti - 0.9) * sw(tx.t1 + 0.1))
      }
    },
  },
  // ------------------------------------------------------------ 4. NaH: электрон к водороду, H⁻ как у гелия
  {
    id: 'hydride', dur: 4.8,
    title: L3('Гидрид: электрон к водороду', 'Gidrid: elektron vodorodga', 'Hydride: the electron goes to hydrogen'),
    text: L3('NaH: электрон натрия летит к водороду. На кольце H теперь два электрона — как у гелия; ионы Na⁺ и H⁻ притягиваются.',
      'NaH: natriy elektroni vodorodga uchadi. H halqasida endi ikkita elektron — geliydagidek; Na⁺ va H⁻ ionlari tortishadi.',
      'NaH: the sodium electron flies to hydrogen. Its ring now holds two electrons, like helium; Na⁺ and H⁻ attract.'),
    build: (S, T) => {
      const id = 'hydride'
      const na = schemeAtom(S, 'Na', { mode: 'full', facing: 0 }), h = schemeAtom(S, 'H', { mode: 'full', facing: 180 })
      const tx = electronTransfer(S, T, { donors: [na], acceptors: [h], start: { step: id, at: 1.1 }, fly: 1.1 })
      const pull = attraction(S, na.atom, h.atom)
      return (t) => {
        const A = vis(T, t, id), k = T.seg(t, id, 0.25, 1.45), kA = T.seg(t, id, 2.8, 3.8)
        S.view.zoom = 1.0
        na.at(lerp(-3.4, -2.5, kA), 0.35).view(k, A); h.at(lerp(3.2, 2.0, kA), 0.35).view(k, A)
        tx.frame(t, A)
        const [a, done] = swap(T, t, id, 0.9, tx.t1 - T.t0(id) + 0.25)
        na.sub(0, done ? labelIon(S, 'Na', 1) : labelOuter(S, [2, 8, 1]), a * A)
        h.sub(0, done ? labelComplete(S, [2]) : labelOuter(S, [1]), a * A)
        pull.frame(A * T.win(t, id, 3.3, 3.7, T.dur(id) - 0.35, T.dur(id)))
      }
    },
  },
  // ------------------------------------------------------------ 5. Na₂O₂: связь O–O остаётся, кратность 2 → 1,5 → 1
  {
    id: 'peroxide', dur: 6.8,
    title: L3('Связь O–O остаётся', 'O–O bogʻi saqlanadi', 'The O–O bond stays'),
    text: L3('keptBond: первый e⁻ превращает вторую пару в «половину пары» (кратность 1,5), второй — оставляет одну общую пару: [O–O]²⁻.',
      'keptBond: birinchi e⁻ ikkinchi juftni «yarim juft»ga aylantiradi (1,5), ikkinchisi bitta umumiy juft qoldiradi: [O–O]²⁻.',
      'keptBond: the first e⁻ turns the second pair into a “half pair” (order 1.5); the second leaves one shared pair: [O–O]²⁻.'),
    build: (S, T) => {
      const id = 'peroxide'
      const oa = schemeAtom(S, 'O', { mode: 'valence', facing: 0 }), ob = schemeAtom(S, 'O', { mode: 'valence', facing: 180 })
      const na = [0, 1].map(() => schemeAtom(S, 'Na', { mode: 'valence', facing: 0 }))
      const pairs = sharedPairs(S, T, { a: oa, b: ob, order: 2, start: -10 })
      const kb = keptBond(S, { pairs, takes: 2 })
      const tx = electronTransfer(S, T, { donors: na, acceptors: [kb], start: { step: id, at: 1.3 }, fly: 1.0, stagger: 2.4 })
      // мини-модель справа внизу: палочка O–O с кратностью 2 → 1,5 → 1
      const m1 = S.atom('O'), m2 = S.atom('O'), st = [2, 1.5, 1].map((o) => S.stick(m1, m2, o))
      const ord = S.label('', { cls: 'tag', size: 17 })
      const WORD = L3('кратность связи', 'bogʻ karraligi', 'bond order')
      const l0 = tx.flights[0].t1, l1 = tx.flights[1].t1
      return (t) => {
        const A = vis(T, t, id), k = T.seg(t, id, 0.3, 1.5)
        S.view.zoom = 0.95
        oa.at(0.1, 0.3).view(k, A); ob.at(1.7, 0.3).view(k, A)
        na[0].at(-4.4, 1.45).view(k, A); na[1].at(-4.4, -1.25).view(k, A)
        pairs.frame(t, A); tx.frame(t, A)
        const w2 = 1 - seg(t, l0 - 0.2, l0 + 0.3), w1 = seg(t, l1 - 0.2, l1 + 0.3), w15 = 1 - w2 - w1
        m1.at(4.9, -2.1, 0).set({ a: A * T.seg(t, id, 0.6, 1.2), r: 0.42 }); m2.at(6.2, -2.1, 0).set({ a: A * T.seg(t, id, 0.6, 1.2), r: 0.42 })
        st[0].a = w2; st[1].a = Math.max(0, w15); st[2].a = w1
        const o = t < l0 ? '2' : t < l1 ? num(S, '1,5') : '1'
        ord.html = `${S.tr(WORD)}: ${o}`; ord.x = 5.55; ord.y = -2.95; ord.a = A * T.seg(t, id, 0.6, 1.2)
      }
    },
  },
  // ------------------------------------------------------------ 5б. Na₂O₂ + 2Na → 2Na₂O: O₂²⁻ + 2e⁻ → 2O²⁻
  {
    id: 'split', dur: 5.6,
    title: L3('Пероксид-ион распадается', 'Peroksid ioni parchalanadi', 'The peroxide ion splits'),
    text: L3('peroxideSplit: ион O₂²⁻ принимает два электрона, общая пара O–O расходится — получаются два иона O²⁻.',
      'peroxideSplit: O₂²⁻ ioni ikkita elektron qabul qiladi, O–O umumiy jufti ajraladi — ikkita O²⁻ ioni hosil boʻladi.',
      'peroxideSplit: the O₂²⁻ ion takes two electrons; the shared O–O pair splits, giving two O²⁻ ions.'),
    build: (S, T) => {
      const id = 'split'
      // у O в O₂²⁻ семь внешних электронов: три пары и один — в общей паре
      const oa = schemeAtom(S, 'O', { mode: 'valence', charge: -1, facing: 0 }), ob = schemeAtom(S, 'O', { mode: 'valence', charge: -1, facing: 180 })
      const na = [0, 1].map(() => schemeAtom(S, 'Na', { mode: 'valence', facing: 0 }))
      const pairs = sharedPairs(S, T, { a: oa, b: ob, order: 1, start: -10 })
      const ps = peroxideSplit(S, pairs)
      const tx = electronTransfer(S, T, { donors: na, acceptors: [ps], start: { step: id, at: 1.0 }, fly: 1.0, stagger: 1.45 })
      console.assert(oa.nOuter === 7 && oa.singles.length === 1 && oa.pairs.length === 3, '__acts: O в O₂²⁻ — 7 внешних (пара в связи + три)')
      // порядок полётов (чистая функция): Al₄C₃ — к первому C от четырёх разных Al; Fe₃O₄ — сначала 6 внешних, потом 2 с предпоследнего
      const al4c3 = planFlights([0, 1, 2, 3].map(() => ({ gives: 3 })), [4, 4, 4])
      const fe3o4 = planFlights([{ gives: 2 }, { gives: 3, fromInner: 1 }, { gives: 3, fromInner: 1 }], [2, 2, 2, 2])
      console.assert(al4c3.length === 12 && al4c3.slice(0, 4).every((f, i) => f.to === 0 && f.from === i), '__acts: Al₄C₃ — к первому C по одному от каждого Al')
      console.assert(fe3o4.length === 8 && fe3o4.slice(0, 6).every((f) => !f.inner) && fe3o4.slice(6).every((f) => f.inner) &&
        fe3o4.slice(6).map((f) => f.from).join() === '1,2', '__acts: Fe₃O₄ — сначала по 2 e⁻ от трёх, потом по одному с предпоследнего от двух')
      return (t) => {
        const A = vis(T, t, id), k = T.seg(t, id, 0.25, 1.25), sp = ps.split(t)
        S.view.zoom = 0.95
        oa.at(lerp(0.1, -0.7, sp), 0.3).view(k, A); ob.at(lerp(1.7, 2.6, sp), 0.3).view(k, A)
        na[0].at(-4.6, 1.5).view(k, A); na[1].at(-4.6, -1.3).view(k, A)
        pairs.frame(t, A); tx.frame(t, A)
      }
    },
  },
  // ------------------------------------------------------------ 6. CO: две пары по одной + донорно-акцепторная
  {
    id: 'covalent', dur: 6.4,
    title: L3('Общие пары и донорно-акцепторная', 'Umumiy juftlar va donor-akseptor bogʻ', 'Shared pairs and a dative bond'),
    text: L3('CO: две общие пары складываются по одной, затем готовая пара кислорода целиком уезжает к углероду.',
      'CO: ikkita umumiy juft birma-bir hosil boʻladi, soʻng kislorodning tayyor jufti butunlay uglerodga oʻtadi.',
      'CO: two shared pairs form one by one, then oxygen’s ready pair moves over to carbon as a whole.'),
    build: (S, T) => {
      const id = 'covalent'
      // C в CO: два неспаренных к кислороду и своя пара сзади (без «возбуждения»); O: два неспаренных и две пары
      const c = schemeAtom(S, 'C', { mode: 'full', spec: [{ a: 40 }, { a: -40 }, { a: 180, n: 2 }] })
      const o = schemeAtom(S, 'O', { mode: 'full', facing: 180 })
      const pairs = sharedPairs(S, T, { a: c, b: o, order: 2, start: { step: id, at: 1.9 }, move: 0.9, gap: 0.45, offset: -0.19 })
      const dat = dativePair(S, T, { donor: o, acceptor: c, dir: 180, start: { step: id, at: 4.1 }, move: 1.1, offset: -0.37, chipAt: -2.15 })
      const all8 = S.label(P.outerCount(8), { cls: 'muted', size: 16 })
      return (t) => {
        const A = vis(T, t, id), k = T.seg(t, id, 0.25, 1.45), kA = T.seg(t, id, 0.9, 1.8)
        S.view.zoom = 1.05
        c.at(lerp(-3.4, -1.0, kA), 0.3).view(k, A); o.at(lerp(3.4, 1.0, kA), 0.3).view(k, A)
        pairs.frame(t, A); dat.frame(t, A)
        // подписи: пока атомы далеко — слои; после всех пар — «8» у обоих и одна строка под ними
        const far = T.win(t, id, 0.5, 0.9, 1.1, 1.5), end = T.win(t, id, 5.3, 5.7, T.dur(id) - 0.35, T.dur(id))
        if (t < T.at(id, 3)) { c.sub(0, labelShells(S, [2, 4], P.outer(4)), far * A); o.sub(0, labelShells(S, [2, 6], P.outer(6)), far * A) }
        else { c.sub(0, labelBig(S, 8), end * A); o.sub(0, labelBig(S, 8), end * A) }
        all8.x = 0; all8.y = 0.3 - 1.55 - 1.25; all8.a = end * A
      }
    },
  },
  // ------------------------------------------------------------ 7. H₂O: смещение пар, δ±, модель с углом и лепестками
  {
    id: 'polar', dur: 7.2,
    title: L3('Полярность и форма', 'Qutblilik va shakl', 'Polarity and shape'),
    text: L3('H₂O: пары смещаются к кислороду (δ−, δ+). Схема становится моделью: угол 104,5°, неподелённые пары — лепестки.',
      'H₂O: juftlar kislorodga siljiydi (δ−, δ+). Sxema modelga aylanadi: burchak 104,5°, taqsimlanmagan juftlar — yaproqlar.',
      'H₂O: the pairs shift to oxygen (δ−, δ+). The diagram becomes a model: 104.5°, lone pairs as petals.'),
    build: (S, T) => {
      const id = 'polar'
      const o = schemeAtom(S, 'O', { mode: 'full', facing: -90 })
      const h1 = schemeAtom(S, 'H', { mode: 'full', facing: 50 }), h2 = schemeAtom(S, 'H', { mode: 'full', facing: 130 })
      const sh = { to: 'a' as const, at: { step: id, at: 3.2 }, amount: 0.16 }
      const p1 = sharedPairs(S, T, { a: o, b: h1, order: 1, dir: -130, start: { step: id, at: 1.2 }, move: 0.9, shift: sh })
      const p2 = sharedPairs(S, T, { a: o, b: h2, order: 1, dir: -50, start: { step: id, at: 2.4 }, move: 0.9, shift: sh })
      const Lb = D(0.96), hx = Lb * Math.sin(rad(52.25)), hy = Lb * Math.cos(rad(52.25))
      const tm = toModel(S, [o.atom, h1.atom, h2.atom], {
        atoms: [{ p: [0, 0.3, 0] }, { p: [-hx, 0.3 - hy, 0] }, { p: [hx, 0.3 - hy, 0] }],
        bonds: [[0, 1, 1], [0, 2, 1]], angle: { c: 0, p: 1, q: 2, deg: 104.5, text: '104,5' },
      })
      // неподелённые пары O — вверх и из плоскости молекулы (почти тетраэдр)
      const petals = lonePetals(S, { atom: o.atom, dirs: [[0, 0.58, 0.82], [0, 0.58, -0.82]], es: o.pairs.map(([i, j]) => [o.es[i], o.es[j]]) })
      const O0: [number, number] = [0, 1.05]
      return (t) => {
        const A = vis(T, t, id), kM = T.seg(t, id, 4.6, 5.8), off = 1 - T.seg(t, id, 4.6, 5.3)
        const kv = Math.min(T.seg(t, id, 0.25, 1.45), 1 - T.seg(t, id, 4.6, 5.5))
        S.view.zoom = lerp(0.95, 1.55, kM)
        o.at(O0[0], O0[1]).view(kv, A)
        h1.at(...dir(O0[0], O0[1], 2.05, -130)).view(kv, A); h2.at(...dir(O0[0], O0[1], 2.05, -50)).view(kv, A)
        const yaw = 0.85 * Math.sin(Math.max(0, T.local(t, id) - 5.0) * 0.7), pitch = 0.12
        tm.frame(kM, { c: [0, 0.1, 0], yaw, pitch, a: A, angle: T.win(t, id, 5.8, 6.2, T.dur(id) - 0.35, T.dur(id)) })
        p1.frame(t, A * off); p2.frame(t, A * off)
        for (const at of [o.atom, h1.atom, h2.atom]) at.dqA *= 1 - T.seg(t, id, 4.5, 5.0)
        petals.frame(kM, { yaw, pitch, a: A })
      }
    },
  },
  // ------------------------------------------------------------ 8. NH₃ + H₂O: перенос H⁺, [NH₄]⁺ и OH⁻
  {
    id: 'proton', dur: 6.0,
    title: L3('Перенос иона H⁺', 'H⁺ ionining oʻtishi', 'Proton transfer'),
    text: L3('protonTransfer: ион H⁺ уходит от воды к неподелённой паре азота; пара O–H остаётся у кислорода. Получаются [NH₄]⁺ и OH⁻.',
      'protonTransfer: H⁺ ioni suvdan azotning taqsimlanmagan juftiga oʻtadi; O–H jufti kislorodda qoladi. [NH₄]⁺ va OH⁻ hosil boʻladi.',
      'protonTransfer: an H⁺ ion moves from water to nitrogen’s lone pair; the O–H pair stays on oxygen. [NH₄]⁺ and OH⁻ form.'),
    build: (S, T) => {
      const id = 'proton'
      const n = schemeAtom(S, 'N', { mode: 'full', spec: [{ a: 180 }, { a: 90 }, { a: -90 }, { a: 0, n: 2 }] })
      const NA = [180, 90, -90]
      const nh = NA.map((a) => schemeAtom(S, 'H', { mode: 'full', facing: a + 180 }))
      const np = nh.map((h, i) => sharedPairs(S, T, { a: n, b: h, order: 1, dir: NA[i], start: -10 }))
      const o = schemeAtom(S, 'O', { mode: 'full', spec: [{ a: 180 }, { a: -70 }, { a: 55, n: 2 }, { a: 125, n: 2 }] })
      const ha = schemeAtom(S, 'H', { mode: 'full', facing: 0 }), hb = schemeAtom(S, 'H', { mode: 'full', facing: 110 })
      const op = sharedPairs(S, T, { a: o, b: hb, order: 1, dir: -70, start: -10 })
      const pt = protonTransfer(S, T, {
        h: ha.atom,
        from: { atom: o.atom, angle: 180, dist: 2.05, R: 1.55, pair: [o.es[0], ha.es[0]], q: ['', '−'] },
        to: { atom: n.atom, angle: 0, dist: 2.05, R: 1.55, pair: [n.es[3], n.es[4]] },
        start: { step: id, at: 2.3 }, fly: 1.4,
      })
      const br = ionBrackets(S, [n.atom, ...nh.map((h) => h.atom), ha.atom], '+', { pad: 0.28 })
      const NX: [number, number] = [-2.5, 0.05], OX: [number, number] = [2.6, 0.05]
      return (t) => {
        const A = vis(T, t, id), k = T.seg(t, id, 0.25, 1.45)
        S.view.zoom = 0.84
        n.at(...NX).view(k, A)
        nh.forEach((h, i) => h.at(...dir(NX[0], NX[1], 2.05, NA[i])).view(k, A))
        o.at(...OX).view(k, A); hb.at(...dir(OX[0], OX[1], 2.05, -70)).view(k, A)
        ha.view(k, A)
        np.forEach((p) => p.frame(t, A)); op.frame(t, A); pt.frame(t, A)
        br.a = A * seg(t, pt.t1 + 0.3, pt.t1 + 0.8)
      }
    },
  },
  // ------------------------------------------------------------ 9. Zn + 2H⁺: степени окисления и доска баланса
  {
    id: 'redox', dur: 6.0,
    title: L3('Степени окисления и баланс', 'Oksidlanish darajalari va balans', 'Oxidation states and balance'),
    text: L3('oxChips + balanceBoard: Zn⁰ отдаёт два электрона ионам H⁺. Чипы меняются в момент перехода, доска считает электроны.',
      'oxChips + balanceBoard: Zn⁰ ikkita elektronni H⁺ ionlariga beradi. Chiplar oʻtish paytida oʻzgaradi, doska elektronlarni sanaydi.',
      'oxChips + balanceBoard: Zn⁰ gives two electrons to H⁺ ions. The chips change at the moment of transfer; the board counts electrons.'),
    build: (S, T) => {
      const id = 'redox'
      const zn = schemeAtom(S, 'Zn', { mode: 'valence', facing: 0 })
      const hp = [0, 1].map(() => schemeAtom(S, 'H', { mode: 'valence', charge: 1 }))
      const acc = [new AtomAcceptor(hp[0], 1, [200]), new AtomAcceptor(hp[1], 1, [160])]
      const tx = electronTransfer(S, T, { donors: [zn], acceptors: acc, start: { step: id, at: 2.0 }, fly: 1.0, charges: false })
      const chips = oxChips(T, [
        { atom: zn.atom, from: 0, to: 2, change: tx.lastDepart(0) + 0.5 },
        { atom: hp[0].atom, from: 1, to: 0, change: tx.firstLand(0) },
        { atom: hp[1].atom, from: 1, to: 0, change: tx.firstLand(1) },
      ], { show: { step: id, at: 0.9 }, dy: 0.62 })
      const board = balanceBoard(S, T, {
        rows: [
          { text: 'Zn⁰ − 2e⁻ → Zn²⁺', role: 'reducer', on: { step: id, at: 1.5 } },
          { text: '2H⁺ + 2e⁻ → H₂⁰', role: 'oxidizer', on: { step: id, at: 2.0 } },
        ],
        counter: { transfer: tx },
      })
      const gas = stateMark(S, 'up')
      console.assert(hp[0].nOuter === 0 && hp[0].es.length === 0, '__acts: у H⁺ нет электронов')
      return (t) => {
        const A = vis(T, t, id), k = T.seg(t, id, 0.25, 1.45)
        S.view.zoom = 1.0
        zn.at(-3.2, 0.3).view(k, A)
        hp.forEach((h, j) => {
          h.at(2.5, j ? -1.15 : 1.75).view(k, A)
          // у H⁺ кольца нет: оно появляется вместе с пришедшим электроном
          const land = tx.firstLand(j)
          h.atom.ra[0] *= seg(t, land - 0.25, land + 0.3)
          if (t < land) { h.atom.q = '+'; h.atom.qA = A * (1 - seg(t, land - 0.3, land)) }
        })
        tx.frame(t, A); chips.frame(t, A); board.frame(t, A)
        gas.frame(4.3, 0.3, T.seg(t, id, 4.5, 5.2), A)
      }
    },
  },
  // ------------------------------------------------------------ 10. пометки: ↓ ↑ ⇄, скобки, водородная связь, угол, «→ ←», нечётный e⁻
  {
    id: 'marks', dur: 5.2,
    title: L3('Пометки сцены', 'Sahna belgilari', 'Scene marks'),
    text: L3('↓ осадок, ↑ газ, ⇄ обратимо; скобки [SO₄]²⁻; водородная связь и угол 104,5°; «→ ←» между ионами; нечётный электрон NO.',
      '↓ choʻkma, ↑ gaz, ⇄ qaytar; [SO₄]²⁻ qavslari; vodorod bogʻ va 104,5° burchak; ionlar orasida «→ ←»; NO dagi toq elektron.',
      '↓ precipitate, ↑ gas, ⇄ reversible; [SO₄]²⁻ brackets; a hydrogen bond and 104.5°; “→ ←” between ions; the odd electron of NO.'),
    build: (S, T) => {
      const id = 'marks'
      const items = (['BaSO₄', 'CO₂', 'N₂O₄'] as const).map((f, i) => ({
        lab: S.label(rich(f), { size: 26 }), mark: stateMark(S, (['down', 'up', 'eq'] as const)[i], { size: 0.72 }),
      }))
      // [SO₄]²⁻: тетраэдр, кратности как в школьной графической формуле (две S=O, две S–O)
      const sx = S.atom('S'), os = [0, 1, 2, 3].map(() => S.atom('O'))
      const so = os.map((o, i) => S.stick(sx, o, i < 2 ? 2 : 1))
      const br = ionBrackets(S, [sx, ...os], '2−', { pad: 0.16 })
      const T4 = [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]].map((v) => v.map((x) => (x / Math.sqrt(3)) * D(1.49)))
      // две молекулы воды: водородная связь и угол
      const w = [0, 1].map(() => ({ o: S.atom('O'), h1: S.atom('H'), h2: S.atom('H') }))
      const wst = w.flatMap((m) => [S.stick(m.o, m.h1), S.stick(m.o, m.h2)])
      const hb = hBond(S, w[0].h2, w[1].o, { label: true })
      const ang = angleMark(S, w[0].o, w[0].h1, w[0].h2, '104,5')
      // NO: нечётный электрон у азота
      const nN = schemeAtom(S, 'N', { mode: 'valence', spec: [{ a: 40 }, { a: -40 }, { a: -140 }, { a: 140, n: 2 }] })
      const nO = schemeAtom(S, 'O', { mode: 'valence', facing: 180 })
      const nop = sharedPairs(S, T, { a: nN, b: nO, order: 2, start: -10 })
      const odd = oddElectron(S, T, nN.es[2], { at: { step: id, at: 1.6 }, dx: -0.2, dy: -0.75 })
      // ионы Na⁺ и Cl⁻ притягиваются
      const na = S.atom('Na'), cl = S.atom('Cl'), pull = attraction(S, na, cl, { size: 28 })
      return (t) => {
        const A = vis(T, t, id), lt = T.local(t, id)
        S.view.zoom = 0.9
        items.forEach((it, i) => {
          const y = 2.2 - i * 1.6, a = A * T.win(t, id, 0.3 + 0.3 * i, 0.7 + 0.3 * i, T.dur(id) - 0.35, T.dur(id))
          it.lab.x = -6.9; it.lab.y = y; it.lab.a = a
          it.mark.frame(-5.55, y, seg(lt, 0.7 + 0.3 * i, 1.5 + 0.3 * i), A)
        })
        const c = [-1.6, 1.0, 0], yaw = 0.5 + 0.35 * lt
        sx.at(c[0], c[1], 0).set({ a: A, r: 0.52 })
        os.forEach((o, i) => { const p = pose(T4[i], c, yaw, 0.35); o.at(p[0], p[1], p[2]).set({ a: A, r: 0.42 }) })
        for (const s of so) s.a = 1
        br.a = A * T.seg(t, id, 1.0, 1.5)
        const W = [[2.3, 1.7], [5.8, 0.7]], hh = 1.0
        w.forEach((m, i) => {
          const [x, y] = W[i], tilt = i ? -0.5 : 0
          m.o.at(x, y).set({ a: A, r: 0.48 })
          m.h1.at(x - hh * Math.sin(rad(52.25) + tilt), y - hh * Math.cos(rad(52.25) + tilt)).set({ a: A, r: 0.34 })
          m.h2.at(x + hh * Math.sin(rad(52.25) - tilt), y - hh * Math.cos(rad(52.25) - tilt)).set({ a: A, r: 0.34 })
        })
        for (const s of wst) s.a = 1
        hb.frame(T.seg(t, id, 1.6, 2.3), A, 0.5)
        ang.frame(A * T.seg(t, id, 2.2, 2.7))
        nN.at(-1.5, -2.25).view(1, A); nO.at(0.1, -2.25).view(1, A)
        nop.frame(t, A); odd.frame(t, A)
        na.at(3.4, -2.3).set({ a: A, r: 0.62, q: '+', qA: 1 }); cl.at(6.6, -2.3).set({ a: A, r: 0.82, q: '−', qA: 1 })
        pull.frame(A * T.seg(t, id, 2.6, 3.1))
      }
    },
  },
]

export const scenario: Scenario = {
  v: 1, id: '__acts', formula: 'acts · 1', name: L3('Общие блоки сцен', 'Sahnalarning umumiy bloklari', 'Shared scene blocks'),
  cls: 'simple', archetype: '__acts', intro: 0.6,
  equation: { text: '', cond: null }, reactants: [], products: [],
  steps: STEPS.map((s) => ({ id: s.id, dur: s.dur, title: s.title, text: s.text })),
  notes: [{ steps: ['atoms', 'marks'], at: 0.2, text: L3('Схема: размеры атомов и слоёв условны', 'Sxema: atom va qavatlar oʻlchamlari shartli', 'Diagram: sizes of atoms and shells are not to scale') }],
  unique: { beat: '__acts', text: L3('служебная витрина блоков', 'bloklar xizmat vitrinasi', 'service showcase of blocks') },
}

const acts: SceneGenerator = (S, _sc, T) => {
  const frames = STEPS.map((s) => s.build(S, T))
  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const i = T.index(t)
      if (i >= 0) frames[i](t)
    },
  }
}
export default acts
