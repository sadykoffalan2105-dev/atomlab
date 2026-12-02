// Простое вещество: хлор. Cl + Cl → Cl₂ — ковалентная неполярная связь (эталон эскиза cl2.js).
import { D, electronsOK, gas, lens, lerp, P, pose, win } from '../engine'
import type { Scenario, SceneRuntime, Stage, Timeline } from '../engine'

/** число с десятичной запятой (ru, uz) или точкой (en) */
const num = (S: Stage, x: string): string => (S.locale === 'en' ? x.replace(',', '.') : x)

export default function cl2(S: Stage, _sc: Scenario, T: Timeline): SceneRuntime {
  const at = T.at
  const L = S.atom('Cl', { inner: [2, 8], rings: 3 }), R = S.atom('Cl', { inner: [2, 8], rings: 3 })
  // 7 внешних электронов: три пары и один неспаренный (он смотрит на соседа)
  const eL = S.valence(L, 3, [{ a: 0 }, { a: 90, n: 2 }, { a: 180, n: 2 }, { a: 270, n: 2 }])
  const eR = S.valence(R, 3, [{ a: 180 }, { a: 90, n: 2 }, { a: 0, n: 2 }, { a: 270, n: 2 }])
  const cap = S.cap(), bond = S.stick(L, R, 1)
  const eqEN = S.label('=', { cls: 'muted', size: 30 }), form = S.label('Cl–Cl', { size: 34 })
  const dCl = D(1.99)
  const g = gas(S, 8, { atoms: [{ el: 'Cl', p: [-dCl / 2, 0, 0] }, { el: 'Cl', p: [dCl / 2, 0, 0] }], bonds: [[0, 1, 1]] }, 11)
  console.assert(electronsOK('Cl', eL.length) && eR.length === eL.length, 'Cl₂: у атома хлора 17 электронов, внешних 7')

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const kS = T.seg(t, 'atom', 1.0, 2.2), kTwo = T.seg(t, 'two', 0, 1.4), kA = T.seg(t, 'pair', 0.6, 2.4), kP = T.seg(t, 'pair', 1.8, 3.2)
      const kM = T.seg(t, 'molecule', 0, 1.4), kG = T.seg(t, 'final', 0, 1.4)
      const yaw = 0.8 * Math.sin(Math.max(0, T.local(t, 'molecule') - 1.1) * 0.62)
      S.view.zoom = lerp(lerp(lerp(1.5, 1.16, kS), 1.9, kM), 0.72, kG)
      const xs = lerp(lerp(0, -3.3, kTwo), -1.65, kA)
      const mL = pose([-dCl / 2, 0, 0], [0, 0.25, 0], yaw, 0.2), mR = pose([dCl / 2, 0, 0], [0, 0.25, 0], yaw, 0.2)
      L.at(lerp(xs, mL[0], kM), lerp(0.3, mL[1], kM), mL[2] * kM).set({ a: T.seg(t, 'atom', 0.1, 0.9), r: lerp(lerp(0.64, 0.5, kS), 0.64, kM) })
      R.at(lerp(-xs, mR[0], kM), lerp(0.3, mR[1], kM), mR[2] * kM).set({ a: T.seg(t, 'two', 0.3, 1.3), r: lerp(0.5, 0.64, kM) })
      const off = 1 - T.seg(t, 'molecule', 0, 0.8)
      L.ringsA(T.seg(t, 'atom', 1.4, 2.4) * off); R.ringsA(T.seg(t, 'two', 0.6, 1.5) * off)
      L.zA = T.seg(t, 'atom', 1.6, 2.4) * off; R.zA = T.seg(t, 'two', 0.8, 1.5) * off
      const aL = T.seg(t, 'atom', 1.8, 2.6) * off, aR = T.seg(t, 'two', 0.9, 1.6) * off
      eL.forEach((e) => e.go(aL)); eR.forEach((e) => e.go(aR))

      // общая пара — посередине между одинаковыми атомами
      const c = lens(L, 2.1, R, 2.1)
      eL[0].to(c.x, c.y + 0.16, kP); eR[0].to(c.x, c.y - 0.16, kP)
      cap.x = c.x; cap.y = c.y; cap.a = T.seg(t, 'pair', 3.0, 3.6) * off
      const meet = T.win(t, 'pair', 1.1, 1.6, 3.3, 3.8), seen = T.pulse(t, 'two', 2.2, 4.2)
      eL[0].hot = Math.max(T.pulse(t, 'atom', 3.2, 5.0), seen, meet); eR[0].hot = Math.max(seen, meet)
      const cntL = T.pulse(t, 'pair', 3.8, 4.8) * 0.85, cntR = T.pulse(t, 'pair', 4.7, 5.7) * 0.85   // «считаем до восьми» у левого и у правого
      eL.forEach((e) => { e.hot = Math.max(e.hot, cntL) }); eR[0].hot = Math.max(eR[0].hot, cntL, cntR); eL[0].hot = Math.max(eL[0].hot, cntR)
      eR.forEach((e) => { e.hot = Math.max(e.hot, cntR) })

      const early = t < at('nonpolar', 0.1)
      for (const [A, id, t1] of [[L, 'atom', 2.4], [R, 'two', 1.4]] as const) {
        A.sub[0] = early ? `2, 8, <b>7</b><span class="s">${S.tr(P.outer(7))}</span>` : `<b>${num(S, '3,16')}</b><span class="s">${S.tr(P.en())}</span>`
        A.subA[0] = early ? win(t, at(id, t1), at(id, t1 + 0.6), at('pair', 3.1), at('pair', 3.5)) : T.win(t, 'nonpolar', 0.8, 1.4, 4.7, 5.0)
        A.sub[1] = `2, 8, <b>8</b><span class="s">${S.tr(P.complete())}</span>`
        A.subA[1] = win(t, at('pair', 3.6), at('pair', 4.1), at('pair', 5.8), at('nonpolar', 0.1))
      }
      eqEN.x = 0; eqEN.y = 0.3 - 2.1 - 0.62; eqEN.a = T.win(t, 'nonpolar', 1.1, 1.7, 4.7, 5.0)

      bond.a = T.seg(t, 'molecule', 0.8, 1.6)
      form.x = 0; form.y = -1.15; form.a = win(t, at('molecule', 2.0), at('molecule', 2.6), at('final', -0.2), at('final', 0.2))
      g.frame(t, at('final'), kG)
    },
  }
}
