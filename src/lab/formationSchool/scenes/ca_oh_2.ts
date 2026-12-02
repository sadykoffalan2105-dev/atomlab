// Основание: гидроксид кальция. CaO + H₂O → Ca(OH)₂ — ион O²⁻ забирает ион H⁺ у воды; ионная связь Ca²⁺ и OH⁻
// (эталон эскиза caoh2.js).
import { arc, chargeOf, D, elCss, electronsOK, lens, lerp, pulse, rad, rot3, seg, win } from '../engine'
import type { Atom, Scenario, SceneRuntime, Stage, Stick, Timeline } from '../engine'

export default function caoh2(S: Stage, sc: Scenario, T: Timeline): SceneRuntime {
  const at = T.at
  const Ca = S.atom('Ca'), Oo = S.atom('O', { inner: [2], rings: 2 }), Ow = S.atom('O', { inner: [2], rings: 2 })
  const Ha = S.atom('H', { rings: 1 }), Hb = S.atom('H', { rings: 1 })
  const sa = S.stick(Ow, Ha, 1), sb = S.stick(Ow, Hb, 1), sNew = S.stick(Oo, Ha, 1)
  // O²⁻: восемь внешних электронов — четыре пары. Вода: две неподелённые пары и две общие (с атомами водорода)
  const eOo = S.valence(Oo, 2, [{ a: 0, n: 2 }, { a: 90, n: 2 }, { a: 180, n: 2 }, { a: 270, n: 2 }])
  const eLp = S.valence(Ow, 2, [{ a: 35, n: 2 }, { a: 105, n: 2 }])
  const eSa = [S.electron(), S.electron()], eSb = [S.electron(), S.electron()]
  const capA = S.cap(), capB = S.cap(), capN = S.cap()
  const plus = S.label('+', { cls: 'big', size: 54 })
  const lC = S.label(sc.reactants[0].label ?? 'CaO', { cls: 'muted', size: 17 }), lW = S.label(sc.reactants[1].label ?? 'H₂O', { cls: 'muted', size: 17 })
  const ionEq = S.label('O<sup>2−</sup> + H<sub>2</sub>O → 2OH<sup>−</sup>', { cls: 'box', size: 21 })
  const oh1 = S.label('OH<sup>−</sup>', { cls: 'tag', size: 24 }), oh2 = S.label('OH<sup>−</sup>', { cls: 'tag', size: 24 })
  const heat = S.glow(0xff8a1f), lHeat = S.label(sc.labels?.heat ?? 'выделяется тепло', { cls: 'tag', size: 18 })
  const legend = S.label('', { fixed: true, ax: 0, size: 19 })
  const diss = S.label('Ca(OH)<sub>2</sub> ⇄ Ca<sup>2+</sup> + 2OH<sup>−</sup>', { cls: 'box', size: 20, fixed: true, ax: 0 })

  // слой кристалла (тип CdI₂): ионы Ca²⁺ в плоскости, ионы OH⁻ над ней и под ней; у каждого Ca²⁺ шесть соседей OH⁻
  const SC = 0.72, A = 3.59 * SC, HZ = 1.154 * SC, OHL = 0.69, a1 = [A, 0, 0], a2 = [A / 2, 0, A * 0.8660254]
  type Site = { kind: 'Ca' | 'O' | 'H'; p: number[]; atom: Atom; main: boolean; near?: boolean }
  const lat: Site[] = []
  // симметричный фрагмент: 7 ионов Ca²⁺ (центр и шестиугольник вокруг) и ближайшие к ним ионы OH⁻ сверху и снизу
  const hd2 = (p: number[]): number => Math.hypot(p[0], p[2])
  for (let n1 = -2; n1 <= 2; n1++) for (let n2 = -2; n2 <= 2; n2++) {
    const p = [n1 * a1[0] + n2 * a2[0], 0, n1 * a1[2] + n2 * a2[2]], u = [(a1[0] + a2[0]) / 3, 0, (a1[2] + a2[2]) / 3]
    const main = n1 === 0 && n2 === 0
    if (hd2(p) < A * 1.05) lat.push({ kind: 'Ca', p, atom: main ? Ca : S.atom('Ca'), main })
    const up = [p[0] + u[0], HZ, p[2] + u[2]], dn = [p[0] + 2 * u[0], -HZ, p[2] + 2 * u[2]]
    const mu = n1 === 0 && n2 === 0, md = n1 === -1 && n2 === -1
    if (hd2(up) < A * 1.2) lat.push({ kind: 'O', p: up, atom: mu ? Oo : S.atom('O'), main: mu }, { kind: 'H', p: [up[0], up[1] + OHL, up[2]], atom: mu ? Ha : S.atom('H'), main: mu })
    if (hd2(dn) < A * 1.2) lat.push({ kind: 'O', p: dn, atom: md ? Ow : S.atom('O'), main: md }, { kind: 'H', p: [dn[0], dn[1] - OHL, dn[2]], atom: md ? Hb : S.atom('H'), main: md })
  }
  const cas = lat.filter((o) => o.kind === 'Ca'), os = lat.filter((o) => o.kind === 'O')
  const links: Array<{ s: Stick; center: boolean }> = []
  const dist = (a: number[], b: number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  const near = new Set<Site>()
  for (const c of cas) for (const o of os) if (dist(c.p, o.p) < 1.85) {
    links.push({ s: S.link(c.atom, o.atom), center: c.main })
    if (c.main) near.add(o)
  }
  for (const o of lat) o.near = o.main || near.has(o) || (o.kind === 'H' && [...near].some((q) => dist(q.p, o.p) < OHL + 0.01))
  // проверки: у центрального Ca²⁺ шесть соседей OH⁻ (три сверху, три снизу); во фрагменте 7 ионов кальция и 12 гидроксид-ионов
  console.assert(near.size === 6 && cas.length === 7 && os.length === 12, 'решётка Ca(OH)₂', near.size, cas.length, os.length)
  // заряды: Ca²⁺ + 2 OH⁻ = 0; O²⁻ + H₂O → 2OH⁻ (2− = 2 × 1−)
  console.assert(chargeOf('Ca²⁺') + 2 * chargeOf('OH⁻') === 0 && electronsOK('O', eOo.length, -2), 'Ca(OH)₂: заряды и 8 электронов O²⁻')

  const dH = D(0.96), dSch = 2.05, OO = [-2.3, 0.3], OW = [3.3, 0.3], CAF = [-5.25, 0.3]
  const R_CA = 0.66, R_O2 = 0.78

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const kS = T.seg(t, 'meet', 0, 1.4), kH = T.seg(t, 'proton', 1.2, 3.2), kM = T.seg(t, 'bond', 0, 1.8), kL = T.seg(t, 'crystal', 0, 1.5)
      const off = 1 - T.seg(t, 'bond', 0, 0.8)
      const yaw = 0.3 + 0.55 * Math.sin(Math.max(0, T.local(t, 'crystal') - 0.5) * 0.4), pitch = 0.24   // смотрим почти сбоку — так видны три слоя
      S.view.zoom = lerp(lerp(lerp(1.3, 1.1, kS), 1.5, kM), 0.95, kL)
      const hl = T.win(t, 'crystal', 4.2, 4.7, 5.5, 5.9)
      const LP = (o: Site): number[] => { const p = rot3(o.p, yaw, pitch); return [p[0], p[1] + 0.25, p[2]] }
      const find = (atom: Atom): number[] => LP(lat.find((o) => o.atom === atom) as Site)

      // --- положения главных частиц: шарики → схема → формульная единица → место в кристалле
      const cM = arc(CAF, [0, 0.3], kM, 2.3), cL = find(Ca)
      Ca.at(lerp(lerp(lerp(-4.3, CAF[0], kS), cM[0], kM), cL[0], kL), lerp(lerp(lerp(0.15, CAF[1], kS), cM[1], kM), cL[1], kL), cL[2] * kL)
      Ca.set({ a: T.seg(t, 'reactants', 0.1, 0.9), r: lerp(lerp(R_CA, 0.6, kS), 0.46, kL), q: '2+', qA: 1, labA: Math.max(1 - kL, hl) })
      const oL = find(Oo), wL = find(Ow), haL = find(Ha), hbL = find(Hb)
      const oX = lerp(lerp(-2.65, OO[0], kS), -1.9, kM), wX = lerp(lerp(3.0, OW[0], kS), 1.9, kM)
      Oo.at(lerp(oX, oL[0], kL), lerp(lerp(0.15, 0.3, kS), oL[1], kL), oL[2] * kL)
      Ow.at(lerp(wX, wL[0], kL), lerp(lerp(0.15, 0.3, kS), wL[1], kL), wL[2] * kL)
      Oo.set({ a: T.seg(t, 'reactants', 0.1, 0.9), r: lerp(lerp(lerp(R_O2, 0.5, kS), 0.56, kM), 0.4, kL), labA: 1 - kL })
      Ow.set({ a: T.seg(t, 'reactants', 0.7, 1.5), r: lerp(lerp(lerp(0.52, 0.5, kS), 0.56, kM), 0.4, kL), labA: 1 - kL })
      // атомы водорода: Ha сначала у воды (слева от Ow), потом переходит к Oo; Hb остаётся у воды
      const rOH = lerp(lerp(dH, dSch, kS), dH, kM)
      const haW = [Ow.x - rOH, Ow.y], haO = [Oo.x + rOH * Math.cos(Math.PI * kM), Oo.y + rOH * Math.sin(Math.PI * kM)]
      const haP = arc(haW, haO, kH, 0.6)
      Ha.at(lerp(haP[0], haL[0], kL), lerp(haP[1], haL[1], kL), haL[2] * kL)
      const thB = rad(lerp(284.5, 360, kM))
      Hb.at(lerp(Ow.x + rOH * Math.cos(thB), hbL[0], kL), lerp(Ow.y + rOH * Math.sin(thB), hbL[1], kL), hbL[2] * kL)
      const inH = T.seg(t, 'reactants', 0.7, 1.5)
      for (const h of [Ha, Hb]) h.set({ a: inH, r: lerp(lerp(lerp(0.39, 0.36, kS), 0.39, kM), 0.26, kL), labA: 1 - kL })
      const joinOH = T.seg(t, 'bond', 1.1, 1.8)
      sa.a = 1 - kS; sb.a = (1 - kS) + joinOH; sNew.a = joinOH
      plus.x = 0.2; plus.y = 0.15; plus.a = T.win(t, 'reactants', 1.2, 1.7, 5.5, 5.9)
      lC.x = -3.5; lC.y = -1.3; lC.a = T.win(t, 'reactants', 1.0, 1.6, 5.5, 5.9)
      lW.x = 2.9; lW.y = -1.85; lW.a = T.win(t, 'reactants', 1.6, 2.2, 5.5, 5.9)

      // --- слои и электроны
      const rings = T.seg(t, 'meet', 1.3, 2.2) * off
      Oo.ringsA(rings); Ow.ringsA(rings); Oo.zA = Ow.zA = T.seg(t, 'meet', 1.5, 2.2) * off
      Ha.ringsA(rings * Math.max(1 - T.seg(t, 'proton', 1.0, 1.5), T.seg(t, 'proton', 3.0, 3.6))); Hb.ringsA(rings)
      Ha.zA = Hb.zA = T.seg(t, 'meet', 1.5, 2.2) * off
      const eA = T.seg(t, 'meet', 1.7, 2.5) * off
      eOo.forEach((e) => e.go(eA)); eLp.forEach((e) => e.go(eA))
      // общая пара Ow–Hb
      const cb = lens(Ow, 1.55, Hb, 1.0)
      eSb[0].x = cb.x + cb.nx * 0.16; eSb[0].y = cb.y + cb.ny * 0.16; eSb[1].x = cb.x - cb.nx * 0.16; eSb[1].y = cb.y - cb.ny * 0.16; eSb[0].a = eSb[1].a = eA
      capB.x = cb.x; capB.y = cb.y; capB.rot = Math.atan2(cb.ny, cb.nx) - Math.PI / 2; capB.a = eA
      // пара Ow–Ha остаётся у кислорода воды (становится его неподелённой парой), когда ион H⁺ уходит
      const stay = T.seg(t, 'proton', 1.2, 2.1), xa = lerp(Ow.x - 1.367, Ow.x - Math.sqrt(1.55 * 1.55 - 0.15 * 0.15), stay)
      eSa[0].x = eSa[1].x = xa; eSa[0].y = Ow.y + lerp(0.16, 0.15, stay); eSa[1].y = Ow.y - lerp(0.16, 0.15, stay); eSa[0].a = eSa[1].a = eA
      capA.x = xa; capA.y = Ow.y; capA.a = eA * (1 - stay)
      // пара иона O²⁻ (справа) становится общей с пришедшим H⁺
      const take = T.seg(t, 'proton', 2.8, 3.5), xn = Oo.x + 1.367
      eOo[0].to(xn, Oo.y - 0.16, take); eOo[1].to(xn, Oo.y + 0.16, take)
      capN.x = xn; capN.y = Oo.y; capN.a = take * eA
      const hot8 = T.pulse(t, 'meet', 2.8, 4.6) * 0.85
      eOo.forEach((e) => { e.hot = hot8 })
      const pairHot = Math.max(hot8, pulse(t, at('meet', 5.0), at('proton', 0.6)), T.win(t, 'proton', 2.6, 3.0, 3.8, 4.4))
      eOo[0].hot = eOo[1].hot = pairHot
      eSa[0].hot = eSa[1].hot = T.win(t, 'proton', 1.0, 1.4, 2.2, 2.8)

      // --- заряды и подписи
      Oo.q = '2−'; Oo.qA = win(t, at('reactants', 0.4), at('reactants', 1.0), at('proton', 3.2), at('proton', 3.8))
      Ha.q = '+'; Ha.qA = T.win(t, 'proton', 1.0, 1.4, 3.0, 3.5)
      Oo.sub[0] = `2, <b>8</b><span class="s">${S.txt(sc.labels?.o2ion)}</span>`
      Oo.subA[0] = win(t, at('meet', 2.2), at('meet', 2.8), at('proton', 2.6), at('proton', 3.0))
      const ohSub = `<b>OH<sup>−</sup></b><span class="s">${S.txt(sc.labels?.hydroxide)}</span>`, ohA = win(t, at('proton', 3.8), at('proton', 4.3), at('bond', -0.3), at('bond', 0))
      Oo.sub[1] = ohSub; Oo.subA[1] = ohA
      Ow.subUp = true
      Ow.sub[0] = S.txt(sc.labels?.water); Ow.subA[0] = win(t, at('meet', 2.4), at('meet', 3.0), at('proton', 1.0), at('proton', 1.4))
      Ow.sub[1] = ohSub; Ow.subA[1] = ohA
      ionEq.x = OO[0] + 1.0; ionEq.y = 2.75; ionEq.a = win(t, at('proton', 4.0), at('proton', 4.6), at('bond', -0.3), at('bond', 0))
      oh1.x = (Oo.x + Ha.x) / 2; oh1.y = 1.45; oh2.x = (Ow.x + Hb.x) / 2; oh2.y = 1.45
      oh1.a = oh2.a = win(t, at('bond', 1.7), at('bond', 2.3), at('crystal', -0.3), at('crystal', 0.1))
      heat.x = 0; heat.y = 0.3; heat.z = -3; heat.s = 5.2 + 1.2 * T.pulse(t, 'bond', 2.9, 5.3); heat.a = T.pulse(t, 'bond', 2.7, 5.7) * 0.34
      lHeat.x = 0; lHeat.y = -1.2; lHeat.a = T.win(t, 'bond', 3.1, 3.7, 5.5, 5.9)

      // --- кристалл
      for (const o of lat) {
        if (o.main) continue
        const dd = Math.hypot(o.p[0], o.p[2]), ts = at('crystal', 0.7) + dd * 0.5, ka = seg(t, ts, ts + 0.9), q = LP(o), f = 1 + (1 - ka) * 1.2
        o.atom.at(q[0] * f, (q[1] - 0.25) * f + 0.25, q[2] * f)
        o.atom.set({ a: ka * (o.near ? 1 : lerp(1, 0.13, hl)), r: o.kind === 'Ca' ? 0.46 : o.kind === 'O' ? 0.4 : 0.26, labA: 0 })
      }
      const lk = T.seg(t, 'crystal', 3.5, 4.1)
      for (const l of links) l.s.a = lk * (l.center ? 1 : lerp(0.9, 0.08, hl))
      legend.html = `<i class="dot" style="background:${elCss('Ca', S.theme)}"></i>Ca<sup>2+</sup>&nbsp;&nbsp;&nbsp;&nbsp;` +
        `<i class="dot" style="background:${elCss('O', S.theme)}"></i><i class="dot" style="background:#dfe3ea;margin-left:-0.5em"></i>OH<sup>−</sup>`
      legend.x = 62; legend.y = 508; legend.a = T.seg(t, 'crystal', 1.1, 1.7)
      diss.x = 62; diss.y = 452; diss.a = T.seg(t, 'final', 0.7, 1.4)
    },
  }
}
