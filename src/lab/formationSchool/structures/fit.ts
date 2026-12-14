// Кадр «Итога» и вписывание финальных структур (ревью Fable, 03.12): подсвеченная группа (центр + соседи) — не меньше
// 45 % высоты рабочей зоны; шар — не меньше 0,32 ед. (и атом H), подписанный одноатомный ион — 0,38 ед. (подпись
// «Zn²⁺», «Al³⁺» читается); что не влезает в кадр при таком масштабе — обрезается снаружи, а не уменьшается.
// Без three — читается и в Node.
import { centroid, dist } from './vec'
import type { V3 } from './vec'

export const FIT = {
  /** zoom сцены на шаге «Итог» (director §3.0: решётка / газ — 0,8); правила ниже — для этого zoom */
  zoom: 0.8,
  /** zoom газа в эталонах (co2, nh3, tb_cl2): места молекул газа рассчитаны на него */
  gasZoom: 0.72,
  /** центр структуры на сцене (как в эталоне NaCl) */
  c: [0, 0.1, 0] as readonly number[],
  /** место структуры: |x| ≤ 6,8 и |y| ≤ 4,3 ед. — в кадре 1280 × 720 это x 292…988 px, y 96…536 px: не заходит на
   *  шапку, уравнение и ярлыки справа, легенду слева внизу и подпись шага */
  boxH: 6.8,
  boxV: 4.3,
  /** рабочая зона по высоте — 470 px из 720 (между шапкой и подписью шага) = 9,18 ед. */
  workH: 470 / (64 * 0.8),
  /** доля рабочей зоны, которую занимает подсвеченная группа (диаметр её охвата): не меньше hlFrac; решётки, которые
   *  приходится уменьшать, обрезаются до hlPref — так крупнее и спокойнее */
  hlFrac: 0.45,
  hlPref: 0.58,
  /** наименьшие радиусы шаров: любой (атом H тоже), подписанный одноатомный ион */
  rMin: 0.32,
  rMinH: 0.32,
  rLabel: 0.38,
  /** экранный радиус шара в узком кадре 390 px не меньше (0,32 ед. × zoom 0,8 × 19,5 px/ед. ≈ 5 px) */
  minPx390: 4.9,
} as const

/** как структура поворачивается на «Итоге»: медленное вращение вокруг вертикали или покачивание (цепи, димеры, смесь) */
export type StructView = {
  /** поворот вокруг вертикали в начале и наклон, рад */
  yaw: number
  pitch: number
  /** null — вращение со скоростью speed рад/с (вписано на любой угол); число — покачивание ±sway вокруг yaw */
  sway: number | null
  speed: number
}
/** вращение как в эталоне NaCl: −0,62 рад, наклон 0,42, 0,14 рад/с */
export const SPIN: StructView = { yaw: -0.62, pitch: 0.42, sway: null, speed: 0.14 }
/** покачивание: плоские и вытянутые фрагменты всегда смотрят «лицом» в кадр */
export const sway = (yaw = 0, pitch = 0.3, amp = 0.3): StructView => ({ yaw, pitch, sway: amp, speed: 0.45 })

/** поворот на момент tl (секунды от начала показа): { yaw, pitch } для pose */
export function turn(v: StructView, tl: number): { yaw: number; pitch: number } {
  return { yaw: v.sway === null ? v.yaw + v.speed * tl : v.yaw + v.sway * Math.sin(v.speed * tl), pitch: v.pitch }
}

export type Ball = { p: readonly number[]; r: number }

/** охват шаров на экране при любом повороте вида: [max |x|, max |y|] (модель с центром в начале координат) */
export function extentXY(balls: readonly Ball[], v: StructView, s = 1): [number, number] {
  let X = 0, Y = 0
  // наклон сцены может немного отличаться от рекомендованного — запас 0,06 рад
  const pt = Math.abs(v.pitch) + 0.06, cp = Math.cos(pt), sp = Math.sin(pt)
  if (v.sway === null) {
    for (const b of balls) {
      const rho = Math.hypot(b.p[0], b.p[2]) * s, r = b.r * s
      X = Math.max(X, rho + r)
      Y = Math.max(Y, Math.abs(b.p[1] * s) * cp + rho * sp + r)
    }
    return [X, Y]
  }
  for (let k = 0; k <= 8; k++) {
    const yaw = v.yaw + v.sway * (k / 4 - 1) * 1.08, cy = Math.cos(yaw), sy = Math.sin(yaw)
    for (const b of balls) {
      const x = (b.p[0] * cy + b.p[2] * sy) * s, z0 = (-b.p[0] * sy + b.p[2] * cy) * s, y = b.p[1] * s, r = b.r * s
      X = Math.max(X, Math.abs(x) + r)
      Y = Math.max(Y, Math.max(Math.abs(y * cp - z0 * sp), Math.abs(y * Math.cos(v.pitch) - z0 * Math.sin(v.pitch))) + r)
    }
  }
  return [X, Y]
}

/** место в кадре (единицы модели) при zoom сцены: правила FIT заданы для zoom 0,8 */
export function frameBox(zoom: number = FIT.zoom, boxH: number = FIT.boxH, boxV: number = FIT.boxV): { h: number; v: number; work: number } {
  const k = FIT.zoom / zoom
  return { h: boxH * k, v: boxV * k, work: FIT.workH * k }
}

/** масштаб, при котором все шары в кадре (≤ 1 не ограничен — решает вызывающий) */
export function fitScale(balls: readonly Ball[], v: StructView, box = frameBox()): number {
  const [X, Y] = extentXY(balls, v)
  return Math.min(box.h / Math.max(1e-6, X), box.v / Math.max(1e-6, Y))
}

/** диаметр охвата группы шаров (вокруг их центра) — от поворота не зависит */
export function sphereSize(balls: readonly Ball[]): number {
  if (!balls.length) return 0
  const c = centroid(balls.map((b) => b.p))
  return 2 * Math.max(...balls.map((b) => dist(b.p, c) + b.r))
}

/** масштаб, при котором группа занимает долю frac рабочей зоны (по умолчанию FIT.hlFrac) */
export function hlScale(group: readonly Ball[], box = frameBox(), frac: number = FIT.hlFrac): number {
  const G = sphereSize(group)
  return G > 1e-6 ? (frac * box.work) / G : 1
}

/** влезает ли частица (её шары) в кадр при масштабе s */
export function fitsBox(balls: readonly Ball[], v: StructView, s: number, box = frameBox()): boolean {
  const [X, Y] = extentXY(balls, v, s)
  return X <= box.h + 1e-6 && Y <= box.v + 1e-6
}

/** наименьший радиус шара по правилам FIT при zoom 0,8: подписанный одноатомный ион — 0,38, прочие (и H) — 0,32;
 *  при другом zoom сцены — так, чтобы на экране было столько же (газ эталонов — zoom 0,72: 0,36) */
export const rFloor = (el: string, labeledIon = false, zoom: number = FIT.zoom): number =>
  (labeledIon ? FIT.rLabel : el === 'H' ? FIT.rMinH : FIT.rMin) * (FIT.zoom / zoom)

/** насколько шары закрывают друг друга в проекции при повороте (yaw, pitch) (как rot3: yaw вокруг вертикали, потом
 *  наклон): сумма по парам (доля перекрытия задний шарик)², центр заднего под передним — штраф ×4; w — вес атома */
export function overlapScore(balls: readonly Ball[], yaw: number, pitch: number, w?: readonly number[]): number {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
  const P = balls.map((b) => {
    const x = b.p[0] * cy + b.p[2] * sy, z0 = -b.p[0] * sy + b.p[2] * cy
    return [x, b.p[1] * cp - z0 * sp, b.p[1] * sp + z0 * cp]
  })
  let s = 0
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    const d = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]), ov = balls[i].r + balls[j].r - d
    if (ov <= 0) continue
    const back = P[i][2] < P[j][2] ? i : j, front = back === i ? j : i
    const k = Math.min(1, ov / (2 * balls[back].r)), hid = d < balls[front].r ? 4 : 1
    s += (w?.[back] ?? 1) * k * k * hid
  }
  return s
}

/** поворот, при котором все шары видны лучше всего (О5: «все названные атомы видны»): перебор yaw × pitch; при
 *  покачивании ±sway берётся худший из трёх yaw. Возвращает { yaw, pitch } для pose/rot3 */
export function bestView(balls: readonly Ball[], o: { yaw?: readonly [number, number]; pitch?: readonly [number, number]; sway?: number; w?: readonly number[]; n?: number } = {}): { yaw: number; pitch: number } {
  const [y0, y1] = o.yaw ?? [-Math.PI, Math.PI], [p0, p1] = o.pitch ?? [-0.6, 0.6], n = o.n ?? 48, sw = o.sway ?? 0
  let best = { yaw: 0, pitch: 0 }, bs = Infinity
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n / 2; j++) {
    const yaw = y0 + ((y1 - y0) * i) / n, pitch = p0 + ((p1 - p0) * j) / (n / 2)
    const sc = Math.max(...(sw ? [-sw, 0, sw] : [0]).map((d) => overlapScore(balls, yaw + d, pitch, o.w))) + 0.002 * Math.abs(pitch)
    if (sc < bs - 1e-9) { bs = sc; best = { yaw, pitch } }
  }
  return best
}

/** охват частицы: шары вокруг её центра (для обрезки по кадру) */
export const partBalls = (atoms: readonly number[], defs: ReadonlyArray<{ p: V3; r: number }>): Ball[] => atoms.map((i) => ({ p: defs[i].p, r: defs[i].r }))
