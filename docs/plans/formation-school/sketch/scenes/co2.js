// Оксид: углекислый газ. C + O₂ → CO₂ — две двойные ковалентные полярные связи, линейная молекула.
import { seg, win, pulse, lerp, arc, rad } from '../engine.js'
import { lens, pose, gas, D } from './_kit.js'

export default function (S) {
  const C = S.atom('C', { inner: [2], rings: 2 }), OL = S.atom('O', { inner: [2], rings: 2 }), OR = S.atom('O', { inner: [2], rings: 2 })
  // кусочек угля: шестиугольник из атомов углерода (как слой графита); главный атом — одна из вершин
  const dCC = D(1.42), fl = [1, 2, 3, 4, 5].map(() => S.atom('C'))
  const ring6 = [C, ...fl], flS = ring6.map((a, i) => S.stick(a, ring6[(i + 1) % 6], 1))
  const oo = S.stick(OL, OR, 2), cl = S.stick(C, OL, 2), cr = S.stick(C, OR, 2)
  // внешние электроны: у C четыре неспаренных; у O — две пары и два неспаренных
  const eC = S.valence(C, 2, [{ a: 160 }, { a: 200 }, { a: 20 }, { a: -20 }])
  const eL = S.valence(OL, 2, [{ a: 20 }, { a: -20 }, { a: 120, n: 2 }, { a: 240, n: 2 }])
  const eR = S.valence(OR, 2, [{ a: 160 }, { a: 200 }, { a: 60, n: 2 }, { a: 300, n: 2 }])
  const caps = [0, 1, 2, 3].map(() => S.cap())
  const plus = S.label('+', { cls: 'big', size: 54 })
  const lC = S.label('углерод · уголь', { cls: 'muted', size: 17 }), lO = S.label('кислород · газ', { cls: 'muted', size: 17 })
  const form = S.label('O=C=O', { size: 34 }), ang = S.label('угол O–C–O = 180°', { cls: 'tag', size: 20 })
  const dCO = D(1.16), dOO = D(1.21)
  const g = gas(S, 8, { atoms: [{ el: 'O', p: [-dCO, 0, 0] }, { el: 'C', p: [0, 0, 0] }, { el: 'O', p: [dCO, 0, 0] }], bonds: [[1, 0, 2], [1, 2, 2]] }, 5)
  console.assert(2 + 4 === 6 && 2 + 6 === 8)   // электроны C и O по слоям

  const FC = [-3.6, 0.15]  // центр «угля»
  return {
    title: { name: 'Углекислый газ', formula: 'CO<sub>2</sub>', cls: 'Оксид' },
    duration: 37.5,
    final: 32.0,
    eq: [{ h: 'C', on: 2.6 }, { h: '+', on: 3.0 }, { h: 'O<sub>2</sub>', on: 3.2 }, { h: '→', on: 17.6, cond: 't°' }, { h: 'CO<sub>2</sub>', on: 17.6 }],
    chips: [{ h: 'ковалентная полярная связь', on: 23.0 }, { h: 'молекулярное строение', on: 27.6 }, { h: 'газ при 25 °C', on: 32.4 }],
    notes: [{ h: 'Схема: размеры атомов и слоёв условны', t0: 9.4, t1: 25.4 }, { h: 'Модель: молекулы увеличены в миллионы раз', t0: 26, t1: 37.5 }],
    steps: [
      { t0: 2.2, t1: 8, title: 'Что вступает в реакцию', text: 'Уголь состоит в основном из углерода. Когда он горит, атомы углерода соединяются с кислородом воздуха — газом из молекул O<sub>2</sub>.' },
      { t0: 8, t1: 14, title: 'Строение атомов', text: 'У атома углерода на внешнем слое 4 электрона, у атома кислорода — 6. До восьми углероду не хватает четырёх, кислороду — двух.' },
      { t0: 14, t1: 20.5, title: 'Общие электронные пары', text: 'Углерод образует с каждым атомом кислорода по две общие пары — двойную связь. У всех трёх атомов теперь по 8 внешних электронов.' },
      { t0: 20.5, t1: 25.5, title: 'Полярная связь', text: 'Кислород притягивает электроны сильнее углерода, поэтому общие пары смещены к нему. Такая связь — <b>ковалентная полярная</b>.' },
      { t0: 25.5, t1: 31.5, title: 'Форма молекулы', text: 'Молекула CO<sub>2</sub> линейная: O=C=O, угол 180°. Заряды расположены симметрично, поэтому в целом молекула неполярна.' },
      { t0: 31.5, t1: 37.5, title: 'Итог', text: 'Углекислый газ состоит из отдельных молекул, которые слабо притягиваются друг к другу, — поэтому при обычных условиях это газ.' },
    ],
    frame(t) {
      const kS = seg(t, 8.0, 9.4), kA = seg(t, 14.6, 16.4), kP = seg(t, 15.7, 17.1), kPol = seg(t, 21.6, 22.9)
      const kM = seg(t, 25.5, 26.9), kG = seg(t, 31.5, 32.9)
      const yaw = 0.95 * Math.sin(Math.max(0, t - 26.7) * 0.6)
      S.view.zoom = lerp(lerp(lerp(1.3, 1.16, kS), 1.85, kM), 0.72, kG)
      const cy = 0.3

      // --- положения: уголь и O₂ → три атома в ряд → модель
      const hexC = (i) => [FC[0] + dCC * Math.cos(rad(60 * i)), FC[1] + dCC * Math.sin(rad(60 * i))]
      const pC0 = hexC(0), mid = pose([0, 0, 0], [0, 0.25, 0]), mL = pose([-dCO, 0, 0], [0, 0.25, 0], yaw, 0.2), mR = pose([dCO, 0, 0], [0, 0.25, 0], yaw, 0.2)
      C.at(lerp(lerp(pC0[0], 0, kS), mid[0], kM), lerp(lerp(pC0[1], cy, kS), mid[1], kM)).set({ a: seg(t, 2.3, 3.1), r: lerp(lerp(0.55, 0.5, kS), 0.55, kM) })
      const fade = 1 - seg(t, 8.0, 8.7)
      fl.forEach((a, i) => { const p = hexC(i + 1); a.at(p[0] - 1.0 * (1 - fade), p[1]).set({ a: seg(t, 2.3, 3.1) * fade }) })
      flS.forEach((s) => { s.a = fade })
      const kO = seg(t, 8.2, 9.6), o0 = [3.0, 0.15], o1 = [3.0 + dOO, 0.15]
      const pl = arc(o0, [-4.4, cy], kO, 2.4), xl = lerp(-4.4, -2.25, kA), xr = lerp(4.4, 2.25, kA)
      OL.at(lerp(kO < 1 ? pl[0] : xl, mL[0], kM), lerp(kO < 1 ? pl[1] : cy, mL[1], kM), mL[2] * kM)
      OR.at(lerp(lerp(lerp(o1[0], 4.4, kO), xr, kA), mR[0], kM), lerp(lerp(o1[1], cy, kO), mR[1], kM), mR[2] * kM)
      for (const O of [OL, OR]) O.set({ a: seg(t, 2.9, 3.7), r: lerp(lerp(0.52, 0.5, kS), 0.52, kM) })
      oo.a = 1 - seg(t, 8.0, 8.5)
      plus.x = 0.35; plus.y = 0.15; plus.a = win(t, 3.4, 3.9, 7.7, 8.1)
      lC.x = FC[0]; lC.y = -2.25; lC.a = win(t, 3.2, 3.8, 7.7, 8.1)
      lO.x = 3.0 + dOO / 2; lO.y = -1.15; lO.a = win(t, 3.8, 4.4, 7.7, 8.1)

      // --- слои и внешние электроны
      const off = 1 - seg(t, 25.5, 26.3), rings = seg(t, 9.3, 10.2) * off
      for (const A of [C, OL, OR]) { A.ringsA(rings); A.zA = seg(t, 9.5, 10.2) * off }
      const eA = seg(t, 9.7, 10.5) * off
      ;[...eC, ...eL, ...eR].forEach((e) => e.go(eA))

      // --- две общие пары с каждой стороны; затем смещение к кислороду
      const sh = 0.17 * kPol
      const pair = (O, eo, ec, dir, ci) => {
        const c = lens(C, 1.55, O, 1.55), x1 = c.x - 0.19 * dir + sh * dir, x2 = c.x + 0.19 * dir + sh * dir
        ec[0].to(x1, c.y + 0.16, kP); eo[1].to(x1, c.y - 0.16, kP)     // пара ближе к углероду: по одному электрону от C и от O
        eo[0].to(x2, c.y + 0.16, kP); ec[1].to(x2, c.y - 0.16, kP)     // пара ближе к кислороду
        const ca = seg(t, 16.9, 17.5) * off
        caps[ci].x = x1; caps[ci].y = c.y; caps[ci].a = ca; caps[ci + 1].x = x2; caps[ci + 1].y = c.y; caps[ci + 1].a = ca
      }
      pair(OR, [eR[0], eR[1]], [eC[2], eC[3]], 1, 0)
      pair(OL, [eL[0], eL[1]], [eC[0], eC[1]], -1, 2)
      const hC = pulse(t, 10.8, 12.4), hO = pulse(t, 12.0, 13.6), cnt = pulse(t, 17.6, 19.0) * 0.8
      eC.forEach((e) => { e.hot = Math.max(hC, cnt) })
      ;[eL[0], eL[1], eR[0], eR[1]].forEach((e) => { e.hot = Math.max(hO, cnt) })
      ;[...eL.slice(2), ...eR.slice(2)].forEach((e) => { e.hot = cnt })

      // --- подписи
      const sub = (A, cfg, en) => {   // пока атомы далеко — полная подпись; когда сблизились — короткая, чтобы подписи не слипались
        A.sub[0] = t < 20.6 ? cfg : `<b>${en}</b>` + (A === C ? '<span class="s">электроотрицательность</span>' : '')
        A.subA[0] = t < 20.6 ? win(t, 10.2, 10.8, 14.2, 14.6) : win(t, 21.0, 21.6, 25.2, 25.5)
        A.sub[1] = '<b>8</b>' + (A === C ? '<span class="s">электронов на внешнем слое — у каждого атома</span>' : ''); A.subA[1] = win(t, 17.6, 18.1, 20.2, 20.5)
      }
      sub(C, '2, <b>4</b><span class="s">внешний слой: 4 электрона</span>', '2,55')
      sub(OL, '2, <b>6</b><span class="s">внешний слой: 6 электронов</span>', '3,44'); sub(OR, '2, <b>6</b><span class="s">внешний слой: 6 электронов</span>', '3,44')
      const dq = seg(t, 22.7, 23.3) * (1 - 0.0 * kG)
      C.dq = 'δ+'; OL.dq = OR.dq = 'δ−'; C.dqA = OL.dqA = OR.dqA = dq * (1 - kG); C.dqUp = OL.dqUp = OR.dqUp = kM

      // --- модель и газ
      cl.a = cr.a = seg(t, 26.3, 27.1)
      form.x = 0; form.y = -1.0; form.a = win(t, 27.3, 27.9, 31.2, 31.6)
      ang.x = 0; ang.y = -1.5; ang.a = win(t, 28.2, 28.8, 31.2, 31.6)
      g.frame(t, 31.5, kG)
    },
  }
}
