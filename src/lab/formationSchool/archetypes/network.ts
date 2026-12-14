// Архетип network (director §3, группа G01): вещество немолекулярного строения из простых — SiO₂ (каркас кварца) и
// V₂O₅ (слои пирамид). Без ионов и зарядов: общие пары смещены к кислороду.
// Шарики (кусочек твёрдого вещества + O₂) → электроны: схема центра (Si «2, 8, 4»; V — сердцевина и предпоследний
// слой, 2 + 3 электрона) и схемы O вокруг, общие пары по одной и смещены к O → единица (тетраэдр SiO₄ 109,5° /
// квадратная пирамида VO₅), у мостиковых O — штрих свободной связи → мостик Si–O–Si (V–O–V) со второй единицей →
// рост 1 → 3 → 7 и соотношение «Si : O = 1 : 2» → итог: атомная решётка / слой.
import { P, clamp, elStyle, eqTokens, lens, lerp, pose, rad, shellsOf, tintColor, win } from '../engine'
import type { Atom, Cap, Electron, L10n, Scenario, SceneGenerator, SceneRuntime, Stage, Stick, Timeline, Vec2 } from '../engine'
import { labelShells, schemeAtom } from '../acts/atoms'
import type { SchemeAtom } from '../acts/atoms'
import { toModel } from '../acts/covalent'
import type { ModelSpec } from '../acts/covalent'
import { D } from '../engine'
import { FIT, layer, network } from '../structures'
import type { Network, Struct } from '../structures'

type NetFocus = {
  center: { el: string; mode: 'full' | 'core'; shells: number[]; valence: number; fromOuter?: number; fromInner?: number }
  ligand: { el: string; mode: 'full'; shells: number[] }
  unit: { f: string; shape: 'tetrahedron' | 'squarePyramid'; cn: number; angle?: number }
  bridge: { el: string; cn: number; cnAlso?: number; terminal?: number }
  growth: number[]
  ratio: string
  dEN: number
}
const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
type V3 = [number, number, number]
const nrm = (p: readonly number[]): V3 => { const l = Math.hypot(p[0], p[1], p[2]) || 1; return [p[0] / l, p[1] / l, p[2] / l] }

export function buildNetwork(S: Stage, sc: Scenario, T: Timeline): SceneRuntime {
  const f = sc.focus as unknown as NetFocus
  const fin = sc.final as { kind: string; tint?: string }
  console.assert(['atoms', 'bonds', 'unit', 'link', 'grow', 'final'].every((id) => T.has(id)), `${sc.id}: шаги архетипа`)
  const C = f.center, n = f.unit.cn, isV = f.unit.shape === 'squarePyramid', at = T.at
  console.assert(shellsOf(C.el).join() === C.shells.join(), `${sc.id}: слои ${C.el}`)
  console.assert(n === (isV ? 5 : 4) && C.valence === n, `${sc.id}: ${C.valence} электронов на ${n} кислородов`)

  // ---------------------------------------------------------------- единица: 3D-направления и места на схеме
  const ring = (phi: number): V3 => [Math.sqrt(8 / 9) * Math.cos(rad(phi)), -1 / 3, Math.sqrt(8 / 9) * Math.sin(rad(phi))]
  const tet: V3[] = [[0, 1, 0], ring(0), ring(120), ring(240)]
  const pyr: V3[] = [[0, 1, 0], nrm([1, -0.22, 0]), nrm([-1, -0.22, 0]), nrm([0, -0.22, 1]), nrm([0, -0.22, -1])]
  const dirs3 = isV ? pyr : tet
  const len = isV ? [D(1.58), D(1.78), D(1.78), D(1.88), D(1.88)] : [D(1.61), D(1.61), D(1.61), D(1.61)]
  // места на схеме: вверх — вершина, вправо — будущий мостик, остальные — влево и вниз
  const sDir = isV ? [90, 0, 180, 300, 240] : [90, 0, 180, 270]
  const center = schemeAtom(S, C.el, { mode: C.mode, penult: isV, spec: isV ? [{ a: sDir[0], n: 1 }, { a: sDir[1], n: 1 }] : sDir.map((a) => ({ a, n: 1 })) })
  const Rc = center.R
  const ligs: SchemeAtom[] = sDir.map((d) => {
    const back = d + 180
    // у O: одна связь с центром, второй неспаренный — наружу (будущий мостик), две пары по бокам
    return schemeAtom(S, 'O', { mode: isV ? 'valence' : 'full', spec: [{ a: back, n: 1 }, { a: d, n: 1 }, { a: back + 90, n: 2 }, { a: back - 90, n: 2 }] })
  })
  const Ro = ligs[0].R
  const minSep = Math.min(...sDir.map((a, i) => Math.min(...sDir.filter((_, j) => j !== i).map((b) => Math.abs(((a - b) % 360 + 540) % 360 - 180)))))
  const dNear = Math.max(Rc + Ro - (0.42 * Math.min(Rc, Ro) + 0.05), (Ro + 0.08) / Math.sin(rad(minSep / 2))), dFar = dNear + 0.8
  const cy = 0.2
  // электроны центра: у Si — 4 внешних; у V — 2 внешних + 3 с предпоследнего слоя (движок рисует их на кольце — прячем
  // три и ведём свои точки с тех же мест)
  const penIdx: number[] = []
  const free: Electron[] = []
  if (isV) {
    const pen = center.atom.inOf(center.atom.penRing)
    for (const d of sDir.slice(2)) {
      let best = pen[0], bd = 1e9
      for (const k of pen) { if (penIdx.includes(k)) continue; const a = (center.atom.inE[k].ang * 180) / Math.PI, dd = Math.abs(((a - d) % 360 + 540) % 360 - 180); if (dd < bd) { bd = dd; best = k } }
      penIdx.push(best); free.push(S.electron())
    }
    console.assert(penIdx.length === (C.fromInner ?? 3) && center.es.length === (C.fromOuter ?? 2), `${sc.id}: 2 + 3 электрона ванадия`)
  }
  const caps: Cap[] = sDir.map(() => S.cap())
  const bD = T.dur('bonds'), t0 = 1.6, stride = clamp((bD - 2.2 - t0 - 0.8) / (n - 1), 0.4, 0.9)
  const tB = sDir.map((_, k) => t0 + k * stride), tDone = tB[n - 1] + 0.8
  const amount = clamp(0.15 * f.dEN, 0.1, 0.26)

  // ---------------------------------------------------------------- модели: единица, вторая единица, рост
  const unitEl = [C.el, ...dirs3.map(() => 'O')]
  const unitSpec: ModelSpec = {
    atoms: [{ p: [0, 0, 0] }, ...dirs3.map((u, k) => ({ p: [u[0] * len[k], u[1] * len[k], u[2] * len[k]] as V3 }))],
    bonds: dirs3.map((_, k) => [0, k + 1, 1] as [number, number, number]),
    angle: isV ? undefined : { c: 0, p: 1, q: 2, deg: 109.5, text: '109,5' },
  }
  const tm = toModel(S, [center.atom, ...ligs.map((l) => l.atom)], unitSpec, { angle: !isV, r: unitEl.map((el) => (el === 'O' ? 0.42 : Math.min(0.62, elStyle(el).r))) })
  // каркас — в проекции вдоль c: кольцо из шести тетраэдров и вершины соседних треугольников (рост 1 → 3 → 7, в итоге — 12)
  const st: Struct = isV ? layer(S) : network(S, { gen: 'quartz', units: 12 })
  const node = isV ? [] : (st as Network).nodeAtoms
  // угол у мостика: у кварца — из структуры (≈ 144°, подписывается числом); у V₂O₅ в слое мостики разные, плана
  // с числом нет — подпись без градусов (B2), а 125° здесь только раскладка второй пирамиды в кадре
  const bAng = isV ? 125 : Math.round((st as Struct & { bridgeAngle?: number }).bridgeAngle || 144)
  // мостик — O справа (в плоскости кадра); вторая единица — та же, повёрнутая вокруг мостика так, что угол
  // центр–O–центр равен bAng (поворот в плоскости кадра)
  const bi = 1
  const pB = unitSpec.atoms[bi + 1].p
  const th = rad(-bAng)
  const rz = (p: readonly number[], a: number): V3 => [pB[0] + (p[0] - pB[0]) * Math.cos(a) - (p[1] - pB[1]) * Math.sin(a), pB[1] + (p[0] - pB[0]) * Math.sin(a) + (p[1] - pB[1]) * Math.cos(a), p[2]]
  const u2: V3[] = unitSpec.atoms.map((a) => rz(a.p, th))
  const u2Atoms: Atom[] = unitEl.map((el, i) => (i === bi + 1 ? ligs[bi].atom : S.atom(el)))
  const u2Sticks: Stick[] = unitSpec.bonds.map(([, j]) => S.stick(u2Atoms[0], u2Atoms[j], 1))
  // штрихи свободных связей у O (не у мостика второй единицы и не у вершины пирамиды)
  const stubEnds: Atom[] = sDir.map(() => S.atom('O'))
  const stubs: Stick[] = sDir.map((_, k) => S.stick(ligs[k].atom, stubEnds[k], 1, { r: 0.05 }))
  // квадратное основание пирамиды VO₅ — тонкие рёбра O…O (не связи): иначе пять O вокруг V читаются как «ёж»
  const baseQ = isV ? [[1, 3], [3, 2], [2, 4], [4, 1]].map(([i, j]) => S.link(ligs[i].atom, ligs[j].atom)) : []
  const ZM = 1.35, MC = [0, 0.2, 0]
  // подписи
  const lC = S.label('', { cls: 'sub', size: 17, ax: 1 }), lO = S.label('', { cls: 'sub', size: 17, ax: 0 })
  const shifted = S.label(isV ? L3('5 электронов смещены к O', '5 ta elektron O tomon siljigan', '5 electrons shifted towards O') : '', { cls: 'tag', size: 17 })
  const bridgeLab = S.label(isV ? L3(`мостик ${C.el}–O–${C.el}`, `${C.el}–O–${C.el} koʻprigi`, `${C.el}–O–${C.el} bridge`) : `${C.el}–O–${C.el} · ${bAng}°`, { cls: 'tag', size: 20 })
  const ratio = S.label(`${C.el} : O = ${f.ratio}`, { size: 30, ax: 1 })
  // узел каркаса: у Si четыре O, каждый O — общий для двух Si → 4 · ½ = 2 (подсветка одного Si с его O)
  const nodeLab = S.label(isV ? '' : L3('четыре O, каждый — на двоих: <b>4 · ½ = 2</b>', 'toʻrtta O, har biri ikkitaga umumiy: <b>4 · ½ = 2</b>', 'four O, each shared by two: <b>4 · ½ = 2</b>'), { cls: 'sub', size: 17, ax: 1 })
  // реагенты: кусочек твёрдого вещества и молекулы O₂
  const rC = Math.min(0.62, elStyle(C.el).r), rO = Math.min(0.62, elStyle('O').r)
  const heap: Vec2[] = [[0, 0], [1, 0], [-1, 0], [0.5, 0.87], [-0.5, 0.87], [0.5, -0.87], [-0.5, -0.87]].map(([x, y]) => [-3.7 + x * 2 * rC * 0.97, 0.2 + y * 2 * rC * 0.97])
  const heapAtoms: Atom[] = heap.map((_, i) => (i === 0 ? center.atom : S.atom(C.el)))
  const o2: Array<[Atom, Atom, Stick]> = [0, 1, 2].map(() => { const a = S.atom('O'), b = S.atom('O'); return [a, b, S.stick(a, b, 2)] })
  const lR = sc.reactants.map((r) => S.label(r.label ?? r.f, { cls: 'muted', size: 17 }))
  const plus = S.label('+', { cls: 'big', size: 54 })
  if (fin.tint) S.tint.color = tintColor(fin.tint)

  // ---------------------------------------------------------------- уравнение: стрелка — в шаге «рост»
  const toks = eqTokens(sc.equation.text), ai = toks.findIndex((x) => x.kind === 'arr'), first = T.steps[0]
  const eqT = toks.map((_, i) => (ai >= 0 && i >= ai ? at('grow', 0.6 * T.dur('grow')) : first.t0 + 0.4 + (i >= 1 ? 0.4 + 0.2 * (i - 1) : 0)))

  return {
    duration: T.total,
    steps: T.steps,
    hud: { eq: eqT, eqFinal: at('final', 0.6) },
    frame(t) {
      const kS = T.seg(t, 'bonds', 0, 1.4), kA = T.seg(t, 'bonds', 0.3, 1.5), kM = T.seg(t, 'unit', 0, 1.4), kL = T.seg(t, 'link', 0.4, 2.0), kG = T.seg(t, 'grow', 0, 1.0), kF = T.seg(t, 'final', 0, 1.2)
      const off = 1 - T.seg(t, 'unit', 0, 0.8), out1 = 1 - T.seg(t, 'grow', 0.2, 1.0)
      const ZB = clamp(3.15 / (dNear + Ro + 0.25), 0.5, 1.0)
      S.view.zoom = lerp(lerp(lerp(lerp(lerp(1.3, ZB, kS), ZM, kM), ZM * 0.75, kL), FIT.zoom, kG), FIT.zoom, kF)
      // --- реагенты
      const aC = T.seg(t, 'atoms', 0.1, 0.9), aO = T.seg(t, 'atoms', 0.7, 1.5), fade = 1 - T.seg(t, 'bonds', 0, 0.7)
      heapAtoms.forEach((A, i) => { if (i) { A.at(heap[i][0] - 1.0 * (1 - fade), heap[i][1]).set({ a: aC * fade }); A.r = rC } })
      o2.forEach(([a, b, s], m) => {
        const y = 0.2 + (1 - m) * 1.45, x = 3.4 + (m % 2 ? 0.55 : 0), d = 1.12
        a.at(x - d / 2 + (1 - fade), y).set({ a: aO * fade }); b.at(x + d / 2 + (1 - fade), y).set({ a: aO * fade }); a.r = b.r = rO
        s.a = aO * (1 - T.seg(t, 'bonds', 0, 0.5))
      })
      lR.forEach((l, i) => { l.x = i ? 3.7 : -3.7; l.y = i ? -2.1 : -1.75; l.a = T.win(t, 'atoms', 1.0 + 0.6 * i, 1.6 + 0.6 * i, 5.0, 5.4) })
      plus.x = 0; plus.y = 0.2; plus.a = T.win(t, 'atoms', 1.2, 1.7, 5.0, 5.4)
      // --- схемы: центр из кусочка, O — из молекул; O подъезжают, пары по одной, смещены к O
      const dd = lerp(dFar, dNear, kA)
      center.at(lerp(heap[0][0], 0, kS), lerp(heap[0][1], cy, kS)).view(kS * off, aC)
      center.atom.r -= (center.rBall - rC) * (1 - Math.min(1, kS * 2))
      ligs.forEach((L, k) => {
        const p: Vec2 = [Math.cos(rad(sDir[k])) * dd, cy + Math.sin(rad(sDir[k])) * dd]
        const s0: Vec2 = [3.4 + (k % 2) * 0.55, 0.2 + (1 - Math.floor(k / 2)) * 1.45]
        L.at(lerp(s0[0], p[0], kS), lerp(s0[1], p[1], kS)).view(kS * off, kS > 0 ? 1 : 0)
      })
      if (isV) penIdx.forEach((k) => { center.atom.inE[k].a = 0 })
      const shK = T.seg(t, 'bonds', tDone + 0.2, tDone + 1.2) * amount
      ligs.forEach((L, k) => {
        const g = lens(center.atom, Rc, L.atom, Ro), px = g.x + g.ux * shK, py = g.y + g.uy * shK
        const e = T.seg(t, 'bonds', tB[k], tB[k] + 0.8), ee = e * e * (3 - 2 * e)
        const ce = isV && k >= 2 ? free[k - 2] : center.es[k]
        if (isV && k >= 2) {
          const h = center.atom.inPos(penIdx[k - 2])
          ce.x = lerp(h[0], px + g.nx * 0.16, ee); ce.y = lerp(h[1], py + g.ny * 0.16, ee); ce.a = center.eA
        } else ce.to(px + g.nx * 0.16, py + g.ny * 0.16, ee)
        L.es[0].to(px - g.nx * 0.16, py - g.ny * 0.16, ee)
        ce.hot = L.es[0].hot = win(t, at('bonds', tB[k] - 0.3), at('bonds', tB[k]), at('bonds', tB[k] + 0.8), at('bonds', tB[k] + 1.3))
        caps[k].x = px; caps[k].y = py; caps[k].rot = Math.atan2(g.uy, g.ux); caps[k].a = T.seg(t, 'bonds', tB[k] + 0.6, tB[k] + 1.0) * off
      })
      if (isV) { const h = T.pulse(t, 'bonds', 0.9, 2.4); center.hot(h); free.forEach((e) => { e.hot = Math.max(e.hot, h) }) }
      // подписи слоёв — по бокам схемы
      const wS = T.win(t, 'bonds', 1.0, 1.5, T.dur('bonds') - 0.3, T.dur('bonds'))
      lC.html = `<b>${C.el}</b> ` + labelShells(S, C.shells, isV ? L3('в связях: 2 + 3 электрона', 'bogʻlarda: 2 + 3 elektron', 'in bonds: 2 + 3 electrons') : P.outer(C.shells[C.shells.length - 1]))
      lC.x = -(dd + Ro + 0.3); lC.y = cy + 0.2; lC.a = wS
      lO.html = '<b>O</b> ' + labelShells(S, [2, 6], P.outer(6)); lO.x = dd + Ro + 0.3; lO.y = cy + 0.2; lO.a = wS
      shifted.x = 0; shifted.y = cy - dd - Ro - 0.55; shifted.a = T.win(t, 'bonds', tDone + 0.8, tDone + 1.3, T.dur('bonds') - 0.3, T.dur('bonds'))

      // --- единица → мостик со второй единицей
      const tl = T.local(t, 'unit') + (t >= at('link') ? T.dur('unit') : 0)
      // у пирамиды — взгляд сверху сильнее (основание-квадрат видно); на мостике пару доворачиваем, чтобы передний O не
      // закрывал второй V
      const yaw = 0.42 + 0.22 * Math.sin(Math.max(0, tl - 1.2) * 0.5) * (1 - kL) + (isV ? 0.25 * kL : 0)
      const pitch = isV ? lerp(0.5, 0.3, kL) : 0.3
      baseQ.forEach((s) => { s.a = T.seg(t, 'unit', 1.4, 2.2) * out1 * lerp(0.6, 0.3, kL) })
      const shift = pose(pB, [0, 0, 0], yaw, pitch)
      const c1 = [MC[0] - shift[0] * kL, MC[1] - shift[1] * kL, 0]
      if (kM > 0) {
        tm.frame(kM, { c: c1, yaw, pitch, a: out1, angle: T.win(t, 'unit', 2.0, 2.6, T.dur('unit') - 0.3, T.dur('unit')) })
        for (const A of [center.atom, ...ligs.map((l) => l.atom)]) A.a = Math.max(A.a, kM) * out1
      }
      // штрихи: у всех O (у вершины пирамиды — нет), у мостика гаснет, когда приходит вторая единица
      sDir.forEach((_, k) => {
        const L = ligs[k].atom, u = nrm([L.x - center.atom.x, L.y - center.atom.y, 0]), E = stubEnds[k]
        E.at(L.x + u[0] * 0.75, L.y + u[1] * 0.75, L.z).set({ a: 0 })
        stubs[k].a = (isV && k === 0 ? 0 : 1) * T.seg(t, 'unit', 2.6, 3.4) * out1 * (k === bi ? 1 - kL : 1)
      })
      const k2 = kL * out1
      u2Atoms.forEach((A, i) => { if (i === bi + 1) return; const p = pose(u2[i], c1, yaw, pitch); A.at(p[0] + (1 - kL) * 3, p[1], p[2]).set({ a: k2 }); A.r = i ? 0.42 : Math.min(0.62, elStyle(C.el).r) })
      u2Sticks.forEach((s) => { s.a = k2 })
      let yLow = 9
      for (const A of u2Atoms) yLow = Math.min(yLow, A.y)
      for (const l of ligs) yLow = Math.min(yLow, l.atom.y)
      bridgeLab.x = c1[0] + shift[0]; bridgeLab.y = yLow - 0.75; bridgeLab.a = T.win(t, 'link', 2.4, 3.0, T.dur('link') - 0.3, T.dur('link'))

      // --- рост 1 → 3 → 7, соотношение; итог
      const gr = f.growth
      const all = st.parts.length
      const count = gr[0] + (gr[1] - gr[0]) * T.seg(t, 'grow', 0.8, 2.2) + (gr[2] - gr[1]) * T.seg(t, 'grow', 2.6, 4.2) + (all - gr[2]) * T.seg(t, 'final', 0, 1.6)
      const tg = T.local(t, 'grow') + (t >= at('final') ? T.dur('grow') + T.local(t, 'final') : 0)
      const kN = node.length ? win(t, at('grow', 4.4), at('grow', 5.0), at('final', -0.3), at('final', 0.2)) : 0
      if (kG > 0) st.pose({ c: FIT.c, ...st.turn(tg), a: kG, fly: 0.35, count: count < all ? count : undefined, ...(kN > 0 ? { hlAtoms: node, hl: kN, dim: 0.3 } : {}) })
      ratio.x = -3.6; ratio.y = 0.2; ratio.a = win(t, at('grow', 4.6), at('grow', 5.2), at('final', -0.3), at('final', 0.1))
      nodeLab.x = -3.6; nodeLab.y = -0.6; nodeLab.a = Math.min(ratio.a, kN)
      if (fin.tint) S.tint.a = 0.16 * kF
    },
  }
}

const gen: SceneGenerator = (S, sc, T) => buildNetwork(S, sc, T)
export default gen
