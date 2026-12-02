// Общие приёмы сцен: длина связи в модели, «линза» перекрывания слоёв, поза молекулы, газ из молекул.
import { rot3 } from '../engine.js'

/** условная длина связи в модели по настоящей (Å): короткие связи остаются короче длинных, углы — настоящие */
export const D = (angstrom) => 0.55 + 0.75 * angstrom

/** место общей пары: середина области, где перекрываются внешние слои атомов A и B (радиусы Ra, Rb) */
export function lens(A, Ra, B, Rb) {
  const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d
  const m = (d * d + Ra * Ra - Rb * Rb) / (2 * d)
  return { x: A.x + ux * m, y: A.y + uy * m, ux, uy, nx: -uy, ny: ux, d }
}

/** точка модели p (локальные координаты) → координаты сцены: поворот в плоскости экрана (roll), вокруг вертикали (yaw), наклон (pitch) */
export function pose(p, c, yaw = 0, pitch = 0, roll = 0) {
  let q = p
  if (roll) { const cr = Math.cos(roll), sr = Math.sin(roll); q = [p[0] * cr - p[1] * sr, p[0] * sr + p[1] * cr, p[2]] }
  q = rot3(q, yaw, pitch)
  return [c[0] + q[0], c[1] + q[1], (c[2] || 0) + q[2]]
}

/** газ: n одинаковых молекул медленно летят и вращаются (положение — чистая функция времени) */
export function gas(S, n, spec, seed = 7, box = {}) {
  const RX = box.rx ?? 9.4, RY = box.ry ?? 2.7, CY0 = box.cy ?? 0.3
  let s = seed
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const mols = []
  for (let m = 0; m < Math.min(n, 7); m++) {
    const atoms = spec.atoms.map((a) => S.atom(a.el, a.o))
    const sticks = spec.bonds.map(([i, j, o]) => S.stick(atoms[i], atoms[j], o || 1))
    // молекулы стоят в два ряда вокруг главной и не налезают друг на друга и на подписи
    const SLOT = [[-7.6, 2.0], [-2.7, 2.3], [2.9, 2.2], [-7.6, -1.75], [-2.7, -2.0], [2.7, -2.0], [7.5, -0.1]]   // 7 мест: расстояние между соседями больше длины молекулы
    const sl = SLOT[m % SLOT.length], jx = (rnd() - 0.5) * 0.5, jy = (rnd() - 0.5) * 0.3
    mols.push({ atoms, sticks, bx: sl[0] + jx, by: sl[1] + jy + CY0 - 0.3, vx: (rnd() - 0.5) * 0.22, vy: (rnd() - 0.5) * 0.08,
      yaw0: rnd() * 6.28, w: (rnd() < 0.5 ? -1 : 1) * (0.35 + rnd() * 0.5), pitch: (rnd() - 0.5) * 1.1, roll0: rnd() * 6.28, wr: (rnd() - 0.5) * 0.5 })
  }
  return {
    frame(t, t0, alpha) {
      const dt = t - t0
      for (const M of mols) {
        const c = [M.bx + M.vx * dt, M.by + M.vy * dt, -1.5]
        spec.atoms.forEach((a, i) => { const q = pose(a.p, c, M.yaw0 + M.w * dt, M.pitch, M.roll0 + M.wr * dt); M.atoms[i].at(q[0], q[1], q[2]).set({ a: alpha, labA: 0 }) })
        for (const st of M.sticks) st.a = alpha
      }
    },
  }
}
