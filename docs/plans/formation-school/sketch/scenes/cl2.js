// Простое вещество: хлор. Cl + Cl → Cl₂ — ковалентная неполярная связь.
import { seg, win, pulse, lerp } from '../engine.js'
import { lens, pose, gas, D } from './_kit.js'

export default function (S) {
  const L = S.atom('Cl', { inner: [2, 8], rings: 3 }), R = S.atom('Cl', { inner: [2, 8], rings: 3 })
  // 7 внешних электронов: три пары и один неспаренный (он смотрит на соседа)
  const eL = S.valence(L, 3, [{ a: 0 }, { a: 90, n: 2 }, { a: 180, n: 2 }, { a: 270, n: 2 }])
  const eR = S.valence(R, 3, [{ a: 180 }, { a: 90, n: 2 }, { a: 0, n: 2 }, { a: 270, n: 2 }])
  const cap = S.cap(), bond = S.stick(L, R, 1)
  const eqEN = S.label('=', { cls: 'muted', size: 30 }), form = S.label('Cl–Cl', { size: 34 })
  const dCl = D(1.99)
  const g = gas(S, 8, { atoms: [{ el: 'Cl', p: [-dCl / 2, 0, 0] }, { el: 'Cl', p: [dCl / 2, 0, 0] }], bonds: [[0, 1, 1]] }, 11)
  console.assert(2 + 8 + 7 === 17)

  return {
    title: { name: 'Хлор', formula: 'Cl<sub>2</sub>', cls: 'Простое вещество' },
    duration: 36,
    final: 30.6,
    eq: [{ h: 'Cl', on: 2.6 }, { h: '+', on: 8.4 }, { h: 'Cl', on: 8.6 }, { h: '→', on: 17.0 }, { h: 'Cl<sub>2</sub>', on: 17.0 }],
    chips: [{ h: 'ковалентная неполярная связь', on: 22.2 }, { h: 'молекулярное строение', on: 26.4 }, { h: 'газ при 25 °C', on: 31.0 }],
    notes: [{ h: 'Схема: размеры атома и слоёв условны', t0: 4.6, t1: 24.4 }, { h: 'Модель: молекулы увеличены в миллионы раз', t0: 25, t1: 36 }],
    steps: [
      { t0: 2.2, t1: 8, title: 'Атом хлора', text: 'В атоме хлора 17 электронов. На внешнем слое их семь — до завершённого слоя из восьми не хватает одного.' },
      { t0: 8, t1: 13.5, title: 'Встречаются два атома', text: 'У каждого атома хлора шесть внешних электронов образуют три пары, а седьмой — неспаренный.' },
      { t0: 13.5, t1: 19.5, title: 'Общая электронная пара', text: 'Атомы объединяют неспаренные электроны в общую пару. Она принадлежит обоим — у каждого теперь 8 внешних электронов.' },
      { t0: 19.5, t1: 24.5, title: 'Неполярная связь', text: 'Атомы одинаковые и притягивают общую пару с одинаковой силой. Такая связь — <b>ковалентная неполярная</b>.' },
      { t0: 24.5, t1: 30, title: 'Молекула', text: 'Получилась молекула Cl<sub>2</sub>: два атома хлора, соединённые одинарной связью.' },
      { t0: 30, t1: 36, title: 'Итог', text: 'Хлор — простое вещество: жёлто-зелёный газ с резким запахом. Он ядовит, но в малых дозах им обеззараживают воду.' },
    ],
    frame(t) {
      const kS = seg(t, 3.2, 4.4), kTwo = seg(t, 8.0, 9.4), kA = seg(t, 14.1, 15.9), kP = seg(t, 15.3, 16.7)
      const kM = seg(t, 24.5, 25.9), kG = seg(t, 30.0, 31.4)
      const yaw = 0.8 * Math.sin(Math.max(0, t - 25.6) * 0.62)
      S.view.zoom = lerp(lerp(lerp(1.5, 1.16, kS), 1.9, kM), 0.72, kG)
      const xs = lerp(lerp(0, -3.3, kTwo), -1.65, kA)
      const mL = pose([-dCl / 2, 0, 0], [0, 0.25, 0], yaw, 0.2), mR = pose([dCl / 2, 0, 0], [0, 0.25, 0], yaw, 0.2)
      L.at(lerp(xs, mL[0], kM), lerp(0.3, mL[1], kM), mL[2] * kM).set({ a: seg(t, 2.3, 3.1), r: lerp(lerp(0.64, 0.5, kS), 0.64, kM) })
      R.at(lerp(-xs, mR[0], kM), lerp(0.3, mR[1], kM), mR[2] * kM).set({ a: seg(t, 8.3, 9.3), r: lerp(0.5, 0.64, kM) })
      const off = 1 - seg(t, 24.5, 25.3)
      L.ringsA(seg(t, 3.6, 4.6) * off); R.ringsA(seg(t, 8.6, 9.5) * off)
      L.zA = seg(t, 3.8, 4.6) * off; R.zA = seg(t, 8.8, 9.5) * off
      const aL = seg(t, 4.0, 4.8) * off, aR = seg(t, 8.9, 9.6) * off
      eL.forEach((e) => e.go(aL)); eR.forEach((e) => e.go(aR))

      // общая пара — посередине между одинаковыми атомами
      const c = lens(L, 2.1, R, 2.1)
      eL[0].to(c.x, c.y + 0.16, kP); eR[0].to(c.x, c.y - 0.16, kP)
      cap.x = c.x; cap.y = c.y; cap.a = seg(t, 16.5, 17.1) * off
      const one = Math.max(pulse(t, 5.4, 7.2), pulse(t, 10.2, 12.2), win(t, 14.6, 15.1, 16.8, 17.3))
      eL[0].hot = one; eR[0].hot = Math.max(pulse(t, 10.2, 12.2), win(t, 14.6, 15.1, 16.8, 17.3))
      const cntL = pulse(t, 17.3, 18.3) * 0.85, cntR = pulse(t, 18.2, 19.2) * 0.85 // «считаем до восьми» у левого и у правого
      eL.forEach((e) => { e.hot = Math.max(e.hot, cntL) }); eR[0].hot = Math.max(eR[0].hot, cntL, cntR); eL[0].hot = Math.max(eL[0].hot, cntR)
      eR.forEach((e) => { e.hot = Math.max(e.hot, cntR) })

      for (const [A, t1, t2] of [[L, 4.6, 5.2], [R, 9.4, 10.0]]) {
        A.sub[0] = t < 19.6 ? '2, 8, <b>7</b><span class="s">внешний слой: 7 электронов</span>' : '<b>3,16</b><span class="s">электроотрицательность</span>'
        A.subA[0] = t < 19.6 ? win(t, t1, t2, 16.6, 17.0) : win(t, 20.3, 20.9, 24.2, 24.5)
        A.sub[1] = '2, 8, <b>8</b><span class="s">внешний слой завершён</span>'; A.subA[1] = win(t, 17.1, 17.6, 19.3, 19.6)
      }
      eqEN.x = 0; eqEN.y = 0.3 - 2.1 - 0.62; eqEN.a = win(t, 20.6, 21.2, 24.2, 24.5)

      bond.a = seg(t, 25.3, 26.1)
      form.x = 0; form.y = -1.15; form.a = win(t, 26.5, 27.1, 29.8, 30.2)
      g.frame(t, 30, kG)
    },
  }
}
