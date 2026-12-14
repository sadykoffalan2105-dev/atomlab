// Общие блоки сцен «Как образуется» по-школьному, часть 2 — РАСТВОРЫ (director.md § 3.4–3.12, § 6; CONTRACT § 2).
// «Стакан»-облако с цветом раствора и ярлыком формулы; два облака сливаются; бледные молекулы воды-фон; ионы и молекулы
// в растворе (медленное детерминированное движение — функция t); «зрители» (приглушение, зачёркивание); встреча ионов;
// осадок (хлопья / муть падают ↓ и оседают, затем крупно фрагмент решётки через structures); газ (пузырьки ↑ с
// подписью); смена цвета раствора; выпаривание → кристаллы; фильтрование побочного осадка; лампочка-индикатор
// проводимости; «дым» из мельчайших кристаллов.
// Все блоки — «актёры»: создаются один раз в генераторе сцены, в frame(t) — только pose({...}). Кадр — чистая функция
// времени (перемотка в любую сторону), цвета берутся из S.theme на каждом кадре (тема на лету), подписи — через
// S.tr / S.txt (язык на лету), всё освобождается вместе со Stage (S.add / S.own).
import {
  CanvasTexture, Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, PlaneGeometry, Quaternion,
  SRGBColorSpace, Vector3,
} from 'three'
import { CSS_VARS, chargeOf, clamp, ease, elColor, elStyle, lerp, pose as place, rich, rng, seg, tintColor } from '../engine'
import type { Arrow, Atom, FreeLabel, Glow, L10n, Stage, Stick, Theme, Vec2, Vec3 } from '../engine'
import { compoundById } from '../../../data/compounds'
import { ionicLattice, ionR, ionTpl, latticeFragment, latticeKind, molModel, parseElems, qText } from '../structures'
import type { IonicLattice, IonicLatticeOpts, StructPose } from '../structures'
import { P2 } from './_phrases2'

// ================================================================ коробка «стакана», цвета
/** область «стакана» в единицах сцены: центр и размеры */
export type Box = { x: number; y: number; w: number; h: number }
/** «стакан» по умолчанию: центр кадра, не заходит ни под подпись шага (низ y = −3,05 → 511 px), ни под шапку,
 *  ни под ярлыки справа вверху (правый край x = 4,9 → 954 px) */
export const SOL_BOX: Readonly<Box> = { x: 0, y: 0.15, w: 9.8, h: 6.4 }
/** два «стакана» рядом внутри общего (до слияния) */
export function splitBox(b: Box = SOL_BOX, gap = 0.35): [Box, Box] {
  const w = b.w / 2 - gap / 2, h = b.h - 0.5
  return [{ x: b.x - b.w / 4 - gap / 4, y: b.y, w, h }, { x: b.x + b.w / 4 + gap / 4, y: b.y, w, h }]
}
export const boxBottom = (b: Box): number => b.y - b.h / 2
export const boxTop = (b: Box): number => b.y + b.h / 2
const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })

const cssHex = (css: string): number => parseInt(css.slice(1), 16)
/** смесь двух цветов 0xRRGGBB */
export function mixHex(a: number, b: number, k: number): number {
  const ch = (sh: number): number => Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}
/** цвет из CSS-переменных кадра (--pos, --accent, --bg1 …) как число */
export const cssColor = (th: Theme, v: string): number => cssHex(CSS_VARS[th][v] ?? '#888888')
/** вода без растворённого цветного вещества (цвет «стакана» бесцветного раствора) */
const WATER: Readonly<Record<Theme, number>> = { light: 0xc6dcf4, dark: 0x3d68a6 }
/** бесцветный раствор: tint не задан, «white» или «colourless» */
export const isColourless = (tint: string | null | undefined): boolean => !tint || tint === 'white' || tint === 'colourless'
/** цвет «стакана»: справочный цвет раствора (слово из TINTS) или вода */
export const solutionColor = (tint: string | null | undefined, th: Theme): number => (isColourless(tint) ? WATER[th] : tintColor(tint as string))
/** непрозрачность «стакана» (цветной раствор чуть прозрачнее воды, в тёмной теме — слабее) */
const alphaOf = (tinted: boolean, th: Theme): number => (tinted ? (th === 'dark' ? 0.46 : 0.52) : th === 'dark' ? 0.42 : 0.62)
const cloudAlpha = (tint: string | null | undefined, th: Theme): number => alphaOf(!isColourless(tint), th)

// ================================================================ текстуры (рисуются один раз на Stage)
export type Painter = (x: number, y: number) => [number, number]
const TEX = new WeakMap<Stage, Map<string, CanvasTexture>>()
const PLANE = new WeakMap<Stage, PlaneGeometry>()
const smooth = (a: number, b: number, x: number): number => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }

/** текстура по «художнику» f(x, y) → [яркость, прозрачность]; x, y ∈ −1…1, y вверх */
export function paint(S: Stage, key: string, w: number, h: number, f: Painter): CanvasTexture {
  let m = TEX.get(S)
  if (!m) { m = new Map(); TEX.set(S, m) }
  const old = m.get(key)
  if (old) return old
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d') as CanvasRenderingContext2D
  const img = g.createImageData(w, h), d = img.data
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [v, a] = f(((i + 0.5) / w) * 2 - 1, 1 - ((j + 0.5) / h) * 2)
    const k = (j * w + i) * 4, b = Math.round(clamp(v) * 255)
    d[k] = b; d[k + 1] = b; d[k + 2] = b; d[k + 3] = Math.round(clamp(a) * 255)
  }
  g.putImageData(img, 0, 0)
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace
  m.set(key, t); S.own(t)
  return t
}
/** край «стакана» в текстуре (доля полуширины) и множитель размера плоскости: граница половинной прозрачности
 *  приходится ровно на край коробки */
const CLOUD_E = 0.16
const CLOUD_K = 1 / (1 - 0.75 * CLOUD_E)
/** «стакан»: скруглённый прямоугольник с мягким (но не размытым) краем, к дну чуть гуще */
const cloudP: Painter = (x, y) => {
  const E = CLOUD_E, R = 0.42, qx = Math.abs(x) - (1 - E - R), qy = Math.abs(y) - (1 - E - R)
  const dd = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - R
  return [1, (1 - smooth(-E * 0.5, E, dd)) * (0.8 + 0.2 * (1 - (y + 1) / 2))]
}
/** мягкая полоса (свечение у дна, слой осадка): по вертикали — гаусс, по горизонтали — мягкие концы */
const bandP: Painter = (x, y) => [1, Math.exp(-y * y * 3.2) * (1 - smooth(0.55, 1, Math.abs(x)))]
/** слой белого осадка на дне: бугристый верх, тонкий холодный контур по верху и бокам, чуть темнее книзу (объём) */
const sedimentP: Painter = (x, y) => {
  const top = 0.42 + 0.08 * Math.sin(x * 8.3 + 0.7) + 0.05 * Math.sin(x * 21 + 2) - 0.35 * x ** 8, bot = -0.85
  const side = (0.985 - Math.abs(x)) * 14, dTop = top - y
  const inside = Math.min(dTop, y - bot, side)
  const rim = 1 - smooth(0.05, 0.16, Math.min(dTop, side))
  const v = 0.9 + 0.1 * smooth(bot, top, y)
  return [v - (v - 0.52) * rim * 0.85, smooth(-0.035, 0.035, inside)]
}
/** хлопок: неровное пятно из кружков, тёмная кайма (видно и белое на белом), лёгкий блик; base — яркость середины */
function blobP(seed: number, lumps: number, soft: number, base = 0.9): Painter {
  const r = rng(seed), cs: Array<[number, number, number]> = [[0, 0, 0.46]]
  for (let k = 0; k < lumps; k++) {
    const a = (k / lumps) * 6.283 + r() * 0.8, d = 0.2 + r() * 0.24
    cs.push([Math.cos(a) * d, Math.sin(a) * d * 0.82, 0.2 + r() * 0.17])
  }
  return (x, y) => {
    let dd = Infinity
    for (const [cx, cy, cr] of cs) dd = Math.min(dd, Math.hypot(x - cx, y - cy) - cr)
    const a = 1 - smooth(-soft, soft, dd), rim = smooth(-0.2, 0, dd)
    const hl = Math.exp(-((x + 0.2) ** 2 + (y - 0.24) ** 2) / 0.018)
    return [base - 0.3 * rim + 0.1 * hl, a]
  }
}
/** муть / порошок: россыпь мелких точек */
function dustP(seed: number): Painter {
  const r = rng(seed), ds: Array<[number, number, number]> = []
  for (let k = 0; k < 9; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.7; ds.push([Math.cos(a) * d, Math.sin(a) * d, 0.09 + r() * 0.07]) }
  return (x, y) => {
    let dd = Infinity
    for (const [cx, cy, cr] of ds) dd = Math.min(dd, Math.hypot(x - cx, y - cy) - cr)
    return [0.86 - 0.3 * smooth(-0.06, 0, dd), 1 - smooth(-0.03, 0.03, dd)]
  }
}
/** кристаллик: кубик в изометрии (верхняя грань светлее, правая темнее) */
const cubeP: Painter = (x, y) => {
  const R = 0.86, ax = Math.abs(x)
  const dd = Math.max(ax - R * 0.866, Math.abs(y) + ax * 0.577 - R)
  const th = Math.atan2(y, x) * (180 / Math.PI)
  const face = th >= 30 && th <= 150 ? 1 : th < 30 && th >= -90 ? 0.66 : 0.82
  return [face * (1 - 0.22 * smooth(-0.07, 0, dd)), 1 - smooth(-0.02, 0.02, dd)]
}
/** игла: длинный тонкий ромб, верх светлее */
const needleP: Painter = (x, y) => {
  const dd = Math.abs(x) / 0.96 + Math.abs(y) / 0.2 - 1
  return [(y > 0 ? 1 : 0.74) * (1 - 0.2 * smooth(-0.25, 0, dd)), 1 - smooth(-0.04, 0.04, dd)]
}
/** капля (масло) */
const dropP: Painter = (x, y) => {
  const d = Math.hypot(x, y) - 0.8
  return [0.85 - 0.3 * smooth(-0.18, 0, d) + 0.15 * Math.exp(-((x + 0.3) ** 2 + (y - 0.32) ** 2) / 0.02), 1 - smooth(-0.03, 0.03, d)]
}
/** пузырёк: тонкое кольцо, слабая заливка и блик */
const bubbleP: Painter = (x, y) => {
  const rr = Math.hypot(x, y), ring = 1 - smooth(0.035, 0.1, Math.abs(rr - 0.82))
  const fill = rr < 0.82 ? 0.12 : 0, hl = Math.exp(-((x + 0.36) ** 2 + (y - 0.38) ** 2) / 0.012)
  return [1, Math.max(ring * 0.9, fill, hl)]
}
/** клуб пара: мягкое округлое пятно, чуть шире, чем выше */
const wispP: Painter = (x, y) => [1, Math.exp(-(x * x / 0.3 + y * y / 0.22) * 2.2) * 0.95]

const plane = (S: Stage): PlaneGeometry => {
  let g = PLANE.get(S)
  if (!g) { g = new PlaneGeometry(1, 1); PLANE.set(S, g); S.own(g) }
  return g
}
/** плоский спрайт-меш с текстурой (лицом к камере), спрятан до pose; прячется сам в каждом S.reset() */
export function quad(S: Stage, map: CanvasTexture, depthTest = true): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const m = new Mesh(plane(S), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest }))
  m.visible = false
  S.add(m)
  S.onReset(() => { m.visible = false })
  return m
}
/** белое вещество (белый / восковой осадок, белые кристаллы): в светлой теме рисуется с тёмным контуром */
const isWhite = (tint: string | null | undefined): boolean => tint === 'white' || tint === 'waxy-white'
/** контур белого осадка и молочная муть на светлом фоне */
const WHITE_EDGE = 0x6b7891
const WHITE_MURK = 0xbcc6d6
/** мягкая горизонтальная полоса (свечение у дна, слой осадка) */
export const bandTexture = (S: Stage): CanvasTexture => paint(S, 'band', 128, 64, bandP)
/** выставить плоский меш на кадр: центр, размеры, цвет, прозрачность, поворот в плоскости экрана */
export const showQuad = (m: Mesh<PlaneGeometry, MeshBasicMaterial>, x: number, y: number, z: number, w: number, h: number, color: number, a: number, rot = 0): void => {
  m.visible = a > 0.003
  if (!m.visible) return
  m.position.set(x, y, z); m.scale.set(w, h, 1); m.rotation.z = rot
  m.material.color.setHex(color); m.material.opacity = a
}

/** текстура хлопьев осадка по виду (director.md § 3.4: texture) */
export type PrecipTexture = 'jelly' | 'curdy' | 'flakes' | 'powder' | 'crystals' | 'needles' | 'gel' | 'oil'
function flakeTex(S: Stage, tex: PrecipTexture, v: number): CanvasTexture {
  switch (tex) {
    case 'powder': return paint(S, 'dust' + v, 64, 64, dustP(31 + v))
    case 'crystals': return paint(S, 'cube', 64, 64, cubeP)
    case 'needles': return paint(S, 'needle', 128, 32, needleP)
    case 'oil': return paint(S, 'drop', 64, 64, dropP)
    case 'curdy': return paint(S, 'curd' + v, 96, 96, blobP(53 + v * 7, 8, 0.03))
    case 'flakes': return paint(S, 'flake' + v, 96, 96, blobP(71 + v * 5, 4, 0.02))
    default: return paint(S, 'jelly' + v, 96, 96, blobP(11 + v * 9, 5, 0.06, 1))   // jelly, gel: светлее и мягче
  }
}

// ================================================================ образец вещества (О1): единые правила вида
// Один набор правил для всех «образцов» — 3D-кристалликов и горок (props.ts Sample), кусочков и порошка на столе
// (bench.ts Specimen) и кристаллов из раствора (Crystals ниже):
//   белое     — белое тело, затенённые грани холодные (не серые), тонкий холодный контур и мягкая тень;
//   бесцветное — стекло: прозрачное холодное тело, контур с рёбрами и блики;
//   чёрное    — в тёмной теме светлый контур и блик;
//   цветное   — свой цвет, грани темнее того же цвета, контур темнее (в тёмной теме у тёмных — светлый).
export type SampleKind = 'white' | 'glass' | 'dark' | 'color'
export type SampleLook = {
  kind: SampleKind
  /** тело и его непрозрачность (у стекла — малая) */
  body: number; bodyA: number
  /** затенённые грани, рёбра и кромка: цвет и сила */
  shade: number; shadeA: number
  /** контур */
  edge: number; edgeA: number
  /** тень под образцом */
  shadow: number; shadowA: number
  /** блик 0…1 */
  glint: number
}
/** бесцветное вещество (стекло): слово «colourless» / «clear» вместо цвета */
export const isGlassTint = (tint: string | null | undefined): boolean => tint === 'colourless' || tint === 'clear'
/** бесцветное твёрдое вещество по фактам сценария (facts.color: «colourless crystals») — его образец рисуется стеклом:
 *  sample(S, { …, glass: clearSolid(sc) }) */
export const clearSolid = (sc: { facts?: { state25?: string; color?: L10n } }): boolean =>
  sc.facts?.state25 === 'solid' && /colou?rless/i.test(sc.facts.color?.en ?? '')
/** цвет образца по слову (у бесцветного — почти белый, без предупреждения TINTS) */
export const sampleColor = (tint: string): number => (isGlassTint(tint) ? 0xf4f7fb : tintColor(tint))
const lumaOf = (c: number): number => (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255
const chromaOf = (c: number): number => (Math.max((c >> 16) & 255, (c >> 8) & 255, c & 255) - Math.min((c >> 16) & 255, (c >> 8) & 255, c & 255)) / 255
/** вид образца цвета col в теме th (glass — бесцветное стекло) */
export function sampleLook(col: number, th: Theme, glass = false): SampleLook {
  const dark = th === 'dark', L = lumaOf(col)
  if (glass) return {
    kind: 'glass', body: dark ? 0xc4dcff : 0xdfeafa, bodyA: dark ? 0.22 : 0.62,
    shade: dark ? 0x9ec0f0 : 0x8eaad4, shadeA: dark ? 0.32 : 0.5,
    edge: dark ? 0xb4d0ff : 0x5f7aa6, edgeA: 0.95,
    shadow: dark ? 0x000000 : 0x5a6a86, shadowA: dark ? 0.35 : 0.22, glint: 1,
  }
  if (L > 0.84 && chromaOf(col) < 0.12) return {
    kind: 'white', body: dark ? col : mixHex(col, 0xffffff, 0.7), bodyA: 1,
    shade: dark ? 0x8d9cba : 0x9fb0cd, shadeA: dark ? 0.5 : 0.46,
    edge: dark ? 0x0a1020 : 0x7d8daa, edgeA: dark ? 0.45 : 0.9,
    shadow: dark ? 0x000000 : 0x5a6578, shadowA: dark ? 0.5 : 0.36, glint: 0,
  }
  if (L < 0.21) return {
    kind: 'dark', body: col, bodyA: 1,
    shade: 0x000000, shadeA: dark ? 0.3 : 0.4,
    edge: dark ? 0xb6c4e2 : mixHex(col, 0x000000, 0.35), edgeA: 0.95,
    shadow: 0x000000, shadowA: dark ? 0.5 : 0.28, glint: dark ? 0.75 : 0.5,
  }
  return {
    kind: 'color', body: col, bodyA: 1,
    shade: mixHex(col, 0x10141f, 0.55), shadeA: 0.42,
    edge: dark ? (L < 0.42 ? 0xaab7cf : 0x0a1020) : L > 0.6 ? mixHex(col, 0x2a3346, 0.6) : mixHex(col, 0x000000, 0.45), edgeA: dark ? 0.7 : 0.9,
    shadow: dark ? 0x000000 : 0x5a6578, shadowA: dark ? 0.45 : 0.3, glint: 0.42,
  }
}

/** форма кусочка образца: кристаллик-кубик, игла, пластинка, неровный кусочек, горка порошка */
export type GrainShape = 'cube' | 'needle' | 'plate' | 'lump' | 'dome'
type GrainGeo = {
  /** знаковое расстояние до края (< 0 — внутри) */
  d: (x: number, y: number) => number
  /** затенение 0…1 (грани, рёбра, кромка) */
  shade: (x: number, y: number) => number
  /** блик 0…1 */
  glint: (x: number, y: number) => number
  /** рёбра внутри силуэта (стекло): 0…1 */
  ridge?: (x: number, y: number) => number
  /** доп. непрозрачность вне силуэта (крупинки у подножия горки) */
  extra?: (x: number, y: number) => number
  /** размер текстуры */
  tw: number; th: number
}
const win = (a: number, b: number, x: number, e = 0.08): number => smooth(a - e, a + e, x) * (1 - smooth(b - e, b + e, x))
/** расстояние до отрезка ab и параметр проекции 0…1 */
const segDist = (x: number, y: number, ax: number, ay: number, bx: number, by: number): [number, number] => {
  const vx = bx - ax, vy = by - ay, t = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy))
  return [Math.hypot(x - ax - vx * t, y - ay - vy * t), t]
}
const CUBE_R = 0.86
const cubeGeo: GrainGeo = {
  tw: 96, th: 96,
  d: (x, y) => { const ax = Math.abs(x); return Math.max(ax - CUBE_R * 0.866, Math.abs(y) + ax * 0.577 - CUBE_R) },
  shade: (x, y) => {
    const R = CUBE_R, ax = Math.abs(x), th = Math.atan2(y, x) * (180 / Math.PI)
    const face = th >= 30 && th <= 150 ? 0 : th < 30 && th >= -90 ? 1 : 0.48
    const rd = y >= 0 ? Math.abs(y - ax * 0.577) * 0.866 : ax
    const d = Math.max(ax - R * 0.866, Math.abs(y) + ax * 0.577 - R)
    return clamp(face + 0.7 * (1 - smooth(0.012, 0.04, rd)) + 0.3 * smooth(-0.14, 0, d))
  },
  ridge: (x, y) => { const ax = Math.abs(x), rd = y >= 0 ? Math.abs(y - ax * 0.577) * 0.866 : ax; return 1 - smooth(0.014, 0.045, rd) },
  glint: (x, y) => {
    const R = CUBE_R, [d1, t1] = segDist(x, y, -0.866 * R, 0.5 * R, 0, R)
    const s1 = Math.exp(-((d1 - 0.11) ** 2) / 0.0016) * win(0.18, 0.78, t1)
    const s2 = Math.exp(-((x + 0.866 * R - 0.15) ** 2) / 0.0014) * win(-0.32, 0.3, y)
    const sp = Math.exp(-((x + 0.08) ** 2 + (y - 0.72) ** 2) / 0.004)
    return clamp(s1 + 0.55 * s2 + 0.8 * sp) * (y > 0.08 * Math.abs(x) - 0.5 ? 1 : 0)
  },
}
const needleGeo: GrainGeo = {
  tw: 128, th: 32,
  d: (x, y) => (Math.abs(x) / 0.96 + Math.abs(y) / 0.86 - 1) * 0.3,
  shade: (x, y) => clamp((y < 0 ? 0.85 : 0) + 0.7 * (1 - smooth(0.04, 0.14, Math.abs(y))) * 0.5 + 0.35 * smooth(-0.06, 0, (Math.abs(x) / 0.96 + Math.abs(y) / 0.86 - 1) * 0.3)),
  ridge: (_x, y) => 1 - smooth(0.05, 0.16, Math.abs(y)),
  glint: (x, y) => Math.exp(-((y - 0.38) ** 2) / 0.02) * win(-0.62, 0.38, x, 0.12),
}
const plateGeo: GrainGeo = {
  tw: 96, th: 96,
  d: (x, y) => { const ax = Math.abs(x); return Math.max(ax - 0.84, Math.abs(y) * 1.6 + ax * 0.577 - 0.9) },
  shade: (x, y) => { const ax = Math.abs(x), d = Math.max(ax - 0.84, Math.abs(y) * 1.6 + ax * 0.577 - 0.9); return clamp(0.12 + 0.5 * smooth(0.3, -0.6, y) + 0.45 * smooth(-0.14, 0, d)) },
  glint: (x, y) => { const [d1, t1] = segDist(x, y, -0.84, 0.04, -0.3, 0.43); return Math.exp(-((d1 - 0.1) ** 2) / 0.0016) * win(0.15, 0.85, t1) },
}
const lumpRad = (seed: number): ((th: number) => number) => {
  const r = rng(seed), p1 = r() * 6.28, p2 = r() * 6.28, a1 = 0.08 + r() * 0.06, a2 = 0.04 + r() * 0.04
  return (th) => 0.8 + a1 * Math.sin(3 * th + p1) + a2 * Math.sin(5 * th + p2)
}
const lumpGeo = (seed: number): GrainGeo => {
  const R = lumpRad(seed), d = (x: number, y: number): number => Math.hypot(x, y * 1.12) - R(Math.atan2(y, x))
  return {
    tw: 96, th: 96, d,
    shade: (x, y) => clamp(0.75 * smooth(-0.3, 0.9, (x - y) * 0.6) + 0.4 * smooth(-0.16, -0.01, d(x, y))),
    glint: (x, y) => Math.exp(-((x + 0.3) ** 2 / 0.03 + (y - 0.36) ** 2 / 0.012)),
  }
}
const domeRad = (th: number): number => 1 + 0.04 * Math.sin(7 * th) + 0.03 * Math.sin(13 * th + 1)
const domeDist = (x: number, y: number): number => { const yy = (y + 0.7) / 1.2; return Math.hypot(x / 0.94, Math.max(0, yy)) - domeRad(Math.atan2(Math.max(0, yy), x)) }
const domeGrains = (x: number, y: number, k = 1): number => {
  const g = (cx: number, cy: number, r: number): number => 1 - smooth(r * 0.6 * k, r * k, Math.hypot(x - cx, y - cy))
  return Math.max(g(-0.98, -0.72, 0.05), g(0.99, -0.74, 0.045), g(-0.86, -0.78, 0.035), g(0.8, -0.8, 0.04))
}
const domeGeo: GrainGeo = {
  tw: 96, th: 96,
  d: (x, y) => (y < -0.7 ? Math.max(domeDist(x, y), -0.7 - y) : domeDist(x, y)),
  shade: (x, y) => clamp(0.65 * smooth(-0.2, 1, x * 0.7 - y * 0.3) + 0.35 * Math.max(0, Math.sin(x * 47 + y * 13) * Math.sin(y * 41 - x * 9)) + 0.4 * smooth(-0.12, -0.01, domeDist(x, y))),
  glint: (x, y) => Math.exp(-((x + 0.32) ** 2 / 0.04 + (y - 0.05) ** 2 / 0.012)) * 0.5,
  extra: (x, y) => domeGrains(x, y),
}
const grainGeo = (shape: GrainShape, seed: number): GrainGeo =>
  shape === 'cube' ? cubeGeo : shape === 'needle' ? needleGeo : shape === 'plate' ? plateGeo : shape === 'lump' ? lumpGeo(seed) : domeGeo
/** мягкая тень-эллипс под образцом */
const grainShadowP: Painter = (x, y) => [1, Math.exp(-(x * x * 2.6 + y * y * 9))]

/** один кусочек образца: тень, контур (силуэт за телом), тело, грани, рёбра стекла, блик — по правилам sampleLook */
export class Grain {
  private readonly shadow: Mesh<PlaneGeometry, MeshBasicMaterial> | null
  private readonly edge: Mesh<PlaneGeometry, MeshBasicMaterial>
  private readonly body: Mesh<PlaneGeometry, MeshBasicMaterial>
  private readonly shade: Mesh<PlaneGeometry, MeshBasicMaterial>
  private readonly ring: Mesh<PlaneGeometry, MeshBasicMaterial>
  private readonly glint: Mesh<PlaneGeometry, MeshBasicMaterial>
  readonly shape: GrainShape
  constructor(S: Stage, shape: GrainShape, o: { seed?: number; shadow?: boolean } = {}) {
    this.shape = shape
    const seed = o.seed ?? 0, G = grainGeo(shape, seed), key = `grain-${shape}${shape === 'lump' ? seed : ''}`
    const inside = (x: number, y: number): number => Math.max(1 - smooth(-0.02, 0.02, G.d(x, y)), G.extra ? G.extra(x, y) : 0)
    this.shadow = o.shadow === false ? null : quad(S, paint(S, 'grain-shadow', 64, 32, grainShadowP))
    this.edge = quad(S, paint(S, key + '-sil', G.tw, G.th, (x, y) => [1, inside(x, y)]))
    this.body = quad(S, paint(S, key + '-body', G.tw, G.th, (x, y) => [1, inside(x, y)]))
    this.shade = quad(S, paint(S, key + '-shade', G.tw, G.th, (x, y) => [1, G.shade(x, y) * inside(x, y)]))
    this.ring = quad(S, paint(S, key + '-ring', G.tw, G.th, (x, y) => {
      const d = G.d(x, y), band = 1 - smooth(0.025, 0.06, Math.abs(d + 0.035))
      return [1, Math.max(band, (G.ridge ? G.ridge(x, y) * 0.75 : 0) * (1 - smooth(-0.04, 0, d)))]
    }))
    this.glint = quad(S, paint(S, key + '-glint', G.tw, G.th, (x, y) => [1, G.glint(x, y) * (1 - smooth(-0.06, -0.02, G.d(x, y)))]))
  }
  /** x, y — центр; w, h — размер; rot — поворот в плоскости кадра; edgeW — толщина контура (единицы сцены);
   *  shadow — тень под кусочком (по умолчанию да, если создана) */
  show(o: { x: number; y: number; z: number; w: number; h: number; a: number; look: SampleLook; rot?: number; edgeW?: number; shadow?: number }): void {
    const { x, y, z, w, h, look: L } = o, a = clamp(o.a), rot = o.rot ?? 0, t = o.edgeW ?? 0.04, glass = L.kind === 'glass'
    if (this.shadow) {
      const sw = Math.max(w, h * 0.6) * 1.2, sy = y - h * (this.shape === 'dome' ? 0.36 : this.shape === 'needle' ? 0.9 : 0.47)
      showQuad(this.shadow, x + w * 0.04, sy, z - 0.2, sw, sw * 0.26, L.shadow, a * L.shadowA * (o.shadow ?? 1))
    }
    showQuad(this.edge, x, y, z - 0.05, w + 2 * t, h + 2 * t, L.edge, glass ? 0 : a * L.edgeA, rot)
    showQuad(this.body, x, y, z, w, h, L.body, a * L.bodyA, rot)
    showQuad(this.shade, x, y, z + 0.01, w, h, L.shade, a * L.shadeA, rot)
    showQuad(this.ring, x, y, z + 0.015, w, h, L.edge, glass ? a * L.edgeA : 0, rot)
    showQuad(this.glint, x, y, z + 0.02, w, h, 0xffffff, a * L.glint * (this.shape === 'dome' ? 0.5 : 1), rot)
  }
  hide(): void { for (const m of [this.shadow, this.edge, this.body, this.shade, this.ring, this.glint]) if (m) m.visible = false }
}

// ================================================================ частица раствора: ион или молекула
/** комплексный ион: центр, лиганды и форма ([Zn(OH)₄]²⁻ — Zn, OH, 4, тетраэдр) */
export type ComplexSpec = { center: string; ligand: string; n: number; shape?: 'tetrahedron' | 'octahedron' | 'square' | 'linear' }
/** вид частицы в растворе: формула, сколько штук (на наименьший набор по уравнению), цвет иона в растворе */
export type SolIon = { f: string; n: number; tint?: string | null; complex?: ComplexSpec | null }

type PAtom = { el: string; p: Vec3; r: number; sym?: string; q?: string; label: boolean }
type PDef = {
  f: string; charge: number; kind: 'mono' | 'hyd' | 'group' | 'mol'
  atoms: PAtom[]; bonds: Array<[number, number, number]>; R: number
  /** подпись формулы над частицей (у многоатомных) */
  tag: boolean
  /** элемент для точки легенды */
  el: string
}
/** радиусы ионов-«шаров» с атомами H (как в structures/ionicLattice) */
const HYD_PM: Readonly<Record<string, number>> = { 'OH⁻': 137, 'NH₄⁺': 148, 'H₃O⁺': 100 }
/** длина связи «центр – лиганд» в многоатомном ионе раствора и масштаб молекул (единицы сцены) */
const GROUP_L = 0.7
const MOL_K = 0.6
const groupR = (el: string): number => elStyle(el).r * (el === 'H' ? 0.55 : 0.52)
const cleanF = (f: string): string => f.replace(/[↓↑\s]/g, '')
const unit = (v: readonly number[]): Vec3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const T4: Vec3[] = [unit([1, 1, 1]), unit([-1, -1, 1]), unit([-1, 1, -1]), unit([1, -1, -1])]

let BY_FORMULA: Map<string, string> | null = null
/** id карточки по формуле (H₂O → h2o, HNO₂ → hno2); нет — null */
export function idByFormula(f: string): string | null {
  if (!BY_FORMULA) {
    BY_FORMULA = new Map()
    for (const c of Object.values(compoundById)) if (!BY_FORMULA.has(c.formulaUnicode)) BY_FORMULA.set(c.formulaUnicode, c.id)
  }
  return BY_FORMULA.get(cleanF(f)) ?? null
}

const extentOf = (atoms: PAtom[]): number => Math.max(0.25, ...atoms.map((a) => Math.hypot(a.p[0], a.p[1], a.p[2]) + a.r))
const mainEl = (els: Array<{ el: string }>): string => (els.find((e) => e.el !== 'O' && e.el !== 'H') ?? els[0]).el

/** строение частицы по формуле: одноатомный ион, ион-«шар» с H (OH⁻, NH₄⁺, H₃O⁺), многоатомный ион, комплекс, молекула */
function partDef(f0: string, cx?: ComplexSpec | null): PDef {
  const f = cleanF(f0), charge = chargeOf(f)
  if (cx) return complexDef(f, charge, cx)
  const els = parseElems(f), tot = els.reduce((s, e) => s + e.n, 0)
  if (charge !== 0 && tot === 1) {
    const el = els[0].el, r = el === 'H' ? 0.28 : ionR(el, charge)
    return { f, charge, kind: 'mono', atoms: [{ el, p: [0, 0, 0], r, q: qText(charge), label: true }], bonds: [], R: r, tag: false, el }
  }
  if (charge !== 0 && HYD_PM[f] !== undefined) {
    // OH⁻, NH₄⁺, H₃O⁺: узел — сам ион (подпись «OH⁻»), атомы H — у края шара
    const heavy = els.find((e) => e.el !== 'H') as { el: string; n: number }, nH = els.find((e) => e.el === 'H')?.n ?? 0
    const rA = 0.24 + 0.0022 * HYD_PM[f]
    const dirs: Vec3[] = nH === 4 ? T4 : nH === 3 ? [0, 1, 2].map((i) => unit([Math.cos(i * 2.094) * 0.94, -0.34, Math.sin(i * 2.094) * 0.94])) : [unit([0.72, 0.5, 0.48])]
    const atoms: PAtom[] = [{ el: heavy.el, p: [0, 0, 0], r: rA, sym: rich(f.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+$/, '')), q: qText(charge), label: true }]
    for (const d of dirs) atoms.push({ el: 'H', p: [d[0] * (rA + 0.1), d[1] * (rA + 0.1), d[2] * (rA + 0.1)], r: groupR('H'), label: false })
    return { f, charge, kind: 'hyd', atoms, bonds: dirs.map((_, k): [number, number, number] => [0, k + 1, 1]), R: extentOf(atoms), tag: false, el: heavy.el }
  }
  if (charge !== 0) {
    const T = ionTpl(f)
    const anchor: Vec3 = T.anchor >= 0 ? T.atoms[T.anchor].p : [0, 0, 0]
    const atoms: PAtom[] = T.atoms.map((a) => ({ el: a.el, p: [(a.p[0] - anchor[0]) * GROUP_L, (a.p[1] - anchor[1]) * GROUP_L, (a.p[2] - anchor[2]) * GROUP_L] as Vec3, r: groupR(a.el), label: false }))
    return { f, charge, kind: 'group', atoms, bonds: T.bonds.map((b) => [b[0], b[1], b[2]]), R: extentOf(atoms), tag: true, el: mainEl(els) }
  }
  const id = idByFormula(f)
  if (id) {
    const M = molModel(id)
    const atoms: PAtom[] = M.atoms.map((a) => ({ el: a.el, p: [a.p[0] * MOL_K, a.p[1] * MOL_K, a.p[2] * MOL_K] as Vec3, r: elStyle(a.el).r * MOL_K, label: false }))
    return { f, charge: 0, kind: 'mol', atoms, bonds: M.bonds.map((b) => [b[0], b[1], b[2]]), R: extentOf(atoms), tag: true, el: mainEl(els) }
  }
  console.warn(`formationSchool acts/solution: нет карточки для молекулы «${f}» — атомы в ряд`)
  const atoms: PAtom[] = els.flatMap((e) => Array.from({ length: e.n }, () => ({ el: e.el, p: [0, 0, 0] as Vec3, r: elStyle(e.el).r * MOL_K, label: false })))
  atoms.forEach((a, i) => { a.p = [(i - (atoms.length - 1) / 2) * 0.7, 0, 0] })
  return { f, charge: 0, kind: 'mol', atoms, bonds: atoms.slice(1).map((_, i): [number, number, number] => [i, i + 1, 1]), R: extentOf(atoms), tag: true, el: mainEl(els) }
}

/** комплексный ион: центр, донорные атомы лигандов по форме, атомы H лигандов — наружу */
function complexDef(f: string, charge: number, cx: ComplexSpec): PDef {
  const cEl = parseElems(cx.center)[0]?.el ?? 'Zn'
  const lig = parseElems(cx.ligand), donor = lig.find((e) => e.el !== 'H')?.el ?? 'O', nH = lig.find((e) => e.el === 'H')?.n ?? 0
  const shape = cx.shape ?? (cx.n === 6 ? 'octahedron' : cx.n === 2 ? 'linear' : 'tetrahedron')
  const dirs: Vec3[] = shape === 'octahedron' ? [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
    : shape === 'square' ? [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0]] : shape === 'linear' ? [[1, 0, 0], [-1, 0, 0]] : T4
  const L = 0.95, atoms: PAtom[] = [{ el: cEl, p: [0, 0, 0], r: groupR(cEl), label: false }], bonds: Array<[number, number, number]> = []
  dirs.slice(0, cx.n).forEach((d) => {
    const di = atoms.length
    atoms.push({ el: donor, p: [d[0] * L, d[1] * L, d[2] * L], r: groupR(donor), label: false })
    bonds.push([0, di, 1])
    for (let h = 0; h < nH; h++) {
      // H наружу: у OH — по оси, у H₂O / NH₃ — веером вокруг оси
      const side = unit([d[1] + 0.31, d[2] - d[0] + 0.17, d[0] + 0.23]), tilt = nH === 1 ? 0 : 0.62
      const ang = (h / Math.max(1, nH)) * 6.283
      const u = unit([d[0] + tilt * (side[0] * Math.cos(ang)), d[1] + tilt * (side[1] * Math.cos(ang) + Math.sin(ang) * 0.5), d[2] + tilt * side[2] * Math.cos(ang)])
      atoms.push({ el: 'H', p: [d[0] * L + u[0] * 0.42, d[1] * L + u[1] * 0.42, d[2] * L + u[2] * 0.42], r: groupR('H'), label: false })
      bonds.push([di, atoms.length - 1, 1])
    }
  })
  return { f, charge, kind: 'group', atoms, bonds, R: extentOf(atoms), tag: true, el: cEl }
}

/** один ион или молекула раствора: атомы движка, подпись формулы, свечение «внимание», цветной ореол, зачёркивание */
export class SolParticle {
  readonly S: Stage
  readonly f: string
  readonly charge: number
  readonly kind: PDef['kind']
  /** радиус охвата с шариками, единицы сцены */
  readonly R: number
  /** номер вида, номер внутри вида, номер «стакана»-источника */
  readonly sp: number
  readonly i: number
  readonly src: number
  readonly atoms: Atom[]
  readonly sticks: Stick[]
  readonly tag: FreeLabel | null
  readonly glow: Glow
  readonly halo: Glow | null
  private readonly def: PDef
  private readonly strikeM: Mesh<PlaneGeometry, MeshBasicMaterial>
  // дом и движение (единицы сцены)
  hx = 0; hy = 0; sx = 0; sy = 0; bx = 0; by = 0; room = 0.2
  ph1 = 0; ph2 = 0; fx = 0.3; fy = 0.24; yaw0 = 0; w = 0.25; pitch0 = 0.3; delay = 0
  solid = false
  /** первая частица своего вида — у неё подпись формулы */
  rep = false
  // состояние на кадр (после pose — можно поправить и вызвать apply())
  x = 0; y = 0; z = 0; a = 0; s = 1; yaw = 0; pitch = 0; hot = 0; strike = 0; tagA = 0; labA = 1; haloA = 1
  /** поворот вокруг оси частицы (z шаблона) до yaw / pitch — сцена ставит сама (пирамида ClO₃⁻ «треногой») */
  roll = 0

  constructor(S: Stage, f: string, o: { sp?: number; i?: number; src?: number; tint?: string | null; complex?: ComplexSpec | null } = {}) {
    this.S = S
    const def = (this.def = partDef(f, o.complex))
    this.f = def.f; this.charge = def.charge; this.kind = def.kind; this.R = def.R
    this.sp = o.sp ?? 0; this.i = o.i ?? 0; this.src = o.src ?? 0
    this.atoms = def.atoms.map((a) => S.atom(a.el, a.sym ? { sym: a.sym } : undefined))
    this.sticks = def.bonds.map(([i, j, ord]) => S.stick(this.atoms[i], this.atoms[j], ord))
    this.tag = def.tag ? S.label('', { cls: 'tag', size: 18 }) : null
    this.glow = S.glow()
    this.halo = o.tint && !isColourless(o.tint) ? S.glow(tintColor(o.tint)) : null
    this.strikeM = quad(S, paint(S, 'bar', 64, 8, () => [1, 1]))
    S.onReset(() => { this.strikeM.visible = false })
    // проверка состава: атомы частицы = формула (кроме комплексов — у них формула со скобками)
    if (!o.complex) {
      const want = parseElems(def.f), have = def.atoms.map((a) => a.el)
      console.assert(want.every((w) => have.filter((x) => x === w.el).length === w.n) && have.length === want.reduce((s, w) => s + w.n, 0),
        `acts/solution: состав частицы ${def.f}`, have.join(''))
    }
  }

  /** элемент для точки легенды */
  get el(): string { return this.def.el }

  /** перенести состояние кадра в атомы, подпись, свечения */
  apply(): void {
    const S = this.S, a = this.a, s = this.s, c: Vec3 = [this.x, this.y, this.z]
    this.def.atoms.forEach((d, k) => {
      const at = this.atoms[k], q = place([d.p[0] * s, d.p[1] * s, d.p[2] * s], c, this.yaw, this.pitch, this.roll)
      at.at(q[0], q[1], q[2])
      at.a = a; at.r = d.r * s; at.labA = d.label ? this.labA : 0
      if (d.q) { at.q = d.q; at.qA = 1 }
    })
    for (const st of this.sticks) st.a = 1
    if (this.tag) {
      this.tag.html = rich(this.f)
      this.tag.x = this.x; this.tag.y = this.y + this.R * s + 0.3; this.tag.a = a * this.tagA
    }
    const g = this.glow
    g.x = this.x; g.y = this.y; g.z = this.z - 0.9; g.s = this.R * s * 3.3 + 0.5; g.a = a * clamp(this.hot) * 0.85
    if (this.halo) { const h = this.halo; h.x = this.x; h.y = this.y; h.z = this.z - 1.0; h.s = this.R * s * 3.6 + 0.4; h.a = a * this.haloA * 0.5 }
    // зачёркивание: косая черта через частицу, растёт слева направо
    const k = clamp(this.strike) * Math.min(1, a * 1.6)
    if (k > 0.003) {
      const L = this.R * s * 2.5, ang = -0.7, x0 = this.x - (L / 2) * Math.cos(ang), y0 = this.y - (L / 2) * Math.sin(ang), len = L * k
      showQuad(this.strikeM, x0 + (len / 2) * Math.cos(ang), y0 + (len / 2) * Math.sin(ang), this.z + this.R + 0.4, len, 0.075, cssColor(S.theme, '--pos'), Math.min(1, a * 1.4), ang)
    } else this.strikeM.visible = false
  }
}

// ================================================================ молекулы воды-фон (свои меши, без подписей)
type WMol = {
  ms: Mesh[]
  mO: MeshPhysicalMaterial; mH: MeshPhysicalMaterial; mS: MeshPhysicalMaterial
  hx: number; hy: number; sx: number; sy: number; room: number; delay: number
  ph1: number; ph2: number; fx: number; fy: number; yaw0: number; w: number; pitch: number; roll: number
}
/** геометрия воды-фона: O–H 0,56, угол 104,5° (как у настоящей молекулы), O 0,24, H 0,17 — мельче ионов */
const W_L = 0.56, W_HALF = (104.5 / 2) * (Math.PI / 180)
const W_LOCAL: Vec3[] = [[0, 0.13, 0], [-Math.sin(W_HALF) * W_L, 0.13 - Math.cos(W_HALF) * W_L, 0], [Math.sin(W_HALF) * W_L, 0.13 - Math.cos(W_HALF) * W_L, 0]]
const W_R = [0.24, 0.17, 0.17]
/** радиус охвата молекулы воды-фона */
export const WATER_EXTENT = Math.max(...W_LOCAL.map((p, i) => Math.hypot(p[0], p[1]) + W_R[i]))
const _up = new Vector3(0, 1, 0), _d = new Vector3(), _q = new Quaternion()

class WaterBg {
  readonly S: Stage
  readonly mols: WMol[] = []
  constructor(S: Stage, n: number) {
    this.S = S
    const mat = (): MeshPhysicalMaterial => new MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.3, transparent: true })
    for (let k = 0; k < n; k++) {
      const mO = mat(), mH = mat(), mS = mat()
      const ms = [new Mesh(S.geo.sphere, mO), new Mesh(S.geo.sphere, mH), new Mesh(S.geo.sphere, mH), new Mesh(S.geo.cyl, mS), new Mesh(S.geo.cyl, mS)]
      for (const m of ms) { m.visible = false; S.add(m) }
      this.mols.push({ ms, mO, mH, mS, hx: 0, hy: 0, sx: 0, sy: 0, room: 0.2, delay: 0, ph1: 0, ph2: 0, fx: 0.3, fy: 0.25, yaw0: 0, w: 0.3, pitch: 0, roll: 0 })
    }
    S.onReset(() => { for (const M of this.mols) for (const m of M.ms) m.visible = false })
  }
  /** одна молекула на кадр: центр, поворот, прозрачность; бледность — смесь с цветом фона */
  draw(M: WMol, x: number, y: number, z: number, t: number, a: number): void {
    if (a <= 0.003) return
    const th = this.S.theme, bg = cssColor(th, '--bg1'), pale = th === 'dark' ? 0.64 : 0.66
    M.mO.color.setHex(mixHex(elColor('O', th), bg, pale)); M.mH.color.setHex(mixHex(elColor('H', th), bg, th === 'dark' ? 0.6 : 0.25))
    M.mS.color.setHex(mixHex(this.S.C.stick, bg, pale))
    for (const m of [M.mO, M.mH, M.mS]) { m.opacity = a; m.depthWrite = a > 0.55 }
    const yaw = M.yaw0 + M.w * t, c: Vec3 = [x, y, z]
    const P = W_LOCAL.map((p) => place(p, c, yaw, M.pitch, M.roll))
    for (let i = 0; i < 3; i++) { const m = M.ms[i]; m.visible = true; m.position.set(P[i][0], P[i][1], P[i][2]); m.scale.setScalar(W_R[i]) }
    for (let i = 0; i < 2; i++) {
      const m = M.ms[3 + i], A = P[0], B = P[1 + i]
      _d.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); const L = _d.length(); _d.normalize()
      m.visible = true; m.position.set((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2)
      _q.setFromUnitVectors(_up, _d); m.quaternion.copy(_q); m.scale.set(0.05, L, 0.05)
    }
  }
}

// ================================================================ раскладка мест
type Spot = { x: number; y: number; R: number }
/** места частиц в коробке: «лучший из кандидатов» — далеко друг от друга и от занятых мест (детерминированно) */
function scatter(Rs: number[], b: Box, rnd: () => number, fixed: Spot[] = [], margin = 0.12): Vec2[] {
  const placed: Spot[] = [...fixed], out: Vec2[] = Rs.map(() => [b.x, b.y])
  const order = Rs.map((_, i) => i).sort((p, q) => Rs[q] - Rs[p])
  for (const i of order) {
    const R = Rs[i], wx = Math.max(0, b.w / 2 - R - margin), wy = Math.max(0, b.h / 2 - R - margin)
    let best: Vec2 = [b.x, b.y], bs = -Infinity
    for (let k = 0; k < 48; k++) {
      const x = b.x + (rnd() * 2 - 1) * wx, y = b.y + (rnd() * 2 - 1) * wy
      let s = 9
      for (const q of placed) s = Math.min(s, Math.hypot(x - q.x, y - q.y) - R - q.R)
      if (s > bs) { bs = s; best = [x, y] }
    }
    placed.push({ x: best[0], y: best[1], R }); out[i] = best
  }
  return out
}
/** запас хода вокруг места: половина зазора до ближайшего соседа */
function rooms(spots: Spot[], cap = 0.26): number[] {
  return spots.map((p, i) => {
    let g = 9
    spots.forEach((q, j) => { if (j !== i) g = Math.min(g, Math.hypot(p.x - q.x, p.y - q.y) - p.R - q.R) })
    return clamp(g / 2, 0.05, cap)
  })
}
/** плотная кучка у дна (кусочек твёрдого вещества, ионы после выпаривания): ряды, катионы и анионы вперемешку */
function pile(ps: SolParticle[], b: Box, cx = b.x, perRow = 4, ks = 1): Vec2[] {
  const cat = ps.filter((p) => p.charge > 0), an = ps.filter((p) => p.charge <= 0), seq: SolParticle[] = []
  while (cat.length || an.length) { if (cat.length) seq.push(cat.shift() as SolParticle); if (an.length) seq.push(an.shift() as SolParticle) }
  // плотная упаковка рядами (соседние ряды сдвинуты на половину шага — как шары в ящике)
  const d = 2 * Math.max(0.3, ...ps.map((p) => p.R)) * 0.95 * ks, out = new Map<SolParticle, Vec2>()
  const rows = Math.ceil(seq.length / perRow)
  seq.forEach((p, k) => {
    const row = Math.floor(k / perRow), col = k % perRow, n = Math.min(perRow, seq.length - row * perRow)
    const shift = rows > 1 ? (row % 2 ? d / 4 : -d / 4) : 0
    out.set(p, [cx + (col - (n - 1) / 2) * d + shift, boxBottom(b) + 0.3 + d / 2 + row * d * 0.87])
  })
  return ps.map((p) => out.get(p) as Vec2)
}

/** раскладка встречи: один ион в центре и соседи вокруг или цепочка «катион – анион» (касаются друг друга) */
function clusterLayout(ps: SolParticle[]): Vec2[] {
  const cats = ps.filter((p) => p.charge > 0), ans = ps.filter((p) => p.charge < 0), neu = ps.filter((p) => p.charge === 0)
  const out = new Map<SolParticle, Vec2>()
  const ringAngles = (n: number): number[] => (n === 1 ? [0] : n === 2 ? [180, 0] : n === 3 ? [90, 210, 330] : n === 4 ? [45, 135, 225, 315] : Array.from({ length: n }, (_, i) => 90 + (360 * i) / n))
  const hub = cats.length === 1 ? cats[0] : ans.length === 1 && cats.length > 1 ? ans[0] : null
  if (hub) {
    const ring = ps.filter((p) => p !== hub)
    out.set(hub, [0, 0])
    ringAngles(ring.length).forEach((deg, k) => { const p = ring[k], d = (hub.R + p.R) * 0.98, r = (deg * Math.PI) / 180; out.set(p, [Math.cos(r) * d, Math.sin(r) * d]) })
  } else {
    // цепочка: катион, анион, катион … (лишние — в конце), зигзагом
    const seq: SolParticle[] = []
    const A = [...cats], B = [...ans]
    let turn = A.length >= B.length
    while (A.length || B.length) { const src = turn ? (A.length ? A : B) : (B.length ? B : A); seq.push(src.shift() as SolParticle); turn = !turn }
    seq.push(...neu)
    let x = 0
    seq.forEach((p, k) => { if (k) x += (seq[k - 1].R + p.R) * 0.92; out.set(p, [x, k % 2 ? -0.3 : 0.3]) })
  }
  const pts = ps.map((p) => out.get(p) as Vec2), mx = pts.reduce((s, q) => s + q[0], 0) / pts.length, my = pts.reduce((s, q) => s + q[1], 0) / pts.length
  return pts.map((q) => [q[0] - mx, q[1] - my])
}

// ================================================================ «стакан» с раствором
/** вещество в «стакане»: формула (ярлык), цвет раствора, частицы; solid — твёрдый кусочек на дне (CaCO₃, Cu(OH)₂) */
export type SolSource = {
  f: string
  tint?: string | null
  ions?: SolIon[]
  solid?: boolean
  /** ярлык под «стаканом» (по умолчанию — формула); null — без ярлыка */
  label?: string | L10n | null
  /** вторая строка ярлыка (по умолчанию «раствор», у solid — нет); null — без неё */
  sub?: string | L10n | null
  /** сколько наборов частиц (по умолчанию 1) */
  copies?: number
}
export type SolutionOpts = {
  /** один или два «стакана» */
  sources: SolSource[]
  /** общий «стакан» (после слияния) */
  box?: Box
  /** «стаканы» до слияния (по умолчанию — левая и правая половины общего) */
  boxes?: Box[]
  /** молекул воды-фона (10–14; по умолчанию 12) */
  water?: number
  seed?: number
  /** цвет раствора после слияния (по умолчанию — смесь цветов «стаканов») */
  mixTint?: string | null
  /** занятые места в общем «стакане» (свои частицы сцены): ионы и вода их обходят */
  reserve?: Array<{ x: number; y: number; R: number }>
  /** масштаб частиц (маленький «стакан», два финала рядом: 0,8); по умолчанию 1 */
  scale?: number
}
/** встреча ионов: какие частицы (по видам), куда, доля пути; form — частицы сжимаются в хлопок осадка */
export type MeetSpec = {
  /** какие частицы: вид f, сколько n (по умолчанию 1), пропустить первые skip */
  ions: Array<{ f: string; n?: number; skip?: number }>
  /** центр встречи (по умолчанию — центр «стакана») */
  at?: Vec2
  k: number
  /** 0…1 — частицы сливаются в один хлопок и исчезают (дальше — Precipitate с from = meetAt) */
  form?: number
  /** подсветка участников (по умолчанию — пока идут: 0 → 1) */
  hot?: number
}
export type SolutionPose = {
  /** секунды (для медленного движения частиц) — обычно t кадра */
  t: number
  a?: number
  /** «стаканы»-облака */
  clouds?: number
  /** 0…1 — два «стакана» сливаются в один */
  merge?: number
  /** ярлыки формул под «стаканами» */
  cloudLabels?: number
  /** частицы (ионы и молекулы) */
  particles?: number
  /** молекулы воды-фон */
  water?: number
  /** подписи формул многоатомных частиц (по одной на вид) */
  labels?: number
  /** подписи у всех многоатомных частиц, а не только у первой своего вида */
  labelsAll?: boolean
  /** цвет общего «стакана» сейчас и смена цвета: tint → tintTo на долю tintK */
  tint?: string | null
  tintTo?: string | null
  tintK?: number
  /** уровень жидкости 0…1 (выпаривание) */
  level?: number
  /** по видам («Na⁺»: 0…1): приглушение до 35 %, косая черта, подсветка, исчезновение */
  dim?: Readonly<Record<string, number>>
  strike?: Readonly<Record<string, number>>
  hl?: Readonly<Record<string, number>>
  hide?: Readonly<Record<string, number>>
  /** встреча ионов (или несколько сразу: Ba²⁺ + SO₄²⁻ и две пары H⁺ + OH⁻) */
  meet?: MeetSpec | MeetSpec[]
  /** молекулы воды расступаются вокруг точки */
  part?: { x: number; y: number; r: number; k: number }
  /** 0…1 — частицы опускаются и собираются у дна (выпаривание) */
  sink?: number
  /** 0…1 — молекулы воды поднимаются и уходят (выпаривание) */
  evap?: number
  /** множитель медленного движения (по умолчанию 1) */
  drift?: number
  /** 0…1 — тонкий контур стакана и линия поверхности (ревью Fable О6; по умолчанию как clouds) */
  glass?: number
}

type CloudLook = { m: Mesh<PlaneGeometry, MeshBasicMaterial>; lab: FreeLabel | null }
/** контур стакана: левая стенка, дно, правая стенка, поверхность жидкости (SVG поверх сцены, тонко и бледно) */
export type Glass = [Arrow, Arrow, Arrow, Arrow]
export function glassOf(S: Stage): Glass {
  const g = (w: number): Arrow => S.arrow({ tone: 'muted', w, head: 'none' })
  return [g(1.6), g(1.6), g(1.6), g(1.3)]
}
/** стакан вокруг коробки b: стенки чуть выше жидкости, дно — по низу коробки; уровень жидкости — level (0…1) */
export function poseGlass(G: Glass, b: Box, level: number, a: number): void {
  const x0 = b.x - b.w * 0.52, x1 = b.x + b.w * 0.52, y0 = b.y - b.h / 2 + 0.02, top = b.y + b.h / 2 + 0.3
  const ys = b.y - b.h / 2 + Math.max(0.5, b.h * level)
  const set = (A: Arrow, xa: number, ya: number, xb: number, yb: number, al: number): void => { A.x0 = xa; A.y0 = ya; A.x1 = xb; A.y1 = yb; A.a = al; A.k = 1 }
  set(G[0], x0, top, x0, y0, a * 0.5); set(G[1], x0, y0, x1, y0, a * 0.5); set(G[2], x1, y0, x1, top, a * 0.5)
  set(G[3], x0 + 0.12, ys, x1 - 0.12, ys, a * 0.3)
}

export class Solution {
  readonly S: Stage
  readonly box: Box
  readonly boxes: Box[]
  readonly sources: SolSource[]
  readonly parts: SolParticle[] = []
  /** виды частиц: формула, первая частица */
  readonly species: Array<{ f: string; first: SolParticle; tint: string | null }> = []
  private readonly water: WaterBg
  private readonly clouds: CloudLook[] = []
  private readonly merged: Mesh<PlaneGeometry, MeshBasicMaterial>
  /** контуры стаканов: свои (до слияния) и общий */
  private readonly glasses: Glass[] = []
  private readonly glassM: Glass
  private singleLab: FreeLabel | null = null
  private readonly mixTint: string | null | undefined
  private readonly meetCache = new Map<string, Map<SolParticle, Vec2>>()
  private lastMeet: Vec2
  /** масштаб частиц (SolutionOpts.scale) */
  readonly scale: number

  constructor(S: Stage, o: SolutionOpts) {
    this.S = S
    this.sources = o.sources
    this.box = { ...(o.box ?? SOL_BOX) }
    this.boxes = o.sources.length > 1 ? (o.boxes ?? splitBox(this.box)).map((b) => ({ ...b })) : [this.box]
    this.mixTint = o.mixTint
    this.lastMeet = [this.box.x, this.box.y]
    const rnd = rng(o.seed ?? 5)
    // --- частицы
    o.sources.forEach((src, s) => {
      for (let c = 0; c < (src.copies ?? 1); c++) for (const ion of src.ions ?? []) for (let k = 0; k < ion.n; k++) {
        const key = cleanF(ion.f), sp = this.species.findIndex((x) => x.f === key)
        const p = new SolParticle(S, ion.f, { sp: sp < 0 ? this.species.length : sp, i: this.parts.filter((q) => q.f === key).length, src: s, tint: ion.tint, complex: ion.complex })
        // первая частица вида — «представитель»: у неё подпись формулы
        if (sp < 0) { this.species.push({ f: key, first: p, tint: ion.tint ?? null }); p.rep = true }
        p.solid = !!src.solid
        p.ph1 = rnd() * 6.283; p.ph2 = rnd() * 6.283; p.fx = 0.24 + rnd() * 0.18; p.fy = 0.18 + rnd() * 0.16
        p.yaw0 = rnd() * 6.283; p.w = (rnd() < 0.5 ? -1 : 1) * (0.14 + rnd() * 0.2); p.pitch0 = (rnd() - 0.5) * 0.9; p.delay = rnd() * 0.42
        this.parts.push(p)
      }
    })
    // заряд: катионы и анионы уравновешены в каждом «стакане»
    o.sources.forEach((src, s) => {
      const q = this.parts.filter((p) => p.src === s).reduce((x, p) => x + p.charge, 0)
      console.assert(q === 0, `acts/solution: заряд частиц «${src.f}» = ${q}`)
    })
    // --- места: общий «стакан», свои «стаканы», кучка у дна (радиусы — с масштабом частиц)
    const ks = (this.scale = o.scale ?? 1), Rk = (p: SolParticle): number => p.R * ks
    const free = this.parts.filter((p) => !p.solid), solid = this.parts.filter((p) => p.solid), reserve = o.reserve ?? []
    pile(solid, this.box, this.box.x - this.box.w * 0.22, 4, ks).forEach((q, k) => { solid[k].hx = q[0]; solid[k].hy = q[1] })
    const homeM = scatter(free.map(Rk), this.box, rnd, [...solid.map((p) => ({ x: p.hx, y: p.hy, R: Rk(p) })), ...reserve])
    free.forEach((p, k) => { p.hx = homeM[k][0]; p.hy = homeM[k][1] })
    const spotsM: Spot[] = this.parts.map((p) => ({ x: p.hx, y: p.hy, R: Rk(p) }))
    rooms([...spotsM, ...reserve]).forEach((r, k) => { if (k < this.parts.length) this.parts[k].room = r })
    this.boxes.forEach((b, s) => {
      const mine = this.parts.filter((p) => p.src === s)
      if (o.sources[s].solid) pile(mine, b, b.x, 4, ks).forEach((q, k) => { mine[k].sx = q[0]; mine[k].sy = q[1] })
      else if (this.boxes.length === 1) for (const p of mine) { p.sx = p.hx; p.sy = p.hy }
      else scatter(mine.map(Rk), b, rnd).forEach((q, k) => { mine[k].sx = q[0]; mine[k].sy = q[1] })
    })
    pile(this.parts, this.box, this.box.x, 5, ks).forEach((q, k) => { this.parts[k].bx = q[0]; this.parts[k].by = q[1] })
    // --- вода-фон: места между частицами
    const nW = o.water ?? 12
    this.water = new WaterBg(S, nW)
    const wM = scatter(this.water.mols.map(() => WATER_EXTENT), this.box, rnd, [...spotsM, ...reserve])
    const wSpots: Spot[] = wM.map((q) => ({ x: q[0], y: q[1], R: WATER_EXTENT }))
    const wRooms = rooms([...wSpots, ...spotsM, ...reserve], 0.3)
    const liquid = o.sources.map((s, k) => (s.solid ? -1 : k)).filter((k) => k >= 0)
    this.water.mols.forEach((M, k) => {
      M.hx = wM[k][0]; M.hy = wM[k][1]; M.room = wRooms[k]
      M.ph1 = rnd() * 6.283; M.ph2 = rnd() * 6.283; M.fx = 0.2 + rnd() * 0.16; M.fy = 0.16 + rnd() * 0.14
      M.yaw0 = rnd() * 6.283; M.w = (rnd() < 0.5 ? -1 : 1) * (0.2 + rnd() * 0.3); M.pitch = (rnd() - 0.5) * 1.2; M.roll = rnd() * 6.283; M.delay = rnd() * 0.42
    })
    if (this.boxes.length > 1) {
      // до слияния вода — в «стаканах» с жидкостью, поровну
      liquid.forEach((s, j) => {
        const mine = this.water.mols.filter((_, k) => k % liquid.length === j)
        const obst = this.parts.filter((p) => p.src === s).map((p) => ({ x: p.sx, y: p.sy, R: Rk(p) }))
        scatter(mine.map(() => WATER_EXTENT), this.boxes[s], rnd, obst).forEach((q, k) => { mine[k].sx = q[0]; mine[k].sy = q[1] })
      })
    } else for (const M of this.water.mols) { M.sx = M.hx; M.sy = M.hy }
    // --- облака и ярлыки: у двух «стаканов» — свои облака и общее после слияния; у одного — только общее
    const cloudTex = paint(S, 'cloud', 128, 128, cloudP)
    if (this.boxes.length > 1) {
      for (const src of o.sources) this.clouds.push({ m: quad(S, cloudTex), lab: src.label === null ? null : S.label('', { size: 20, ay: 0 }) })
    } else this.singleLab = o.sources[0] && o.sources[0].label !== null ? S.label('', { size: 20, ay: 0 }) : null
    this.merged = quad(S, cloudTex)
    if (this.boxes.length > 1) for (let k = 0; k < o.sources.length; k++) this.glasses.push(glassOf(S))
    this.glassM = glassOf(S)
    S.onReset(() => { this.merged.visible = false; for (const c of this.clouds) c.m.visible = false })
  }

  /** частица вида f номер i (по порядку создания) */
  particle(f: string, i = 0): SolParticle | null { return this.parts.filter((p) => p.f === cleanF(f))[i] ?? null }
  /** все частицы вида f */
  all(f: string): SolParticle[] { return this.parts.filter((p) => p.f === cleanF(f)) }
  /** где сейчас центр встречи (после pose с meet) — сюда Precipitate ставит первый хлопок */
  get meetAt(): Vec2 { return [this.lastMeet[0], this.lastMeet[1]] }
  /** цвет общего «стакана» до смены (по умолчанию — смесь цветов «стаканов») */
  private mixedColor(th: Theme): number {
    if (this.mixTint !== undefined) return solutionColor(this.mixTint, th)
    const liquid = this.sources.filter((s) => !s.solid)
    const tinted = liquid.filter((s) => !isColourless(s.tint))
    if (!tinted.length) return WATER[th]
    let c = solutionColor(tinted[0].tint, th)
    tinted.slice(1).forEach((s, k) => { c = mixHex(c, solutionColor(s.tint, th), 1 / (k + 2)) })
    // цветной раствор разбавлен бесцветным — светлее
    return tinted.length < liquid.length ? mixHex(c, WATER[th], 0.3) : c
  }
  /** легенда (HTML): точки цвета и формулы видов частиц */
  legend(th: Theme = this.S.theme): string {
    return this.species.map((s) => `<i class="dot" style="background:#${elColor(s.first.el, th).toString(16).padStart(6, '0')}"></i>${rich(s.f)}`).join('&nbsp;&nbsp;&nbsp;&nbsp;')
  }

  /** выставить «стаканы», частицы и воду на кадр */
  pose(o: SolutionPose): void {
    const S = this.S, th = S.theme, A = o.a ?? 1, t = o.t
    const two = this.boxes.length > 1, kM = two ? clamp(o.merge ?? 0) : 1
    // --- облака
    const cl = A * (o.clouds ?? 1), level = clamp(o.level ?? 1)
    const mixC = this.mixedColor(th)
    let mC = o.tint !== undefined ? solutionColor(o.tint, th) : mixC
    const tinted = o.tint !== undefined ? !isColourless(o.tint) : this.mixTint !== undefined ? !isColourless(this.mixTint)
      : this.sources.some((s) => !s.solid && !isColourless(s.tint))
    let mA = alphaOf(tinted, th)
    if (o.tintTo !== undefined && (o.tintK ?? 0) > 0) {
      const k = clamp(o.tintK ?? 0)
      mC = mixHex(mC, solutionColor(o.tintTo, th), k); mA = lerp(mA, cloudAlpha(o.tintTo, th), k)
    }
    const cloudAt = (m: Mesh<PlaneGeometry, MeshBasicMaterial>, b: Box, color: number, a: number): void => {
      const h = Math.max(0.5, b.h * level), y = b.y - b.h / 2 + h / 2
      showQuad(m, b.x, y, -9, b.w * CLOUD_K, h * CLOUD_K, color, a)
    }
    const kGo = seg(kM, 0.05, 0.85), kX = seg(kM, 0.7, 1), gl = A * (o.glass ?? o.clouds ?? 1)
    if (two) {
      this.sources.forEach((src, s) => {
        const c = this.clouds[s]
        const b = lerpBox(this.boxes[s], this.box, kGo)
        const col = mixHex(solutionColor(src.tint, th), mixC, seg(kM, 0.3, 0.9))
        if (!src.solid) cloudAt(c.m, b, col, cl * (1 - kX) * cloudAlpha(src.tint, th))
        // у твёрдого «источника» (кусочек, порошок) стакана нет
        poseGlass(this.glasses[s], b, level, src.solid ? 0 : gl * (1 - seg(kM, 0, 0.45)))
        this.cloudLabel(c.lab, src, b, cl * (o.cloudLabels ?? 1) * (1 - seg(kM, 0, 0.35)))
      })
      cloudAt(this.merged, this.box, mC, cl * kX * mA)
      poseGlass(this.glassM, this.box, level, gl * seg(kM, 0.55, 1))
    } else {
      if (!this.sources[0]?.solid) cloudAt(this.merged, this.box, mC, cl * mA)
      poseGlass(this.glassM, this.box, level, this.sources[0]?.solid ? 0 : gl)
      this.cloudLabel(this.singleLab, this.sources[0], this.box, cl * (o.cloudLabels ?? 1))
    }
    // --- частицы
    const kP = A * (o.particles ?? 1), drift = o.drift ?? 1, sink = clamp(o.sink ?? 0)
    // встречи: частица — не больше чем в одной; центр первой — meetAt
    const specs = o.meet ? (Array.isArray(o.meet) ? o.meet : [o.meet]) : []
    const meet = new Map<SolParticle, { q: Vec2; m: MeetSpec; at: Vec2 }>()
    specs.forEach((m, i) => {
      const at: Vec2 = m.at ? [m.at[0], m.at[1]] : [this.box.x, this.box.y]
      if (i === 0) this.lastMeet = at
      for (const [p, q] of this.meetMap(m)) if (!meet.has(p)) meet.set(p, { q, m, at })
    })
    for (const p of this.parts) {
      const kp = two ? seg(kM, p.delay, p.delay + 0.55) : 1
      let hx = lerp(p.sx, p.hx, kp), hy = lerp(p.sy, p.hy, kp)
      if (sink > 0) { const ks = seg(sink, p.delay * 0.6, p.delay * 0.6 + 0.6); hx = lerp(hx, p.bx, ks); hy = lerp(hy, p.by, ks) }
      const dr = p.solid ? 0 : p.room * drift * (1 - sink)
      let x = hx + dr * Math.sin(p.fx * t + p.ph1), y = hy + dr * 0.7 * Math.sin(p.fy * t + p.ph2)
      let a = kP * (1 - 0.65 * clamp(o.dim?.[p.f] ?? 0)) * (1 - clamp(o.hide?.[p.f] ?? 0))
      let hot = clamp(o.hl?.[p.f] ?? 0), s = 1
      const mt = meet.get(p)
      if (mt) {
        const k = clamp(mt.m.k), fm = clamp(mt.m.form ?? 0), q = this.scale * (1 - 0.45 * fm)
        const tx = mt.at[0] + mt.q[0] * q, ty = mt.at[1] + mt.q[1] * q
        x = lerp(x, tx, ease(k)); y = lerp(y, ty, ease(k))
        hot = Math.max(hot, mt.m.hot ?? Math.min(1, k * 3) * (1 - seg(fm, 0.3, 0.8)))
        s = lerp(1, 0.7, fm); a *= 1 - seg(fm, 0.45, 1)
      }
      p.x = x; p.y = y; p.z = 0; p.a = a; p.s = s * this.scale; p.hot = hot
      p.yaw = p.yaw0 + p.w * t * (p.solid ? 0 : 1); p.pitch = p.pitch0
      p.strike = clamp(o.strike?.[p.f] ?? 0); p.labA = 1; p.haloA = 1
      p.tagA = clamp(o.labels ?? 1) * (p.rep || o.labelsAll ? 1 : 0)
      p.apply()
    }
    // --- вода-фон
    const kW = A * (o.water ?? 1)
    if (kW > 0.003) for (const M of this.water.mols) {
      const kp = two ? seg(kM, M.delay, M.delay + 0.55) : 1
      let x = lerp(M.sx, M.hx, kp) + M.room * drift * Math.sin(M.fx * t + M.ph1)
      let y = lerp(M.sy, M.hy, kp) + M.room * 0.7 * drift * Math.sin(M.fy * t + M.ph2)
      if (o.part && o.part.k > 0) {
        const dx = x - o.part.x, dy = y - o.part.y, d = Math.hypot(dx, dy) || 1e-3
        if (d < o.part.r) { const push = (o.part.r - d) * clamp(o.part.k); x += (dx / d) * push; y += (dy / d) * push }
      }
      let a = kW
      if (o.evap) { const ke = seg(o.evap, M.delay, M.delay + 0.5); y += ke * (this.box.h * 0.8 + 2.2); a *= 1 - seg(ke, 0.4, 1) }
      this.water.draw(M, x, y, -2.6, t, a)
    }
  }

  private cloudLabel(lab: FreeLabel | null, src: SolSource, b: Box, a: number): void {
    if (!lab) return
    lab.a = a
    if (a <= 0.003) return
    const S = this.S
    const main = src.label != null ? S.txt(src.label) : rich(src.f)
    const sub = src.sub === null ? '' : src.sub !== undefined ? S.txt(src.sub) : src.solid ? '' : S.txt(P2.solution())
    lab.html = `<span style="color:var(--accent);font-weight:800">${main}</span>` + (sub ? `<br><span style="font-size:0.74em;font-weight:500;color:var(--muted)">${sub}</span>` : '')
    lab.x = b.x; lab.y = boxBottom(b) - 0.1
  }

  private meetMap(m: MeetSpec): Map<SolParticle, Vec2> {
    const key = m.ions.map((x) => `${x.f}:${x.n ?? 1}:${x.skip ?? 0}`).join('|')
    const old = this.meetCache.get(key)
    if (old) return old
    const ps: SolParticle[] = []
    for (const x of m.ions) ps.push(...this.all(x.f).slice(x.skip ?? 0, (x.skip ?? 0) + (x.n ?? 1)))
    const pos = clusterLayout(ps), map = new Map<SolParticle, Vec2>()
    ps.forEach((p, k) => map.set(p, pos[k]))
    console.assert(ps.length === m.ions.reduce((s, x) => s + (x.n ?? 1), 0), 'acts/solution: для встречи не хватает частиц', key)
    this.meetCache.set(key, map)
    return map
  }
}
/** «стакан» с раствором (или два, которые сливаются): облака, вода-фон, ионы и молекулы */
export function solution(S: Stage, o: SolutionOpts): Solution { return new Solution(S, o) }

// ================================================================ крупно: фрагмент решётки (осадок, кристаллы, дым)
/** решётка «крупно» поверх блока: строится один раз, в pose — плавное появление с поворотом */
class LatticeZoom {
  readonly lat: IonicLattice
  constructor(S: Stage, opts: IonicLatticeOpts, b: Box) {
    this.lat = ionicLattice(S, { fit: Math.min(6.8, b.w * 0.42), fitV: Math.min(4.3, b.h * 0.46), ...opts })
  }
  pose(k: number, t: number, c: Vec2, a: number, from?: { c: Vec2; scale: number }, extra: StructPose = {}): void {
    if (k <= 0.003 || a <= 0.003) return
    const e = ease(k), sc = from ? lerp(from.scale, 1, e) : lerp(0.55, 1, e)
    const cx = from ? lerp(from.c[0], c[0], e) : c[0], cy = from ? lerp(from.c[1], c[1], e) : c[1]
    // решётка с покачиванием (компактная схема солей с многоатомными ионами) — по её виду, иначе медленный оборот
    const rot = this.lat.compact ? this.lat.turn(t) : { yaw: -0.55 + 0.18 * t, pitch: 0.38 }
    this.lat.pose({ c: [cx, cy, 0], ...rot, a: a * seg(k, 0, 0.5), scale: sc, ...extra })
  }
}

// ================================================================ осадок
export type PrecipitateOpts = {
  /** «стакан»: дно — уровень оседания */
  box: Box
  /** цвет осадка (слово из TINTS) */
  tint: string
  texture?: PrecipTexture
  /** хлопьев (по умолчанию 14) */
  n?: number
  seed?: number
  /** где появляется первый хлопок (место встречи ионов: Solution.meetAt) */
  from?: Vec2
  /** фрагмент решётки для «крупно» (final.lattice / ions) */
  lattice?: IonicLatticeOpts | null
  /** подпись у осадка, например «Cu(OH)₂↓» (по умолчанию — нет) */
  label?: string | L10n | null
  /** подпись «фильтрование ↓» слева от дна, пока осадок уходит (pose.out); true — P2.filtration() */
  filterLabel?: boolean | string | L10n
}
export type PrecipitatePose = {
  t: number
  a?: number
  /** 0…1 — хлопья появляются (первый — в from), раствор мутнеет */
  form?: number
  /** 0…1 — падают ↓ и оседают на дно */
  fall?: number
  /** 0…1 — осадок → крупно фрагмент решётки */
  zoom?: number
  /** 0…1 — фильтрование: осадок уезжает вниз и исчезает (до подписи шага, не заходя на неё) */
  out?: number
  /** подпись осадка */
  label?: number
  /** центр «крупно» (по умолчанию — центр коробки) и поправки позы решётки */
  zoomAt?: Vec2
  latticePose?: StructPose
}
type Flake = { m: Mesh<PlaneGeometry, MeshBasicMaterial>; e?: Mesh<PlaneGeometry, MeshBasicMaterial>; x0: number; y0: number; xb: number; yb: number; s: number; rot: number; spin: number; ph: number; on: number; d: number }

export class Precipitate {
  readonly S: Stage
  readonly box: Box
  readonly tint: string
  readonly texture: PrecipTexture
  readonly lattice: IonicLattice | null
  private readonly flakes: Flake[] = []
  private readonly murk: Mesh<PlaneGeometry, MeshBasicMaterial>
  private readonly bed: Mesh<PlaneGeometry, MeshBasicMaterial>
  /** белый осадок: тёмный контур под слоем и хлопьями (на светлом фоне белое иначе не видно) */
  private readonly bedE: Mesh<PlaneGeometry, MeshBasicMaterial> | null
  /** белый осадок: лёгкая муть над слоем */
  private readonly haze: Mesh<PlaneGeometry, MeshBasicMaterial> | null
  private readonly zoomer: LatticeZoom | null
  private readonly lab: FreeLabel | null
  private readonly filt: FreeLabel | null
  private readonly o: PrecipitateOpts

  constructor(S: Stage, o: PrecipitateOpts) {
    this.S = S; this.o = o; this.box = { ...o.box }; this.tint = o.tint; this.texture = o.texture ?? 'flakes'
    const rnd = rng(o.seed ?? 17), n = o.n ?? 14, b = this.box, tex = this.texture
    // размер хлопка по виду осадка: студень — крупные мягкие хлопья, порошок и кристаллики — мелкие
    // белый порошок / кристаллики (BaSO₄, CaCO₃) — крупнее: мелкие белые крупинки на светлом фоне не читаются
    const wh = isWhite(o.tint)
    const big = tex === 'jelly' || tex === 'gel' ? 1.75 : tex === 'curdy' ? 1.35 : tex === 'flakes' ? 1.15 : tex === 'powder' ? (wh ? 1.0 : 0.75) : tex === 'crystals' ? (wh ? 0.85 : 0.6) : 1
    const starts: Array<[number, number]> = []
    for (let j = 0; j < n; j++) {
      starts.push(j === 0 && o.from ? [o.from[0], o.from[1]] : [b.x + (rnd() * 2 - 1) * b.w * 0.4, b.y + (rnd() * 1.4 - 0.4) * b.h * 0.38])
    }
    // места на дне — по порядку x, чтобы хлопья не пересекались в полёте
    const order = starts.map((_, j) => j).sort((p, q) => starts[p][0] - starts[q][0])
    starts.forEach((st, j) => {
      const rank = order.indexOf(j), xb = b.x - b.w * 0.4 + (b.w * 0.8 * (rank + 0.5)) / n + (rnd() - 0.5) * 0.25
      const m = quad(S, flakeTex(S, tex, j % 3))
      const e = isWhite(o.tint) && tex !== 'jelly' && tex !== 'gel' ? quad(S, flakeTex(S, tex, j % 3)) : undefined
      this.flakes.push({
        m, e, x0: st[0], y0: st[1], xb, yb: boxBottom(b) + 0.32 + rnd() * 0.3, s: (0.34 + rnd() * 0.22) * big, rot: rnd() * 6.283,
        spin: (rnd() - 0.5) * 1.2, ph: rnd() * 6.283, on: j === 0 && o.from ? 0 : 0.12 + (0.88 * j) / n, d: rnd() * 0.35,
      })
    })
    this.murk = quad(S, paint(S, 'cloud', 128, 128, cloudP))
    // белый осадок — плотный слой с контуром (ревью Fable: «серые крошки»), остальные — мягкая полоса цвета осадка
    this.bed = quad(S, isWhite(o.tint) ? paint(S, 'sediment', 256, 64, sedimentP) : bandTexture(S))
    this.bedE = isWhite(o.tint) ? quad(S, bandTexture(S)) : null
    this.haze = isWhite(o.tint) && tex !== 'jelly' && tex !== 'gel' ? quad(S, bandTexture(S)) : null
    this.zoomer = o.lattice ? new LatticeZoom(S, o.lattice, b) : null
    this.lattice = this.zoomer ? this.zoomer.lat : null
    // подпись «Cu(OH)₂↓» — справа от слоя осадка, у края «стакана» (не под строкой уравнения внизу по центру)
    this.lab = o.label != null ? S.label('', { cls: 'tag', size: 20, ax: 0 }) : null
    this.filt = o.filterLabel ? S.label('', { cls: 'muted', size: 17, ax: 1 }) : null
  }

  /** легенда ионов решётки (HTML) */
  legend(th: Theme = this.S.theme): string { return this.lattice ? this.lattice.legend(th) : '' }

  pose(o: PrecipitatePose): void {
    const S = this.S, th = S.theme, b = this.box, A = o.a ?? 1, t = o.t
    const form = clamp(o.form ?? 0), fall = clamp(o.fall ?? 0), zoom = clamp(o.zoom ?? 0), out = clamp(o.out ?? 0)
    const col = tintColor(this.tint), jelly = this.texture === 'jelly' || this.texture === 'gel'
    // белый осадок в светлой теме: тело почти белое, но с тёмным контуром и молочной мутью (не серые крошки);
    // студень — светлее и прозрачнее
    const wl = th === 'light' && isWhite(this.tint)
    const fc = wl ? (this.bedE ? mixHex(col, 0xc9d3e2, 0.16) : mixHex(col, 0xb9c3d3, 0.45)) : jelly ? mixHex(col, 0xffffff, 0.22) : col
    // фильтрование: осадок съезжает вниз на 1,6 и тает — ниже начинается подпись шага
    const dy = -out * 1.6, keep = A * (1 - zoom) * (1 - seg(out, 0.25, 0.95))
    // муть: раствор мутнеет, пока хлопья не осели; над белым слоем лёгкая муть остаётся (мелкий осадок оседает долго)
    const wh = isWhite(this.tint)
    showQuad(this.murk, b.x, b.y + dy, -8.5, b.w * CLOUD_K, b.h * CLOUD_K, wl ? WHITE_MURK : col, keep * (wl ? 0.34 : 0.26) * seg(form, 0, 0.6) * (1 - seg(fall, 0.35, 0.95)))
    // слой осадка на дне; белый — сплошной белый слой с мягким холодным контуром-тенью (не серые крошки)
    const bedA = keep * seg(fall, 0.45, 1)
    if (this.bedE) showQuad(this.bedE, b.x, boxBottom(b) + 0.3 + dy, -1.62, b.w * 1.02, 1.0, wl ? WHITE_EDGE : 0xffffff, bedA * (wl ? 0.32 : 0.16))
    // лёгкая белая муть над слоем (мелкие крупинки оседают последними)
    if (this.haze) showQuad(this.haze, b.x, boxBottom(b) + 1.05 + dy, -1.65, b.w * 0.96, 1.5, wl ? WHITE_MURK : 0xffffff, bedA * (wl ? 0.3 : 0.12))
    if (wh) showQuad(this.bed, b.x, boxBottom(b) + 0.46 + dy, -1.6, b.w * 0.94, 0.92, th === 'light' ? 0xffffff : 0xeef2f8, bedA)
    else showQuad(this.bed, b.x, boxBottom(b) + 0.38 + dy, -1.6, b.w * 0.98, 0.95, fc, bedA * 0.9)
    for (const F of this.flakes) {
      const on = seg(form, F.on, Math.min(1, F.on + 0.18)), kf = seg(fall, F.d, F.d + 0.62)
      const sway = 0.16 * Math.sin(kf * 7 + F.ph) * (1 - kf) * (kf > 0 ? 1 : 0)
      const x = lerp(F.x0, F.xb, kf) + sway, y = lerp(F.y0, F.yb, ease(kf)) + dy
      const s = F.s * lerp(0.4, 1, on), rot = F.rot + F.spin * (t * 0.3 + kf * 2)
      const w = this.texture === 'needles' ? s * 2.2 : s, h = this.texture === 'needles' ? s * 0.55 : s
      // белые хлопья — с серой тенью-подложкой чуть ниже (крупинка читается белой, а не серой)
      // белые хлопья на дне сливаются со слоем: контур бледнеет, остаются мягкие бугорки
      const settle = wh ? 1 - seg(kf, 0.8, 1) : 1
      if (F.e) showQuad(F.e, x + 0.012, y - 0.035, -1.22, w * 1.06, h * 1.06, WHITE_EDGE, wl ? keep * on * 0.8 * settle : 0, rot)
      showQuad(F.m, x, y, -1.2, w, h, wl && kf > 0.85 ? mixHex(fc, 0xffffff, 0.6 * seg(kf, 0.85, 1)) : fc, keep * on * (jelly ? 0.8 : 1) * (wh ? 1 - 0.8 * seg(kf, 0.8, 1) : 1), rot)
    }
    if (this.lab) {
      this.lab.html = S.txt(this.o.label ?? '')
      this.lab.x = b.x + b.w / 2 + 0.15; this.lab.y = boxBottom(b) + 0.5 + dy; this.lab.a = keep * clamp(o.label ?? 0) * seg(fall, 0.5, 1)
    }
    if (this.filt) {
      const fl = this.o.filterLabel
      this.filt.html = S.txt(typeof fl === 'object' || typeof fl === 'string' ? fl : P2.filtration()) + ' ↓'
      this.filt.x = b.x - b.w / 2 - 0.1; this.filt.y = boxBottom(b) + 0.35; this.filt.a = A * Math.min(seg(out, 0, 0.12), 1 - seg(out, 0.85, 1))
    }
    if (this.zoomer) this.zoomer.pose(zoom, t, o.zoomAt ?? [b.x, b.y + 0.1], A * (1 - seg(out, 0.25, 0.95)), { c: [b.x, boxBottom(b) + 0.6], scale: 0.3 }, o.latticePose)
  }
}
/** осадок: хлопья / муть цвета осадка появляются, падают ↓ и оседают; затем крупно фрагмент решётки; фильтрование */
export function precipitate(S: Stage, o: PrecipitateOpts): Precipitate { return new Precipitate(S, o) }

// ================================================================ газ: пузырьки ↑
export type BubblesOpts = {
  box: Box
  /** формула газа для подписи «CO₂↑» */
  f: string
  /** пузырьков (по умолчанию 9) */
  n?: number
  seed?: number
  /** цвет газа (NO₂ — brown); по умолчанию бесцветный */
  tint?: string | null
  /** своя подпись вместо «CO₂↑» */
  label?: string | L10n | null
  /** большой пузырёк с молекулой газа внутри (формула или id карточки); null — без него */
  molecule?: string | null
  /** откуда поднимаются (доля высоты коробки от дна; по умолчанию 0,15) */
  from?: number
  /** пузырьки идут от одного места (кусочек мела, металла): x, полуширина разброса, высота старта (единицы сцены) */
  origin?: { x: number; spread?: number; y?: number }
}
type Bub = { m: Mesh<PlaneGeometry, MeshBasicMaterial>; x: number; y0: number; v: number; P: number; off: number; r0: number; ph: number; on: number }

export class Bubbles {
  readonly S: Stage
  readonly box: Box
  private readonly bubs: Bub[] = []
  private readonly carrier: { m: Mesh<PlaneGeometry, MeshBasicMaterial>; mol: SolParticle } | null
  private readonly lab: FreeLabel
  private readonly o: BubblesOpts

  constructor(S: Stage, o: BubblesOpts) {
    this.S = S; this.o = o; this.box = { ...o.box }
    const rnd = rng(o.seed ?? 23), n = o.n ?? 12, b = this.box, tex = paint(S, 'bubble', 96, 96, bubbleP)
    // пузырьки лопаются у поверхности раствора (верх «стакана») — над ним шапка кадра и уравнение
    const y0 = o.origin?.y ?? boxBottom(b) + b.h * (o.from ?? 0.15), top = boxTop(b) + 0.15
    const cx = o.origin?.x ?? b.x, sp = o.origin?.spread ?? b.w * 0.38
    for (let j = 0; j < n; j++) {
      const v = 0.95 + rnd() * 0.6, P = (top - y0) / v + 0.4 + rnd() * 0.6
      this.bubs.push({ m: quad(S, tex), x: cx + (rnd() * 2 - 1) * sp, y0: y0 + rnd() * 0.5, v, P, off: (j / n) * P + rnd() * 0.3, r0: 0.15 + rnd() * 0.1, ph: rnd() * 6.283, on: j / n })
    }
    if (o.molecule) {
      // молекула газа: id карточки (co2) или формула (CO₂)
      const card = compoundById[o.molecule]
      this.carrier = { m: quad(S, tex), mol: new SolParticle(S, card ? card.formulaUnicode : o.molecule) }
    } else this.carrier = null
    this.lab = S.label('', { cls: 'tag', size: 21 })
    S.onReset(() => { for (const B of this.bubs) B.m.visible = false; if (this.carrier) this.carrier.m.visible = false })
  }

  /** t — секунды от начала выделения газа; rate — сколько пузырьков уже идут (0…1) */
  pose(o: { t: number; a?: number; rate?: number; label?: number; carrier?: number }): void {
    const S = this.S, th = S.theme, b = this.box, A = o.a ?? 1, rate = clamp(o.rate ?? 1), t = Math.max(0, o.t)
    const ring = isColourless(this.o.tint) ? (th === 'dark' ? 0xa9c8ff : 0x5b7bb0) : tintColor(this.o.tint as string)
    const top = boxTop(b) + 0.15
    for (const B of this.bubs) {
      const on = seg(rate, B.on * 0.9, B.on * 0.9 + 0.12)
      const tau = (t + B.off) % B.P, y = B.y0 + B.v * tau, k = clamp((y - B.y0) / (top - B.y0))
      const pop = 1 - seg(y, top - 0.45, top), born = seg(tau, 0, 0.35)
      const r = B.r0 * lerp(1, 1.6, k), x = B.x + 0.1 * Math.sin(2.1 * tau + B.ph)
      showQuad(B.m, x, y, 0.6, r * 2, r * 2, ring, A * on * pop * born * 0.95)
    }
    if (this.carrier) {
      // большой пузырёк с молекулой газа: поднимается медленно (раз в 6,5 с) и у поверхности отпускает молекулу
      const kc = clamp(o.carrier ?? 0), P = 6.5, tau = (t % P) / P, y = lerp(boxBottom(b) + 1.3, top + 0.35, tau), x = b.x - b.w * 0.2 + 0.12 * Math.sin(t * 1.3)
      const al = A * kc * seg(tau, 0, 0.12) * (1 - seg(tau, 0.88, 1)), mol = this.carrier.mol, sc = 0.85, R = mol.R * sc + 0.3
      showQuad(this.carrier.m, x, y, 0.4, R * 2.1, R * 2.1, ring, al * 0.62 * (1 - seg(tau, 0.78, 0.9)))
      mol.x = x; mol.y = y; mol.z = 0.2; mol.a = al; mol.s = sc; mol.yaw = t * 0.8; mol.pitch = 0.3; mol.hot = 0; mol.strike = 0; mol.labA = 1; mol.tagA = 0; mol.haloA = 0
      mol.apply()
    }
    // подпись газа — внутри «стакана» у поверхности (вверху кадра — шапка и уравнение)
    const lab = this.o.label != null ? S.txt(this.o.label) : `${rich(cleanF(this.o.f))}<span style="font-weight:800"> ↑</span>`
    this.lab.html = lab; this.lab.x = b.x + b.w * 0.3; this.lab.y = boxTop(b) - 0.45; this.lab.a = A * clamp(o.label ?? 1) * seg(rate, 0, 0.3)
  }
}
/** газ: пузырьки поднимаются ↑ и лопаются над раствором, подпись «CO₂↑»; по желанию — пузырёк с молекулой */
export function bubbles(S: Stage, o: BubblesOpts): Bubbles { return new Bubbles(S, o) }

// ================================================================ пар над раствором (выпаривание)
export class Steam {
  readonly S: Stage
  readonly box: Box
  private readonly ws: Array<{ m: Mesh<PlaneGeometry, MeshBasicMaterial>; x: number; P: number; off: number; s: number; ph: number }> = []
  private readonly lab: FreeLabel
  constructor(S: Stage, o: { box: Box; n?: number; seed?: number }) {
    this.S = S; this.box = { ...o.box }
    const rnd = rng(o.seed ?? 29), n = o.n ?? 7, tex = paint(S, 'wisp', 64, 96, wispP)
    for (let j = 0; j < n; j++) this.ws.push({ m: quad(S, tex), x: this.box.x + (rnd() * 2 - 1) * this.box.w * 0.34, P: 2.6 + rnd() * 1.2, off: (j / n) * 3.2, s: 0.9 + rnd() * 0.6, ph: rnd() * 6.283 })
    this.lab = S.label('', { cls: 'muted', size: 17 })
    S.onReset(() => { for (const w of this.ws) w.m.visible = false })
  }
  /** t — секунды; k — сила (0…1); level — уровень жидкости 0…1 (откуда идёт пар) */
  pose(o: { t: number; k?: number; a?: number; level?: number; label?: number }): void {
    const th = this.S.theme, b = this.box, k = clamp(o.k ?? 1), A = (o.a ?? 1) * k
    const y0 = boxBottom(b) + b.h * clamp(o.level ?? 1) - 0.2, col = th === 'dark' ? 0xc9d6f2 : 0xb3bfd0
    // клубы поднимаются не выше y = 3,4 (там шапка кадра и уравнение) и тают по дороге
    const rise = clamp(3.4 - y0, 0.8, 2.6)
    for (const w of this.ws) {
      const tau = ((Math.max(0, o.t) + w.off) % w.P) / w.P
      const y = y0 + tau * rise, x = w.x + 0.25 * Math.sin(tau * 4 + w.ph), s = w.s * lerp(0.75, 1.35, tau)
      showQuad(w.m, x, y, -0.5, 1.05 * s, 0.85 * s, col, A * (th === 'dark' ? 0.42 : 0.5) * Math.sin(Math.PI * tau))
    }
    this.lab.html = this.S.txt(P2.steam()); this.lab.x = b.x - b.w * 0.4; this.lab.y = Math.min(3.2, y0 + 1.2); this.lab.a = A * clamp(o.label ?? 0)
  }
}
/** пар: клубы поднимаются от поверхности раствора (выпаривание) */
export function steam(S: Stage, o: { box: Box; n?: number; seed?: number }): Steam { return new Steam(S, o) }

// ================================================================ кристаллы из раствора (после выпаривания)
export type CrystalsOpts = {
  box: Box
  /** цвет кристаллов (слово из TINTS; по умолчанию white) */
  tint?: string
  /** форма: кубики (NaCl), иглы (KNO₃), пластинки */
  shape?: 'cube' | 'needle' | 'plate'
  /** бесцветные кристаллы — стеклянные (то же, что tint: 'colourless') */
  glass?: boolean
  n?: number
  seed?: number
  /** фрагмент решётки для «крупно» */
  lattice?: IonicLatticeOpts | null
}
export class Crystals {
  readonly S: Stage
  readonly box: Box
  readonly lattice: IonicLattice | null
  private readonly cs: Array<{ g: Grain; x: number; y: number; s: number; rot: number; on: number }> = []
  private readonly zoomer: LatticeZoom | null
  private readonly o: CrystalsOpts
  constructor(S: Stage, o: CrystalsOpts) {
    this.S = S; this.o = o; this.box = { ...o.box }
    const rnd = rng(o.seed ?? 37), n = o.n ?? 8, b = this.box, shape = o.shape ?? 'cube'
    for (let j = 0; j < n; j++) {
      const x = b.x + ((j + 0.5) / n - 0.5) * b.w * 0.74 + (rnd() - 0.5) * 0.3
      this.cs.push({ g: new Grain(S, shape, { shadow: shape !== 'needle' }), x, y: boxBottom(b) + 0.42 + rnd() * 0.25, s: (shape === 'needle' ? 0.9 : 0.42) + rnd() * 0.25, rot: shape === 'needle' ? (rnd() - 0.5) * 1.4 : (rnd() - 0.5) * 0.3, on: (j * 0.61) % 1 * 0.6 })
    }
    this.zoomer = o.lattice ? new LatticeZoom(S, o.lattice, b) : null
    this.lattice = this.zoomer ? this.zoomer.lat : null
  }
  legend(th: Theme = this.S.theme): string { return this.lattice ? this.lattice.legend(th) : '' }
  /** grow — кристаллы растут на дне; zoom — крупно фрагмент решётки;
   *  keep — кристаллы не гаснут при крупном плане, а собираются под решёткой (рядом ещё один стакан, ревью Fable) */
  pose(o: { t: number; a?: number; grow?: number; zoom?: number; zoomAt?: Vec2; latticePose?: StructPose; keep?: boolean }): void {
    const A = o.a ?? 1, grow = clamp(o.grow ?? 0), zoom = clamp(o.zoom ?? 0), b = this.box
    const tint = this.o.tint ?? 'white', look = sampleLook(sampleColor(tint), this.S.theme, this.o.glass || isGlassTint(tint))
    const needle = this.o.shape === 'needle', keep = !!o.keep, ez = ease(zoom), zx = (o.zoomAt ?? [b.x, 0])[0]
    const fade = keep ? 1 : 1 - zoom
    for (const c of this.cs) {
      const k = seg(grow, c.on, c.on + 0.4), s = c.s * lerp(0.15, 1, k)
      const x = keep ? lerp(c.x, zx + (c.x - b.x) * 0.6, ez) : c.x
      // образец (О1): белые — белые с холодной тенью граней и контуром, бесцветные — стекло, тёмные — со светлым контуром
      c.g.show({ x, y: c.y + (needle ? 0 : s * 0.3), z: -1.0, w: needle ? s * 1.9 : s, h: needle ? s * 0.13 : s, a: A * k * fade, look, rot: c.rot, edgeW: 0.035 * lerp(0.3, 1, k) })
    }
    if (this.zoomer) this.zoomer.pose(zoom, o.t, o.zoomAt ?? [b.x, b.y + 0.1], A, { c: [b.x, boxBottom(b) + 0.6], scale: 0.3 }, o.latticePose)
  }
}
/** кристаллы растут на дне после выпаривания (habit crystalFromSolution); затем крупно фрагмент решётки */
export function crystals(S: Stage, o: CrystalsOpts): Crystals { return new Crystals(S, o) }

// ================================================================ лампочка — прибор для проверки электропроводности
export type BulbOpts = {
  /** место в пикселях кадра 1280 × 720 (центр лампочки); по умолчанию — справа внизу, над подписью шага */
  x?: number
  y?: number
  /** подписи «горит» / «гаснет» (по умолчанию P2.bulbOn / P2.bulbOff); null — без подписи */
  on?: L10n | string | null
  off?: L10n | string | null
}
export class Bulb {
  readonly S: Stage
  private readonly icon: FreeLabel
  private readonly cap: FreeLabel
  private readonly o: BulbOpts
  constructor(S: Stage, o: BulbOpts = {}) {
    this.S = S; this.o = o
    this.icon = S.label('', { fixed: true, size: 16, ax: 0.5, ay: 0.5 })
    this.cap = S.label('', { fixed: true, size: 16, ax: 0.5, ay: 0, cls: 'muted' })
  }
  /** on — 1 горит, 0 погасла; caption — подпись (0…1) */
  pose(o: { on: number; a?: number; caption?: number }): void {
    const S = this.S, A = o.a ?? 1, on = clamp(o.on), x = this.o.x ?? 1150, y = this.o.y ?? 446
    const fill = `rgba(255,${Math.round(lerp(255, 206, on))},${Math.round(lerp(255, 64, on))},${(0.12 + 0.88 * on).toFixed(3)})`
    const glow = on > 0.01 ? `filter:drop-shadow(0 0 calc(${(16 * on).toFixed(1)}px * var(--s)) rgba(255,176,32,${(0.95 * on).toFixed(3)}));` : ''
    const fil = on > 0.5 ? '#b45309' : 'var(--muted)'
    this.icon.html = `<svg viewBox="0 0 48 64" style="display:block;width:calc(60px * var(--s));height:calc(80px * var(--s));${glow}">` +
      `<path d="M24 4a16 16 0 0 0-9.5 28.9c2 1.5 3.1 3.4 3.1 5.7V42h12.8v-3.4c0-2.3 1.1-4.2 3.1-5.7A16 16 0 0 0 24 4z" fill="${fill}" stroke="var(--muted)" stroke-width="2.2" stroke-linejoin="round"/>` +
      `<path d="M19 28l2.6-8 2.4 6 2.4-6 2.6 8" fill="none" stroke="${fil}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<rect x="17.5" y="44" width="13" height="4" rx="1.5" fill="var(--muted)"/><rect x="18.5" y="50" width="11" height="4" rx="1.5" fill="var(--muted)"/>` +
      `<rect x="21" y="56" width="6" height="3.5" rx="1.5" fill="var(--muted)"/></svg>`
    this.icon.x = x; this.icon.y = y; this.icon.a = A
    const txt = on >= 0.5 ? this.o.on : this.o.off
    const def = on >= 0.5 ? P2.bulbOn() : P2.bulbOff()
    const line = txt === null ? '' : S.txt(txt ?? def)
    // подпись — в две строки по двоеточию, чтобы не уходить за правый край кадра
    this.cap.html = line.replace(/:\s*/, ':<br>')
    this.cap.x = x; this.cap.y = y + 48; this.cap.a = line ? A * clamp(o.caption ?? 1) * (1 - 2 * Math.min(on, 1 - on) * 0.9) : 0
  }
}
/** лампочка-индикатор проводимости: горит, пока в растворе есть ионы, и гаснет, когда их не осталось (BaSO₄) */
export function conductivityBulb(S: Stage, o: BulbOpts = {}): Bulb { return new Bulb(S, o) }

// ================================================================ «дым»: мельчайшие кристаллы в воздухе
export type SmokeOpts = {
  /** решётка кристаллов дыма (как final: kind, ions, cn) — ею же строится «один крупно» */
  lattice: IonicLatticeOpts
  /** где висит дым (по умолчанию — общий «стакан») */
  box?: Box
  /** кристалликов (по умолчанию 6) */
  n?: number
  seed?: number
}
export class Smoke {
  readonly S: Stage
  readonly box: Box
  readonly lattice: IonicLattice
  private readonly inst: InstancedMesh
  private readonly mat: MeshPhysicalMaterial
  private readonly local: Array<{ p: Vec3; r: number; el: string }> = []
  private readonly cr: Array<{ x: number; y: number; ph: number; w: number; s: number; on: number }> = []
  private readonly haze: Array<Mesh<PlaneGeometry, MeshBasicMaterial>> = []
  private readonly zoomer: LatticeZoom
  private readonly lab: FreeLabel
  constructor(S: Stage, o: SmokeOpts) {
    this.S = S; this.box = { ...(o.box ?? SOL_BOX) }
    const rnd = rng(o.seed ?? 41), n = o.n ?? 8, b = this.box
    // кристаллик: тот же фрагмент решётки, что и «крупно», но крошечный (по шару на частицу)
    const ions = o.lattice.ions?.length ? o.lattice.ions : [{ f: o.lattice.cation ?? 'Na⁺', n: 1 }, { f: o.lattice.anion ?? 'Cl⁻', n: 1 }]
    const cats = ions.filter((x) => chargeOf(x.f) > 0), ans = ions.filter((x) => chargeOf(x.f) < 0)
    const F = latticeFragment(latticeKind(o.lattice.kind), { cat: cats.map((x) => x.n), an: ans.map((x) => x.n) })
    const k = 0.17 / F.dmin
    for (const p of F.parts) {
      const sp = p.role === 'cation' ? cats[p.sp] ?? cats[0] : ans[p.sp] ?? ans[0]
      const els = parseElems(sp.f)
      this.local.push({ p: [p.c[0] * k, p.c[1] * k, p.c[2] * k], r: p.role === 'cation' ? 0.068 : 0.085, el: mainEl(els) })
    }
    this.mat = new MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.3, transparent: true })
    this.inst = new InstancedMesh(S.geo.sphere, this.mat, n * this.local.length)
    this.inst.frustumCulled = false; this.inst.visible = false
    S.add(this.inst)
    // буферы положений и цветов экземпляров освобождаются вместе со сценой
    S.own({ dispose: () => this.inst.dispose() })
    for (let j = 0; j < n; j++) this.cr.push({ x: b.x + (rnd() * 2 - 1) * b.w * 0.38, y: b.y + (rnd() * 2 - 1) * b.h * 0.3, ph: rnd() * 6.283, w: (rnd() - 0.5) * 0.8, s: 0.85 + rnd() * 0.4, on: (j / n) * 0.7 })
    const tex = S.tex.glow
    for (let j = 0; j < 7; j++) {
      const m = new Mesh(plane(S), new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }))
      m.visible = false; S.add(m); this.haze.push(m)
    }
    this.zoomer = new LatticeZoom(S, o.lattice, b)
    this.lattice = this.zoomer.lat
    this.lab = S.label('', { cls: 'muted', size: 17 })
    S.onReset(() => { this.inst.visible = false; for (const m of this.haze) m.visible = false })
  }
  legend(th: Theme = this.S.theme): string { return this.lattice.legend(th) }
  /** k — дым появляется; zoom — один кристаллик подлетает и вырастает во фрагмент решётки */
  pose(o: { t: number; a?: number; k?: number; zoom?: number; label?: number; zoomAt?: Vec2; latticePose?: StructPose }): void {
    const S = this.S, th = S.theme, A = o.a ?? 1, k = clamp(o.k ?? 1), zoom = clamp(o.zoom ?? 0), t = o.t, b = this.box
    // дымка
    this.haze.forEach((m, j) => {
      const x = b.x + Math.sin(j * 2.4 + t * 0.12) * b.w * 0.34, y = b.y + Math.cos(j * 1.7 + t * 0.1) * b.h * 0.22
      // в тёмной теме дым белёсый и плотнее (было 0,16 — терялся на тёмном фоне; ревью salt_nh4_cl dark)
      showQuad(m, x, y, -3, 3.4 + (j % 3), 2.6 + (j % 2), th === 'dark' ? 0xe8eefc : 0xb9c3d3, A * k * (1 - zoom * 0.7) * (th === 'dark' ? 0.4 : 0.24))
    })
    // кристаллики
    const vis = A * k * (1 - seg(zoom, 0, 0.6))
    this.inst.visible = vis > 0.003
    const M = new Matrix4(), Q = new Quaternion(), P = new Vector3(), Sv = new Vector3(), col = new Color()
    let idx = 0
    this.cr.forEach((c, j) => {
      const on = seg(k, c.on, c.on + 0.3), x = c.x + 0.25 * Math.sin(t * 0.3 + c.ph), y = c.y + 0.18 * Math.sin(t * 0.23 + c.ph * 1.3)
      const yaw = c.ph + c.w * t, sc = c.s * on * (j === 0 ? 1 - seg(zoom, 0, 0.25) : 1)
      for (const L of this.local) {
        const q = place([L.p[0] * sc, L.p[1] * sc, L.p[2] * sc], [x, y, 0.5], yaw, 0.5)
        P.set(q[0], q[1], q[2]); Sv.setScalar(Math.max(1e-4, L.r * sc)); M.compose(P, Q, Sv)
        this.inst.setMatrixAt(idx, M)
        // дым белый: цвета ионов лишь чуть заметны
        col.setHex(mixHex(elColor(L.el, th), 0xffffff, 0.8)); this.inst.setColorAt(idx, col)
        idx++
      }
    })
    this.inst.instanceMatrix.needsUpdate = true
    if (this.inst.instanceColor) this.inst.instanceColor.needsUpdate = true
    this.mat.opacity = vis; this.mat.depthWrite = vis > 0.55
    this.lab.html = S.txt(P2.smoke()); this.lab.x = b.x; this.lab.y = boxBottom(b) + 0.3; this.lab.a = A * clamp(o.label ?? 0) * k * (1 - zoom)
    const c0 = this.cr[0]
    this.zoomer.pose(zoom, t, o.zoomAt ?? [b.x, b.y + 0.1], A, { c: [c0.x, c0.y], scale: 0.08 }, o.latticePose)
  }
}
/** «белый дым»: крошечные кристаллики (тот же тип решётки) висят в воздухе; затем один крупно (habit smoke) */
export function smoke(S: Stage, o: SmokeOpts): Smoke { return new Smoke(S, o) }
