// Реквизит «уникальных моментов» (director §1: цвет вещества, пламя, капли, пузырьки, пар и дым, вспышка): кусочек
// вещества своего цвета (кристаллики, горка порошка, проволока), язычок пламени, капли и пузырьки, клубы пара / дыма,
// мягкая вспышка. Всё спокойное: шарики движка и мягкие свечения S.glow, без «спецэффектов».
// Актёры: создаются один раз в генераторе, в frame(t) — только pose({...}); кадр — чистая функция времени (частицы
// движутся по t детерминированно), тема и язык на лету, всё освобождается вместе со Stage (S.add / S.own).
//   const smp = sample(S, { shape: 'cubes', tint: 'yellow-brown' });  smp.pose({ x: 9, y: -2, k, t })
//   const fl = flame(S, { color: FLAME.K });                          fl.pose({ x: 9, y: -3, k, t })
//   const st = puffs(S, { kind: 'vapor', color: 0x8d5cc8, n: 6 });   st.pose({ x, y, w: 2, h: 2.5, t, k })
//   const fx = flash(S, { color: 0xffffff });                         fx.pose({ x, y, f: T.pulse(t, 'transfer', 3, 3.8) })
import { BackSide, BoxGeometry, CylinderGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, SphereGeometry } from 'three'
import { clamp, lerp, rng, seg, tintColor } from '../engine'
import type { Atom, Glow, Stage } from '../engine'
import { isGlassTint, paint, quad, sampleColor, sampleLook, showQuad } from './solution'
import type { Painter } from './solution'

/** цвета пламени солей (справочные: K — фиолетовое, Li — карминово-красное, Na — жёлтое, Ca — кирпично-красное,
 *  Ba — жёлто-зелёное, Cu — зелёное) */
export const FLAME: Readonly<Record<string, number>> = {
  K: 0x9b6bff, Li: 0xff3150, Na: 0xffc21a, Ca: 0xff6a2a, Ba: 0xb8e04a, Cu: 0x34d07a,
}

const smooth = (k: number): number => k * k * (3 - 2 * k)

// ================================================================ кусочек вещества
// Вид — общие правила образца (solution.ts sampleLook, О1): белое — белое тело (лёгкое свечение, чтобы грани не
// серели), холодный контур и мягкая тень; бесцветное (tint «colourless» или glass) — стекло: прозрачное холодное
// тело, контур и блик; чёрное в тёмной теме — светлый контур и блик; цветное — как было (контур только у тёмных).
export type SampleShape = 'cubes' | 'heap' | 'wire'
export type SampleOpts = {
  /** cubes — несколько кристалликов-кубиков; heap — горка порошка; wire — кусок проволоки */
  shape?: SampleShape
  /** цвет — слово из TINTS (director §3.0); «colourless» — бесцветное (стекло) */
  tint: string
  /** размер, единицы сцены (по умолчанию 1,5) */
  size?: number
  /** металлический блеск (PbS, проволока) */
  metallic?: boolean
  /** бесцветное вещество — стеклянный вид (то же, что tint: 'colourless') */
  glass?: boolean
}

/** блик: короткий мягкий штрих с яркой точкой (на ребре кристаллика / на горке) */
const glintP: Painter = (x, y) => {
  const d = Math.abs(y - x * 0.55) / 1.14, along = Math.hypot(x, y)
  return [1, Math.max(Math.exp(-(d * d) / 0.012) * Math.max(0, 1 - along * along), Math.exp(-(x * x + y * y) / 0.03))]
}
const shadowP: Painter = (x, y) => [1, Math.exp(-(x * x * 2.6 + y * y * 9))]

/** кусочек вещества своего цвета: медленно поворачивается; цвет может плавно смениться (CuO: красная медь → чёрная) */
export class Sample {
  readonly S: Stage
  private readonly ms: Array<Mesh<BoxGeometry | SphereGeometry | CylinderGeometry, MeshPhysicalMaterial>> = []
  /** контур (обратные грани чуть крупнее): белый образец на светлом фоне и чёрный на тёмном не сливаются с фоном (О1) */
  private readonly rims: Array<Mesh<BoxGeometry | SphereGeometry | CylinderGeometry, MeshBasicMaterial>> = []
  private readonly place: Array<{ p: [number, number, number]; s: [number, number, number]; r: [number, number, number] }> = []
  private readonly shadow: ReturnType<typeof quad>
  private readonly glint: ReturnType<typeof quad>
  private readonly o: SampleOpts
  constructor(S: Stage, o: SampleOpts) {
    this.S = S; this.o = o
    const shape = o.shape ?? 'cubes', mat = (): MeshPhysicalMaterial => new MeshPhysicalMaterial({
      color: sampleColor(o.tint), roughness: shape === 'heap' ? 0.85 : o.metallic ? 0.28 : 0.4, metalness: o.metallic ? 0.55 : 0,
      clearcoat: shape === 'heap' ? 0 : 0.5, transparent: true,
    })
    this.shadow = quad(S, paint(S, 'sample-shadow', 64, 32, shadowP))
    this.glint = quad(S, paint(S, 'sample-glint', 64, 64, glintP))
    const add = (g: BoxGeometry | SphereGeometry | CylinderGeometry, p: [number, number, number], s: [number, number, number], r: [number, number, number]): void => {
      const m = new Mesh(g, mat())
      m.visible = false; m.name = 'sample'
      S.add(m); S.own(g); S.own(m.material)
      const rim = new Mesh(g, new MeshBasicMaterial({ color: 0xffffff, side: BackSide, transparent: true, depthWrite: false }))
      rim.visible = false; rim.renderOrder = -1; rim.name = 'sampleRim'
      S.add(rim); S.own(rim.material)
      this.ms.push(m); this.rims.push(rim); this.place.push({ p, s, r })
    }
    if (shape === 'cubes') {
      // три кристаллика разного размера, грани под разными углами
      add(new BoxGeometry(1, 1, 1), [0, 0, 0], [0.62, 0.62, 0.62], [0.35, 0.6, 0.1])
      add(new BoxGeometry(1, 1, 1), [0.5, -0.26, 0.25], [0.38, 0.38, 0.38], [0.2, 1.1, 0.3])
      add(new BoxGeometry(1, 1, 1), [-0.46, -0.3, 0.2], [0.3, 0.3, 0.3], [0.6, 0.3, 0.5])
    } else if (shape === 'heap') {
      // горка порошка (сплюснутая полусфера) и несколько крупинок у подножия
      add(new SphereGeometry(1, 28, 16), [0, -0.2, 0], [0.72, 0.4, 0.55], [0, 0, 0])
      for (const [x, y, r] of [[-0.3, 0.02, 0.24], [0.27, 0.0, 0.26], [0, 0.16, 0.22], [-0.05, -0.05, 0.3]]) add(new SphereGeometry(1, 16, 12), [x, y, 0.08], [r, r * 0.85, r], [0, 0, 0])
      const R = rng(11)
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + R() * 0.5, d = 0.62 + R() * 0.14
        add(new SphereGeometry(1, 12, 8), [Math.cos(a) * d, -0.42 + R() * 0.04, Math.sin(a) * d * 0.5], [0.07, 0.06, 0.07], [0, 0, 0])
      }
    } else {
      // кусок проволоки (горизонтальный цилиндр с изгибом — два отрезка)
      add(new CylinderGeometry(1, 1, 1, 16), [-0.42, 0.05, 0], [0.1, 1.0, 0.1], [0, 0, Math.PI / 2 - 0.3])
      add(new CylinderGeometry(1, 1, 1, 16), [0.45, -0.08, 0], [0.1, 0.9, 0.1], [0, 0, Math.PI / 2 + 0.38])
      add(new SphereGeometry(1, 16, 12), [0.02, 0.19, 0], [0.1, 0.1, 0.1], [0, 0, 0])
    }
    S.onReset(() => { for (const m of [...this.ms, ...this.rims]) m.visible = false })
  }
  /** x, y — центр (единицы сцены); k — появление 0…1; t — секунды (медленный поворот); tintTo/tintK — смена цвета */
  pose(o: { x: number; y: number; k?: number; a?: number; t?: number; tintTo?: string | null; tintK?: number; size?: number }): void {
    const k = clamp(o.k ?? 1), a = k * (o.a ?? 1)
    const size = (o.size ?? this.o.size ?? 1.5) * lerp(0.82, 1, smooth(k)), yaw = 0.5 + 0.22 * (o.t ?? 0)
    const c0 = sampleColor(this.o.tint), c1 = o.tintTo ? tintColor(o.tintTo) : c0, tk = clamp(o.tintK ?? 0)
    const col = [16, 8, 0].reduce((s, sh) => s | (Math.round(((c0 >> sh) & 255) * (1 - tk) + ((c1 >> sh) & 255) * tk) << sh), 0)
    const cy = Math.cos(yaw), sy = Math.sin(yaw), shape = this.o.shape ?? 'cubes', heap = shape === 'heap'
    const dark = this.S.theme === 'dark'
    const L = sampleLook(col, this.S.theme, (this.o.glass || isGlassTint(this.o.tint)) && tk < 0.5 && !this.o.metallic)
    // контур: у белого, бесцветного и тёмного — по правилам образца; у цветного — как раньше, только когда контраст
    // с фоном темы мал (относительная яркость WCAG: светлый фон ≈ 0,93, тёмный ≈ 0,01)
    const lin = (v: number): number => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
    const lum = 0.2126 * lin((col >> 16) & 255) + 0.7152 * lin((col >> 8) & 255) + 0.0722 * lin(col & 255)
    const rimA = L.kind === 'color' ? (dark ? clamp((0.1 - lum) / 0.05) * 0.75 : clamp((lum - 0.42) / 0.12) * 0.5) * 0.9
      : L.kind === 'dark' && !dark ? 0 : L.edgeA * (L.kind === 'white' && dark ? 0 : 0.85)
    const rimC = L.kind === 'color' ? (dark ? 0xa9b8d8 : 0x7d8aa3) : L.edge
    const glass = L.kind === 'glass', white = L.kind === 'white'
    this.ms.forEach((m, i) => {
      m.visible = a > 0.003
      const rim = this.rims[i]
      rim.visible = m.visible && rimA > 0.01
      if (!m.visible) return
      const P = this.place[i]
      // горка не вращается (только крупинки чуть «дышат»), кристаллики и проволока — медленно вокруг вертикали
      const px = heap ? P.p[0] : P.p[0] * cy + P.p[2] * sy, pz = heap ? P.p[2] : -P.p[0] * sy + P.p[2] * cy
      m.position.set(o.x + px * size, o.y + P.p[1] * size, 1.5 + pz * size)
      m.scale.set(P.s[0] * size, P.s[1] * size, P.s[2] * size)
      m.rotation.set(P.r[0], P.r[1] + (heap ? 0 : yaw), P.r[2])
      const mt = m.material
      // белое: лёгкое собственное свечение — затенённые грани не уходят в серое; стекло — прозрачное холодное тело
      mt.color.setHex(glass ? L.body : col)
      mt.emissive.setHex(white ? (dark ? 0x3a4252 : 0x5d6577) : glass ? 0x203048 : 0x000000)
      mt.opacity = a * (glass ? 0.42 : 1); mt.depthWrite = !glass && a > 0.6
      mt.roughness = glass ? 0.12 : heap ? 0.85 : this.o.metallic ? 0.28 : 0.4
      mt.clearcoat = glass ? 1 : heap ? 0 : 0.5
      if (rim.visible) {
        // толщина контура ~0,035 единицы сцены независимо от размера детали
        const g = glass ? 0.045 : 0.035
        rim.position.copy(m.position); rim.rotation.copy(m.rotation)
        const gg = m.geometry.type === 'BoxGeometry' ? 2 * g : g
        rim.scale.set(m.scale.x + gg, m.scale.y + gg, m.scale.z + gg)
        rim.material.color.setHex(rimC); rim.material.opacity = a * rimA
      }
    })
    // мягкая тень под образцом (кроме проволоки) и блик — у стекла и тёмного (в тёмной теме — заметнее)
    const low = heap ? -0.62 : -0.52
    showQuad(this.shadow, o.x + 0.05 * size, o.y + low * size, 1.0, size * (heap ? 1.75 : 1.5), size * 0.34, L.shadow, shape === 'wire' ? 0 : a * L.shadowA)
    const gA = glass ? 0.95 : L.kind === 'dark' ? L.glint : L.kind === 'color' && !heap ? 0.3 : 0
    showQuad(this.glint, o.x + (heap ? -0.2 : -0.12) * size, o.y + (heap ? 0.12 : 0.2) * size, 2.4, size * (heap ? 0.34 : 0.4), size * (heap ? 0.34 : 0.4), 0xffffff, a * gA * (heap ? 0.6 : 1))
  }
}

export function sample(S: Stage, o: SampleOpts): Sample { return new Sample(S, o) }

// ================================================================ пламя
/** язычок пламени из мягких свечений: внизу ярче и уже, кверху шире и бледнее; лёгкое дрожание по t */
export class Flame {
  private readonly gs: Glow[]
  private readonly core: Glow
  constructor(S: Stage, o: { color: number }) {
    this.gs = [0, 1, 2, 3].map(() => S.glow(o.color))
    this.core = S.glow(0xffffff)
  }
  /** x, y — основание пламени; h — высота (единицы сцены); k — появление */
  pose(o: { x: number; y: number; t: number; k?: number; h?: number; a?: number }): void {
    const k = clamp(o.k ?? 1) * (o.a ?? 1), h = o.h ?? 2.2, t = o.t
    this.gs.forEach((g, j) => {
      const q = j / 3, sway = 0.06 * Math.sin(t * 5.3 + j * 1.7) * (0.4 + q)
      g.x = o.x + sway; g.y = o.y + h * (0.12 + 0.62 * q) * (1 + 0.04 * Math.sin(t * 7.1 + j))
      g.z = 2.2; g.s = h * (0.95 - 0.28 * q) * (1 + 0.05 * Math.sin(t * 6.3 + j * 2.1)); g.a = k * (0.85 - 0.5 * q)
    })
    this.core.x = o.x; this.core.y = o.y + h * 0.12; this.core.z = 2.3; this.core.s = h * 0.36; this.core.a = k * 0.55
  }
}

export function flame(S: Stage, o: { color: number }): Flame { return new Flame(S, o) }

// ================================================================ пар, дым, пузырьки, капли
export type PuffKind = 'vapor' | 'smoke' | 'bubbles' | 'drops'
export type PuffOpts = {
  /** vapor / smoke — мягкие клубы поднимаются и тают; bubbles — шарики-пузырьки поднимаются; drops — капли падают
   *  сверху к точке и «впитываются» (уменьшаются) */
  kind: PuffKind
  color: number
  n?: number
  /** размер частицы, единицы сцены */
  size?: number
  seed?: number
  /** за сколько секунд частица проходит путь (по умолчанию: пар 2,6; дым 3; пузырьки 1,4; капли 1,6) */
  period?: number
  /** множитель прозрачности клубов пара и дыма (по умолчанию 1) */
  alpha?: number
}

/** частицы реквизита: пар и дым — свечения, пузырьки и капли — шарики (без подписи); движение — функция t */
export class Puffs {
  private readonly o: PuffOpts
  private readonly gs: Glow[] = []
  private readonly balls: Atom[] = []
  private readonly ph: number[]
  private readonly dx: number[]
  constructor(S: Stage, o: PuffOpts) {
    this.o = o
    const n = o.n ?? 6, R = rng(o.seed ?? 5)
    this.ph = Array.from({ length: n }, (_, i) => (i + R() * 0.6) / n)
    this.dx = Array.from({ length: n }, () => R() * 2 - 1)
    if (o.kind === 'vapor' || o.kind === 'smoke') for (let i = 0; i < n; i++) this.gs.push(S.glow(o.color))
    else for (let i = 0; i < n; i++) this.balls.push(S.atom('H', { color: o.color, sym: '' }))
  }
  /** x, y — откуда (пар, дым, пузырьки) или куда (капли); w — ширина полосы; h — высота пути; rate — доля частиц */
  pose(o: { x: number; y: number; t: number; w?: number; h?: number; k?: number; rate?: number; a?: number }): void {
    const kind = this.o.kind, k = clamp(o.k ?? 1) * (o.a ?? 1), w = o.w ?? 1.6, h = o.h ?? 2.4, rate = clamp(o.rate ?? 1)
    const per = this.o.period ?? (kind === 'vapor' ? 2.6 : kind === 'smoke' ? 3 : kind === 'bubbles' ? 1.4 : 1.6)
    const size = this.o.size ?? (kind === 'vapor' || kind === 'smoke' ? 1.3 : kind === 'bubbles' ? 0.16 : 0.2)
    const n = this.ph.length
    for (let i = 0; i < n; i++) {
      const u = (((o.t / per + this.ph[i]) % 1) + 1) % 1, on = i < Math.round(rate * n) ? 1 : 0
      const fade = Math.min(seg(u, 0, 0.18), 1 - seg(u, 0.7, 1)) * on * k
      if (kind === 'vapor' || kind === 'smoke') {
        const g = this.gs[i]
        g.x = o.x + this.dx[i] * w * 0.5 + 0.25 * Math.sin(o.t * 0.9 + i); g.y = o.y + u * h; g.z = 1.8
        g.s = size * (0.7 + 0.8 * u); g.a = Math.min(1, fade * (kind === 'smoke' ? 0.55 : 0.42) * (this.o.alpha ?? 1))
      } else if (kind === 'bubbles') {
        const b = this.balls[i]
        b.at(o.x + this.dx[i] * w * 0.5 + 0.08 * Math.sin(o.t * 6 + i * 2), o.y + u * h, 1.2)
        b.set({ a: fade * 0.75, r: size * (0.8 + 0.5 * u), labA: 0 })
      } else {
        // капля: падает сверху по дуге к точке (x, y) и тает, впитываясь
        const b = this.balls[i], fall = smooth(seg(u, 0, 0.7)), sink = seg(u, 0.62, 0.95)
        b.at(o.x + this.dx[i] * w * 0.5 * (1 - fall), o.y + h * (1 - fall), 1.6)
        b.set({ a: Math.min(1, seg(u, 0, 0.15) * 3) * (1 - sink) * on * k * 0.9, r: size * (1 - 0.6 * sink), labA: 0 })
      }
    }
  }
}

export function puffs(S: Stage, o: PuffOpts): Puffs { return new Puffs(S, o) }

// ================================================================ вспышка
/** мягкая вспышка: цветной ореол и светлая сердцевина (не слепит; 0,4–0,8 с) */
export class Flash {
  private readonly halo: Glow
  private readonly core: Glow
  constructor(S: Stage, o: { color: number }) {
    this.halo = S.glow(o.color)
    this.core = S.glow(0xffffff)
  }
  /** f — яркость 0…1 (обычно T.pulse …); size — диаметр, единицы сцены */
  pose(o: { x: number; y: number; f: number; size?: number }): void {
    const f = clamp(o.f), s = o.size ?? 4
    this.halo.x = o.x; this.halo.y = o.y; this.halo.z = 2.4; this.halo.s = s * lerp(0.6, 1.1, f); this.halo.a = f * 0.7
    this.core.x = o.x; this.core.y = o.y; this.core.z = 2.5; this.core.s = s * 0.42 * lerp(0.6, 1, f); this.core.a = f * 0.85
  }
}

export function flash(S: Stage, o: { color: number }): Flash { return new Flash(S, o) }
