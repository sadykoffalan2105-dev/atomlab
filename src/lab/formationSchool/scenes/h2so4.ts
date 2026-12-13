// Кислота: серная кислота. SO₃ + H₂O → H₂SO₄ — кислотный оксид + вода; в растворе отщепляет ионы H⁺
// (эталон эскиза h2so4.js).
import { arc, D, lerp, P, pose, rad, win } from '../engine'
import type { Atom, Scenario, SceneRuntime, Stage, Timeline } from '../engine'
import { FONT_FAMILY } from '../engine/styles'
import { FIT, fromFinal } from '../structures'
import type { FinalSpec } from '../structures'

/** структурная формула H₂SO₄ (как на доске) */
const FORMULA = `<svg width="236" height="172" viewBox="0 0 236 172" style="display:block;width:calc(236px * var(--s));height:calc(172px * var(--s))">
  <g font-family="${FONT_FAMILY.replace(/"/g, "'")}" font-weight="700" font-size="28" fill="currentColor" text-anchor="middle">
    <text x="118" y="96">S</text><text x="64" y="96">O</text><text x="172" y="96">O</text><text x="16" y="96">H</text><text x="220" y="96">H</text>
    <text x="118" y="38">O</text><text x="118" y="154">O</text></g>
  <g stroke="currentColor" stroke-width="2.6" stroke-linecap="round">
    <path d="M29 86H50M79 86H104M132 86H157M186 86H207"/><path d="M113 46V68M123 46V68M113 104V126M123 104V126"/></g></svg>`

export default function h2so4(S: Stage, sc: Scenario, T: Timeline): SceneRuntime {
  const at = T.at
  const Sx = S.atom('S'), O1 = S.atom('O'), O2 = S.atom('O'), O3 = S.atom('O'), Ow = S.atom('O'), Ha = S.atom('H'), Hb = S.atom('H')
  const s1 = S.stick(Sx, O1, 2), s2 = S.stick(Sx, O2, 2), s3 = S.stick(Sx, O3, 2), sw = S.stick(Sx, Ow, 1)
  const wa = S.stick(Ow, Ha, 1), wb = S.stick(Ow, Hb, 1), oa = S.stick(O2, Ha, 1)
  const lp = [0, 1, 2, 3].map(() => S.electron()), lpc = [S.cap(), S.cap()]   // две неподелённые пары кислорода воды
  const plus = S.label('+', { cls: 'big', size: 54 })
  const lS = S.label(sc.reactants[0].label ?? 'SO₃', { cls: 'muted', size: 17 }), lW = S.label(sc.reactants[1].label ?? 'H₂O', { cls: 'muted', size: 17 })
  const lLp = S.label(P.lonePairs(), { cls: 'tag', size: 15 })
  const form = S.label(FORMULA, {}), ion = S.label('', { cls: 'tag', size: 26 })
  const d1 = S.label('H<sub>2</sub>SO<sub>4</sub> → H<sup>+</sup> + HSO<sub>4</sub><sup>−</sup>', { cls: 'box', size: 20, fixed: true, ax: 0 })
  const d2 = S.label('HSO<sub>4</sub><sup>−</sup> ⇄ H<sup>+</sup> + SO<sub>4</sub><sup>2−</sup>', { cls: 'box', size: 20, fixed: true, ax: 0 })

  const dD = D(1.42), dS = D(1.57), dH = D(0.97), ta = 0.8165, tb = 0.5774, c71 = Math.cos(rad(71.5)), s71 = Math.sin(rad(71.5))
  // 3D-модель: сера в центре тетраэдра; у групп O–H угол S–O–H 108,5°
  const M: Record<string, number[]> = { Ow: [ta * dS, 0, tb * dS], O1: [-ta * dD, 0, tb * dD], O2: [0, ta * dS, -tb * dS], O3: [0, -ta * dD, -tb * dD] }
  M.Hb = [M.Ow[0] + dH * c71 * ta, M.Ow[1] - dH * s71, M.Ow[2] + dH * c71 * tb]
  M.Ha = [M.O2[0] + dH * s71, M.O2[1] + dH * c71 * ta, M.O2[2] - dH * c71 * tb]
  // проверка счёта атомов: SO₃ + H₂O → H₂SO₄ (S 1, O 3 + 1 = 4, H 2); у серы четыре соседа-кислорода
  console.assert([O1, O2, O3, Ow].length === 4 && [s1, s2, s3, sw].length === 4 && [Ha, Hb].length === 2, 'H₂SO₄: S 1, O 4, H 2')
  // «Итог» по сценарию — жидкость: молекула уходит в каплю жидкости (final.kind = liquid)
  const liq = fromFinal(S, sc.id, sc.final as unknown as FinalSpec)

  const SA = [-2.4, 0.2], WA = [3.2, 0.2]
  const Pt = (c: number[], r: number, deg: number): number[] => [c[0] + r * Math.cos(rad(deg)), c[1] + r * Math.sin(rad(deg))]
  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const kW = T.seg(t, 'join', 0.8, 2.6)                 // вода подходит к сере
      const kH = T.seg(t, 'join', 3.6, 5.3)                 // атом водорода переходит к O2
      const kM = T.seg(t, 'structure', 0, 1.6)              // плоская схема → объёмная модель
      const back = 1 - T.seg(t, 'final', 0.2, 1.6)
      const kD1 = T.seg(t, 'acid', 1.2, 2.6) * back, kD2 = T.seg(t, 'acid', 3.2, 4.6) * back   // отщепление H⁺ (в «Итоге» молекула снова целая)
      const yaw = 0.42 * Math.sin(Math.max(0, T.local(t, 'structure') - 0.8) * 0.5) + 0.1, pitch = 0.16, C0 = [-1.1, 0.3, 0]
      const kL = T.seg(t, 'final', 1.8, 3.0)                // молекула → жидкость
      S.view.zoom = lerp(lerp(1.18, 1.3, kM), FIT.zoom, kL); S.view.x = lerp(0, -1.5, kW) * (1 - kM)
      const mp = (key: string): number[] => pose(M[key], C0, yaw, pitch), mS = pose([0, 0, 0], C0, yaw, pitch)

      // --- плоские положения
      const pS = SA, pO1 = Pt(pS, dD, 180), a2 = lerp(60, 100, kW), a3 = lerp(300, 260, kW)
      const pO2 = Pt(pS, lerp(dD, dS, kH), a2), pO3 = Pt(pS, dD, a3)
      const pOw = [lerp(WA[0], pS[0] + dS, kW), WA[1]]
      const haW = Pt(pOw, dH, 52.25), haO = Pt(pO2, dH, 28.5), haP = arc(haW, haO, kH, 0.55)
      const pHb = Pt(pOw, dH, lerp(-52.25, -71.5, kW))
      const put = (A: Atom, p2: readonly number[], key: string | null, extra?: number[]): void => {
        const m = key ? mp(key) : mS, e = extra || [0, 0, 0]
        A.at(lerp(p2[0], m[0], kM) + e[0], lerp(p2[1], m[1], kM) + e[1], m[2] * kM + e[2])
      }
      put(Sx, pS, null); put(O1, pO1, 'O1'); put(O2, pO2, 'O2'); put(O3, pO3, 'O3'); put(Ow, pOw, 'Ow')
      put(Ha, haP, 'Ha', [1.8 * kD1, 0.15 * kD1, 0]); put(Hb, pHb, 'Hb', [1.9 * kD2, -0.3 * kD2, 0])   // ионы H⁺ уходят вправо, не закрывая подписи
      const inS = T.seg(t, 'reactants', 0.1, 0.9), inW = T.seg(t, 'reactants', 0.7, 1.5)
      for (const A of [Sx, O1, O2, O3]) A.a = inS
      for (const A of [Ow, Ha, Hb]) A.a = inW
      if (kL > 0) {
        for (const A of [Sx, O1, O2, O3, Ow, Ha, Hb]) A.a *= 1 - kL
        liq.pose({ tl: T.local(t, 'final'), a: kL })
      }

      // --- связи
      s1.a = s3.a = s2.a = 1; s2.sp = 1 - T.seg(t, 'join', 4.2, 5.3); s2.la[1] = 1 - T.seg(t, 'join', 4.6, 5.3)   // S=O становится S–O
      sw.a = T.seg(t, 'join', 2.2, 3.0); wa.a = 1 - T.seg(t, 'join', 3.6, 4.2)
      oa.a = T.seg(t, 'join', 4.9, 5.5) * (1 - Math.min(1, kD1 * 1.6))
      wb.a = 1 - Math.min(1, kD2 * 1.6)

      // --- подписи и заряды
      plus.x = 0.7; plus.y = 0.2; plus.a = T.win(t, 'reactants', 1.2, 1.7, 5.5, 5.9)
      lS.x = SA[0] - 0.3; lS.y = -2.05; lS.a = T.win(t, 'reactants', 1.0, 1.6, 5.5, 5.9)
      lW.x = WA[0] + 0.4; lW.y = -1.65; lW.a = T.win(t, 'reactants', 1.6, 2.2, 5.5, 5.9)
      const dq = win(t, at('charges', 0.6), at('charges', 1.3), at('join', 1.6), at('join', 2.2))
      Sx.dq = 'δ+'; Sx.dqA = dq
      for (const O of [O1, O2, O3, Ow]) { O.dq = 'δ−'; O.dqA = dq }
      Ow.dqDir = 90   // над кислородом воды: справа вверху стоит её атом H
      // неподелённые пары кислорода воды: одна из них образует связь S–O
      const lpA = win(t, at('charges', 1.6), at('charges', 2.3), at('join', 2.0), at('join', 2.8)), lpHot = T.pulse(t, 'charges', 3.0, 5.0)
      ;[140, 220].forEach((deg, k) => {
        const c = Pt(pOw, 0.86, deg), n = [-Math.sin(rad(deg)), Math.cos(rad(deg))]
        lp[k * 2].x = c[0] + n[0] * 0.14; lp[k * 2].y = c[1] + n[1] * 0.14; lp[k * 2 + 1].x = c[0] - n[0] * 0.14; lp[k * 2 + 1].y = c[1] - n[1] * 0.14
        lp[k * 2].a = lp[k * 2 + 1].a = lpA; lp[k * 2].hot = lp[k * 2 + 1].hot = lpHot
        lpc[k].x = c[0]; lpc[k].y = c[1]; lpc[k].rot = rad(deg); lpc[k].w = 0.3; lpc[k].h = 0.62; lpc[k].a = lpA
      })
      lLp.x = pOw[0] - 1.9; lLp.y = pOw[1] + 1.25; lLp.a = T.win(t, 'charges', 2.6, 3.2, 5.4, 5.9)
      Ha.q = '+'; Ha.qA = Math.max(T.win(t, 'join', 3.5, 3.9, 5.0, 5.5), kD1); Hb.q = '+'; Hb.qA = kD2

      form.x = 4.55; form.y = 0.35; form.a = win(t, at('structure', 2.2), at('structure', 2.9), at('acid', -0.4), at('acid', 0))
      ion.html = kD2 > 0.5 ? 'SO<sub>4</sub><sup>2−</sup>' : 'HSO<sub>4</sub><sup>−</sup>'
      ion.x = mS[0]; ion.y = mS[1] - 2.55
      ion.a = Math.max(T.win(t, 'acid', 2.4, 2.9, 3.6, 3.9), win(t, at('acid', 4.4), at('acid', 4.9), at('final', 0), at('final', 0.4)))
      d1.x = 820; d1.y = 250; d1.a = win(t, at('acid', 2.6), at('acid', 3.2), at('final', 0), at('final', 0.4))
      d2.x = 820; d2.y = 304; d2.a = win(t, at('acid', 4.6), at('acid', 5.2), at('final', 0), at('final', 0.4))
    },
  }
}
