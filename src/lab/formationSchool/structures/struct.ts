// Общий «актёр» финальных структур: частицы (ионы, молекулы, звенья) из шариков движка, связи-палочки, тонкие
// линии-соседства решётки и пунктир водородных связей. Кадр — чистая функция: сцена в frame(t) вызывает pose({...})
// с поворотом, ростом (по оболочкам или по счёту частиц), подсветкой «частица и её соседи» и прозрачностью.
import { clamp, lerp, pose as place, seg } from '../engine/index'
import type { Atom, Stage, Stick, Vec3 } from '../engine/index'
import { centroid, len, sub } from './vec'
import type { V3 } from './vec'

/** атом структуры: p — координаты модели (единицы сцены, относительно центра вращения) */
export type SAtomDef = {
  el: string
  p: V3
  r: number
  part: number
  /** заряд у символа («+», «2−») — только у одноатомных ионов */
  q?: string
  /** подписывать символ (одноатомные ионы, атомы молекулы) */
  label?: boolean
  /** свой цвет шарика */
  color?: number
  /** своя подпись вместо символа (OH у иона OH⁻) */
  sym?: string
}
export type SBondKind = 'bond' | 'link' | 'dash'
export type SBondDef = { a: number; b: number; order: number; kind: SBondKind }
export type SPart = {
  i: number
  /** формула частицы: «Na⁺», «SO₄²⁻», «H₂O» */
  f: string
  role: 'cation' | 'anion' | 'mol' | 'unit' | 'water'
  charge: number
  /** узел (координаты модели) */
  c: V3
  /** номера атомов в Struct.atoms */
  atoms: number[]
  /** соседи (номера частиц) — для подсветки и роста */
  nb: number[]
  /** оболочка роста (0 — затравка) и место в порядке появления */
  shell: number
  order: number
  key: number
  seed: boolean
}

export type StructPose = {
  /** где центр структуры на сцене */
  c?: readonly number[]
  yaw?: number
  pitch?: number
  roll?: number
  /** множитель размера */
  scale?: number
  /** общая прозрачность */
  a?: number
  /** 0…1 — рост от затравки по оболочкам: частицы влетают снаружи */
  grow?: number
  /** сколько частиц видно (в порядке роста; дробное — та, что появляется) */
  count?: number
  /** 0…1 — подсветка «частица и её соседи», остальное гаснет */
  hl?: number
  /** чья подсветка (номер частицы; по умолчанию hlCenter) */
  hlPart?: number
  /** до какой доли гаснут неподсвеченные (по умолчанию 0,13 — как в эскизе NaCl) */
  dim?: number
  /** 0…1 — подписи символов у всех подписываемых атомов (у подсвеченных — не меньше hl) */
  labels?: number
  /** 0…1 — тонкие линии-соседства (по умолчанию 1) */
  links?: number
  /** насколько издалека влетают частицы при росте (по умолчанию 1,3 — как в эскизе) */
  fly?: number
}

export class Struct {
  readonly S: Stage
  readonly kind: string
  readonly defs: SAtomDef[]
  readonly atoms: Atom[]
  readonly parts: SPart[]
  readonly bonds: Array<SBondDef & { s: Stick }>
  /** частица в центре подсветки и её сосед-затравка */
  hlCenter: number
  readonly partner: number
  /** радиус модели (с шариками), единицы сцены */
  readonly extent: number
  /** число оболочек роста */
  readonly shells: number
  /** подписи по умолчанию (молекулы — да, решётки — нет) */
  labelsDefault = 0
  private readonly partA: number[]
  private readonly hlLinks: Set<number>[] = []
  private last: { c: readonly number[]; yaw: number; pitch: number; roll: number; scale: number } = { c: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, scale: 1 }

  constructor(S: Stage, kind: string, defs: SAtomDef[], parts: Omit<SPart, 'shell' | 'order' | 'seed'>[], bonds: SBondDef[],
    o: { center?: number; partner?: number; adopt?: Map<number, Atom>; seed?: number[] } = {}) {
    this.S = S; this.kind = kind; this.defs = defs
    this.atoms = defs.map((d, i) => o.adopt?.get(i) ?? S.atom(d.el, d.color !== undefined || d.sym ? { color: d.color, sym: d.sym } : undefined))
    this.bonds = bonds.map((b) => ({
      ...b,
      s: b.kind === 'link' ? S.link(this.atoms[b.a], this.atoms[b.b]) : b.kind === 'dash' ? S.dashed(this.atoms[b.a], this.atoms[b.b], 5) : S.stick(this.atoms[b.a], this.atoms[b.b], b.order),
    }))
    const center = o.center ?? 0, partner = o.partner ?? -1
    this.hlCenter = center; this.partner = partner
    // оболочки роста: обход соседей от затравки (центр + сосед); недостижимые — по удалённости
    const seed = o.seed ?? [center, ...(partner >= 0 ? [partner] : [])]
    const shell = parts.map(() => -1)
    let front = seed.filter((x) => x >= 0 && x < parts.length)
    front.forEach((x) => { shell[x] = 0 })
    for (let d = 1; front.length; d++) {
      const next: number[] = []
      for (const x of front) for (const y of parts[x].nb) if (shell[y] < 0) { shell[y] = d; next.push(y) }
      front = next
    }
    const maxS = Math.max(0, ...shell)
    const c0 = parts[center]?.c ?? [0, 0, 0]
    parts.forEach((p, i) => { if (shell[i] < 0) shell[i] = maxS + 1 + Math.floor(len(sub(p.c, c0)) / 3) })
    const ord = parts.map((_, i) => i).sort((x, y) => shell[x] - shell[y] || parts[x].key - parts[y].key || x - y)
    this.parts = parts.map((p, i) => ({ ...p, shell: shell[i], order: ord.indexOf(i), seed: shell[i] === 0 }))
    this.shells = Math.max(...shell)
    this.partA = parts.map(() => 1)
    this.extent = Math.max(0.5, ...defs.map((d) => len(d.p) + d.r))
    // линии, касающиеся частицы (для подсветки её связей)
    this.parts.forEach((p) => { this.hlLinks[p.i] = new Set(this.bonds.flatMap((b, k) => (b.kind === 'link' && (defs[b.a].part === p.i || defs[b.b].part === p.i) ? [k] : []))) })
  }

  /** частицы, которые подсвечиваются вместе с p (сама p и её соседи) */
  hlSet(p = this.hlCenter): Set<number> { return new Set([p, ...(this.parts[p]?.nb ?? [])]) }

  /** выставить все атомы и связи на кадр */
  pose(o: StructPose = {}): void {
    const c = o.c ?? [0, 0, 0], yaw = o.yaw ?? 0, pitch = o.pitch ?? 0, roll = o.roll ?? 0, sc = o.scale ?? 1, A = o.a ?? 1
    this.last = { c, yaw, pitch, roll, scale: sc }
    const hl = clamp(o.hl ?? 0), hp = o.hlPart ?? this.hlCenter, dim = o.dim ?? 0.13, fly = o.fly ?? 1.3
    const lab = o.labels ?? this.labelsDefault
    const hs = this.hlSet(hp)
    const N = Math.max(1, this.shells)
    for (const P of this.parts) {
      let ka = 1
      if (o.grow !== undefined && !P.seed) {
        const ts = ((P.shell - 1) / N) * 0.72 + P.key * 0.06
        ka = seg(o.grow, ts, ts + 0.24)
      }
      if (o.count !== undefined) ka = Math.min(ka, clamp(o.count - P.order))
      this.partA[P.i] = ka
      const f = 1 + (1 - ka) * fly, inHl = hs.has(P.i)
      const a = A * ka * (inHl ? 1 : lerp(1, dim, hl))
      for (const ai of P.atoms) {
        const d = this.defs[ai], at = this.atoms[ai]
        // при росте частица влетает снаружи: узел отодвинут от центра, форма частицы сохраняется
        const m = [(P.c[0] * f + d.p[0] - P.c[0]) * sc, (P.c[1] * f + d.p[1] - P.c[1]) * sc, (P.c[2] * f + d.p[2] - P.c[2]) * sc]
        const w = place(m, c, yaw, pitch, roll)
        at.at(w[0], w[1], w[2])
        at.set({ a, r: d.r * sc, labA: d.label ? Math.max(lab, inHl ? hl : 0) : 0 })
        if (d.q) { at.q = d.q; at.qA = 1 }
      }
    }
    const L = o.links ?? 1, hLinks = this.hlLinks[hp] ?? new Set<number>()
    this.bonds.forEach((b, k) => {
      if (b.kind === 'link') b.s.a = L * (hLinks.has(k) ? 1 : lerp(0.9, 0.08, hl))
      else b.s.a = 1
    })
  }

  /** мировое положение точки модели при последней позе */
  world(p: readonly number[]): Vec3 {
    const { c, yaw, pitch, roll, scale } = this.last
    return place([p[0] * scale, p[1] * scale, p[2] * scale], c, yaw, pitch, roll)
  }
  /** мировое положение узла частицы (без учёта влёта) */
  node(part: number): Vec3 { return this.world(this.parts[part].c) }
  /** доля появления частицы на последнем кадре */
  shown(part: number): number { return this.partA[part] ?? 0 }
  /** центр масс атомов частицы (модель) */
  partCenter(part: number): V3 { return centroid(this.parts[part].atoms.map((i) => this.defs[i].p)) }
}

/** номера частиц по оболочкам роста (0 — затравка) */
export function byShell(st: Struct): number[][] {
  const out: number[][] = []
  for (const p of st.parts) (out[p.shell] ??= []).push(p.i)
  return out
}
