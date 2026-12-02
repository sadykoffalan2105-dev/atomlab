// Бинарное соединение: аммиак. N₂ + 3H₂ ⇄ 2NH₃ — три ковалентные полярные связи, неподелённая пара, пирамида 107°
// (эталон эскиза nh3.js).
import { D, electronsOK, gas, lens, lerp, P, pose, rad, win } from '../engine'
import type { Scenario, SceneRuntime, Stage, Timeline } from '../engine'

const num = (S: Stage, x: string): string => (S.locale === 'en' ? x.replace(',', '.') : x)

export default function nh3(S: Stage, sc: Scenario, T: Timeline): SceneRuntime {
  const at = T.at
  const N = S.atom('N', { inner: [2], rings: 2 }), NB = S.atom('N')
  const H = [0, 1, 2].map(() => S.atom('H', { rings: 1 })), HB = [0, 1, 2].map(() => S.atom('H'))
  const nn = S.stick(N, NB, 3), hh = H.map((h, i) => S.stick(h, HB[i], 1)), nh = H.map((h) => S.stick(N, h, 1))
  // у азота 5 внешних электронов: одна пара (сверху) и три неспаренных — к каждому из трёх атомов водорода
  const eN = S.valence(N, 2, [{ a: 180 }, { a: 0 }, { a: 270 }, { a: 90, n: 2 }])
  const eH = [S.valence(H[0], 1, [{ a: 0 }])[0], S.valence(H[1], 1, [{ a: 180 }])[0], S.valence(H[2], 1, [{ a: 90 }])[0]]
  const caps = [0, 1, 2].map(() => S.cap()), lone = S.cap()
  const plus = S.label('+', { cls: 'big', size: 54 })
  const lN = S.label(sc.reactants[0].label ?? 'N₂', { cls: 'muted', size: 17 }), lH = S.label(sc.reactants[1].label ?? 'H₂', { cls: 'muted', size: 17 })
  const lLone = S.label(P.lonePair(), { cls: 'tag', size: 16 }), ang = S.label(P.angle('H–N–H', '107'), { cls: 'tag', size: 20 })
  // модель: N над плоскостью трёх H; угол между связями 107°
  const dNH = D(1.017), th = rad(107), rho = dNH * Math.sqrt((2 * (1 - Math.cos(th))) / 3), hN = Math.sqrt(dNH * dNH - rho * rho)
  const mN = [0, hN * 0.75, 0], mH = [0, 1, 2].map((i) => [rho * Math.cos(rad(210 - 120 * i)), -hN * 0.25, rho * Math.sin(rad(210 - 120 * i))])
  const g = gas(S, 8, { atoms: [{ el: 'N', p: mN }, ...mH.map((p) => ({ el: 'H', p }))], bonds: [[0, 1], [0, 2], [0, 3]] }, 23)
  // проверка геометрии: угол H–N–H в модели действительно 107°; электроны N 2 + 5 = 7
  {
    const v = (p: number[]): number[] => [p[0] - mN[0], p[1] - mN[1], p[2] - mN[2]], a = v(mH[0]), b = v(mH[1])
    const c = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (dNH * dNH)
    console.assert(Math.abs(Math.acos(c) - th) < 1e-6 && electronsOK('N', eN.length), 'NH₃: угол 107° и 5 внешних электронов азота')
  }

  const dNN = D(1.10), dHH = D(0.74), NY = 0.75
  const startH = [[2.5, 1.55], [3.9, 0.15], [2.5, -1.25]]          // три молекулы H₂ справа
  const farH = [[-3.9, NY], [3.9, NY], [0, NY - 3.3]], dS = 2.05   // схема: слева, справа, снизу; dS — расстояние при перекрывании слоёв

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const kS = T.seg(t, 'shells', 0, 1.4), kA = T.seg(t, 'pairs', 0.6, 2.4), kP = T.seg(t, 'pairs', 1.7, 3.1), kPol = T.seg(t, 'polar', 1.1, 2.4)
      const kM = T.seg(t, 'shape', 0, 1.5), kG = T.seg(t, 'final', 0, 1.4)
      const yaw = 0.5 + 0.42 * Math.max(0, T.local(t, 'shape') - 1.1), pitch = 0.32, C0 = [0, 0.2, 0]
      S.view.zoom = lerp(lerp(lerp(1.25, 1.08, kS), 2.0, kM), 0.72, kG)
      const off = 1 - T.seg(t, 'shape', 0, 0.8), fade = 1 - T.seg(t, 'shells', 0, 0.7)
      const inN = T.seg(t, 'reactants', 0.1, 0.9), inH = T.seg(t, 'reactants', 0.7, 1.5)
      const rings = T.seg(t, 'shells', 1.3, 2.2) * off, zA = T.seg(t, 'shells', 1.5, 2.2) * off

      // --- положения
      const pN = pose(mN, C0, yaw, pitch)
      N.at(lerp(lerp(-3.4, 0, kS), pN[0], kM), lerp(lerp(0.15, NY, kS), pN[1], kM), pN[2] * kM).set({ a: inN, r: lerp(lerp(0.54, 0.5, kS), 0.54, kM) })
      NB.at(-3.4 - dNN - 1.0 * (1 - fade), 0.15).set({ a: inN * fade }); nn.a = 1 - T.seg(t, 'shells', 0, 0.5)
      H.forEach((h, i) => {
        const near = i === 0 ? [-dS, NY] : i === 1 ? [dS, NY] : [0, NY - dS], p = pose(mH[i], C0, yaw, pitch)
        const sx = lerp(lerp(startH[i][0], farH[i][0], kS), near[0], kA), sy = lerp(lerp(startH[i][1], farH[i][1], kS), near[1], kA)
        h.at(lerp(sx, p[0], kM), lerp(sy, p[1], kM), p[2] * kM).set({ a: inH, r: lerp(lerp(0.39, 0.36, kS), 0.39, kM) })
        HB[i].at(startH[i][0] + dHH + 1.0 * (1 - fade), startH[i][1]).set({ a: inH * fade }); hh[i].a = 1 - T.seg(t, 'shells', 0, 0.5)
        h.ringsA(rings); h.zA = zA
      })
      plus.x = 0; plus.y = 0.15; plus.a = T.win(t, 'reactants', 1.2, 1.7, 5.5, 5.9)
      lN.x = -3.4 - dNN / 2; lN.y = -1.0; lN.a = T.win(t, 'reactants', 1.0, 1.6, 5.5, 5.9)
      lH.x = 3.6; lH.y = -2.25; lH.a = T.win(t, 'reactants', 1.6, 2.2, 5.5, 5.9)
      N.ringsA(rings); N.zA = zA

      // --- электроны: три общие пары (со сдвигом к азоту) и неподелённая пара
      const eA = T.seg(t, 'shells', 1.7, 2.5) * off, sh = 0.16 * kPol
      eN.forEach((e) => e.go(eA)); eH.forEach((e) => e.go(eA))
      H.forEach((h, i) => {
        const c = lens(N, 1.55, h, 1.0), px = c.x - c.ux * sh, py = c.y - c.uy * sh
        eN[i].to(px + c.nx * 0.16, py + c.ny * 0.16, kP); eH[i].to(px - c.nx * 0.16, py - c.ny * 0.16, kP)
        caps[i].x = px; caps[i].y = py; caps[i].rot = i === 2 ? Math.PI / 2 : 0; caps[i].a = T.seg(t, 'pairs', 2.9, 3.5) * off
      })
      const hN5 = T.pulse(t, 'shells', 2.8, 4.4), hH1 = T.pulse(t, 'shells', 4.0, 5.6), cnt = T.pulse(t, 'pairs', 3.6, 5.0) * 0.8, hLone = T.pulse(t, 'pairs', 4.8, 6.3)
      eN.slice(0, 3).forEach((e) => { e.hot = Math.max(hN5, cnt) }); eH.forEach((e) => { e.hot = Math.max(hH1, cnt) })
      eN.slice(3).forEach((e) => { e.hot = Math.max(hN5, cnt, hLone) })
      lLone.x = 2.7; lLone.y = NY + 2.0; lLone.a = win(t, at('pairs', 4.8), at('pairs', 5.3), at('polar', -0.3), at('polar', 0))

      // --- подписи
      const early = t < at('polar', 0.1)
      N.subUp = true
      N.sub[0] = early ? `2, <b>5</b><span class="s">${S.tr(P.outer(5))}</span>` : `<b>${num(S, '3,04')}</b><span class="s">${S.tr(P.en())}</span>`
      N.subA[0] = early ? win(t, at('shells', 2.2), at('shells', 2.8), at('pairs', 3.0), at('pairs', 3.4)) : T.win(t, 'polar', 0.5, 1.1, 4.7, 5.0)
      N.sub[1] = `<b>8</b><span class="s">${S.tr(P.electronsWord(8))}</span>`
      const both = win(t, at('pairs', 3.6), at('pairs', 4.1), at('polar', -0.3), at('polar', 0))
      N.subA[1] = both
      for (const h of [H[0], H[1]]) {
        h.sub[0] = early ? `<b>1</b><span class="s">${S.tr(P.electronsWord(1))}</span>` : `<b>${num(S, '2,20')}</b>`
        h.subA[0] = early ? win(t, at('shells', 2.6), at('shells', 3.2), at('pairs', 3.0), at('pairs', 3.4)) : T.win(t, 'polar', 0.5, 1.1, 4.7, 5.0)
        h.sub[1] = `<b>2</b><span class="s">${S.tr(P.electronsWord(2))}</span>`; h.subA[1] = both
      }
      const dq = T.seg(t, 'polar', 2.2, 2.8) * (1 - T.seg(t, 'shape', 0, 0.6))
      N.dq = 'δ−'; N.dqA = dq; H.forEach((h) => { h.dq = 'δ+'; h.dqA = dq })

      // --- модель: пирамида с неподелённой парой над азотом
      nh.forEach((s) => { s.a = T.seg(t, 'shape', 0.9, 1.7) })
      const lp = T.seg(t, 'shape', 1.3, 2.0) * (1 - kG)
      eN.slice(3).forEach((e, i) => {
        if (kM > 0) { e.x = lerp(e.x, N.x + (i ? 0.17 : -0.17), kM); e.y = lerp(e.y, N.y + 0.92, kM) }
        e.a = T.seg(t, 'shells', 1.7, 2.5) * (1 - kG)
      })
      lone.x = N.x; lone.y = N.y + 0.92; lone.rot = Math.PI / 2; lone.w = 0.44; lone.h = 0.9; lone.a = lp
      ang.x = 0; ang.y = -1.25; ang.a = win(t, at('shape', 3.1), at('shape', 3.7), at('final', -0.3), at('final', 0.1))
      g.frame(t, at('final'), kG)
    },
  }
}
