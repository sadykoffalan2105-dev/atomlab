// Бинарное соединение: аммиак. N₂ + 3H₂ ⇄ 2NH₃ — три ковалентные полярные связи, неподелённая пара, пирамида 107°.
import { seg, win, pulse, lerp, rad } from '../engine.js'
import { lens, pose, gas, D } from './_kit.js'

export default function (S) {
  const N = S.atom('N', { inner: [2], rings: 2 }), NB = S.atom('N')
  const H = [0, 1, 2].map(() => S.atom('H', { rings: 1 })), HB = [0, 1, 2].map(() => S.atom('H'))
  const nn = S.stick(N, NB, 3), hh = H.map((h, i) => S.stick(h, HB[i], 1)), nh = H.map((h) => S.stick(N, h, 1))
  // у азота 5 внешних электронов: одна пара (сверху) и три неспаренных — к каждому из трёх атомов водорода
  const eN = S.valence(N, 2, [{ a: 180 }, { a: 0 }, { a: 270 }, { a: 90, n: 2 }])
  const eH = [S.valence(H[0], 1, [{ a: 0 }])[0], S.valence(H[1], 1, [{ a: 180 }])[0], S.valence(H[2], 1, [{ a: 90 }])[0]]
  const caps = [0, 1, 2].map(() => S.cap()), lone = S.cap()
  const plus = S.label('+', { cls: 'big', size: 54 })
  const lN = S.label('азот · газ', { cls: 'muted', size: 17 }), lH = S.label('водород · газ', { cls: 'muted', size: 17 })
  const lLone = S.label('неподелённая пара', { cls: 'tag', size: 16 }), ang = S.label('угол H–N–H = 107°', { cls: 'tag', size: 20 })
  // модель: N над плоскостью трёх H; угол между связями 107°
  const dNH = D(1.017), th = rad(107), rho = dNH * Math.sqrt((2 * (1 - Math.cos(th))) / 3), hN = Math.sqrt(dNH * dNH - rho * rho)
  const mN = [0, hN * 0.75, 0], mH = [0, 1, 2].map((i) => [rho * Math.cos(rad(210 - 120 * i)), -hN * 0.25, rho * Math.sin(rad(210 - 120 * i))])
  const g = gas(S, 8, { atoms: [{ el: 'N', p: mN }, ...mH.map((p) => ({ el: 'H', p }))], bonds: [[0, 1], [0, 2], [0, 3]] }, 23)
  // проверка геометрии: угол H–N–H в модели действительно 107°
  { const v = (p) => [p[0] - mN[0], p[1] - mN[1], p[2] - mN[2]], a = v(mH[0]), b = v(mH[1]); const c = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (dNH * dNH); console.assert(Math.abs(Math.acos(c) - th) < 1e-6 && 2 + 5 === 7) }

  const dNN = D(1.10), dHH = D(0.74), NY = 0.75
  const startH = [[2.5, 1.55], [3.9, 0.15], [2.5, -1.25]]          // три молекулы H₂ справа
  const farH = [[-3.9, NY], [3.9, NY], [0, NY - 3.3]], dS = 2.05   // схема: слева, справа, снизу; dS — расстояние при перекрывании слоёв

  return {
    title: { name: 'Аммиак', formula: 'NH<sub>3</sub>', cls: 'Бинарное соединение' },
    duration: 38.5,
    final: 33.0,
    eq: [{ h: 'N<sub>2</sub>', on: 2.6 }, { h: '+', on: 3.0 }, { h: '3H<sub>2</sub>', on: 3.2 }, { h: '⇄', on: 17.6, cond: 'Fe, t°, p' }, { h: '2NH<sub>3</sub>', on: 17.6 }],
    chips: [{ h: 'ковалентная полярная связь', on: 23.0 }, { h: 'молекулярное строение', on: 27.8 }, { h: 'газ при 25 °C', on: 33.4 }],
    notes: [{ h: 'Схема: размеры атомов и слоёв условны', t0: 9.4, t1: 25.4 }, { h: 'Модель: молекулы увеличены в миллионы раз', t0: 26, t1: 38.5 }],
    steps: [
      { t0: 2.2, t1: 8, title: 'Что вступает в реакцию', text: 'Азот и водород — газы из двухатомных молекул. Связь в молекуле N<sub>2</sub> очень прочная, поэтому нужны нагрев, давление и катализатор.' },
      { t0: 8, t1: 14, title: 'Строение атомов', text: 'У атома азота на внешнем слое 5 электронов: до восьми не хватает трёх. У каждого атома водорода — один электрон.' },
      { t0: 14, t1: 20.5, title: 'Общие электронные пары', text: 'Азот образует по одной общей паре с тремя атомами водорода. Ещё одна пара электронов азота остаётся неподелённой.' },
      { t0: 20.5, t1: 25.5, title: 'Полярная связь', text: 'Азот притягивает электроны сильнее водорода, поэтому общие пары смещены к нему. Связь N–H — <b>ковалентная полярная</b>.' },
      { t0: 25.5, t1: 32.5, title: 'Форма молекулы', text: 'Неподелённая пара отталкивает общие пары, поэтому молекула NH<sub>3</sub> — пирамида: атом азота в вершине, атомы водорода в основании.' },
      { t0: 32.5, t1: 38.5, title: 'Итог', text: 'Из одной молекулы N<sub>2</sub> и трёх молекул H<sub>2</sub> получаются две молекулы аммиака — бесцветного газа с резким запахом.' },
    ],
    frame(t) {
      const kS = seg(t, 8.0, 9.4), kA = seg(t, 14.6, 16.4), kP = seg(t, 15.7, 17.1), kPol = seg(t, 21.6, 22.9)
      const kM = seg(t, 25.5, 27.0), kG = seg(t, 32.5, 33.9)
      const yaw = 0.5 + 0.42 * Math.max(0, t - 26.6), pitch = 0.32, C0 = [0, 0.2, 0]
      S.view.zoom = lerp(lerp(lerp(1.25, 1.08, kS), 2.0, kM), 0.72, kG)
      const off = 1 - seg(t, 25.5, 26.3), fade = 1 - seg(t, 8.0, 8.7)

      // --- положения
      const pN = pose(mN, C0, yaw, pitch)
      N.at(lerp(lerp(-3.4, 0, kS), pN[0], kM), lerp(lerp(0.15, NY, kS), pN[1], kM), pN[2] * kM).set({ a: seg(t, 2.3, 3.1), r: lerp(lerp(0.54, 0.5, kS), 0.54, kM) })
      NB.at(-3.4 - dNN - 1.0 * (1 - fade), 0.15).set({ a: seg(t, 2.3, 3.1) * fade }); nn.a = 1 - seg(t, 8.0, 8.5)
      H.forEach((h, i) => {
        const near = i === 0 ? [-dS, NY] : i === 1 ? [dS, NY] : [0, NY - dS], p = pose(mH[i], C0, yaw, pitch)
        const sx = lerp(lerp(startH[i][0], farH[i][0], kS), near[0], kA), sy = lerp(lerp(startH[i][1], farH[i][1], kS), near[1], kA)
        h.at(lerp(sx, p[0], kM), lerp(sy, p[1], kM), p[2] * kM).set({ a: seg(t, 2.9, 3.7), r: lerp(lerp(0.39, 0.36, kS), 0.39, kM) })
        HB[i].at(startH[i][0] + dHH + 1.0 * (1 - fade), startH[i][1]).set({ a: seg(t, 2.9, 3.7) * fade }); hh[i].a = 1 - seg(t, 8.0, 8.5)
        h.ringsA(seg(t, 9.3, 10.2) * off); h.zA = seg(t, 9.5, 10.2) * off
      })
      plus.x = 0; plus.y = 0.15; plus.a = win(t, 3.4, 3.9, 7.7, 8.1)
      lN.x = -3.4 - dNN / 2; lN.y = -1.0; lN.a = win(t, 3.2, 3.8, 7.7, 8.1)
      lH.x = 3.6; lH.y = -2.25; lH.a = win(t, 3.8, 4.4, 7.7, 8.1)
      N.ringsA(seg(t, 9.3, 10.2) * off); N.zA = seg(t, 9.5, 10.2) * off

      // --- электроны: три общие пары (со сдвигом к азоту) и неподелённая пара
      const eA = seg(t, 9.7, 10.5) * off, sh = 0.16 * kPol
      eN.forEach((e) => e.go(eA)); eH.forEach((e) => e.go(eA))
      H.forEach((h, i) => {
        const c = lens(N, 1.55, h, 1.0), px = c.x - c.ux * sh, py = c.y - c.uy * sh
        eN[i].to(px + c.nx * 0.16, py + c.ny * 0.16, kP); eH[i].to(px - c.nx * 0.16, py - c.ny * 0.16, kP)
        caps[i].x = px; caps[i].y = py; caps[i].rot = i === 2 ? Math.PI / 2 : 0; caps[i].a = seg(t, 16.9, 17.5) * off
      })
      const hN5 = pulse(t, 10.8, 12.4), hH1 = pulse(t, 12.0, 13.6), cnt = pulse(t, 17.6, 19.0) * 0.8, hLone = pulse(t, 18.8, 20.3)
      eN.slice(0, 3).forEach((e) => { e.hot = Math.max(hN5, cnt) }); eH.forEach((e) => { e.hot = Math.max(hH1, cnt) })
      eN.slice(3).forEach((e) => { e.hot = Math.max(hN5, cnt, hLone) })
      lLone.x = 2.7; lLone.y = NY + 2.0; lLone.a = win(t, 18.8, 19.3, 20.2, 20.5)

      // --- подписи
      N.subUp = true
      N.sub[0] = t < 20.6 ? '2, <b>5</b><span class="s">внешний слой: 5 электронов</span>' : '<b>3,04</b><span class="s">электроотрицательность</span>'
      N.subA[0] = t < 20.6 ? win(t, 10.2, 10.8, 17.0, 17.4) : win(t, 21.0, 21.6, 25.2, 25.5)
      N.sub[1] = '<b>8</b><span class="s">электронов</span>'; N.subA[1] = win(t, 17.6, 18.1, 20.2, 20.5)
      for (const h of [H[0], H[1]]) {
        h.sub[0] = t < 20.6 ? '<b>1</b><span class="s">электрон</span>' : '<b>2,20</b>'
        h.subA[0] = t < 20.6 ? win(t, 10.6, 11.2, 17.0, 17.4) : win(t, 21.0, 21.6, 25.2, 25.5)
        h.sub[1] = '<b>2</b><span class="s">электрона</span>'; h.subA[1] = win(t, 17.6, 18.1, 20.2, 20.5)
      }
      const dq = seg(t, 22.7, 23.3) * (1 - seg(t, 25.5, 26.1))
      N.dq = 'δ−'; N.dqA = dq; H.forEach((h) => { h.dq = 'δ+'; h.dqA = dq })

      // --- модель: пирамида с неподелённой парой над азотом
      nh.forEach((s) => { s.a = seg(t, 26.4, 27.2) })
      const lp = seg(t, 26.8, 27.5) * (1 - kG)
      eN.slice(3).forEach((e, i) => { if (kM > 0) { e.x = lerp(e.x, N.x + (i ? 0.17 : -0.17), kM); e.y = lerp(e.y, N.y + 0.92, kM) }; e.a = seg(t, 9.7, 10.5) * (1 - kG) })
      lone.x = N.x; lone.y = N.y + 0.92; lone.rot = Math.PI / 2; lone.w = 0.44; lone.h = 0.9; lone.a = lp
      ang.x = 0; ang.y = -1.25; ang.a = win(t, 28.6, 29.2, 32.2, 32.6)
      g.frame(t, 32.5, kG)
    },
  }
}
