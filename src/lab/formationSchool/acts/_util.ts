// Помощники общих блоков сцен (acts): моменты по шагам, числа по языку, заряды, кривая полёта, «шлейф» электрона.
// Всё — чистые функции или актёры, созданные один раз; кадр выставляется только по времени t.
import { clamp, rad, seg, win } from '../engine'
import type { Electron, Stage, Timeline, Vec2 } from '../engine'

/** момент сцены: абсолютные секунды или {step, at} — секунды внутри шага (как StepAt сценария) */
export type Cue = number | { step: string; at?: number }

/** абсолютное время момента */
export const cueT = (T: Timeline, c: Cue): number => (typeof c === 'number' ? c : T.at(c.step, c.at ?? 0))

/** число с десятичной запятой (ru, uz) или точкой (en): «3,16» / «3.16» */
export function num(S: Stage, x: string | number): string {
  const s = typeof x === 'number' ? String(x).replace('.', ',') : x
  return S.locale === 'en' ? s.replace(',', '.') : s
}

/** степень окисления для чипа: 0 → «0», 2 → «+2», −1 → «−1» */
export const oxText = (n: number): string => (n === 0 ? '0' : (n > 0 ? '+' : '−') + String(Math.abs(n)))

/** заряд иона у символа: 1 → «+», −2 → «2−», 0 → «» */
export const qText = (z: number): string => (z === 0 ? '' : (Math.abs(z) === 1 ? '' : String(Math.abs(z))) + (z > 0 ? '+' : '−'))

/** точка на окружности радиуса R вокруг (x, y) под углом deg */
export const onRing = (x: number, y: number, R: number, deg: number): Vec2 => [x + R * Math.cos(rad(deg)), y + R * Math.sin(rad(deg))]

/** угол (°) направления из a в b */
export const dirDeg = (a: { x: number; y: number }, b: { x: number; y: number }): number => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI

/** точка квадратичной кривой a → b при доле k; bulge — смещение середины влево от хода (при ходе вправо — вверх) */
export function curve(a: readonly number[], b: readonly number[], k: number, bulge: number): Vec2 {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1
  const cx = (a[0] + b[0]) / 2 - (dy / L) * bulge * 2, cy = (a[1] + b[1]) / 2 + (dx / L) * bulge * 2
  const u = 1 - k
  return [u * u * a[0] + 2 * u * k * cx + k * k * b[0], u * u * a[1] + 2 * u * k * cy + k * k * b[1]]
}

/** «шлейф» летящего электрона (как в эталоне NaCl): несколько бледнеющих копий позади */
export class Trail {
  readonly es: Electron[]
  constructor(S: Stage, n = 4) { this.es = Array.from({ length: n }, () => S.electron()) }
  /** pos(k) — точка пути при доле k; k — текущая доля полёта; a — общая прозрачность */
  frame(pos: (k: number) => Vec2, k: number, a = 1): void {
    if (k <= 0.001 || k >= 0.999) return
    this.es.forEach((g, i) => {
      const kk = k - 0.05 * (i + 1)
      if (kk <= 0) return
      const q = pos(kk)
      g.x = q[0]; g.y = q[1]; g.a = (0.42 - 0.09 * i) * a; g.s = 0.85 - 0.13 * i; g.hot = 1
    })
  }
}

/** появление a→b и исчезновение c→d; c, d могут быть Infinity («не гаснет») — без NaN, в отличие от win движка */
export function winT(t: number, a: number, b: number, c = Infinity, d = Infinity): number {
  return Number.isFinite(c) && Number.isFinite(d) ? win(t, a, b, c, d) : Number.isFinite(a) ? seg(t, a, b) : 0
}

/** доля внутри [a, b] без сглаживания, но с защитой от a = b */
export const frac = (t: number, a: number, b: number): number => (b - a < 1e-9 ? (t >= b ? 1 : 0) : clamp((t - a) / (b - a)))

/** два места пары: вокруг (x, y) поперёк направления (nx, ny) на ±d (как в эталонах: d = 0,16) */
export const pairAt = (x: number, y: number, nx: number, ny: number, d = 0.16): [Vec2, Vec2] => [[x + nx * d, y + ny * d], [x - nx * d, y - ny * d]]
