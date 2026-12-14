// Ветка архетипа covalentFromElements для shape: 'cage' — P₄O₁₀ (tb_p4o10) и его простейшая запись P₂O₅ (p2o5).
// Шарики (P₄ / кусочек фосфора + O₂) → электроны: схемы P (5 внешних, пара распаривается) и O (6), затем клетка на
// плоскости по Льюису: в шесть рёбер тетраэдра P₄ встаёт по мостику O (по общей паре с каждым P), на четыре вершины —
// O двойной связью (две пары); у каждого O — две неподелённые пары; пары смещаются к O → вещество: плоская схема
// поднимается в настоящую клетку карточки tb_p4o10 (P₂O₅ — простейшая запись: 4 : 10 = 2 : 5), итог — белые кристаллы.
import { P, clamp, elStyle, lerp, rad, seg, shellsOf, win } from '../engine'
import type { Atom, Electron, Glow, L10n, Scenario, SceneRuntime, Stage, Stick, Timeline, Vec2 } from '../engine'
import type { Cap } from '../engine'
import { getElement } from '../../../chemistry/data/atomicData'
import type { ElementSymbol } from '../../../chemistry/data/atomicData'
import { labelShells, schemeAtom } from '../acts/atoms'
import { toModel } from '../acts/covalent'
import type { ModelSpec } from '../acts/covalent'
import { flash, puffs, sample } from '../acts/props'
import { num } from '../acts/_util'
import { FIT, bestView, molModel, molecularCrystal, sway } from '../structures'

const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
const en = (el: string): number => getElement(el as ElementSymbol).electronegativity ?? 2

// ---------------------------------------------------------------- клетка на плоскости (условные размеры)
// P: 0 — верх, 1 — слева внизу, 2 — справа внизу, 3 — центр (вершина к нам); O-мостики 4…9 по рёбрам; O на вершинах 10…13
const RP = 3.0, CY = -1.0
const PF: Vec2[] = [[0, RP], [-RP * Math.cos(rad(30)), -RP / 2], [RP * Math.cos(rad(30)), -RP / 2], [0, 0.38]]
const EDGES: Array<[number, number]> = [[0, 1], [0, 2], [1, 2], [3, 0], [3, 1], [3, 2]]
const TERM_DIR = [90, 210, 330, 270]

type Bond = { p: number; o: number; order: 1 | 2; ep: Electron[]; eo: Electron[]; cap: Cap[]; stick: Stick; t0: number }
type OInfo = { at: Vec2; from: Vec2; t0: number; lone: Array<[Electron, Electron]>; loneDir: number[]; bondE: Electron[] }

export function buildCage(S: Stage, sc: Scenario, T: Timeline): SceneRuntime {
  const empirical = sc.id === 'p2o5'
  const at = T.at
  // ---------------------------------------------------------------- плоские положения
  const OF: Vec2[] = EDGES.map(([i, j], k) => {
    const m: Vec2 = [(PF[i][0] + PF[j][0]) / 2, (PF[i][1] + PF[j][1]) / 2]
    if (k >= 3) return m
    // мостик на стороне треугольника — чуть наружу (не на прямой P–P)
    const d = Math.hypot(m[0], m[1] - 0.35) || 1
    return [m[0] + (m[0] / d) * 0.55, m[1] + ((m[1] - 0.35) / d) * 0.55]
  })
  const TF: Vec2[] = PF.map((p, i) => [p[0] + Math.cos(rad(TERM_DIR[i])) * 1.32, p[1] + Math.sin(rad(TERM_DIR[i])) * 1.32])
  const flat: Vec2[] = [...PF, ...OF, ...TF].map((p) => [p[0], p[1] + CY])
  const ZF = 0.88

  // ---------------------------------------------------------------- атомы-шарики клетки
  const rP = 0.42, rO = 0.34
  const atoms: Atom[] = flat.map((_, i) => S.atom(i < 4 ? 'P' : 'O', { mode: 'ball' }))
  const links = EDGES.map(([i, j]) => S.link(atoms[i], atoms[j]))
  const bonds: Bond[] = []
  const dirTo = (a: number, b: number): number => (Math.atan2(flat[b][1] - flat[a][1], flat[b][0] - flat[a][0]) * 180) / Math.PI
  // порядок появления: сначала мостики (по одному), потом вершины
  const pairsDur = T.dur('pairs')
  const tBr0 = 1.1, brStride = clamp((pairsDur - 2.7 - tBr0 - 0.3) / 8.55, 0.35, 0.62), tTe0 = tBr0 + 6 * brStride + 0.3, teStride = 0.85 * brStride
  const oInfo: OInfo[] = []
  for (let k = 0; k < 10; k++) {
    const idx = 4 + k, isT = k >= 6, pos = flat[idx]
    const out = isT ? TERM_DIR[k - 6] : (Math.atan2(pos[1] - (CY + 0.35), pos[0]) * 180) / Math.PI
    const from: Vec2 = [pos[0] + Math.cos(rad(out)) * 3.2, pos[1] + Math.sin(rad(out)) * 3.2]
    const t0 = isT ? tTe0 + (k - 6) * teStride : tBr0 + k * brStride
    // неподелённые пары — с внешней стороны
    const lone: Array<[Electron, Electron]> = [[S.electron(), S.electron()], [S.electron(), S.electron()]]
    const loneDir = isT ? [out + 55, out - 55] : [out + 42, out - 42]
    oInfo.push({ at: pos, from, t0, lone, loneDir, bondE: [] })
  }
  // связи: мостики — две одинарные, вершины — двойная; электроны P — свои (5 у каждого), O — свои
  const pE: Electron[][] = [0, 1, 2, 3].map(() => [])
  EDGES.forEach(([i, j], k) => {
    for (const p of [i, j]) {
      const ep = [S.electron()], eo = [S.electron()]
      pE[p].push(ep[0]); oInfo[k].bondE.push(eo[0])
      bonds.push({ p, o: 4 + k, order: 1, ep, eo, cap: [S.cap()], stick: S.stick(atoms[p], atoms[4 + k], 1), t0: oInfo[k].t0 + 0.6 })
    }
  })
  for (let p = 0; p < 4; p++) {
    const ep = [S.electron(), S.electron()], eo = [S.electron(), S.electron()]
    pE[p].push(...ep); oInfo[6 + p].bondE.push(...eo)
    bonds.push({ p, o: 10 + p, order: 2, ep, eo, cap: [S.cap(), S.cap()], stick: S.stick(atoms[p], atoms[10 + p], 2), t0: oInfo[6 + p].t0 + 0.6 })
  }
  console.assert(bonds.length === 16 && bonds.reduce((s, b) => s + b.order, 0) === 20 && pE.every((e) => e.length === 5), `${sc.id}: 16 связей, 20 общих пар, по 5 e⁻ у P`)
  console.assert(oInfo.every((o) => o.bondE.length + 4 === 6), `${sc.id}: по 6 e⁻ у O`)
  const lastBond = Math.max(...bonds.map((b) => b.t0)) + 0.65
  console.assert(lastBond <= pairsDur - 0.6, `${sc.id}: клетка не успевает за шаг pairs (${lastBond.toFixed(1)} > ${pairsDur})`)

  // ---------------------------------------------------------------- схемы атомов (шаг «Строение атомов»)
  const cP = schemeAtom(S, 'P', { mode: 'valence', spec: [{ a: 90, n: 1 }, { a: 210, n: 1 }, { a: 330, n: 1 }, { a: 245, n: 1 }, { a: 295, n: 1 }] })
  const cO = schemeAtom(S, 'O', { mode: 'valence', spec: [{ a: 0, n: 1 }, { a: 90, n: 1 }, { a: 180, n: 2 }, { a: 270, n: 2 }] })
  console.assert(shellsOf('P').join() === '2,8,5' && shellsOf('O').join() === '2,6', `${sc.id}: слои P, O`)
  const SPX = -2.7, SOX = 2.7, SY = 0.35

  // ---------------------------------------------------------------- реагенты (шарики)
  const rPb = Math.min(0.56, elStyle('P').r * 0.9), rOb = Math.min(0.56, elStyle('O').r * 0.9)
  // P₄ — тетраэдр (вращается), у p2o5 — кусочек фосфора (горстка)
  const tet: Array<[number, number, number]> = [[0, 0.95, 0], [-0.9, -0.35, 0.52], [0.9, -0.35, 0.52], [0, -0.35, -1.04]]
  const heap: Vec2[] = [[0, 0], [0.98, 0], [-0.98, 0], [0.49, 0.85], [-0.49, 0.85], [0.49, -0.85], [-0.49, -0.85]]
  const pBalls: Atom[] = (empirical ? heap : tet).map((_, i) => (i === 0 ? cP.atom : S.atom('P')))
  const pSticks: Stick[] = empirical ? [] : [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]].map(([i, j]) => S.stick(pBalls[i], pBalls[j], 1))
  const dOO = 1.21 * 0.87
  const o2: Array<[Atom, Atom, Stick]> = [0, 1, 2].map((m) => {
    const a = m === 0 ? cO.atom : S.atom('O'), b = S.atom('O')
    return [a, b, S.stick(a, b, 2)]
  })
  const lP = S.label(sc.reactants[0].label ?? sc.reactants[0].f, { cls: 'muted', size: 17 })
  const lO = S.label(sc.reactants[1].label ?? sc.reactants[1].f, { cls: 'muted', size: 17 })
  const plus = S.label('+', { cls: 'big', size: 54 })
  const fx = empirical ? flash(S, { color: 0xfff2c0 }) : null
  const smoke = empirical ? puffs(S, { kind: 'smoke', color: 0xf2f2f2, n: 8, seed: 5, size: 1.4 }) : null

  // ---------------------------------------------------------------- подписи
  const unpaired5 = L3('5 неспаренных электронов', '5 ta juftlashmagan elektron', '5 unpaired electrons')
  const enP = S.label('', { size: 17, ax: 0 }), enO = S.label('', { size: 17, ax: 0 })
  const cnt = S.label('', { cls: 'tag', size: 17 })
  const form = S.label('P₄O₁₀', { size: 34, ax: 0 })
  const ratio = S.label(empirical ? 'P₄O₁₀ → P₂O₅<br>4 : 10 = 2 : 5' : '', { cls: 'tag', size: 20, ax: 0 })
  const glows: Glow[] = empirical ? [] : [0, 4, 5, 7, 10].map(() => S.glow())

  // ---------------------------------------------------------------- модель-клетка: повернуть так, чтобы P[3] смотрел на нас, P[0] — вверх
  const m0 = molModel('tb_p4o10')
  const mP = m0.atoms.map((a, i) => ({ a, i })).filter((x) => x.a.el === 'P').map((x) => x.i)
  const nb = (i: number): number[] => m0.bonds.filter((b) => b[0] === i || b[1] === i).map((b) => (b[0] === i ? b[1] : b[0]))
  const cen = [0, 1, 2].map((k) => m0.atoms.reduce((s, a) => s + a.p[k], 0) / m0.atoms.length)
  const sub3 = (p: readonly number[]): number[] => [p[0] - cen[0], p[1] - cen[1], p[2] - cen[2]]
  const nrm = (v: number[]): number[] => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return v.map((x) => x / l) }
  const dot3 = (a: number[], b: number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const zA = nrm(sub3(m0.atoms[mP[3]].p)), y0 = sub3(m0.atoms[mP[0]].p)
  const yA = nrm(y0.map((v, k) => v - dot3(y0, zA) * zA[k]))
  const xA = [yA[1] * zA[2] - yA[2] * zA[1], yA[2] * zA[0] - yA[0] * zA[2], yA[0] * zA[1] - yA[1] * zA[0]]
  const rotP = (p: readonly number[]): [number, number, number] => { const q = sub3(p); return [dot3(q, xA), dot3(q, yA), dot3(q, zA)] }
  // P плоской схемы ↔ P модели: 0 и 3 — заданы, 1 — левый из оставшихся
  const rest = [mP[1], mP[2]].sort((a, b) => rotP(m0.atoms[a].p)[0] - rotP(m0.atoms[b].p)[0])
  const mapP = [mP[0], rest[0], rest[1], mP[3]]
  const mapAll: number[] = [...mapP]
  EDGES.forEach(([i, j]) => {
    const o = nb(mapP[i]).find((x) => m0.atoms[x].el === 'O' && nb(x).includes(mapP[j]))
    console.assert(o !== undefined, `${sc.id}: мостик P${i}–P${j} в модели`)
    mapAll.push(o ?? 0)
  })
  for (let p = 0; p < 4; p++) {
    const o = nb(mapP[p]).find((x) => m0.atoms[x].el === 'O' && nb(x).length === 1)
    console.assert(o !== undefined, `${sc.id}: вершина P${p} в модели`)
    mapAll.push(o ?? 0)
  }
  console.assert(new Set(mapAll).size === 14, `${sc.id}: клетка ↔ модель — 14 разных атомов`)
  const spec: ModelSpec = {
    atoms: mapAll.map((mi) => ({ el: m0.atoms[mi].el, p: rotP(m0.atoms[mi].p) })),
    bonds: m0.bonds.map(([i, j, o]) => [mapAll.indexOf(i), mapAll.indexOf(j), o || 1] as [number, number, number]),
  }
  const rM = atoms.map((_, i) => elStyle(i < 4 ? 'P' : 'O').r * 0.8)
  const tm = toModel(S, atoms, spec, { r: rM, angle: false })
  // ракурс клетки — где шарики меньше всего закрывают друг друга (О5: «клубок» на шаге «Молекула-клетка»); покачивание
  // ±0,2 рад вокруг него; P важнее O
  const BV = bestView(spec.atoms.map((a, i) => ({ p: a.p, r: rM[i] })), { pitch: [-0.75, 0.75], sway: 0.2, w: atoms.map((_, i) => (i < 4 ? 2 : 1)) })
  const ZM = clamp(2.9 / m0.R, 0.9, 1.6)
  const MC = [0, 0.05, 0]
  // итог (О5): все клетки в том же ракурсе, что на шаге «Молекула-клетка» (видны все четыре P), блок лицом к нам и
  // лишь покачивается; средняя клетка — крупно в фокусе с подписями P, соседи приглушены; рядом — белый порошок (О1)
  const crystal = molecularCrystal(S, { ...m0, atoms: m0.atoms.map((a) => ({ ...a, p: rotP(a.p) })) }, { packing: 'cages', dims: [3, 1, 1], gap: -0.3, rot: [BV.yaw, BV.pitch, 0], view: sway(0, 0, 0.12), labelEl: 'P' })
  const hlCage = crystal.hlCenter
  const powder = sample(S, { shape: 'heap', tint: 'white', size: 1.3 })

  // ---------------------------------------------------------------- кадр
  const hiI = [0, 4, 5, 10] // P0 и его O: мостики P0–P1, P0–P2 и вершина (у мостика к центру δ не помещается — пары рядом)
  // δ — в самом широком свободном промежутке между связями и неподелёнными парами атома
  const dqDirs = hiI.map((i) => {
    const angs = bonds.filter((b) => b.p === i || b.o === i).map((b) => (b.p === i ? dirTo(b.p, b.o) : dirTo(b.o, b.p)))
    if (i >= 4) angs.push(...oInfo[i - 4].loneDir)
    // справа от P0 и от O на вершине — значения ЭО
    if (i === 0) angs.push(330, 345)
    if (i === 10) angs.push(0, 340)
    let best = 0, bs = -1
    for (let d = 0; d < 360; d += 5) {
      const m = Math.min(...angs.map((a) => Math.abs((((a - d) % 360) + 540) % 360 - 180)))
      if (m > bs + 0.01) { bs = m; best = d }
    }
    return best
  })
  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const kS = T.seg(t, 'shells', 0, 1.4), kF = T.seg(t, 'pairs', 0.2, 1.1), kM = T.seg(t, 'shape', 0, 1.4), kG = T.seg(t, 'final', 0, 1.4)
      const off = 1 - T.seg(t, 'shape', 0, 0.8)
      S.view.zoom = lerp(lerp(lerp(lerp(1.25, 1.15, kS), ZF, kF), ZM, kM), FIT.zoom, kG)
      const tl = T.local(t, 'shape')
      const yaw = BV.yaw + 0.2 * Math.sin(Math.max(0, tl - 1.2) * 0.55), pitch = BV.pitch

      // --- реагенты
      const aP = T.seg(t, 'reactants', 0.1, 0.9), aO = T.seg(t, 'reactants', 0.7, 1.5), fade = 1 - T.seg(t, 'shells', 0, 0.7)
      const PC: Vec2 = [-3.6, 0.2]
      const spin = 0.35 * t
      // тетраэдр видно чуть сверху (≈ 29°): при любом повороте все четыре P видны (сбоку два шарика основания
      // закрывали друг друга — «тетраэдр из трёх атомов»)
      const tp = 0.5, ctp = Math.cos(tp), stp = Math.sin(tp)
      pBalls.forEach((b, i) => {
        if (b === cP.atom) return
        let x: number, y: number, z = 0
        if (empirical) { x = PC[0] + heap[i][0]; y = PC[1] + heap[i][1] } else {
          const q = tet[i], c = Math.cos(spin), s = Math.sin(spin), zz = -q[0] * s + q[2] * c
          x = PC[0] + (q[0] * c + q[2] * s) * 1.05; y = PC[1] + (q[1] * ctp - zz * stp) * 1.05; z = (q[1] * stp + zz * ctp) * 1.05
        }
        b.at(x - 1.0 * (1 - fade), y, z).set({ a: aP * fade }); b.r = rPb
      })
      for (const s of pSticks) s.a = aP * (1 - T.seg(t, 'shells', 0, 0.5))
      const p0: Vec2 = empirical ? [PC[0] + heap[0][0], PC[1] + heap[0][1]] : (() => {
        const q = tet[0], c = Math.cos(spin * (1 - kS)), s = Math.sin(spin * (1 - kS)), zz = -q[0] * s + q[2] * c
        return [PC[0] + (q[0] * c + q[2] * s) * 1.05, PC[1] + (q[1] * ctp - zz * stp) * 1.05] as Vec2
      })()
      const OC: Vec2 = [3.4, 0.2]
      o2.forEach(([a, b, st], m) => {
        const y = OC[1] + (1 - m) * 1.45, x = OC[0] + (m % 2 ? 0.55 : 0)
        if (m > 0) a.at(x - dOO / 2 + 1.0 * (1 - fade), y).set({ a: aO * fade })
        b.at(x + dOO / 2 + 1.0 * (1 - fade), y).set({ a: aO * fade }); b.r = rOb
        if (m > 0) a.r = rOb
        st.a = aO * (1 - T.seg(t, 'shells', 0, 0.5))
      })
      const o0: Vec2 = [OC[0] - dOO / 2, OC[1] + 1.45]
      lP.x = PC[0]; lP.y = PC[1] - 1.75; lP.a = T.win(t, 'reactants', 1.0, 1.6, 5.4, 5.8)
      lO.x = OC[0] + 0.3; lO.y = OC[1] - 2.25; lO.a = T.win(t, 'reactants', 1.6, 2.2, 5.4, 5.8)
      plus.x = 0; plus.y = 0.2; plus.a = T.win(t, 'reactants', 1.2, 1.7, 5.4, 5.8)
      fx?.pose({ x: PC[0], y: PC[1], f: T.win(t, 'reactants', 2.3, 2.6, 3.4, 4.2), size: 4.2 })

      // --- схемы P и O; пара P распаривается
      const kOut = T.seg(t, 'pairs', 0, 0.7)
      const vS = kS * (1 - kOut)
      cP.at(lerp(p0[0], SPX, kS), lerp(p0[1], SY, kS)).view(vS, kS > 0 ? 1 - kOut : aP)
      cO.at(lerp(o0[0], SOX, kS), lerp(o0[1], SY, kS)).view(vS, kS > 0 ? 1 - kOut : aO)
      if (kS === 0) { cP.atom.r = rPb; cO.atom.r = rOb }
      const kEx = T.seg(t, 'shells', 3.3, 4.1), dd = (0.15 / cP.R) * 180 / Math.PI
      cP.es[3].ang = rad(lerp(270 - dd, 245, kEx)); cP.es[4].ang = rad(lerp(270 + dd, 295, kEx))
      cP.es[3].go(cP.eA); cP.es[4].go(cP.eA)
      cP.hot(T.pulse(t, 'shells', 2.6, 4.4)); cO.hot(T.pulse(t, 'shells', 4.0, 5.6))
      cP.hot(T.pulse(t, 'shells', 3.1, 4.6), [3, 4])
      const wS = win(t, at('shells', 2.0), at('shells', 2.6), at('pairs', 0.1), at('pairs', 0.5))
      cP.sub(0, labelShells(S, [2, 8, 5], kEx > 0.5 ? unpaired5 : P.outer(5)), wS)
      cO.sub(0, labelShells(S, [2, 6], P.outer(6)), wS)

      // --- клетка на плоскости
      const aF = kF * off
      atoms.forEach((A, i) => {
        if (i < 4) { A.at(flat[i][0], flat[i][1]); A.set({ a: aF }); A.r = rP; return }
        const o = oInfo[i - 4], k = T.seg(t, 'pairs', o.t0, o.t0 + 0.8)
        const e = k * k * (3 - 2 * k)
        A.at(lerp(o.from[0], o.at[0], e), lerp(o.from[1], o.at[1], e)); A.set({ a: k * off }); A.r = rO
      })
      EDGES.forEach((_, k) => { links[k].a = aF * 0.55 * (1 - T.seg(t, 'pairs', oInfo[k].t0 + 0.5, oInfo[k].t0 + 1.0)) })
      // электроны: свои у атома по Льюису → в общую пару на связи (пара у одинарной — поперёк связи; у двойной — две)
      const shiftK = T.seg(t, 'polar', 1.1, 2.3) * 0.22
      const lew = (A: Atom, deg: number, r: number): Vec2 => [A.x + Math.cos(rad(deg)) * r, A.y + Math.sin(rad(deg)) * r]
      const spread = (b: Bond, i: number): number => (b.order === 2 ? (i ? -24 : 24) : 0)
      for (const b of bonds) {
        const A = atoms[b.p], O = atoms[b.o], d = dirTo(b.p, b.o)
        const ux = Math.cos(rad(d)), uy = Math.sin(rad(d)), nx = -uy, ny = ux
        const L = Math.hypot(O.x - A.x, O.y - A.y), mx = A.x + ux * (L / 2 + shiftK), my = A.y + uy * (L / 2 + shiftK)
        const k = T.seg(t, 'pairs', b.t0 - 0.1, b.t0 + 0.6), e = k * k * (3 - 2 * k)
        const oa = A.a > 0 ? 1 : 0
        b.ep.forEach((el, i) => {
          const h = lew(A, d + spread(b, i), 0.66), along = b.order === 2 ? (i ? 0.19 : -0.19) : 0, side = b.order === 2 && i ? -1 : 1
          const q: Vec2 = [mx + ux * along + nx * 0.12 * side, my + uy * along + ny * 0.12 * side]
          el.x = lerp(h[0], q[0], e); el.y = lerp(h[1], q[1], e); el.a = aF * oa
        })
        b.eo.forEach((el, i) => {
          const h = lew(O, d + 180 - spread(b, i), 0.58), along = b.order === 2 ? (i ? 0.19 : -0.19) : 0, side = b.order === 2 && i ? 1 : -1
          const q: Vec2 = [mx + ux * along + nx * 0.12 * side, my + uy * along + ny * 0.12 * side]
          el.x = lerp(h[0], q[0], e); el.y = lerp(h[1], q[1], e); el.a = O.a
        })
        b.cap.forEach((c, i) => {
          const along = b.order === 2 ? (i ? 0.19 : -0.19) : 0
          c.x = mx + ux * along; c.y = my + uy * along; c.rot = rad(d); c.a = seg(e, 0.6, 1) * off
        })
        b.stick.a = seg(e, 0.7, 1) * off * 0.85
      }
      oInfo.forEach((o, k) => {
        const O = atoms[4 + k]
        o.lone.forEach((pr, j) => {
          const dg = o.loneDir[j], c = lew(O, dg, 0.58), px = -Math.sin(rad(dg)) * 0.12, py = Math.cos(rad(dg)) * 0.12
          pr[0].x = c[0] + px; pr[0].y = c[1] + py; pr[1].x = c[0] - px; pr[1].y = c[1] - py
          pr[0].a = pr[1].a = O.a
        })
      })
      // счёт после клетки: у P — 5 общих пар, у O — 8 электронов
      cnt.html = L3('у каждого P — 5 общих пар · у каждого O — 8 электронов', 'har bir P da 5 ta umumiy juft · har bir O da 8 elektron',
        'each P: 5 shared pairs · each O: 8 electrons')
      cnt.x = 0; cnt.y = CY - RP / 2 - 2.05; cnt.a = win(t, at('pairs', lastBond + 0.1), at('pairs', lastBond + 0.6), at('polar', -0.3), at('polar', 0))
      const hl = T.pulse(t, 'pairs', lastBond, lastBond + 1.4) * 0.8
      for (const b of bonds) [...b.ep, ...b.eo].forEach((e) => { e.hot = hl })

      // --- полярность: δ у верхнего P и его кислородов, ЭО рядом
      const dq = T.seg(t, 'polar', 2.0, 2.6) * off
      hiI.forEach((i, n) => { const A = atoms[i]; A.dq = i < 4 ? 'δ+' : 'δ−'; A.dqA = dq * (1 - kM); A.dqDir = dqDirs[n] })
      const wEN = T.win(t, 'polar', 0.5, 1.1, T.dur('polar') - 0.3, T.dur('polar'))
      enP.html = `<b>${num(S, en('P').toFixed(2).replace('.', ','))}</b> <span class="s">${S.tr(P.en())}</span>`
      enO.html = `<b>${num(S, en('O').toFixed(2).replace('.', ','))}</b>`
      enP.x = flat[0][0] + 0.65; enP.y = flat[0][1] - 0.35; enP.a = wEN
      enO.x = flat[10][0] + 0.55; enO.y = flat[10][1] - 0.3; enO.a = wEN

      // --- клетка в 3D
      if (kM > 0) tm.frame(kM, { c: MC, yaw, pitch, a: 1 - T.seg(t, 'final', 0.1, 0.8) })
      if (kM > 0) for (const A of atoms) A.a = Math.max(A.a, kM) * (1 - T.seg(t, 'final', 0.1, 0.8))
      form.x = MC[0] + m0.R * 0.85 + 0.3; form.y = MC[1] - 0.2
      form.a = win(t, at('shape', 1.6), at('shape', 2.2), at('final', -0.3), at('final', 0.1)) * (empirical ? 1 - T.seg(t, 'shape', 3.0, 3.5) : 1)
      ratio.x = MC[0] + m0.R * 0.85 + 0.3; ratio.y = MC[1] - 0.2; ratio.a = empirical ? win(t, at('shape', 3.3), at('shape', 3.9), at('final', -0.3), at('final', 0.1)) : 0
      glows.forEach((g, n) => {
        const A = atoms[[0, 4, 5, 7, 10][n]]
        g.x = A.x; g.y = A.y; g.z = A.z - 0.3; g.s = n ? 1.3 : 1.6; g.a = 0.5 * T.win(t, 'shape', 2.6, 3.2, T.dur('shape') - 0.6, T.dur('shape')) * (1 - kG)
      })

      // --- итог: белые кристаллы из клеток (у P₂O₅ ещё белый дым)
      if (kG > 0) {
        const hlK = T.seg(t, 'final', 1.6, 2.4)
        crystal.pose({ c: FIT.c, ...crystal.turn(T.local(t, 'final')), a: T.seg(t, 'final', 0.15, 1.2), grow: T.lin(t, 'final', 0.2, 1.8), hl: hlK, hlParts: [hlCage], dim: 0.4, labels: 0 })
      }
      powder.pose({ x: 9.05, y: -2.1, k: T.seg(t, 'final', 1.4, 2.2), t })
      smoke?.pose({ x: 0, y: -2.6, t: T.local(t, 'final'), k: T.win(t, 'final', 1.6, 2.4, T.dur('final') + 1, T.dur('final') + 2), w: 8, h: 3.6 })
    },
  }
}
