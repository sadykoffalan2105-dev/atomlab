// Оксид: углекислый газ. C + O₂ → CO₂ — две двойные ковалентные полярные связи, линейная молекула (эталон эскиза co2.js).
import { arc, D, electronsOK, gas, lens, lerp, P, pose, rad, win } from '../engine'
import type { Atom, Electron, Scenario, SceneRuntime, Stage, Timeline } from '../engine'

const num = (S: Stage, x: string): string => (S.locale === 'en' ? x.replace(',', '.') : x)

export default function co2(S: Stage, sc: Scenario, T: Timeline): SceneRuntime {
  const at = T.at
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
  const lC = S.label(sc.reactants[0].label ?? 'C', { cls: 'muted', size: 17 }), lO = S.label(sc.reactants[1].label ?? 'O₂', { cls: 'muted', size: 17 })
  // «8 … у каждого атома» — одной подписью под молекулой: под C она налезала на «8» у соседних O (polish)
  const each8 = S.label(sc.labels?.each8 ?? '', { cls: 'muted', size: 15 })
  const form = S.label('O=C=O', { size: 34 }), ang = S.label(P.angle('O–C–O', '180'), { cls: 'tag', size: 20 })
  const dCO = D(1.16), dOO = D(1.21)
  const g = gas(S, 8, { atoms: [{ el: 'O', p: [-dCO, 0, 0] }, { el: 'C', p: [0, 0, 0] }, { el: 'O', p: [dCO, 0, 0] }], bonds: [[1, 0, 2], [1, 2, 2]] }, 5)
  console.assert(electronsOK('C', eC.length) && electronsOK('O', eL.length) && eR.length === eL.length, 'CO₂: электроны C и O по слоям')
  // сохранение: C + O₂ → CO₂ — один атом углерода и два кислорода; общих пар 4 (две двойные связи)
  console.assert(caps.length === 4 && cl.order + cr.order === 4, 'CO₂: четыре общие пары')

  const FC = [-3.6, 0.15]  // центр «угля»
  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const kS = T.seg(t, 'shells', 0, 1.4), kA = T.seg(t, 'pairs', 0.6, 2.4), kP = T.seg(t, 'pairs', 1.7, 3.1), kPol = T.seg(t, 'polar', 1.1, 2.4)
      const kM = T.seg(t, 'shape', 0, 1.4), kG = T.seg(t, 'final', 0, 1.4)
      const yaw = 0.95 * Math.sin(Math.max(0, T.local(t, 'shape') - 1.2) * 0.6)
      S.view.zoom = lerp(lerp(lerp(1.3, 1.16, kS), 1.85, kM), 0.72, kG)
      const cy = 0.3

      // --- положения: уголь и O₂ → три атома в ряд → модель
      const hexC = (i: number): number[] => [FC[0] + dCC * Math.cos(rad(60 * i)), FC[1] + dCC * Math.sin(rad(60 * i))]
      const pC0 = hexC(0), mid = pose([0, 0, 0], [0, 0.25, 0]), mL = pose([-dCO, 0, 0], [0, 0.25, 0], yaw, 0.2), mR = pose([dCO, 0, 0], [0, 0.25, 0], yaw, 0.2)
      const inC = T.seg(t, 'reactants', 0.1, 0.9)
      C.at(lerp(lerp(pC0[0], 0, kS), mid[0], kM), lerp(lerp(pC0[1], cy, kS), mid[1], kM)).set({ a: inC, r: lerp(lerp(0.55, 0.5, kS), 0.55, kM) })
      const fade = 1 - T.seg(t, 'shells', 0, 0.7)
      fl.forEach((a, i) => { const p = hexC(i + 1); a.at(p[0] - 1.0 * (1 - fade), p[1]).set({ a: inC * fade }) })
      flS.forEach((s) => { s.a = fade })
      const kO = T.seg(t, 'shells', 0.2, 1.6), o0 = [3.0, 0.15], o1 = [3.0 + dOO, 0.15]
      const pl = arc(o0, [-4.4, cy], kO, 2.4), xl = lerp(-4.4, -2.25, kA), xr = lerp(4.4, 2.25, kA)
      OL.at(lerp(kO < 1 ? pl[0] : xl, mL[0], kM), lerp(kO < 1 ? pl[1] : cy, mL[1], kM), mL[2] * kM)
      OR.at(lerp(lerp(lerp(o1[0], 4.4, kO), xr, kA), mR[0], kM), lerp(lerp(o1[1], cy, kO), mR[1], kM), mR[2] * kM)
      for (const O of [OL, OR]) O.set({ a: T.seg(t, 'reactants', 0.7, 1.5), r: lerp(lerp(0.52, 0.5, kS), 0.52, kM) })
      oo.a = 1 - T.seg(t, 'shells', 0, 0.5)
      plus.x = 0.35; plus.y = 0.15; plus.a = T.win(t, 'reactants', 1.2, 1.7, 5.5, 5.9)
      lC.x = FC[0]; lC.y = -2.25; lC.a = T.win(t, 'reactants', 1.0, 1.6, 5.5, 5.9)
      lO.x = 3.0 + dOO / 2; lO.y = -1.15; lO.a = T.win(t, 'reactants', 1.6, 2.2, 5.5, 5.9)

      // --- слои и внешние электроны
      const off = 1 - T.seg(t, 'shape', 0, 0.8), rings = T.seg(t, 'shells', 1.3, 2.2) * off
      for (const A of [C, OL, OR]) { A.ringsA(rings); A.zA = T.seg(t, 'shells', 1.5, 2.2) * off }
      const eA = T.seg(t, 'shells', 1.7, 2.5) * off
      ;[...eC, ...eL, ...eR].forEach((e) => e.go(eA))

      // --- две общие пары с каждой стороны; затем смещение к кислороду
      const sh = 0.17 * kPol
      const pair = (O: Atom, eo: Electron[], ec: Electron[], dir: number, ci: number): void => {
        const c = lens(C, 1.55, O, 1.55), x1 = c.x - 0.19 * dir + sh * dir, x2 = c.x + 0.19 * dir + sh * dir
        ec[0].to(x1, c.y + 0.16, kP); eo[1].to(x1, c.y - 0.16, kP)     // пара ближе к углероду: по одному электрону от C и от O
        eo[0].to(x2, c.y + 0.16, kP); ec[1].to(x2, c.y - 0.16, kP)     // пара ближе к кислороду
        const ca = T.seg(t, 'pairs', 2.9, 3.5) * off
        caps[ci].x = x1; caps[ci].y = c.y; caps[ci].a = ca; caps[ci + 1].x = x2; caps[ci + 1].y = c.y; caps[ci + 1].a = ca
      }
      pair(OR, [eR[0], eR[1]], [eC[2], eC[3]], 1, 0)
      pair(OL, [eL[0], eL[1]], [eC[0], eC[1]], -1, 2)
      const hC = T.pulse(t, 'shells', 2.8, 4.4), hO = T.pulse(t, 'shells', 4.0, 5.6), cnt = T.pulse(t, 'pairs', 3.6, 5.0) * 0.8
      eC.forEach((e) => { e.hot = Math.max(hC, cnt) })
      ;[eL[0], eL[1], eR[0], eR[1]].forEach((e) => { e.hot = Math.max(hO, cnt) })
      ;[...eL.slice(2), ...eR.slice(2)].forEach((e) => { e.hot = cnt })

      // --- подписи: пока атомы далеко — полная подпись; когда сблизились — короткая, чтобы подписи не слипались
      const early = t < at('polar', 0.1)
      const sub = (A: Atom, cfg: string, en: string): void => {
        A.sub[0] = early ? cfg : `<b>${num(S, en)}</b>` + (A === C ? `<span class="s">${S.tr(P.en())}</span>` : '')
        A.subA[0] = early ? win(t, at('shells', 2.2), at('shells', 2.8), at('pairs', 0.2), at('pairs', 0.6)) : T.win(t, 'polar', 0.5, 1.1, 4.7, 5.0)
        A.sub[1] = '<b>8</b>'
        A.subA[1] = win(t, at('pairs', 3.6), at('pairs', 4.1), at('polar', -0.3), at('polar', 0))
      }
      sub(C, `2, <b>4</b><span class="s">${S.tr(P.outer(4))}</span>`, '2,55')
      const o6 = `2, <b>6</b><span class="s">${S.tr(P.outer(6))}</span>`
      sub(OL, o6, '3,44'); sub(OR, o6, '3,44')
      each8.x = C.x; each8.y = C.y - 2.5; each8.a = sc.labels?.each8 ? C.subA[1] : 0
      const dq = T.seg(t, 'polar', 2.2, 2.8)
      C.dq = 'δ+'; OL.dq = OR.dq = 'δ−'; C.dqA = OL.dqA = OR.dqA = dq * (1 - kG); C.dqUp = OL.dqUp = OR.dqUp = kM

      // --- модель и газ
      cl.a = cr.a = T.seg(t, 'shape', 0.8, 1.6)
      form.x = 0; form.y = -1.0; form.a = win(t, at('shape', 1.8), at('shape', 2.4), at('final', -0.3), at('final', 0.1))
      ang.x = 0; ang.y = -1.5; ang.a = win(t, at('shape', 2.7), at('shape', 3.3), at('final', -0.3), at('final', 0.1))
      g.frame(t, at('final'), kG)
    },
  }
}
