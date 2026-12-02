// Векторы и повороты для финальных структур (без three: модуль читается и в Node для проверок).
import type { Vec3 } from '../engine/math'

export type V3 = Vec3
export type Cell = [V3, V3, V3]

export const v3 = (x = 0, y = 0, z = 0): V3 => [x, y, z]
export const add = (a: readonly number[], b: readonly number[], k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: readonly number[], k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: readonly number[]): number => Math.hypot(a[0], a[1], a[2])
export const dist = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const norm = (a: readonly number[]): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const deg = (r: number): number => (r * 180) / Math.PI

/** угол p–c–q, градусы */
export function angleAt(c: readonly number[], p: readonly number[], q: readonly number[]): number {
  const a = sub(p, c), b = sub(q, c)
  return deg(Math.acos(Math.max(-1, Math.min(1, dot(a, b) / ((len(a) || 1) * (len(b) || 1))))))
}

/** дробные координаты → декартовы (строки cell — векторы a, b, c) */
export const frac2 = (m: Cell, f: readonly number[]): V3 => [
  f[0] * m[0][0] + f[1] * m[1][0] + f[2] * m[2][0],
  f[0] * m[0][1] + f[1] * m[1][1] + f[2] * m[2][1],
  f[0] * m[0][2] + f[1] * m[1][2] + f[2] * m[2][2],
]
export const cubic = (a: number): Cell => [[a, 0, 0], [0, a, 0], [0, 0, a]]
export const tetra = (a: number, c: number): Cell => [[a, 0, 0], [0, a, 0], [0, 0, c]]
export const ortho = (a: number, b: number, c: number): Cell => [[a, 0, 0], [0, b, 0], [0, 0, c]]
/** гексагональная ячейка: c — вдоль z, γ = 120° */
export const hexa = (a: number, c: number): Cell => [[a, 0, 0], [-a / 2, (a * Math.sqrt(3)) / 2, 0], [0, 0, c]]

/** поворот вокруг единичной оси на угол (формула Родрига) */
export function rotAxis(ax: readonly number[], ang: number): (p: readonly number[]) => V3 {
  const u = norm(ax), s = Math.sin(ang), k = 1 - Math.cos(ang)
  return (p) => {
    const kx = cross(u, p), kkx = cross(u, kx)
    return [p[0] + s * kx[0] + k * kkx[0], p[1] + s * kx[1] + k * kkx[1], p[2] + s * kx[2] + k * kkx[2]]
  }
}
/** поворот, переводящий единичный u в единичный v */
export function rotFromTo(u0: readonly number[], v0: readonly number[]): (p: readonly number[]) => V3 {
  const u = norm(u0), v = norm(v0), c = dot(u, v)
  if (c > 1 - 1e-12) return (p) => [p[0], p[1], p[2]]
  let ax = cross(u, v)
  if (len(ax) < 1e-9) ax = Math.abs(u[0]) < 0.9 ? cross(u, [1, 0, 0]) : cross(u, [0, 1, 0])
  return rotAxis(ax, Math.acos(Math.max(-1, Math.min(1, c))))
}

/** детерминированная «случайность» узла 0…1 (для разброса времени роста и раскладки вакансий) */
export function hash3(x: number, y: number, z: number, salt = 0): number {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + salt * 4.581) * 43758.5453
  return s - Math.floor(s)
}

/** центр масс точек */
export function centroid(ps: ReadonlyArray<readonly number[]>): V3 {
  const c: V3 = [0, 0, 0]
  if (!ps.length) return c
  for (const p of ps) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2] }
  return mul(c, 1 / ps.length)
}
