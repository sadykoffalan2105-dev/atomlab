// Математика времени и плоскости для сцен «Как образуется» (перенос sketch/engine.js без изменений).
// Кадр — чистая функция времени: всё, что движется, считается из t этими помощниками.

export type Vec2 = [number, number]
export type Vec3 = [number, number, number]

/** x в пределах [a, b] (как min(b, max(a, x))); NaN → a, поэтому win(t, …, Infinity, Infinity) — «не гаснет», а не NaN */
export const clamp = (x: number, a = 0, b = 1): number => { const v = x > a ? x : a; return v < b ? v : b }
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
/** плавный шаг 0→1 (smootherstep) */
export const ease = (k: number): number => {
  k = clamp(k)
  return k * k * k * (k * (k * 6 - 15) + 10)
}
/** линейная доля отрезка a→b */
export const lin = (t: number, a: number, b: number): number => clamp((t - a) / (b - a))
/** плавная доля отрезка a→b */
export const seg = (t: number, a: number, b: number): number => ease((t - a) / (b - a))
/** появление a→b и (необязательно) исчезновение c→d */
export const win = (t: number, a: number, b: number, c?: number, d?: number): number =>
  Math.min(seg(t, a, b), c === undefined || d === undefined ? 1 : 1 - seg(t, c, d))
/** вспышка: 0 → 1 → 0 на отрезке a→b */
export const pulse = (t: number, a: number, b: number): number => Math.sin(Math.PI * lin(t, a, b))
export const rad = (deg: number): number => (deg * Math.PI) / 180

/** поворот точки: сначала вокруг вертикальной оси (yaw), затем наклон (pitch) */
export function rot3(p: readonly number[], yaw: number, pitch: number): Vec3 {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
  const x = p[0] * cy + p[2] * sy, z0 = -p[0] * sy + p[2] * cy
  return [x, p[1] * cp - z0 * sp, p[1] * sp + z0 * cp]
}

/** точка на дуге между a и b (lift — подъём середины) */
export function arc(a: readonly number[], b: readonly number[], k: number, lift = 0.8): Vec2 {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + lift
  const u = 1 - k
  return [u * u * a[0] + 2 * u * k * mx + k * k * b[0], u * u * a[1] + 2 * u * k * my + k * k * b[1]]
}

/** детерминированный генератор случайных чисел (Park–Miller): сцены не должны зависеть от Math.random */
export function rng(seed = 7): () => number {
  let s = Math.max(1, Math.floor(seed) % 2147483647)
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}
