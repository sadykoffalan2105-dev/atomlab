// Общие приёмы сцен из эскизов (sketch/scenes/_kit.js): длина связи в модели, «линза» перекрывания слоёв, поза
// молекулы, газ из молекул. Архетипы и структуры могут брать их отсюда.
import { rng, rot3 } from './math'
import type { Vec3 } from './math'
import { shellsOf, zOf } from './palette'
import type { Atom, AtomOpts, Stage, Stick } from './stage'

/** условная длина связи в модели по настоящей (Å): короткие связи остаются короче длинных, углы — настоящие */
export const D = (angstrom: number): number => 0.55 + 0.75 * angstrom

/** проверка счёта электронов для console.assert: по таблице слоёв всего Z − заряд, на внешнем слое — outer */
export function electronsOK(el: string, outer: number, charge = 0): boolean {
  const sh = shellsOf(el, charge)
  return sh.reduce((a, b) => a + b, 0) === zOf(el) - charge && sh[sh.length - 1] === outer
}

export type Lens = { x: number; y: number; ux: number; uy: number; nx: number; ny: number; d: number }

/** место общей пары: середина области, где перекрываются внешние слои атомов A и B (радиусы Ra, Rb) */
export function lens(A: { x: number; y: number }, Ra: number, B: { x: number; y: number }, Rb: number): Lens {
  const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d
  const m = (d * d + Ra * Ra - Rb * Rb) / (2 * d)
  return { x: A.x + ux * m, y: A.y + uy * m, ux, uy, nx: -uy, ny: ux, d }
}

/** точка модели p (локальные координаты) → координаты сцены: поворот в плоскости экрана (roll), вокруг вертикали (yaw), наклон (pitch) */
export function pose(p: readonly number[], c: readonly number[], yaw = 0, pitch = 0, roll = 0): Vec3 {
  let q: readonly number[] = p
  if (roll) { const cr = Math.cos(roll), sr = Math.sin(roll); q = [p[0] * cr - p[1] * sr, p[0] * sr + p[1] * cr, p[2]] }
  const r = rot3(q, yaw, pitch)
  return [c[0] + r[0], c[1] + r[1], (c[2] || 0) + r[2]]
}

export type MolSpec = {
  atoms: Array<{ el: string; p: readonly number[]; o?: AtomOpts }>
  /** [i, j, кратность] */
  bonds: Array<[number, number, number?]>
}

/** газ: до 7 одинаковых молекул медленно летят и вращаются вокруг главной (положение — чистая функция времени) */
export function gas(S: Stage, n: number, spec: MolSpec, seed = 7, box: { cy?: number } = {}): { frame(t: number, t0: number, alpha: number): void } {
  const CY0 = box.cy ?? 0.3
  const rnd = rng(seed)
  // молекулы стоят в два ряда вокруг главной и не налезают друг на друга и на подписи (7 мест)
  const SLOT: Array<[number, number]> = [[-7.6, 2.0], [-2.7, 2.3], [2.9, 2.2], [-7.6, -1.75], [-2.7, -2.0], [2.7, -2.0], [7.5, -0.1]]
  const mols: Array<{ atoms: Atom[]; sticks: Stick[]; bx: number; by: number; vx: number; vy: number; yaw0: number; w: number; pitch: number; roll0: number; wr: number }> = []
  for (let m = 0; m < Math.min(n, 7); m++) {
    const atoms = spec.atoms.map((a) => S.atom(a.el, a.o))
    const sticks = spec.bonds.map(([i, j, o]) => S.stick(atoms[i], atoms[j], o || 1))
    const sl = SLOT[m % SLOT.length], jx = (rnd() - 0.5) * 0.5, jy = (rnd() - 0.5) * 0.3
    mols.push({
      atoms, sticks, bx: sl[0] + jx, by: sl[1] + jy + CY0 - 0.3, vx: (rnd() - 0.5) * 0.22, vy: (rnd() - 0.5) * 0.08,
      yaw0: rnd() * 6.28, w: (rnd() < 0.5 ? -1 : 1) * (0.35 + rnd() * 0.5), pitch: (rnd() - 0.5) * 1.1, roll0: rnd() * 6.28, wr: (rnd() - 0.5) * 0.5,
    })
  }
  return {
    frame(t, t0, alpha0) {
      // места рассчитаны на zoom 0,72: пока камера ещё не отъехала (переход к «Итогу»), газ не виден — иначе крупные
      // молекулы у краёв обрезаны кадром и налезают на HUD
      const alpha = alpha0 * Math.min(1, Math.max(0, (0.72 / Math.max(1e-6, S.view.zoom) - 0.65) / 0.2))
      const dt = t - t0
      for (const M of mols) {
        const c = [M.bx + M.vx * dt, M.by + M.vy * dt, -1.5]
        spec.atoms.forEach((a, i) => {
          const q = pose(a.p, c, M.yaw0 + M.w * dt, M.pitch, M.roll0 + M.wr * dt)
          M.atoms[i].at(q[0], q[1], q[2]).set({ a: alpha, labA: 0 })
        })
        for (const st of M.sticks) st.a = alpha
      }
    },
  }
}
