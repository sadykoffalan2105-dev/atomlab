// Соль: хлорид натрия. 2Na + Cl₂ → 2NaCl — ионная связь, ионная кристаллическая решётка (эталон эскиза nacl.js).
import { arc, elCss, electronsOK, lerp, P, rot3, seg, shellsOf, win } from '../engine'
import type { Atom, Scenario, SceneRuntime, Stage, Stick, Timeline } from '../engine'

export default function nacl(S: Stage, sc: Scenario, T: Timeline): SceneRuntime {
  const at = T.at
  // главная пара — на ней показываем электроны; вторая пара нужна для счёта атомов в уравнении
  const NaA = S.atom('Na', { inner: [2, 8], rings: 3 }), NaB = S.atom('Na')
  const ClA = S.atom('Cl', { inner: [2, 8], rings: 3 }), ClB = S.atom('Cl')
  const clcl = S.stick(ClA, ClB, 1)
  const eNa = S.valence(NaA, 3, [{ a: 0 }])[0]                                         // 1 внешний электрон
  const eCl = S.valence(ClA, 3, [{ a: 180 }, { a: 90, n: 2 }, { a: 0, n: 2 }, { a: 270, n: 2 }])   // 7 внешних: 3 пары + 1
  const trail = [0, 1, 2, 3].map(() => S.electron())
  const plus = S.label('+', { cls: 'big', size: 54 })
  const lNa = S.label(sc.reactants[0].label ?? 'Na', { cls: 'muted', size: 17 }), lCl = S.label(sc.reactants[1].label ?? 'Cl₂', { cls: 'muted', size: 17 })
  const pull = S.label('→&nbsp;&nbsp;←', { cls: 'tag', size: 34 })
  const legend = S.label('', { fixed: true, ax: 0, size: 19 })

  // фрагмент решётки 3×3×3: в центре Na⁺ (главный атом), рядом Cl⁻ (главный атом)
  const A_LAT = 2.2
  const ions: Array<{ i: number; j: number; k: number; sh: number; na: boolean; atom: Atom; main: boolean }> = []
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const sh = Math.abs(i) + Math.abs(j) + Math.abs(k), na = sh % 2 === 0
    const main = sh === 0 ? NaA : i === 1 && j === 0 && k === 0 ? ClA : null
    ions.push({ i, j, k, sh, na, atom: main || S.atom(na ? 'Na' : 'Cl'), main: !!main })
  }
  const links: Array<{ s: Stick; center: boolean }> = []
  ions.forEach((p, a) => ions.forEach((q, b) => {
    if (b > a && Math.abs(p.i - q.i) + Math.abs(p.j - q.j) + Math.abs(p.k - q.k) === 1) links.push({ s: S.link(p.atom, q.atom), center: p.sh === 0 || q.sh === 0 })
  }))
  // проверка счёта: 13 Na⁺ и 14 Cl⁻ во фрагменте; у центрального Na⁺ 6 соседей Cl⁻; электронов у Na 11 = 2+8+1, у Cl 17 = 2+8+7
  console.assert(ions.filter((p) => p.na).length === 13 && ions.filter((p) => !p.na).length === 14, 'NaCl: 13 Na⁺ и 14 Cl⁻')
  console.assert(links.filter((l) => l.center).length === 6, 'NaCl: у Na⁺ 6 соседей')
  console.assert(electronsOK('Na', 1) && electronsOK('Cl', eCl.length), 'NaCl: электроны Na 2, 8, 1 и Cl 2, 8, 7')
  // отдано = принято: 2 атома Na отдают по 1 e⁻ (внешний слой), 2 атома Cl из Cl₂ принимают по 8 − 7 = 1 e⁻
  const given = 2 * shellsOf('Na').at(-1)!, taken = 2 * (8 - shellsOf('Cl').at(-1)!)
  console.assert(given === taken && given === (sc.checks?.electronsTransferred ?? given), 'NaCl: отдано = принято', given, taken)

  const R_NA_ION = 0.44, R_CL_ION = 0.64   // в решётке ионы уменьшены, чтобы был виден порядок

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const kS = T.seg(t, 'shells', 0, 1.2)          // шарики → схема атома
      const kAtt = T.seg(t, 'ions', 2.4, 3.8)        // ионы сближаются
      const kLat = T.seg(t, 'lattice', 0, 1.4)       // схема → шарики-ионы в решётке
      const yaw = -0.62 + 0.14 * Math.max(0, T.local(t, 'lattice')), pitch = 0.42
      const L = (i: number, j: number, k: number): number[] => { const p = rot3([i * A_LAT, j * A_LAT, k * A_LAT], yaw, pitch); return [p[0], p[1] + 0.1, p[2]] }
      S.view.zoom = lerp(lerp(1.3, 1.16, kS), 0.8, kLat)
      const hl = T.win(t, 'lattice', 4.7, 5.3, 6.6, 7.1)   // подсветка «6 соседей»

      // --- главные атомы
      const appear = T.seg(t, 'reactants', 0.1, 0.9), c0 = L(0, 0, 0), c1 = L(1, 0, 0)
      NaA.at(lerp(lerp(lerp(-3.3, -3.15, kS), -1.95, kAtt), c0[0], kLat), lerp(lerp(0.15, 0.3, kS), c0[1], kLat), c0[2] * kLat)
      NaA.set({ a: appear, r: lerp(lerp(0.95, 0.5, kS), R_NA_ION, kLat) * lerp(0.86, 1, appear) })
      const appCl = T.seg(t, 'reactants', 0.7, 1.5)
      ClA.at(lerp(lerp(lerp(2.7, 3.15, kS), 1.7, kAtt), c1[0], kLat), lerp(lerp(0.15, 0.3, kS), c1[1], kLat), c1[2] * kLat)
      ClA.set({ a: appCl, r: lerp(lerp(0.64, 0.5, kS), R_CL_ION, kLat) * lerp(0.86, 1, appCl) })
      const away = T.seg(t, 'shells', 0, 0.8), others = 1 - away
      NaB.at(-5.5 - 1.2 * away, 0.15).set({ a: appear * others })
      ClB.at(4.74 + 1.2 * away, 0.15).set({ a: appCl * others })
      clcl.a = 1 - T.seg(t, 'shells', 0, 0.5)
      plus.x = -0.3; plus.y = 0.15; plus.a = T.win(t, 'reactants', 1.2, 1.7, 5.5, 5.9)
      lNa.x = -4.4; lNa.y = -1.25; lNa.a = T.win(t, 'reactants', 1.0, 1.6, 5.5, 5.9)
      lCl.x = 3.72; lCl.y = -1.25; lCl.a = T.win(t, 'reactants', 1.6, 2.2, 5.5, 5.9)

      // --- электронные слои
      const rings = T.seg(t, 'shells', 0.6, 1.6) * (1 - T.seg(t, 'lattice', 0, 0.8))
      NaA.ringsA(rings); ClA.ringsA(rings)
      NaA.ra[2] = rings * (1 - T.seg(t, 'transfer', 3.7, 4.6))             // третий слой натрия опустел и исчез
      NaA.zA = ClA.zA = T.seg(t, 'shells', 0.9, 1.6) * (1 - T.seg(t, 'lattice', 0, 0.6))
      const eA = T.seg(t, 'shells', 1.0, 1.8) * (1 - T.seg(t, 'lattice', 0, 0.7))
      for (const e of eCl) e.go(eA)
      const clHot = Math.max(T.pulse(t, 'shells', 3.4, 5.0) * 0.85, T.pulse(t, 'transfer', 3.4, 4.8) * 0.8)
      eCl.forEach((e) => { e.hot = clHot })

      // --- переход электрона Na → Cl
      const kh = T.seg(t, 'transfer', 1.4, 3.3), d = 0.15
      const tgt = [ClA.x - Math.sqrt(2.1 * 2.1 - d * d), ClA.y + d]
      const p = arc(eNa.home(), tgt, kh, 0.95)
      eNa.x = p[0]; eNa.y = p[1]; eNa.a = eA
      eNa.hot = Math.max(T.pulse(t, 'shells', 2.2, 3.8), T.win(t, 'transfer', 0.7, 1.2, 3.6, 4.3), T.pulse(t, 'transfer', 3.4, 4.8) * 0.8)
      eCl[0].to(tgt[0], ClA.y - d, T.seg(t, 'transfer', 2.8, 3.4))          // «свой» электрон хлора встаёт в пару
      trail.forEach((g, i) => {
        const kk = kh - 0.05 * (i + 1)
        if (kh <= 0.001 || kh >= 0.999 || kk <= 0) return
        const q = arc(eNa.home(), tgt, kk, 0.95)
        g.x = q[0]; g.y = q[1]; g.a = 0.42 - 0.09 * i; g.s = 0.85 - 0.13 * i; g.hot = 1
      })

      // --- заряды и подписи
      NaA.q = '+'; ClA.q = '−'; NaA.qA = ClA.qA = T.seg(t, 'transfer', 4.0, 4.7)
      const subOff = 1 - T.seg(t, 'ions', 5.3, 5.7)
      const before = t < at('transfer', 5.5)
      NaA.sub[0] = before ? `2, 8, <b>1</b><span class="s">${S.tr(P.outer(1))}</span>` : `2, 8<span class="s">${S.tr(P.protonsElectrons(11, 10))}</span>`
      NaA.subA[0] = before ? win(t, at('shells', 1.4), at('shells', 2.0), at('transfer', 3.8), at('transfer', 4.3)) : T.seg(t, 'ions', 0.5, 1.0) * subOff
      NaA.sub[1] = `2, <b>8</b><span class="s">${S.tr(P.complete())}</span>`
      NaA.subA[1] = win(t, at('transfer', 4.5), at('transfer', 5.0), at('ions', 0), at('ions', 0.4))
      ClA.sub[0] = before ? `2, 8, <b>7</b><span class="s">${S.tr(P.outer(7))}</span>` : `2, 8, 8<span class="s">${S.tr(P.protonsElectrons(17, 18))}</span>`
      ClA.subA[0] = before ? win(t, at('shells', 1.8), at('shells', 2.4), at('transfer', 3.8), at('transfer', 4.3)) : T.seg(t, 'ions', 0.5, 1.0) * subOff
      ClA.sub[1] = `2, 8, <b>8</b><span class="s">${S.tr(P.complete())}</span>`
      ClA.subA[1] = NaA.subA[1]
      pull.x = (NaA.x + ClA.x) / 2 + 0.25; pull.y = 0.3; pull.a = T.win(t, 'ions', 1.2, 1.7, 2.5, 3.0)
      NaA.labA = ClA.labA = Math.max(1 - kLat, hl)

      // --- решётка
      for (const o of ions) {
        if (o.main) continue
        const ts = at('lattice', 1.0) + (o.sh - 1) * 0.85 + ((o.i * 7 + o.j * 3 + o.k * 5 + 20) % 6) * 0.05
        const ka = seg(t, ts, ts + 0.95), q = L(o.i, o.j, o.k), f = 1 + (1 - ka) * 1.3
        o.atom.at(q[0] * f, (q[1] - 0.1) * f + 0.1, q[2] * f)
        const neigh = o.sh === 1
        o.atom.set({ a: ka * (neigh ? 1 : lerp(1, 0.13, hl)), r: o.na ? R_NA_ION : R_CL_ION, q: o.na ? '+' : '−', qA: 1, labA: neigh ? hl : 0 })
      }
      const lk = T.seg(t, 'lattice', 3.5, 4.4)
      for (const l of links) l.s.a = lk * (l.center ? 1 : lerp(0.9, 0.08, hl))
      legend.html = `<i class="dot" style="background:${elCss('Na', S.theme)}"></i>Na<sup>+</sup>&nbsp;&nbsp;&nbsp;&nbsp;<i class="dot" style="background:${elCss('Cl', S.theme)}"></i>Cl<sup>−</sup>`
      legend.x = 62; legend.y = 508; legend.a = T.seg(t, 'lattice', 1.7, 2.3)
    },
  }
}
