// Соль: хлорид натрия. 2Na + Cl₂ → 2NaCl — ионная связь, ионная кристаллическая решётка.
import { seg, win, pulse, lerp, arc, rot3 } from '../engine.js'

export default function (S) {
  // главная пара — на ней показываем электроны; вторая пара нужна для счёта атомов в уравнении
  const NaA = S.atom('Na', { inner: [2, 8], rings: 3 }), NaB = S.atom('Na')
  const ClA = S.atom('Cl', { inner: [2, 8], rings: 3 }), ClB = S.atom('Cl')
  const clcl = S.stick(ClA, ClB, 1)
  const eNa = S.valence(NaA, 3, [{ a: 0 }])[0]                                    // 1 внешний электрон
  const eCl = S.valence(ClA, 3, [{ a: 180 }, { a: 90, n: 2 }, { a: 0, n: 2 }, { a: 270, n: 2 }])  // 7 внешних: 3 пары + 1
  const trail = [0, 1, 2, 3].map(() => S.electron())
  const plus = S.label('+', { cls: 'big', size: 54 })
  const lNa = S.label('натрий · металл', { cls: 'muted', size: 17 }), lCl = S.label('хлор · газ', { cls: 'muted', size: 17 })
  const pull = S.label('→&nbsp;&nbsp;←', { cls: 'tag', size: 34 })
  const legend = S.label('<i class="dot" style="background:#8b5cf0"></i>Na<sup>+</sup>&nbsp;&nbsp;&nbsp;&nbsp;<i class="dot" style="background:#34b356"></i>Cl<sup>−</sup>', { fixed: true, ax: 0, size: 19 })

  // фрагмент решётки 3×3×3: в центре Na⁺ (главный атом), рядом Cl⁻ (главный атом)
  const A_LAT = 2.2, ions = []
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const sh = Math.abs(i) + Math.abs(j) + Math.abs(k), na = sh % 2 === 0
    const main = sh === 0 ? NaA : i === 1 && j === 0 && k === 0 ? ClA : null
    ions.push({ i, j, k, sh, na, atom: main || S.atom(na ? 'Na' : 'Cl'), main: !!main })
  }
  const links = []
  ions.forEach((p, a) => ions.forEach((q, b) => { if (b > a && Math.abs(p.i - q.i) + Math.abs(p.j - q.j) + Math.abs(p.k - q.k) === 1) links.push({ p, q, s: S.link(p.atom, q.atom), center: p.sh === 0 || q.sh === 0 }) }))
  // проверка счёта: 13 Na⁺ и 14 Cl⁻ во фрагменте; электронов у Na 11 = 2+8+1, у Cl 17 = 2+8+7
  console.assert(ions.filter((p) => p.na).length === 13 && 2 + 8 + 1 === 11 && 2 + 8 + 7 === 17)

  const R_NA_ION = 0.44, R_CL_ION = 0.64   // в решётке ионы уменьшены, чтобы был виден порядок

  return {
    title: { name: 'Хлорид натрия', formula: 'NaCl', cls: 'Соль' },
    duration: 38,
    final: 33.0,
    eq: [{ h: '2Na', on: 2.6 }, { h: '+', on: 3.0 }, { h: 'Cl<sub>2</sub>', on: 3.2 }, { h: '→', on: 23.6 }, { h: '2NaCl', on: 23.6 }],
    chips: [{ h: 'ионная связь', on: 23.8 }, { h: 'ионная кристаллическая решётка', on: 30.0 }, { h: 't плавления 801 °C', on: 33.4 }],
    notes: [{ h: 'Схема: размеры атомов и расстояния условны', t0: 9, t1: 25.4 }, { h: 'Модель: фрагмент кристалла; ионы уменьшены, чтобы был виден порядок', t0: 26.2, t1: 38 }],
    steps: [
      { t0: 2.2, t1: 8, title: 'Что вступает в реакцию', text: 'Натрий — мягкий серебристый металл. Хлор — жёлто-зелёный газ, его молекула Cl<sub>2</sub> состоит из двух атомов.' },
      { t0: 8, t1: 14, title: 'Строение атомов', text: 'В атоме натрия на внешнем слое один электрон. В атоме хлора — семь: до завершённого слоя не хватает одного.' },
      { t0: 14, t1: 20, title: 'Переход электрона', text: 'Натрий отдаёт свой внешний электрон хлору. Теперь у обоих внешний слой завершён — на нём 8 электронов.' },
      { t0: 20, t1: 25.5, title: 'Ионы и ионная связь', text: 'Атомы стали ионами: Na<sup>+</sup> и Cl<sup>−</sup>. Разноимённо заряженные ионы притягиваются — это <b>ионная связь</b>.' },
      { t0: 25.5, t1: 32.5, title: 'Кристаллическая решётка', text: 'Ионы выстраиваются в строгом порядке: каждый ион Na<sup>+</sup> окружён шестью ионами Cl<sup>−</sup>, а каждый Cl<sup>−</sup> — шестью Na<sup>+</sup>.' },
      { t0: 32.5, t1: 38, title: 'Итог', text: 'Одна молекула Cl<sub>2</sub> даёт два иона Cl<sup>−</sup>, поэтому атомов натрия нужно два. Кристаллы соли — кубики, как и её решётка.' },
    ],
    frame(t) {
      const kS = seg(t, 8.0, 9.2)          // шарики → схема атома
      const kAtt = seg(t, 22.4, 23.8)      // ионы сближаются
      const kLat = seg(t, 25.5, 26.9)      // схема → шарики-ионы в решётке
      const yaw = -0.62 + 0.14 * Math.max(0, t - 25.5), pitch = 0.42
      const L = (i, j, k) => { const p = rot3([i * A_LAT, j * A_LAT, k * A_LAT], yaw, pitch); return [p[0], p[1] + 0.1, p[2]] }
      S.view.zoom = lerp(lerp(1.3, 1.16, kS), 0.8, kLat)
      const hl = win(t, 30.2, 30.8, 32.1, 32.6) // подсветка «6 соседей»

      // --- главные атомы
      const appear = seg(t, 2.3, 3.1), c0 = L(0, 0, 0), c1 = L(1, 0, 0)
      NaA.at(lerp(lerp(lerp(-3.3, -3.15, kS), -1.95, kAtt), c0[0], kLat), lerp(lerp(0.15, 0.3, kS), c0[1], kLat), c0[2] * kLat)
      NaA.set({ a: appear, r: lerp(lerp(0.95, 0.5, kS), R_NA_ION, kLat) * lerp(0.86, 1, appear) })
      ClA.at(lerp(lerp(lerp(2.7, 3.15, kS), 1.7, kAtt), c1[0], kLat), lerp(lerp(0.15, 0.3, kS), c1[1], kLat), c1[2] * kLat)
      ClA.set({ a: seg(t, 2.9, 3.7), r: lerp(lerp(0.64, 0.5, kS), R_CL_ION, kLat) * lerp(0.86, 1, seg(t, 2.9, 3.7)) })
      const others = 1 - seg(t, 8.0, 8.8)
      NaB.at(-5.5 - 1.2 * seg(t, 8.0, 8.8), 0.15).set({ a: appear * others })
      ClB.at(4.74 + 1.2 * seg(t, 8.0, 8.8), 0.15).set({ a: seg(t, 2.9, 3.7) * others })
      clcl.a = 1 - seg(t, 8.0, 8.5)
      plus.x = -0.3; plus.y = 0.15; plus.a = win(t, 3.4, 3.9, 7.7, 8.1)
      lNa.x = -4.4; lNa.y = -1.25; lNa.a = win(t, 3.2, 3.8, 7.7, 8.1)
      lCl.x = 3.72; lCl.y = -1.25; lCl.a = win(t, 3.8, 4.4, 7.7, 8.1)

      // --- электронные слои
      const rings = seg(t, 8.6, 9.6) * (1 - seg(t, 25.5, 26.3))
      NaA.ringsA(rings); ClA.ringsA(rings)
      NaA.ra[2] = rings * (1 - seg(t, 17.7, 18.6))                 // третий слой натрия опустел и исчез
      NaA.zA = ClA.zA = seg(t, 8.9, 9.6) * (1 - seg(t, 25.5, 26.1))
      const eA = seg(t, 9.0, 9.8) * (1 - seg(t, 25.5, 26.2))
      for (const e of eCl) e.go(eA)
      eCl.forEach((e) => { e.hot = Math.max(pulse(t, 11.4, 13.0) * 0.85, pulse(t, 17.4, 18.8) * 0.8) })

      // --- переход электрона Na → Cl
      const kh = seg(t, 15.4, 17.3), d = 0.15
      const tgt = [ClA.x - Math.sqrt(2.1 * 2.1 - d * d), ClA.y + d]
      const p = arc(eNa.home(), tgt, kh, 0.95)
      eNa.x = p[0]; eNa.y = p[1]; eNa.a = eA
      eNa.hot = Math.max(pulse(t, 10.2, 11.8), win(t, 14.7, 15.2, 17.6, 18.3), pulse(t, 17.4, 18.8) * 0.8)
      eCl[0].to(tgt[0], ClA.y - d, seg(t, 16.8, 17.4))             // «свой» электрон хлора встаёт в пару
      trail.forEach((g, i) => {
        const kk = kh - 0.05 * (i + 1); if (kh <= 0.001 || kh >= 0.999 || kk <= 0) return
        const q = arc(eNa.home(), tgt, kk, 0.95); g.x = q[0]; g.y = q[1]; g.a = 0.42 - 0.09 * i; g.s = 0.85 - 0.13 * i; g.hot = 1
      })

      // --- заряды и подписи
      NaA.q = '+'; ClA.q = '−'; NaA.qA = ClA.qA = seg(t, 18.0, 18.7)
      const subOff = 1 - seg(t, 25.3, 25.7)
      NaA.sub[0] = t < 19.5 ? '2, 8, <b>1</b><span class="s">внешний слой: 1 электрон</span>' : '2, 8<span class="s">11 протонов, 10 электронов</span>'
      NaA.subA[0] = t < 19.5 ? win(t, 9.4, 10.0, 17.8, 18.3) : seg(t, 20.5, 21.0) * subOff
      NaA.sub[1] = '2, <b>8</b><span class="s">внешний слой завершён</span>'; NaA.subA[1] = win(t, 18.5, 19.0, 20.0, 20.4)
      ClA.sub[0] = t < 19.5 ? '2, 8, <b>7</b><span class="s">внешний слой: 7 электронов</span>' : '2, 8, 8<span class="s">17 протонов, 18 электронов</span>'
      ClA.subA[0] = t < 19.5 ? win(t, 9.8, 10.4, 17.8, 18.3) : seg(t, 20.5, 21.0) * subOff
      ClA.sub[1] = '2, 8, <b>8</b><span class="s">внешний слой завершён</span>'; ClA.subA[1] = win(t, 18.5, 19.0, 20.0, 20.4)
      pull.x = (NaA.x + ClA.x) / 2 + 0.25; pull.y = 0.3; pull.a = win(t, 21.2, 21.7, 22.5, 23.0)
      NaA.labA = ClA.labA = Math.max(1 - kLat, hl)

      // --- решётка
      for (const o of ions) {
        if (o.main) continue
        const ts = 26.5 + (o.sh - 1) * 0.85 + ((o.i * 7 + o.j * 3 + o.k * 5 + 20) % 6) * 0.05
        const ka = seg(t, ts, ts + 0.95), q = L(o.i, o.j, o.k), f = 1 + (1 - ka) * 1.3
        o.atom.at(q[0] * f, (q[1] - 0.1) * f + 0.1, q[2] * f)
        const neigh = o.sh === 1
        o.atom.set({ a: ka * (neigh ? 1 : lerp(1, 0.13, hl)), r: o.na ? R_NA_ION : R_CL_ION, q: o.na ? '+' : '−', qA: 1, labA: neigh ? hl : 0 })
      }
      const lk = seg(t, 29.0, 29.9)
      for (const l of links) l.s.a = lk * (l.center ? 1 : lerp(0.9, 0.08, hl))
      legend.x = 62; legend.y = 508; legend.a = seg(t, 27.2, 27.8)
    },
  }
}
