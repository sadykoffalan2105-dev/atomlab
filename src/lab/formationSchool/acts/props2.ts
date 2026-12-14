// Реквизит-2 «уникальных моментов» (ревью Fable О3: уникальный момент — предметом, а не текстом). Рядом с acts/props.ts
// (кусочек вещества, пламя, пар, вспышка): большой магнит с крупинками, озонатор (пластины и тихий разряд), склянка с
// туманом и капельками, стаканчик с лакмусовой бумажкой, медная монета с патиной. Правила те же: актёры создаются один раз в генераторе, в
// frame(t) — только pose({...}); кадр — чистая функция времени; цвета — по теме на каждом кадре; всё освобождается
// вместе со Stage (S.add / S.own). Стекло — тонкий контур (трубка вдоль силуэта) и бледная заливка: читается и на
// светлом, и на тёмном фоне, как в эскизах.
//   const mag = horseMagnet(S, { grains: 8 });        mag.pose({ x, y, k, pull, lift, from: [x0, y0] })
//   const oz = ozonizer(S);                            oz.pose({ x, y, w: 4, gap: 2.2, k, on, t })
//   const fb = fumingBottle(S, { label: 'HCl' });       fb.pose({ x, y, k, fog, t })
//   const lc = litmusCup(S, { label: LITMUS });         lc.pose({ x, y, k, turn, ions })
//   const pc = patinaCoin(S, { label: PATINA });        pc.pose({ x, y, k, green, t })
import {
  BoxGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import type { BufferGeometry } from 'three'
import { clamp, lerp, rng, seg, tintColor } from '../engine'
import type { Arrow, Atom, FreeLabel, Glow, L10n, Stage, Vec2 } from '../engine'

const smooth = (k: number): number => k * k * (3 - 2 * k)
const mixHex = (c0: number, c1: number, k: number): number => [16, 8, 0].reduce((s, sh) => s | (Math.round(((c0 >> sh) & 255) * (1 - k) + ((c1 >> sh) & 255) * k) << sh), 0)
/** повторяющийся всплеск 0 → 1 → 0 длиной w (с) с периодом per (с), фаза ph */
const blip = (t: number, per: number, w: number, ph = 0): number => {
  const u = ((((t + ph) % per) + per) % per) / w
  return u < 1 ? Math.sin(Math.PI * u) : 0
}

type PhysMesh = Mesh<BufferGeometry, MeshPhysicalMaterial>
type BasicMesh = Mesh<BufferGeometry, MeshBasicMaterial>

// ================================================================ стекло: контур и заливка
/** правая половина силуэта (x ≥ 0) сверху вниз → сосуд: заливка (тело вращения) и контур (трубка по силуэту) */
class Glass {
  private readonly fill: PhysMesh
  private readonly line: BasicMesh
  private readonly lip: BasicMesh
  private readonly lipR: number
  private readonly topY: number
  constructor(S: Stage, half: Vec2[], o: { tube?: number } = {}) {
    // заливка: тело вращения по силуэту (снизу вверх, как ждёт LatheGeometry)
    const prof = [...half].reverse().map(([x, y]) => new Vector2(Math.max(0.001, x), y))
    const g = new LatheGeometry(prof, 40)
    this.fill = new Mesh(g, new MeshPhysicalMaterial({ color: 0xdfeaf7, roughness: 0.12, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide }))
    this.fill.renderOrder = 1
    // контур: левая половина (зеркально, снизу вверх) + правая (сверху вниз) — один непрерывный штрих
    const pts = [...half.map(([x, y]) => new Vector3(-x, y, 0)).reverse(), ...half.map(([x, y]) => new Vector3(x, y, 0))]
      .filter((p, i, a) => i === 0 || p.distanceTo(a[i - 1]) > 1e-4)
    const curve = new CatmullRomCurve3(pts, false, 'catmullrom', 0.05)
    const lg = new TubeGeometry(curve, pts.length * 12, o.tube ?? 0.028, 6, false)
    this.line = new Mesh(lg, new MeshBasicMaterial({ color: 0x7d8aa3, transparent: true, depthWrite: false }))
    this.line.renderOrder = 3
    // кромка горлышка — эллипс (вид чуть сверху)
    this.lipR = half[0][0]; this.topY = half[0][1]
    const tg = new TorusGeometry(this.lipR, o.tube ?? 0.028, 6, 40)
    this.lip = new Mesh(tg, new MeshBasicMaterial({ color: 0x7d8aa3, transparent: true, depthWrite: false }))
    this.lip.renderOrder = 3
    for (const m of [this.fill, this.line, this.lip]) { m.visible = false; S.add(m); S.own(m.geometry); S.own(m.material) }
    S.onReset(() => { this.fill.visible = this.line.visible = this.lip.visible = false })
  }
  pose(S: Stage, x: number, y: number, s: number, a: number, z = 1.2): void {
    const on = a > 0.003, dark = S.theme === 'dark'
    this.fill.visible = this.line.visible = this.lip.visible = on
    if (!on) return
    this.fill.position.set(x, y, z - 0.6); this.fill.scale.setScalar(s)
    this.fill.material.color.setHex(dark ? 0x9fb6d8 : 0xdfeaf7); this.fill.material.opacity = a * (dark ? 0.16 : 0.34)
    this.line.position.set(x, y, z + 0.7); this.line.scale.set(s, s, 1)
    this.line.material.color.setHex(dark ? 0xa9b8d8 : 0x7d8aa3); this.line.material.opacity = a * 0.95
    this.lip.position.set(x, y + this.topY * s, z + 0.7); this.lip.scale.set(s, s * 0.22, 1)
    this.lip.material.color.setHex(dark ? 0xa9b8d8 : 0x7d8aa3); this.lip.material.opacity = a * 0.95
  }
}

// ================================================================ магнит
/** подковообразный магнит (красная дуга, серебристые полюса, проём вниз) крупно; крупинки вещества прыгают с горки к
 *  полюсам и висят на них «бородкой»; lift — магнит приподнимается вместе с крупинками (Fe₃O₄ — ферримагнетик) */
export class HorseMagnet {
  private readonly parts: Array<{ m: PhysMesh; p: Vec2 }> = []
  private readonly grains: Atom[]
  private readonly from: Vec2[]
  private readonly to: Vec2[]
  constructor(S: Stage, o: { grains?: number; grainColor?: number } = {}) {
    const add = (g: BufferGeometry, color: number, p: Vec2, metal: number): void => {
      const m = new Mesh(g, new MeshPhysicalMaterial({ color, roughness: 0.32, metalness: metal, clearcoat: 0.5, transparent: true }))
      m.visible = false
      S.add(m); S.own(g); S.own(m.material)
      this.parts.push({ m, p })
    }
    add(new TorusGeometry(0.5, 0.17, 16, 36, Math.PI), 0xd9453b, [0, 0], 0)
    for (const sx of [-1, 1]) {
      add(new BoxGeometry(0.34, 0.5, 0.34), 0xd9453b, [sx * 0.5, -0.25], 0)
      add(new BoxGeometry(0.34, 0.24, 0.34), 0xc8d0dc, [sx * 0.5, -0.62], 0.65)
    }
    const n = o.grains ?? 8, R = rng(17)
    this.grains = Array.from({ length: n }, () => S.atom('H', { color: o.grainColor ?? 0x2a2d33, sym: '' }))
    // откуда (доли ширины горки) и куда (под полюсом: «бородка» из крупинок), единицы при size = 1
    this.from = Array.from({ length: n }, (_, i) => [((i + 0.5) / n - 0.5) * 0.9 + (R() - 0.5) * 0.08, (R() - 0.5) * 0.08])
    const beard: Vec2[] = [[-0.09, -0.06], [0.1, -0.07], [0.0, -0.16], [0.07, -0.25], [-0.08, -0.22], [0.13, -0.15]]
    this.to = Array.from({ length: n }, (_, i): Vec2 => {
      const side = i % 2 ? 1 : -1, b = beard[Math.floor(i / 2) % beard.length]
      return [side * 0.5 + b[0] * side, -0.74 + b[1]]
    })
    S.onReset(() => { for (const P of this.parts) P.m.visible = false })
  }
  /** x, y — центр дуги; k — появление (магнит опускается сверху); pull 0…1 — крупинки с from прыгают к полюсам;
   *  lift 0…1 — магнит с крупинками приподнимается на 0,25 · size; from — верх горки; spread — ширина горки */
  pose(o: { x: number; y: number; k: number; pull: number; lift?: number; from: Vec2; size?: number; spread?: number }): void {
    const k = clamp(o.k), s = o.size ?? 1.6, up = 0.25 * s * smooth(clamp(o.lift ?? 0))
    const y = o.y + 1.1 * (1 - smooth(k)) + up
    for (const P of this.parts) {
      P.m.visible = k > 0.003
      if (!P.m.visible) continue
      P.m.position.set(o.x + P.p[0] * s, y + P.p[1] * s, 1.7); P.m.scale.setScalar(s)
      P.m.material.opacity = k; P.m.material.depthWrite = k > 0.6
    }
    const n = this.grains.length, w = o.spread ?? 1.2
    this.grains.forEach((g, i) => {
      // по очереди; путь ускоряется к полюсу (притяжение сильнее вблизи), чуть дугой
      const e = clamp((o.pull - (i / n) * 0.45) / 0.4), ee = e * e
      const fx = o.from[0] + this.from[i][0] * w, fy = o.from[1] + this.from[i][1] * w
      const tx = o.x + this.to[i][0] * s, ty = y + this.to[i][1] * s
      g.at(lerp(fx, tx, ee) + 0.12 * Math.sin(Math.PI * e) * (i % 2 ? 1 : -1), lerp(fy, ty, ee), 1.75)
      g.set({ a: k * (o.pull > 0.001 ? 1 : 0), r: 0.075 * s * lerp(0.85, 1, e), labA: 0 })
    })
  }
}
export function horseMagnet(S: Stage, o: { grains?: number; grainColor?: number } = {}): HorseMagnet { return new HorseMagnet(S, o) }

// ================================================================ озонатор: пластины и тихий разряд
/** две металлические пластины-электрода (сверху и снизу) с проводами; между ними — тихий разряд: мягкое сиреневое
 *  свечение и тонкие искорки-зигзаги, что вспыхивают по очереди в разных местах (не на всю высоту кадра) */
export class Ozonizer {
  private readonly S: Stage
  private readonly plates: PhysMesh[] = []
  private readonly glows: Glow[]
  private readonly sparks: Arrow[][]
  private readonly sx: number[]
  private readonly sign: FreeLabel[]
  constructor(S: Stage, o: { sparks?: number } = {}) {
    this.S = S
    for (let i = 0; i < 2; i++) {
      const g = new BoxGeometry(1, 1, 1), m = new Mesh(g, new MeshPhysicalMaterial({ color: 0x6f7b90, roughness: 0.35, metalness: 0.35, clearcoat: 0.4, transparent: true }))
      m.visible = false
      S.add(m); S.own(g); S.own(m.material)
      this.plates.push(m)
    }
    this.glows = [0, 1, 2].map(() => S.glow(0x9a7dff))
    const n = o.sparks ?? 3
    this.sparks = Array.from({ length: n }, () => [0, 1, 2, 3].map(() => S.arrow({ tone: 'accent', w: 3, head: 'none' })))
    this.sx = Array.from({ length: n }, (_, i) => (n === 1 ? 0 : (i / (n - 1) - 0.5) * 0.78))
    // знаки полюсов источника высокого напряжения у проводов
    this.sign = ['+', '−'].map((q) => S.label(q, { cls: 'muted', size: 18 }))
    S.onReset(() => { for (const m of this.plates) m.visible = false })
  }
  /** x, y — центр промежутка; w — ширина пластин; gap — расстояние между ними; k — появление; on — разряд 0…1;
   *  t — секунды (мерцание); hot — где разряд сильнее (доля ширины −0,5…0,5) и насколько 0…1 */
  pose(o: { x: number; y: number; w?: number; gap?: number; k: number; on: number; t: number; hot?: { at: number; k: number } }): void {
    const S = this.S, k = clamp(o.k), w = o.w ?? 4, gap = o.gap ?? 2.2, on = clamp(o.on) * k, dark = S.theme === 'dark'
    const th = 0.2
    this.plates.forEach((m, i) => {
      m.visible = k > 0.003
      if (!m.visible) return
      const yy = o.y + (i ? -1 : 1) * (gap / 2 + th / 2)
      m.position.set(o.x, yy + (i ? -1 : 1) * 0.5 * (1 - smooth(k)), 0.9); m.scale.set(w, th, 0.7)
      m.material.color.setHex(dark ? 0xaab6d2 : 0x6f7b90); m.material.opacity = k; m.material.depthWrite = k > 0.6
    })
    this.sign.forEach((l, i) => {
      l.x = o.x + w / 2 + 0.32; l.y = o.y + (i ? -1 : 1) * (gap / 2 + th / 2); l.a = k * 0.9
    })
    // свечение промежутка: ровное сиреневое + чуть ярче там, где разряд сильнее (hot)
    const hot = o.hot ?? { at: 0, k: 0 }
    this.glows.forEach((g, i) => {
      const cx = i === 2 ? o.x + hot.at * w : o.x + (i ? 0.25 : -0.25) * w
      g.x = cx; g.y = o.y; g.z = 0.4
      g.s = i === 2 ? gap * 1.5 : gap * 1.7
      const flick = 0.85 + 0.15 * Math.sin(o.t * 13 + i * 2.1)
      g.a = on * flick * (i === 2 ? 0.55 * clamp(hot.k) : dark ? 0.42 : 0.34)
    })
    // искорки: зигзаг от верхней пластины к нижней, короткие вспышки по очереди
    this.sparks.forEach((seg4, j) => {
      const base = j === 0 && hot.k > 0 ? hot.at : this.sx[j]
      const f = Math.min(1, 1.4 * Math.max(blip(o.t, 0.8 + 0.17 * j, 0.24, 0.29 * j), j === 0 ? clamp(hot.k) * blip(o.t, 0.37, 0.24) : 0)) * on
      const x0 = o.x + base * w, top = o.y + gap / 2, bot = o.y - gap / 2
      const jit = (q: number): number => 0.16 * Math.sin(q * 3.7 + Math.floor(o.t * 6 + j) * 1.9)
      const ys = [top, lerp(top, bot, 0.3), lerp(top, bot, 0.55), lerp(top, bot, 0.8), bot]
      const xs = ys.map((_, q) => x0 + (q === 0 || q === 4 ? 0 : jit(q)))
      seg4.forEach((ar, q) => {
        ar.x0 = xs[q]; ar.y0 = ys[q]; ar.x1 = xs[q + 1]; ar.y1 = ys[q + 1]
        ar.a = f; ar.k = 1
      })
    })
  }
}
export function ozonizer(S: Stage, o: { sparks?: number } = {}): Ozonizer { return new Ozonizer(S, o) }

// ================================================================ склянка с туманом
/** открытая склянка (стекло контуром) с подписью-формулой; над горлышком — туман: клубы поднимаются и расходятся, в
 *  них — мелкие капельки (HCl во влажном воздухе: газ + пары воды → капельки соляной кислоты) */
export class FumingBottle {
  private readonly S: Stage
  private readonly glass: Glass
  private readonly tag: FreeLabel | null
  private readonly clouds: Glow[]
  private readonly drops: Atom[]
  private readonly ph: number[]
  private readonly dx: number[]
  constructor(S: Stage, o: { label?: string; clouds?: number; drops?: number } = {}) {
    this.S = S
    // склянка: тело 1,5 × 1,5, плечики, горлышко 0,26
    this.glass = new Glass(S, [[0.26, 1.08], [0.26, 0.82], [0.3, 0.72], [0.66, 0.5], [0.74, 0.3], [0.74, -0.62], [0.68, -0.74], [0.0, -0.76]])
    this.tag = o.label ? S.label(o.label, { cls: 'tag', size: 17 }) : null
    const R = rng(23), nc = o.clouds ?? 13, nd = o.drops ?? 10
    this.clouds = Array.from({ length: nc }, () => S.glow(0xa9b7c9))
    this.drops = Array.from({ length: nd }, () => S.atom('H', { color: 0x5f9fe0, sym: '' }))
    this.ph = Array.from({ length: nc + nd }, (_, i) => (i + R() * 0.7) / (i < nc ? nc : nd))
    this.dx = Array.from({ length: nc + nd }, () => R() * 2 - 1)
  }
  /** x, y — центр тела склянки; k — появление; fog — туман 0…1; t — секунды; h — высота столба тумана; size */
  pose(o: { x: number; y: number; k: number; fog: number; t: number; h?: number; size?: number }): void {
    const S = this.S, k = clamp(o.k), s = o.size ?? 1, fog = clamp(o.fog) * k, h = o.h ?? 3.0, dark = S.theme === 'dark'
    this.glass.pose(S, o.x, o.y, s, k)
    if (this.tag) { this.tag.x = o.x; this.tag.y = o.y - 0.12 * s; this.tag.a = k }
    const neck = o.y + 1.08 * s, nc = this.clouds.length
    // туман: на светлом фоне белые клубы не видны — серо-голубые; на тёмном — белёсые
    this.clouds.forEach((g, i) => {
      const per = 3.2, u = (((o.t / per + this.ph[i]) % 1) + 1) % 1
      const fade = Math.min(seg(u, 0, 0.08), 1 - seg(u, 0.6, 1))
      g.mat.color.setHex(dark ? 0xdfe6ee : 0x9fb0c6)
      g.x = o.x + this.dx[i] * (0.1 + 0.8 * u) * s + 0.2 * Math.sin(o.t * 0.8 + i)
      g.y = neck + u * h; g.z = 1.9
      g.s = s * (0.8 + 1.9 * u)
      g.a = fog * fade * (dark ? 0.55 : 0.7)
    })
    // капельки: появляются в тумане (там, где газ встретил пар), поднимаются и тают
    this.drops.forEach((d, i) => {
      const j = nc + i, per = 2.6, u = (((o.t / per + this.ph[j]) % 1) + 1) % 1
      const fade = Math.min(seg(u, 0.12, 0.3), 1 - seg(u, 0.7, 1))
      d.at(o.x + this.dx[j] * (0.2 + 0.6 * u) * s, neck + 0.35 + u * h * 0.8, 2.0)
      d.set({ a: fog * fade, r: 0.055 * s * (0.8 + 0.4 * ((i * 7) % 3) / 2), labA: 0 })
    })
  }
}
export function fumingBottle(S: Stage, o: { label?: string; clouds?: number; drops?: number } = {}): FumingBottle { return new FumingBottle(S, o) }

// ================================================================ стаканчик с лакмусом
/** стаканчик раствора (стекло контуром, бледная вода) и полоска лакмусовой бумаги: опущенная часть меняет цвет from →
 *  to, верх остаётся прежним — видно оба цвета; ions — в растворе мелькают ионы (подписи «H⁺»); подпись под стаканом */
export class LitmusCup {
  private readonly S: Stage
  private readonly glass: Glass
  private readonly water: PhysMesh
  private readonly dry: PhysMesh
  private readonly wet: PhysMesh
  private readonly c0: number
  private readonly c1: number
  private readonly lab: FreeLabel
  private readonly ions: FreeLabel[]
  constructor(S: Stage, o: { from?: string; to?: string; label: L10n | string; ion?: string; ions?: number }) {
    this.S = S
    this.c0 = tintColor(o.from ?? 'violet'); this.c1 = tintColor(o.to ?? 'red')
    // стаканчик: 1,4 × 1,5 с носиком-кромкой
    this.glass = new Glass(S, [[0.74, 0.78], [0.7, 0.7], [0.7, -0.64], [0.64, -0.74], [0.0, -0.76]])
    const wg = new CylinderGeometry(0.66, 0.66, 1, 36)
    this.water = new Mesh(wg, new MeshPhysicalMaterial({ color: 0x8fc0f0, roughness: 0.2, transparent: true, depthWrite: false }))
    this.water.renderOrder = 2
    const mk = (): PhysMesh => {
      const g = new BoxGeometry(1, 1, 1), m = new Mesh(g, new MeshPhysicalMaterial({ color: this.c0, roughness: 0.9, transparent: true }))
      return m
    }
    this.dry = mk(); this.wet = mk()
    for (const m of [this.water, this.dry, this.wet]) { m.visible = false; S.add(m); S.own(m.geometry); S.own(m.material) }
    this.lab = S.label(o.label, { cls: 'tag', size: 17 })
    this.ions = Array.from({ length: o.ions ?? 3 }, () => S.label(o.ion ?? 'H<sup>+</sup>', { cls: 'pos', size: 14 }))
    S.onReset(() => { this.water.visible = this.dry.visible = this.wet.visible = false })
  }
  /** x, y — центр стаканчика; k — появление; turn — смена цвета 0…1; ions — ионы в растворе 0…1; t — секунды */
  pose(o: { x: number; y: number; k: number; turn: number; ions?: number; t?: number; size?: number }): void {
    const S = this.S, k = clamp(o.k), s = o.size ?? 1, dark = S.theme === 'dark', t = o.t ?? 0
    this.glass.pose(S, o.x, o.y, s, k)
    const on = k > 0.003
    this.water.visible = this.dry.visible = this.wet.visible = on
    this.lab.x = o.x; this.lab.y = o.y - 0.76 * s - 0.42; this.lab.a = k
    // вода до 0,35 (верх) — уровень
    const top = 0.35, bot = -0.72
    // ионы — в левой части стакана (справа полоска), каждый на своём «этаже» и чуть покачивается: друг на друга не
    // налезают
    const nI = this.ions.length
    this.ions.forEach((l, i) => {
      const lv = nI === 1 ? 0.5 : i / (nI - 1)
      l.x = o.x + (-0.3 + (i % 2 ? -0.12 : 0.04) + 0.05 * Math.sin(t * 1.3 + i * 2)) * s
      l.y = o.y + (lerp(top - 0.24, bot + 0.24, lv) + 0.05 * Math.sin(t * 1.7 + i)) * s
      l.a = k * clamp(o.ions ?? 0) * 0.95
    })
    if (!on) return
    this.water.position.set(o.x, o.y + ((top + bot) / 2) * s, 0.7)
    this.water.scale.set(s, (top - bot) * s, s * 0.5)
    this.water.material.color.setHex(dark ? 0x4f86c6 : 0x9cc8f2); this.water.material.opacity = k * (dark ? 0.3 : 0.38)
    // полоска чуть наклонена, нижняя половина в растворе
    const tilt = -0.1, len = 1.9 * s, cx = o.x + 0.22 * s, cyMid = o.y + (top + 0.02) * s
    const put = (m: PhysMesh, cy: number, hh: number, col: number): void => {
      m.position.set(cx - Math.sin(tilt) * cy, cyMid + Math.cos(tilt) * cy, 1.6)
      m.rotation.set(0, 0, tilt); m.scale.set(0.34 * s, hh, 0.04)
      m.material.color.setHex(col); m.material.opacity = k; m.material.depthWrite = k > 0.6
    }
    put(this.dry, len / 4, len / 2, this.c0)
    put(this.wet, -len / 4, len / 2, mixHex(this.c0, this.c1, smooth(clamp(o.turn))))
  }
}
export function litmusCup(S: Stage, o: { from?: string; to?: string; label: L10n | string; ion?: string; ions?: number }): LitmusCup { return new LitmusCup(S, o) }

// ================================================================ медная монета с патиной
/** старая медная монета (чуть наклонена к зрителю, медленно покачивается): на лицевой стороне по одному проступают
 *  зелёные пятна налёта — патина (основный карбонат меди, как малахит); подпись под монетой */
export class PatinaCoin {
  private readonly g: Group
  private readonly coin: PhysMesh
  private readonly ring: PhysMesh
  private readonly spots: PhysMesh[] = []
  private readonly lab: FreeLabel | null
  constructor(S: Stage, o: { label?: L10n | string; spots?: number; tint?: number } = {}) {
    this.g = new Group(); this.g.visible = false
    S.add(this.g)
    const own = <M extends PhysMesh>(m: M): M => { S.own(m.geometry); S.own(m.material); this.g.add(m); return m }
    this.coin = own(new Mesh(new CylinderGeometry(0.62, 0.62, 0.12, 48), new MeshPhysicalMaterial({ color: 0xc27a45, roughness: 0.32, metalness: 0.75, clearcoat: 0.3, transparent: true })))
    // выпуклый ободок на лицевой стороне
    const rg = new TorusGeometry(0.5, 0.03, 8, 48)
    this.ring = own(new Mesh(rg, new MeshPhysicalMaterial({ color: 0xa8612f, roughness: 0.4, metalness: 0.7, transparent: true })))
    this.ring.rotation.x = Math.PI / 2; this.ring.position.y = 0.065
    const R = rng(31), n = o.spots ?? 8
    for (let i = 0; i < n; i++) {
      const m = own(new Mesh(new SphereGeometry(1, 16, 10), new MeshPhysicalMaterial({ color: o.tint ?? 0x35a07e, roughness: 0.95, metalness: 0, transparent: true })))
      const a = (i / n) * Math.PI * 2 + R() * 0.6, d = i % 3 === 0 ? 0.06 + R() * 0.1 : 0.22 + R() * 0.22, s = 0.09 + R() * 0.1
      m.position.set(Math.cos(a) * d, 0.062, Math.sin(a) * d); m.scale.set(s * (1 + R() * 0.5), 0.02, s)
      m.rotation.y = R() * Math.PI
      this.spots.push(m)
    }
    this.lab = o.label ? S.label(o.label, { cls: 'tag', size: 16 }) : null
    S.onReset(() => { this.g.visible = false })
  }
  /** x, y — центр монеты; k — появление; green — налёт 0…1 (пятна по одному); t — секунды; size */
  pose(o: { x: number; y: number; k: number; green: number; t?: number; size?: number }): void {
    const k = clamp(o.k), s = o.size ?? 1, n = this.spots.length
    this.g.visible = k > 0.003
    if (this.lab) { this.lab.x = o.x; this.lab.y = o.y - 0.62 * s - 0.5; this.lab.a = k }
    if (!this.g.visible) return
    this.g.position.set(o.x, o.y, 1.2); this.g.scale.setScalar(s * lerp(0.85, 1, smooth(k)))
    this.g.rotation.set(Math.PI / 2 - 0.42, 0.25 * Math.sin((o.t ?? 0) * 0.5), 0)
    for (const m of [this.coin, this.ring]) { m.material.opacity = k; m.material.depthWrite = k > 0.6 }
    this.spots.forEach((m, i) => {
      const e = clamp((clamp(o.green) * (n + 2) - i) / 2) * k
      m.visible = e > 0.01
      m.material.opacity = e
    })
  }
}
export function patinaCoin(S: Stage, o: { label?: L10n | string; spots?: number; tint?: number } = {}): PatinaCoin { return new PatinaCoin(S, o) }
