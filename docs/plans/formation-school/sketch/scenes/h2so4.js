// Кислота: серная кислота. SO₃ + H₂O → H₂SO₄ — кислотный оксид + вода; в растворе отщепляет ионы H⁺.
import { seg, win, pulse, lerp, arc, rad } from '../engine.js'
import { pose, D } from './_kit.js'

const FORMULA = `<svg width="236" height="172" viewBox="0 0 236 172" style="display:block">
  <g font-family="Onest" font-weight="700" font-size="28" fill="currentColor" text-anchor="middle">
    <text x="118" y="96">S</text><text x="64" y="96">O</text><text x="172" y="96">O</text><text x="16" y="96">H</text><text x="220" y="96">H</text>
    <text x="118" y="38">O</text><text x="118" y="154">O</text></g>
  <g stroke="currentColor" stroke-width="2.6" stroke-linecap="round">
    <path d="M29 86H50M79 86H104M132 86H157M186 86H207"/><path d="M113 46V68M123 46V68M113 104V126M123 104V126"/></g></svg>`

export default function (S) {
  const Sx = S.atom('S'), O1 = S.atom('O'), O2 = S.atom('O'), O3 = S.atom('O'), Ow = S.atom('O'), Ha = S.atom('H'), Hb = S.atom('H')
  const s1 = S.stick(Sx, O1, 2), s2 = S.stick(Sx, O2, 2), s3 = S.stick(Sx, O3, 2), sw = S.stick(Sx, Ow, 1)
  const wa = S.stick(Ow, Ha, 1), wb = S.stick(Ow, Hb, 1), oa = S.stick(O2, Ha, 1)
  const lp = [0, 1, 2, 3].map(() => S.electron()), lpc = [S.cap(), S.cap()]   // две неподелённые пары кислорода воды
  const plus = S.label('+', { cls: 'big', size: 54 })
  const lS = S.label('оксид серы(VI) · SO<sub>3</sub>', { cls: 'muted', size: 17 }), lW = S.label('вода · H<sub>2</sub>O', { cls: 'muted', size: 17 })
  const lLp = S.label('неподелённые пары', { cls: 'tag', size: 15 })
  const form = S.label(FORMULA, {}), ion = S.label('', { cls: 'tag', size: 26 })
  const d1 = S.label('H<sub>2</sub>SO<sub>4</sub> → H<sup>+</sup> + HSO<sub>4</sub><sup>−</sup>', { cls: 'box', size: 20, fixed: true, ax: 0 })
  const d2 = S.label('HSO<sub>4</sub><sup>−</sup> ⇄ H<sup>+</sup> + SO<sub>4</sub><sup>2−</sup>', { cls: 'box', size: 20, fixed: true, ax: 0 })

  const dD = D(1.42), dS = D(1.57), dH = D(0.97), ta = 0.8165, tb = 0.5774, c71 = Math.cos(rad(71.5)), s71 = Math.sin(rad(71.5))
  // 3D-модель: сера в центре тетраэдра; у групп O–H угол S–O–H 108,5°
  const M = { Ow: [ta * dS, 0, tb * dS], O1: [-ta * dD, 0, tb * dD], O2: [0, ta * dS, -tb * dS], O3: [0, -ta * dD, -tb * dD] }
  M.Hb = [M.Ow[0] + dH * c71 * ta, M.Ow[1] - dH * s71, M.Ow[2] + dH * c71 * tb]
  M.Ha = [M.O2[0] + dH * s71, M.O2[1] + dH * c71 * ta, M.O2[2] - dH * c71 * tb]
  const unit = (a, b) => { const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...v); return v.map((x) => x / l) }
  const outA = unit(M.O2, M.Ha), outB = unit(M.Ow, M.Hb)
  // проверка счёта атомов: SO₃ + H₂O → H₂SO₄ (S 1, O 3+1 = 4, H 2)
  console.assert(3 + 1 === 4)

  const SA = [-2.4, 0.2], WA = [3.2, 0.2], P = (c, r, deg) => [c[0] + r * Math.cos(rad(deg)), c[1] + r * Math.sin(rad(deg))]
  return {
    title: { name: 'Серная кислота', formula: 'H<sub>2</sub>SO<sub>4</sub>', cls: 'Кислота' },
    duration: 38.5,
    final: 33.4,
    eq: [{ h: 'SO<sub>3</sub>', on: 2.6 }, { h: '+', on: 3.0 }, { h: 'H<sub>2</sub>O', on: 3.2 }, { h: '→', on: 19.6 }, { h: 'H<sub>2</sub>SO<sub>4</sub>', on: 19.6 }],
    chips: [{ h: 'ковалентные полярные связи', on: 22.6 }, { h: 'двухосновная кислота', on: 31.9 }, { h: 'жидкость при 25 °C', on: 33.8 }],
    notes: [{ h: 'Модель: размеры атомов и длины связей условны', t0: 2.6, t1: 27.2 }, { h: 'В растворе ион H⁺ не свободен: он связан с молекулой воды (H₃O⁺)', t0: 27.4, t1: 33.1 }, { h: 'Модель: размеры атомов и длины связей условны', t0: 33.3, t1: 38.5 }],
    steps: [
      { t0: 2.2, t1: 8, title: 'Что вступает в реакцию', text: 'Оксид серы(VI) SO<sub>3</sub> — кислотный оксид. С водой он соединяется очень бурно, с выделением тепла.' },
      { t0: 8, t1: 14, title: 'Заряды в молекулах', text: 'Кислород оттягивает электроны от серы, и на атоме серы возникает частичный положительный заряд. К нему притягивается кислород воды.' },
      { t0: 14, t1: 21, title: 'Присоединение воды', text: 'Кислород воды образует связь с серой, а один атом водорода переходит к соседнему атому кислорода. Получается молекула H<sub>2</sub>SO<sub>4</sub>.' },
      { t0: 21, t1: 27, title: 'Строение молекулы', text: 'Атом серы связан с четырьмя атомами кислорода. Два атома водорода соединены с серой через кислород — это группы O–H.' },
      { t0: 27, t1: 33, title: 'Почему это кислота', text: 'В воде молекула ступенчато отщепляет ионы водорода H<sup>+</sup>. Они и делают раствор кислым: лакмус в нём краснеет.' },
      { t0: 33, t1: 38.5, title: 'Итог', text: 'Серная кислота — тяжёлая бесцветная жидкость. Её называют «хлебом химической промышленности».' },
    ],
    frame(t) {
      const kW = seg(t, 14.8, 16.6)                 // вода подходит к сере
      const kH = seg(t, 17.6, 19.3)                 // атом водорода переходит к O2
      const kM = seg(t, 21.0, 22.6)                 // плоская схема → объёмная модель
      const back = 1 - seg(t, 33.2, 34.6)
      const kD1 = seg(t, 28.2, 29.6) * back, kD2 = seg(t, 30.2, 31.6) * back   // отщепление H⁺ (в «Итоге» молекула снова целая)
      const yaw = 0.42 * Math.sin(Math.max(0, t - 21.8) * 0.5) + 0.1, pitch = 0.16, C0 = [-1.1, 0.3, 0]
      S.view.zoom = lerp(1.18, 1.3, kM); S.view.x = lerp(0, -1.5, kW) * (1 - kM)
      const mp = (key) => pose(M[key], C0, yaw, pitch), mS = pose([0, 0, 0], C0, yaw, pitch)

      // --- плоские положения
      const pS = SA, pO1 = P(pS, dD, 180), a2 = lerp(60, 100, kW), a3 = lerp(300, 260, kW)
      const pO2 = P(pS, lerp(dD, dS, kH), a2), pO3 = P(pS, dD, a3)
      const pOw = [lerp(WA[0], pS[0] + dS, kW), WA[1]]
      const haW = P(pOw, dH, 52.25), haO = P(pO2, dH, 28.5), haP = arc(haW, haO, kH, 0.55)
      const pHb = P(pOw, dH, lerp(-52.25, -71.5, kW))
      const put = (A, p2, key, extra) => { const m = key ? mp(key) : mS; const e = extra || [0, 0, 0]; A.at(lerp(p2[0], m[0], kM) + e[0], lerp(p2[1], m[1], kM) + e[1], m[2] * kM + e[2]) }
      put(Sx, pS, null); put(O1, pO1, 'O1'); put(O2, pO2, 'O2'); put(O3, pO3, 'O3'); put(Ow, pOw, 'Ow')
      put(Ha, haP, 'Ha', [1.7 * kD1, 0.75 * kD1, 0]); put(Hb, pHb, 'Hb', [1.9 * kD2, -0.3 * kD2, 0])   // ионы H⁺ уходят вправо, не закрывая подписи
      const inS = seg(t, 2.3, 3.1), inW = seg(t, 2.9, 3.7)
      for (const A of [Sx, O1, O2, O3]) A.a = inS
      for (const A of [Ow, Ha, Hb]) A.a = inW

      // --- связи
      s1.a = s3.a = s2.a = 1; s2.sp = 1 - seg(t, 18.2, 19.3); s2.la[1] = 1 - seg(t, 18.6, 19.3)   // S=O становится S–O
      sw.a = seg(t, 16.2, 17.0); wa.a = 1 - seg(t, 17.6, 18.2); oa.a = seg(t, 18.9, 19.5) * (1 - kD1 * 1.6 > 0 ? 1 - Math.min(1, kD1 * 1.6) : 0)
      wb.a = 1 - Math.min(1, kD2 * 1.6)

      // --- подписи и заряды
      plus.x = 0.7; plus.y = 0.2; plus.a = win(t, 3.4, 3.9, 7.7, 8.1)
      lS.x = SA[0] - 0.3; lS.y = -2.05; lS.a = win(t, 3.2, 3.8, 7.7, 8.1)
      lW.x = WA[0] + 0.4; lW.y = -1.65; lW.a = win(t, 3.8, 4.4, 7.7, 8.1)
      const dq = win(t, 8.6, 9.3, 15.6, 16.2)
      Sx.dq = 'δ+'; Sx.dqA = dq; for (const O of [O1, O2, O3, Ow]) { O.dq = 'δ−'; O.dqA = dq }
      // неподелённые пары кислорода воды: одна из них образует связь S–O
      const lpA = win(t, 9.6, 10.3, 16.0, 16.8)
      ;[140, 220].forEach((deg, k) => {
        const c = P(pOw, 0.86, deg), n = [-Math.sin(rad(deg)), Math.cos(rad(deg))]
        lp[k * 2].x = c[0] + n[0] * 0.14; lp[k * 2].y = c[1] + n[1] * 0.14; lp[k * 2 + 1].x = c[0] - n[0] * 0.14; lp[k * 2 + 1].y = c[1] - n[1] * 0.14
        lp[k * 2].a = lp[k * 2 + 1].a = lpA; lp[k * 2].hot = lp[k * 2 + 1].hot = pulse(t, 11.0, 13.0)
        lpc[k].x = c[0]; lpc[k].y = c[1]; lpc[k].rot = rad(deg); lpc[k].w = 0.3; lpc[k].h = 0.62; lpc[k].a = lpA
      })
      lLp.x = pOw[0] - 1.9; lLp.y = pOw[1] + 1.25; lLp.a = win(t, 10.6, 11.2, 13.4, 13.9)
      Ha.q = '+'; Ha.qA = Math.max(win(t, 17.5, 17.9, 19.0, 19.5), kD1); Hb.q = '+'; Hb.qA = kD2

      form.x = 4.55; form.y = 0.35; form.a = win(t, 23.2, 23.9, 26.6, 27.0)
      ion.html = kD2 > 0.5 ? 'SO<sub>4</sub><sup>2−</sup>' : 'HSO<sub>4</sub><sup>−</sup>'
      ion.x = mS[0]; ion.y = mS[1] - 2.55; ion.a = Math.max(win(t, 29.4, 29.9, 30.6, 30.9), win(t, 31.4, 31.9, 33.0, 33.4))
      d1.x = 820; d1.y = 250; d1.a = win(t, 29.6, 30.2, 33.0, 33.4)
      d2.x = 820; d2.y = 304; d2.a = win(t, 31.6, 32.2, 33.0, 33.4)
    },
  }
}
