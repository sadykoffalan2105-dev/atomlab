// Ветки архетипа simpleFromAtoms для многоатомных простых веществ (G01): тетраэдр P₄, кольцо-корона S₈ и озон O₃.
// P₄ и S₈ («у атомов показан только внешний слой»): схема одного атома → атомы-шарики с внешними электронами точками
// (по Льюису) на плоскости — плоскость = проекция настоящей модели карточки; общие пары встают по одной (у P₄ — сначала
// треугольник 0-1-2, затем четвёртый атом «поднимается» в середину; у S₈ восьмая пара замыкает кольцо) → модель
// (тетраэдр 60° / корона 108°), неподелённые пары лепестками → молекулярный кристалл.
// O₃: разряд разбивает O₂ → свободный атом подходит к молекуле O₂ (полные схемы) → у акцептора два неспаренных
// спариваются (место), пара донора уезжает целиком (донорно-акцепторная) → уголок 117° → «3 O₂ → 2 O₃» → голубой газ.
import { P, clamp, elStyle, lerp, rad, rot3, tintColor, win } from '../engine'
import type { Atom, Cap, Electron, L10n, Scenario, SceneRuntime, Stage, Timeline, Vec2 } from '../engine'
import { labelComplete, labelLack, labelOuter, schemeAtom } from '../acts/atoms'
import { dativePair, lonePetals, sharedPairs, toModel } from '../acts/covalent'
import type { LonePetals, ModelSpec } from '../acts/covalent'
import { sparkFlash } from '../acts/energy'
import { ozonizer } from '../acts/props2'
import { FIT, gas, molModel, molecularCrystal, overlapScore } from '../structures'
import type { MolModel } from '../structures'
import { orientModel } from './covalentFromElements'

const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
type V3 = [number, number, number]
const sub3 = (a: readonly number[], b: readonly number[]): number[] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot3 = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const nrm3 = (a: readonly number[]): number[] => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const crs3 = (a: readonly number[], b: readonly number[]): number[] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const wrap = (d: number): number => ((d % 360) + 540) % 360 - 180
const rotZ = (p: readonly number[], a: number): V3 => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]]

export function buildMulti(S: Stage, sc: Scenario, T: Timeline): SceneRuntime {
  const shape = (sc.focus as { shape: string }).shape
  if (shape === 'bent') return buildOzone(S, sc, T)
  return buildLewisRing(S, sc, T, shape === 'crown')
}

// ================================================================ P₄ и S₈: внешние электроны точками
function buildLewisRing(S: Stage, sc: Scenario, T: Timeline, crown: boolean): SceneRuntime {
  const f = sc.focus as { atom: { el: string; shells: number[]; n: number }; bonds: Array<[number, number, number]>; angle: number }
  const el = f.atom.el, sh = f.atom.shells, nOut = sh[sh.length - 1], n = f.atom.n
  const at = T.at
  // ---------------------------------------------------------------- модель карточки, повёрнутая «к нам»
  const m0 = molModel(sc.id)
  console.assert(m0.atoms.length === n && m0.bonds.length === f.bonds.length, `${sc.id}: в модели ${m0.atoms.length} атомов, ${m0.bonds.length} связей`)
  const cen = [0, 1, 2].map((k) => m0.atoms.reduce((s, a) => s + a.p[k], 0) / n)
  const nb = (i: number): number[] => m0.bonds.filter((b) => b[0] === i || b[1] === i).map((b) => (b[0] === i ? b[1] : b[0]))
  // порядок атомов: S₈ — по кольцу; P₄ — как в карточке (3 — вершина к нам)
  const ord: number[] = [0]
  if (crown) while (ord.length < n) { const last = ord[ord.length - 1], nx = nb(last).find((j) => !ord.includes(j)); if (nx === undefined) break; ord.push(nx) }
  else ord.push(1, 2, 3)
  console.assert(ord.length === n, `${sc.id}: обход кольца`)
  let zA: number[], yA: number[]
  if (crown) {
    let nn = [0, 0, 0]
    for (let i = 0; i < n; i++) { const a = sub3(m0.atoms[ord[i]].p, cen), b = sub3(m0.atoms[ord[(i + 1) % n]].p, cen); const c = crs3(a, b); nn = [nn[0] + c[0], nn[1] + c[1], nn[2] + c[2]] }
    zA = nrm3(nn); const a0 = sub3(m0.atoms[ord[0]].p, cen); yA = nrm3(sub3(a0, zA.map((z) => z * dot3(a0, zA))))
  } else {
    zA = nrm3(sub3(m0.atoms[ord[3]].p, cen))
    const mid = [0, 1, 2].map((k) => (m0.atoms[ord[0]].p[k] + m0.atoms[ord[1]].p[k]) / 2 - cen[k])
    yA = nrm3(sub3(mid, zA.map((z) => z * dot3(mid, zA))))
  }
  const xA = crs3(yA, zA)
  const rotP = (p: readonly number[]): V3 => { const q = sub3(p, cen); return [dot3(q, xA), dot3(q, yA), dot3(q, zA)] }
  const MP: V3[] = ord.map((i) => rotP(m0.atoms[i].p))
  const bonds: Array<[number, number]> = f.bonds.map(([i, j]) => [i, j])
  // S₈: «корона» сбоку — вид чуть выше плоскости кольца (12–26°), зигзаг «4 вверх / 4 вниз»; поворот кольца в своей
  // плоскости (psi) и наклон подобраны так, чтобы передние и задние атомы не закрывали друг друга (О5). Схема на
  // плоскости — та же (без psi); модель доворачивается на psi при переходе
  let cPsi = 0, cPitch = 0.85
  if (crown) {
    const rr = elStyle(el).r * 0.72
    let bs = Infinity
    for (let ps = 0; ps < 45; ps += 1.5) for (const sg of [1, -1]) for (let e = 12; e <= 26; e += 2) {
      const pt = sg * rad(90 - e), B = MP.map((p) => ({ p: rotZ(p, rad(ps)), r: rr }))
      const sco = Math.max(overlapScore(B, -0.12, pt), overlapScore(B, 0.12, pt)) + 0.001 * e
      if (sco < bs - 1e-9) { bs = sco; cPsi = rad(ps); cPitch = pt }
    }
  }
  const MPm: V3[] = MP.map((p) => rotZ(p, cPsi))
  // связи модели — в нашей нумерации (по ord)
  const spec: ModelSpec = {
    atoms: MPm.map((p) => ({ el, p })),
    bonds: m0.bonds.map(([i, j, o]) => [ord.indexOf(i), ord.indexOf(j), o || 1] as [number, number, number]),
    angle: { c: crown ? 1 : 3, p: crown ? 0 : 0, q: crown ? 2 : 1, deg: f.angle, text: String(f.angle) },
  }
  console.assert(bonds.every(([i, j]) => spec.bonds.some((b) => (b[0] === i && b[1] === j) || (b[0] === j && b[1] === i))), `${sc.id}: связи сценария = связи модели`)
  // плоскость: проекция модели (вид «сверху» по оси кольца / по оси вершины), масштаб — связь ≈ 2,5
  const bl = Math.hypot(...sub3(MP[bonds[0][0]], MP[bonds[0][1]]))
  const FS = (crown ? 2.8 : 3.9) / bl, CY = crown ? -0.15 : -0.1
  const flat: Vec2[] = MP.map((p) => [p[0] * FS * (crown ? 1 : 1), p[1] * FS + CY])
  // S₈ до замыкания — подкова (между 7 и 0 щель), P₄ — вершина 3 сначала вверху
  const ringA = flat.map((p) => Math.atan2(p[1] - CY, p[0]) * 180 / Math.PI), ringR = flat.map((p) => Math.hypot(p[0], p[1] - CY))
  const openPos = (i: number): Vec2 => {
    if (!crown) return i === 3 ? [5.2, CY + 0.4] : flat[i]
    const a = ringA[0] + wrap(ringA[i] - ringA[0]) * 0.86 - 22
    return [Math.cos(rad(a)) * ringR[i] * 1.05, CY + Math.sin(rad(a)) * ringR[i] * 1.05]
  }

  // ---------------------------------------------------------------- атомы-шарики, электроны точками
  const balls: Atom[] = flat.map(() => S.atom(el, { mode: 'ball' }))
  const rB = 0.44
  const eB: Electron[][] = bonds.map(() => [S.electron(), S.electron()]) // [у i, у j]
  const capB: Cap[] = bonds.map(() => S.cap())
  const deg = (i: number): number => bonds.filter((b) => b[0] === i || b[1] === i).length
  const loneN = flat.map((_, i) => (nOut - deg(i)) / 2)
  console.assert(loneN.every((x) => x === (crown ? 2 : 1)), `${sc.id}: неподелённых пар у атома ${loneN.join()}`)
  const eL: Electron[][][] = loneN.map((k) => Array.from({ length: k }, () => [S.electron(), S.electron()]))
  // расписание пар
  const pD = T.dur('pair')
  const tB: number[] = crown ? bonds.map((_, k) => (k < n - 1 ? 1.0 + 0.6 * k : 1.0 + 0.6 * (n - 2) + 1.2)) : [1.0, 1.6, 2.2, 3.8, 4.4, 5.0]
  if (crown) {
    // кольцо: связи по порядку 0-1, 1-2 … 6-7, последняя 7-0
    const want = bonds.map(([i, j]) => (Math.min(i, j) === 0 && Math.max(i, j) === n - 1 ? n - 1 : Math.min(i, j)))
    console.assert(new Set(want).size === n, `${sc.id}: связи кольца`)
    tB.splice(0, tB.length, ...want.map((k) => (k < n - 1 ? 1.0 + 0.6 * k : 1.0 + 0.6 * (n - 2) + 1.2)))
  } else {
    // P₄: сначала треугольник 0-1-2, потом связи с вершиной 3
    const isApex = bonds.map(([i, j]) => i === 3 || j === 3)
    let a = 0, b = 0
    tB.splice(0, tB.length, ...isApex.map((x) => (x ? 3.8 + 0.6 * b++ : 1.0 + 0.6 * a++)))
  }
  const tDone = Math.max(...tB) + 0.8
  console.assert(tDone <= pD - 0.9, `${sc.id}: пары не успевают за шаг pair`)
  const tClose = crown ? Math.max(...tB) - 0.6 : 2.6

  // ---------------------------------------------------------------- схема одного атома (шаг atom)
  const X = schemeAtom(S, el, { mode: 'full' })
  const count8 = S.label(L3('у каждого атома 8 внешних электронов', 'har bir atomda 8 ta tashqi elektron', 'each atom has 8 outer electrons'), { cls: 'tag', size: 17 })
  // модель
  const tm = toModel(S, balls, spec, { angle: !crown, r: elStyle(el).r * (crown ? 0.72 : 0.9) })
  // у короны дуга налезает на атомы — угол подписью под моделью (как в эталоне CO₂)
  const angLab = crown ? S.label(P.angle(`${el}–${el}–${el}`, String(f.angle)), { cls: 'tag', size: 20 }) : null
  const ZM = clamp((crown ? 2.5 : 2.7) / Math.max(...MP.map((p) => Math.hypot(p[0], p[1], p[2]))), 0.85, 1.6)
  // P₄: вид, где все четыре атома видны раздельно (поиск по сетке), и ещё наклон для объёма
  let vYaw = 0, vPitch = 0.35
  if (!crown) {
    let best = -1
    for (let a = 0; a < 72; a++) for (let b = -24; b <= 24; b++) {
      const yw = (a * Math.PI) / 36, pt = (b * Math.PI) / 48, q = MP.map((p) => rot3(p, yw, pt))
      let m = 1e9
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) m = Math.min(m, Math.hypot(q[i][0] - q[j][0], q[i][1] - q[j][1]))
      if (m > best + 1e-6) { best = m; vYaw = yw; vPitch = pt }
    }
    vPitch += 0.3
  }
  const petals: LonePetals[] = (crown ? [0] : [0, 1, 2, 3]).map((i) => lonePetals(S, {
    atom: balls[i], dirs: crown ? [[MPm[i][0], MPm[i][1], MPm[i][2] + 0.6], [MPm[i][0], MPm[i][1], MPm[i][2] - 0.6]] : [MP[i]],
    es: eL[i],
  }))
  // P₄ — молекулярный кристалл (шары, вращение); S₈ — «стопки корон» (ревью О5): та же корона сбоку, что на шаге
  // «Кольцо в форме короны» (вид подобран без закрытых атомов), две стопки по три, лёгкое покачивание
  const crystal = crown ? null : molecularCrystal(S, m0, { packing: 'spheres' })
  const NST = 2, NLV = 3
  // вид — тот же, что у одной короны на шагах «корона» и «молекула» (школьник узнаёт её в стопке)
  const sPitch = cPitch
  const P0 = MPm.map((p) => rot3(p, 0, sPitch))
  const bx = [Math.min(...P0.map((p) => p[0])), Math.max(...P0.map((p) => p[0]))], by = [Math.min(...P0.map((p) => p[1])), Math.max(...P0.map((p) => p[1]))]
  // масштаб: корона ≤ 3,4 ед. в ширину; три короны с шариками (как у модели) и зазором 0,3 — в рабочей зоне (|y| ≤ FIT.boxV)
  const rM = elStyle(el).r * 0.72
  const csc = Math.min(3.4 / (bx[1] - bx[0]), (2 * FIT.boxV - 0.2 - (NLV - 1) * 0.3) / (NLV * (by[1] - by[0] + 2 * rM)))
  const rC = rM * csc, CW = (bx[1] - bx[0]) * csc, CH = (by[1] - by[0]) * csc
  const DX = CW + 2 * rC + 0.8, DY = CH + 2 * rC + 0.3, pc = [(bx[0] + bx[1]) / 2, (by[0] + by[1]) / 2]
  console.assert(!crown || (NLV * DY - 0.3 <= 2 * FIT.boxV + 1e-6 && NST * DX < 2 * FIT.boxH), `${sc.id}: стопки корон не влезают в кадр`)
  const crowns = crown ? Array.from({ length: NST * NLV }, () => {
    const at = MPm.map(() => S.atom(el))
    return { at, st: spec.bonds.map(([i, j]) => S.stick(at[i], at[j], 1)) }
  }) : []
  const fin = sc.final as { tint?: string }
  const glowGreen = !crown ? S.glow(0x9dffb0) : null
  const ZF = 1.0

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const kS = T.seg(t, 'atom', 1.0, 2.2), kMeet = T.seg(t, 'meet', 0, 1.2), kM = T.seg(t, 'nonpolar', 0, 1.4), kG = T.seg(t, 'final', 0, 1.4)
      const off = 1 - T.seg(t, 'nonpolar', 0, 0.8)
      S.view.zoom = lerp(lerp(lerp(lerp(1.5, 1.15, kS), ZF, kMeet), ZM, kM), FIT.zoom, kG)
      // --- схема одного атома: шарик → схема → уезжает в атом 0 и гаснет
      X.at(lerp(0, flat[0][0], kMeet), lerp(0.3, flat[0][1], kMeet)).view(kS * (1 - kMeet), T.seg(t, 'atom', 0.1, 0.9) * (1 - kMeet))
      X.hot(T.pulse(t, 'atom', 3.0, 4.8))
      X.sub(0, t < at('atom', 3.65) ? labelOuter(S, sh) : labelLack(S, sh), Math.max(win(t, at('atom', 2.4), at('atom', 3.0), at('atom', 3.4), at('atom', 3.7)), win(t, at('atom', 3.8), at('atom', 4.2), at('atom', T.dur('atom') - 0.4), at('meet', 0.2))))
      // --- атомы на плоскости
      const kClose = T.seg(t, 'pair', tClose, tClose + 0.8)
      const pos: Vec2[] = flat.map((p, i) => {
        const o = openPos(i)
        const k = crown ? kClose : i === 3 ? T.seg(t, 'pair', 2.6, 3.6) : 1
        return [lerp(o[0], p[0], k), lerp(o[1], p[1], k)]
      })
      const aIn = (i: number): number => T.seg(t, 'meet', 0.6 + 0.12 * i, 1.4 + 0.12 * i)
      balls.forEach((B, i) => {
        // всегда с места на схеме: кадр — функция t (Stage.reset() обнуляет места), переход в модель — от схемы, а не из центра
        B.at(pos[i][0], pos[i][1], 0); B.r = rB
        B.set({ a: Math.max(aIn(i) * off, kM) * (1 - T.seg(t, 'final', 0.1, 0.8)) })
      })
      const dirOf = (i: number, j: number): number => Math.atan2(pos[j][1] - pos[i][1], pos[j][0] - pos[i][0]) * 180 / Math.PI
      const hotSeen = T.pulse(t, 'meet', 2.4, 4.4), hotCnt = T.pulse(t, 'pair', tDone + 0.1, tDone + 1.4) * 0.85
      bonds.forEach(([i, j], k) => {
        const d = dirOf(i, j), ux = Math.cos(rad(d)), uy = Math.sin(rad(d))
        const mx = (pos[i][0] + pos[j][0]) / 2, my = (pos[i][1] + pos[j][1]) / 2
        const kk = T.seg(t, 'pair', tB[k], tB[k] + 0.8), e = kk * kk * (3 - 2 * kk)
        const hi: Vec2 = [pos[i][0] + ux * 0.66, pos[i][1] + uy * 0.66], hj: Vec2 = [pos[j][0] - ux * 0.66, pos[j][1] - uy * 0.66]
        const ea = eB[k][0], eb = eB[k][1]
        ea.x = lerp(hi[0], mx - uy * 0.13, e); ea.y = lerp(hi[1], my + ux * 0.13, e)
        eb.x = lerp(hj[0], mx + uy * 0.13, e); eb.y = lerp(hj[1], my - ux * 0.13, e)
        ea.a = aIn(i) * off; eb.a = aIn(j) * off
        ea.hot = eb.hot = Math.max(hotSeen * (1 - e), win(t, at('pair', tB[k] - 0.3), at('pair', tB[k]), at('pair', tB[k] + 0.8), at('pair', tB[k] + 1.3)), hotCnt)
        capB[k].x = mx; capB[k].y = my; capB[k].rot = rad(d); capB[k].a = T.seg(t, 'pair', tB[k] + 0.6, tB[k] + 1.0) * off
      })
      // неподелённые пары — в самом широком промежутке между связями
      eL.forEach((prs, i) => {
        const angs = bonds.filter((b) => b[0] === i || b[1] === i).map((b) => dirOf(i, b[0] === i ? b[1] : b[0]))
        let best = 90, gap = -1
        const s = angs.map((a) => ((a % 360) + 360) % 360).sort((a, b) => a - b)
        s.forEach((a, q) => { const nx = q + 1 < s.length ? s[q + 1] : s[0] + 360; if (nx - a > gap) { gap = nx - a; best = a + gap / 2 } })
        const step = Math.min(70, gap / (prs.length + 1))
        prs.forEach((pr, q) => {
          const dg = best + (q - (prs.length - 1) / 2) * step, c: Vec2 = [pos[i][0] + Math.cos(rad(dg)) * 0.62, pos[i][1] + Math.sin(rad(dg)) * 0.62]
          const px = -Math.sin(rad(dg)) * 0.12, py = Math.cos(rad(dg)) * 0.12
          pr[0].x = c[0] + px; pr[0].y = c[1] + py; pr[1].x = c[0] - px; pr[1].y = c[1] - py
          pr[0].a = pr[1].a = aIn(i) * off; pr[0].hot = pr[1].hot = hotCnt
        })
      })
      count8.x = 0; count8.y = CY - Math.max(...ringR) - 1.15; count8.a = win(t, at('pair', tDone + 0.1), at('pair', tDone + 0.6), at('nonpolar', -0.3), at('nonpolar', 0))

      // --- модель: P₄ — тетраэдр (60°, связи «дрожат»), S₈ — корона сбоку (108°)
      const tl = T.local(t, 'nonpolar') + (t >= at('molecule') ? T.dur('nonpolar') + T.local(t, 'molecule') : 0)
      // корона: сначала сверху (восьмиугольник, все 8 видны), затем поворот к виду сбоку
      const pitch = crown ? lerp(0, cPitch, T.seg(t, 'nonpolar', 1.0, 2.8)) + 0.04 * Math.sin(tl * 0.4) : vPitch
      const yaw = crown ? 0.12 * Math.sin(tl * 0.35) : vYaw + 0.3 * Math.sin(Math.max(0, tl - 1.2) * 0.45)
      const tremble = !crown ? 0.025 * Math.sin(t * 23) * T.win(t, 'nonpolar', 2.6, 3.0, 4.6, 5.2) : 0
      if (kM > 0) tm.frame(kM, { c: [tremble, 0.15, 0], yaw, pitch, a: 1 - T.seg(t, 'final', 0.1, 0.8), angle: T.win(t, 'nonpolar', 1.8, 2.4, T.dur('nonpolar') - 0.3, T.dur('nonpolar')) })
      if (angLab) { angLab.x = 0; angLab.y = -2.2; angLab.a = T.win(t, 'nonpolar', 2.0, 2.6, T.dur('nonpolar') - 0.3, T.dur('nonpolar')) }
      const kPet = T.win(t, 'molecule', 0.6, 1.4, T.dur('molecule') - 0.3, T.dur('molecule') + 0.2)
      petals.forEach((p) => p.frame(kM > 0 ? kPet : 0, { yaw, pitch, a: kPet }))
      // --- итог
      if (kG > 0 && crystal) crystal.pose({ c: FIT.c, ...crystal.turn(T.local(t, 'final')), a: T.seg(t, 'final', 0.15, 1.2), grow: T.lin(t, 'final', 0.2, 1.8) })
      if (kG > 0 && crowns.length) {
        // короны появляются по очереди снизу вверх, стопка за стопкой
        const yawC = 0.1 * Math.sin(T.local(t, 'final') * 0.35)
        crowns.forEach((c, q) => {
          const st = q % NST, lv = Math.floor(q / NST)
          const cx = FIT.c[0] + (st - (NST - 1) / 2) * DX, cy = FIT.c[1] + (lv - (NLV - 1) / 2) * DY
          const a = T.seg(t, 'final', 0.3 + 0.14 * (lv * NST + st), 0.9 + 0.14 * (lv * NST + st))
          c.at.forEach((A, i) => {
            const p = rot3(MPm[i], yawC, sPitch)
            A.at(cx + (p[0] - pc[0]) * csc, cy + (p[1] - pc[1]) * csc, p[2] * csc).set({ a, r: rC * lerp(0.75, 1, a), labA: 0 })
          })
          for (const sk of c.st) sk.a = a
        })
      }
      if (fin.tint && fin.tint !== 'white') { S.tint.color = tintColor(fin.tint); S.tint.a = 0.16 * kG }
      if (glowGreen) { glowGreen.x = 0; glowGreen.y = 0.2; glowGreen.z = -2; glowGreen.s = 9; glowGreen.a = 0.28 * T.win(t, 'final', 2.4, 3.2, T.dur('final') + 1, T.dur('final') + 2) * (0.8 + 0.2 * Math.sin(t * 2.2)) }
    },
  }
}

// ================================================================ O₃: донорно-акцепторная связь
function buildOzone(S: Stage, sc: Scenario, T: Timeline): SceneRuntime {
  const at = T.at
  // O0 = O1 — молекула O₂ (двойная связь), O1 — донор (пара вправо, ещё одна пара вверх), O2 — свободный атом-акцептор
  const O0 = schemeAtom(S, 'O', { mode: 'full', spec: [{ a: 22, n: 1 }, { a: -22, n: 1 }, { a: 120, n: 2 }, { a: 240, n: 2 }] })
  const O1 = schemeAtom(S, 'O', { mode: 'full', spec: [{ a: 158, n: 1 }, { a: 202, n: 1 }, { a: 0, n: 2 }, { a: 90, n: 2 }] })
  // акцептор: неспаренные на 180° и 90°, пары на 0° и 270°; первые два спариваются (освобождают место у 180°)
  const O2 = schemeAtom(S, 'O', { mode: 'full', spec: [{ a: 180, n: 1 }, { a: 90, n: 1 }, { a: 0, n: 2 }, { a: 270, n: 2 }] })
  const Ox = S.atom('O')
  const R = O0.R, d = 2 * R - (0.42 * R + 0.05)
  const cy = 0.2, xs = [-d, 0, d]
  const dbl = sharedPairs(S, T, { a: O0, b: O1, order: 2, dir: 0, ea: [O0.es[0], O0.es[1]], eb: [O1.es[0], O1.es[1]], start: 0.2, move: 0.8, gap: 0.4 })
  const pairDur = T.dur('pair')
  const dat = dativePair(S, T, { donor: O1, acceptor: O2, pair: [O1.es[2], O1.es[3]], dir: 0, start: { step: 'pair', at: 2.2 }, move: 1.2, chip: null })
  console.assert(dat.t1 <= T.end('pair', -1.0) && pairDur > 4, `${sc.id}: донорно-акцепторная пара не успевает`)
  // разряд — озонатором (ревью О3): пластины-электроды вокруг правой O₂, тихий разряд (сиреневое свечение, искорки);
  // вспышка — маленькая, только у молекулы; значок «электрический разряд» — над верхней пластиной, не на подписях
  const OZ: Vec2 = [3.4, 0.2]
  const oz = ozonizer(S, { sparks: 4 })
  const spark = sparkFlash(S, { kind: 'discharge', at: [3.0, 0.2], size: 1.5, badge: [OZ[0], OZ[1] + 2.05], badgeSize: 17 })
  const o2a = S.stick(O0.atom, O1.atom, 2), o2b = S.stick(O2.atom, Ox, 2)
  const lab = S.label(sc.reactants[0].label ?? 'O₂', { cls: 'muted', size: 17 })
  // модель: уголок 117° (порядок связей — по карточке), центр — O1
  const m0 = molModel(sc.id)
  const deg0 = m0.atoms.map((_, i) => m0.bonds.filter((b) => b[0] === i || b[1] === i).length)
  const ci = deg0.indexOf(Math.max(...deg0)), li = m0.atoms.map((_, i) => i).filter((i) => i !== ci)
  const model: MolModel = orientModel(m0, ci, li, 'bent', false)
  const mAt: Atom[] = model.atoms.map(() => O1.atom)
  mAt[li[0]] = O0.atom; mAt[li[1]] = O2.atom
  const tm = toModel(S, mAt, { atoms: model.atoms, bonds: model.bonds, angle: model.angle }, { angle: true })
  const petals = lonePetals(S, { atom: O1.atom, dirs: [[0, 1, 0]], es: [[O1.es[4], O1.es[5]]] })
  const ZM = clamp(3.6 / model.R, 1.2, 2.0)
  const count = S.label('3 O₂ → 2 O₃', { cls: 'tag', size: 22, ax: 0 })
  const same = S.label(L3('6 атомов O было — 6 осталось', '6 ta O atomi bor edi — 6 tasi qoldi', '6 O atoms before — 6 after'), { cls: 'muted', size: 16, ax: 0 })
  const g = gas(S, model, { n: (sc.final as { count?: number }).count ?? 6 })
  const fin = sc.final as { tint?: string }
  const ZS = clamp(Math.min(8.9 / (d + R + 0.3), 3.4 / (R + 0.1), 3.6 / (R + 1.2)), 0.6, 1.2)

  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const kSp = T.seg(t, 'atom', 2.4, 3.4), kMe = T.seg(t, 'meet', 0, 1.4), kM = T.seg(t, 'nonpolar', 0, 1.4), kG = T.seg(t, 'final', 0, 1.4)
      const off = 1 - T.seg(t, 'nonpolar', 0, 0.8)
      S.view.zoom = lerp(lerp(lerp(1.3, ZS, kMe), ZM, kM), FIT.gasZoom, kG)
      // --- шаг atom: две молекулы O₂; разряд разбивает правую
      const aIn = T.seg(t, 'atom', 0.1, 0.9)
      const dOO = 1.3
      const lx = lerp(-3.0, xs[0] + d / 2, kMe)
      const p0: Vec2 = [lerp(lx - dOO / 2, xs[0], kMe), cy], p1: Vec2 = [lerp(lx + dOO / 2, xs[1], kMe), cy]
      const p2: Vec2 = [lerp(3.0 - dOO / 2 - 0.5 * kSp, xs[2] + 1.0 * (1 - T.seg(t, 'pair', 0.2, 1.6)), kMe), cy]
      O0.at(p0[0], p0[1]).view(kMe * off, aIn)
      O1.at(p1[0], p1[1]).view(kMe * off, aIn)
      O2.at(p2[0], p2[1]).view(kMe * off, aIn)
      Ox.at(3.0 + dOO / 2 + 1.6 * kSp, cy - 0.6 * kSp).set({ a: aIn * (1 - T.seg(t, 'atom', 3.6, 4.6)) })
      o2a.a = aIn * (1 - kMe); o2b.a = aIn * (1 - kSp)
      oz.pose({ x: OZ[0], y: OZ[1], w: 4.3, gap: 2.5, t, k: T.win(t, 'atom', 1.0, 1.6, 5.0, 5.6), on: T.win(t, 'atom', 1.6, 2.0, 4.0, 4.6),
        hot: { at: (3.0 - OZ[0]) / 4.3, k: T.pulse(t, 'atom', 2.0, 3.3) } })
      spark.pose({ flash: 0.8 * T.pulse(t, 'atom', 2.3, 3.1), k: T.win(t, 'atom', 1.6, 2.1, 5.0, 5.6) })
      // подпись — под левой молекулой (справа озонатор)
      lab.x = -3.0; lab.y = cy - 1.3; lab.a = T.win(t, 'atom', 1.0, 1.6, 5.6, 6.1)
      // --- двойная связь O₂ уже есть; у акцептора неспаренные спариваются (освобождают место)
      dbl.frame(t, off)
      const kPair = T.seg(t, 'pair', 0.9, 1.7)
      O2.es[0].ang = rad(lerp(180, 90 + (0.15 / R) * 180 / Math.PI, kPair)); O2.es[1].ang = rad(lerp(90, 90 - (0.15 / R) * 180 / Math.PI, kPair))
      O2.es[0].go(O2.eA); O2.es[1].go(O2.eA)
      dat.frame(t, off)
      O2.hot(T.pulse(t, 'meet', 2.4, 4.2)); O2.hot(T.pulse(t, 'pair', 0.6, 2.0), [0, 1]); O1.hot(T.pulse(t, 'pair', 1.6, 3.4), [2, 3])
      // подписи
      const wS = win(t, at('meet', 1.6), at('meet', 2.2), at('pair', 0.3), at('pair', 0.7))
      O2.sub(0, labelLack(S, [2, 6]), wS)
      const tD = dat.t1 - at('pair')
      for (const X of [O0, O1, O2]) X.sub(1, labelComplete(S, [2, 8]), win(t, at('pair', tD + 0.3), at('pair', tD + 0.8), at('nonpolar', -0.3), at('nonpolar', 0)) * (X === O1 ? 1 : 1))
      // --- модель: уголок 117°, неподелённая пара среднего атома — лепесток
      const tl = Math.max(0, T.local(t, 'nonpolar') - 1.2) + (t >= at('molecule') ? T.dur('nonpolar') : 0)
      const yaw = 0.55 * Math.sin(tl * 0.5)
      if (kM > 0) tm.frame(kM, { c: [0, 0.35, 0], yaw, pitch: 0.12, angle: T.win(t, 'nonpolar', 2.0, 2.6, T.dur('nonpolar') + T.dur('molecule'), T.dur('nonpolar') + T.dur('molecule') + 0.3) })
      petals.frame(kM, { yaw, pitch: 0.12, a: 1 - kG })
      count.x = model.R * 0.9 + 0.3; count.y = 0.6; count.a = win(t, at('molecule', 1.2), at('molecule', 1.8), at('final', -0.3), at('final', 0.1))
      same.x = count.x; same.y = count.y - 0.62; same.a = win(t, at('molecule', 2.0), at('molecule', 2.6), at('final', -0.3), at('final', 0.1))
      if (kG > 0) g.pose({ t: T.local(t, 'final'), a: kG })
      if (fin.tint) { S.tint.color = tintColor(fin.tint); S.tint.a = 0.2 * kG }
    },
  }
}
