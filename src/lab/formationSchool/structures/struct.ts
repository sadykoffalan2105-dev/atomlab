// Общий «актёр» финальных структур: частицы (ионы, молекулы, звенья) из шариков движка, связи-палочки, тонкие
// линии-соседства решётки и пунктир водородных связей. Кадр — чистая функция: сцена в frame(t) вызывает pose({...})
// с поворотом, ростом (по оболочкам или по счёту частиц), подсветкой «частица и её соседи» и прозрачностью.
// Масштаб по умолчанию — st.fit (правила кадра FIT), поворот — st.turn(tl) (вращение или покачивание по виду структуры).
import { clamp, lerp, pose as place, seg } from '../engine/index'
import type { Atom, FreeLabel, Stage, Stick, Vec3 } from '../engine/index'
import { FIT, SPIN, fitScale, frameBox, rFloor, turn } from './fit'
import type { StructView } from './fit'
import { centroid, dist, len, sub } from './vec'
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
  /** степень окисления для чипа над шаром («+2», «−1»): показывает pose({ ox }) */
  ox?: string
  /** подпись видна всегда (не только при labels / подсветке): «подробный» анион компактной решётки */
  labAlways?: boolean
}
export type SBondKind = 'bond' | 'link' | 'dash'
/** order: 1, 2, 3 или 1,5 (надпероксид O₂⁻: вторая линия бледная) */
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
  /** подпись частицы целиком — заряд многоатомного иона «2−» (у одноатомных заряд пишется у символа) */
  tag?: string
  /** номер зерна (смесь KCl·NaCl), иначе 0 */
  grain?: number
}
export type SPartIn = Omit<SPart, 'shell' | 'order' | 'seed'>

export type StructPose = {
  /** где центр структуры на сцене (по умолчанию FIT.c) */
  c?: readonly number[]
  yaw?: number
  pitch?: number
  roll?: number
  /** множитель размера (по умолчанию st.fit — вписано по правилам кадра) */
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
  /** свой набор подсвечиваемых частиц (вместо «частица и соседи») */
  hlParts?: readonly number[]
  /** подсветить все частицы этой формулы («Fe²⁺» в шпинели) */
  hlSpecies?: string
  /** подсветить отдельные атомы (номера в st.atoms): «Si и его четыре O» в каркасе; частицы тогда не подсвечиваются */
  hlAtoms?: readonly number[]
  /** до какой доли гаснут неподсвеченные (по умолчанию 0,13 — как в эскизе NaCl) */
  dim?: number
  /** 0…1 — подписи символов у всех подписываемых атомов (у подсвеченных — не меньше hl) */
  labels?: number
  /** 0…1 — заряды многоатомных ионов у всех (по умолчанию как labels: у подсвеченных — не меньше hl) */
  tags?: number
  /** 0…1 — чипы степеней окисления над одноатомными ионами (oxRole: чьи — по умолчанию у всех) */
  ox?: number
  oxRole?: 'cation' | 'anion' | 'all'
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
  /** масштаб по умолчанию в pose: структура в кадре, шары не меньше FIT.rMin (решётки вписаны при сборке — 1) */
  fit: number
  /** как поворачивать на «Итоге»: st.turn(tl) */
  view: StructView
  /** подписи-заряды многоатомных частиц (по номеру частицы) */
  readonly tagLabels: Array<FreeLabel | null>
  private readonly partA: number[]
  private readonly partCm: V3[]
  private readonly partR: number[]
  private readonly hlLinks: Set<number>[] = []
  private last: { c: readonly number[]; yaw: number; pitch: number; roll: number; scale: number } = { c: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, scale: 1 }

  constructor(S: Stage, kind: string, defs: SAtomDef[], parts: SPartIn[], bonds: SBondDef[],
    o: { center?: number; partner?: number; adopt?: Map<number, Atom>; seed?: number[]; fit?: number; fitMax?: number; view?: StructView; zoom?: number } = {}) {
    this.S = S; this.kind = kind; this.defs = defs
    this.view = o.view ?? SPIN
    // масштаб по умолчанию: всё в кадре (но не больше fitMax); шары после масштаба — не меньше пола FIT
    this.fit = o.fit ?? Math.min(o.fitMax ?? 1, fitScale(defs, this.view, frameBox(o.zoom)))
    for (const d of defs) d.r = Math.max(d.r, rFloor(d.el, !!d.q && parts[d.part]?.atoms.length === 1, o.zoom) / this.fit)
    this.atoms = defs.map((d, i) => o.adopt?.get(i) ?? S.atom(d.el, d.color !== undefined || d.sym ? { color: d.color, sym: d.sym } : undefined))
    this.bonds = bonds.map((b) => ({
      ...b,
      s: b.kind === 'link' ? S.link(this.atoms[b.a], this.atoms[b.b]) : b.kind === 'dash' ? S.dashed(this.atoms[b.a], this.atoms[b.b], 5) : S.stick(this.atoms[b.a], this.atoms[b.b], Math.ceil(b.order)),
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
    // подписи-заряды многоатомных частиц: справа сверху от частицы (позже — квадратные скобки движка)
    this.partCm = this.parts.map((p) => centroid(p.atoms.map((i) => defs[i].p)))
    this.partR = this.parts.map((p, i) => Math.max(0.2, ...p.atoms.map((a) => dist(defs[a].p, this.partCm[i]) + defs[a].r)))
    this.tagLabels = this.parts.map((p) => (p.tag ? S.label(p.tag, { cls: p.charge > 0 ? 'pos' : 'neg', size: 17, ax: 0, ay: 1, min: 10 }) : null))
  }

  /** частицы, которые подсвечиваются вместе с p (сама p и её соседи) */
  hlSet(p = this.hlCenter): Set<number> { return new Set([p, ...(this.parts[p]?.nb ?? [])]) }

  /** поворот на момент tl (секунды от начала показа) по виду структуры: { yaw, pitch } */
  turn(tl: number): { yaw: number; pitch: number } { return turn(this.view, tl) }

  /** выставить все атомы и связи на кадр */
  pose(o: StructPose = {}): void {
    const c = o.c ?? FIT.c, yaw = o.yaw ?? this.view.yaw, pitch = o.pitch ?? this.view.pitch, roll = o.roll ?? 0, sc = o.scale ?? this.fit, A = o.a ?? 1
    this.last = { c, yaw, pitch, roll, scale: sc }
    const hl = clamp(o.hl ?? 0), hp = o.hlPart ?? this.hlCenter, dim = o.dim ?? 0.13, fly = o.fly ?? 1.3
    const lab = o.labels ?? this.labelsDefault, tg = o.tags ?? lab, ox = clamp(o.ox ?? 0), oxRole = o.oxRole ?? 'all'
    const ha = o.hlAtoms ? new Set(o.hlAtoms) : null
    const hs = ha ? new Set<number>() : o.hlParts ? new Set(o.hlParts) : o.hlSpecies ? new Set(this.parts.filter((p) => p.f === o.hlSpecies).map((p) => p.i)) : this.hlSet(hp)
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
      const aOf = (on: boolean): number => A * ka * (on ? 1 : lerp(1, dim, hl))
      const a = aOf(inHl)
      const oxOn = ox > 0 && (oxRole === 'all' || oxRole === P.role)
      for (const ai of P.atoms) {
        const d = this.defs[ai], at = this.atoms[ai]
        // при росте частица влетает снаружи: узел отодвинут от центра, форма частицы сохраняется
        const m = [(P.c[0] * f + d.p[0] - P.c[0]) * sc, (P.c[1] * f + d.p[1] - P.c[1]) * sc, (P.c[2] * f + d.p[2] - P.c[2]) * sc]
        const w = place(m, c, yaw, pitch, roll)
        at.at(w[0], w[1], w[2])
        const inA = ha ? ha.has(ai) : inHl
        at.set({ a: ha ? aOf(inA) : a, r: d.r * sc, labA: d.label ? Math.max(lab, inA ? hl : 0, d.labAlways ? 1 : 0) : 0 })
        if (d.q) { at.q = d.q; at.qA = 1 }
        if (d.ox && oxOn) { at.ox = d.ox; at.oxA = ox }
      }
      const L = this.tagLabels[P.i]
      if (L) {
        const cm = this.partCm[P.i], R = this.partR[P.i] * sc * 0.7
        const w = place([(P.c[0] * f + cm[0] - P.c[0]) * sc, (P.c[1] * f + cm[1] - P.c[1]) * sc, (P.c[2] * f + cm[2] - P.c[2]) * sc], c, yaw, pitch, roll)
        L.x = w[0] + R * 0.8; L.y = w[1] + R * 0.75
        L.a = A * ka * Math.max(tg, inHl ? hl : 0) * (inHl ? 1 : lerp(1, 0, hl))
      }
    }
    const Lk = o.links ?? 1, hLinks = this.hlLinks[hp] ?? new Set<number>()
    const hlByLinks = !o.hlParts && !o.hlSpecies
    this.bonds.forEach((b, k) => {
      if (b.kind === 'link') {
        const on = hlByLinks ? hLinks.has(k) : hs.has(this.defs[b.a].part) && hs.has(this.defs[b.b].part)
        b.s.a = Lk * (on ? 1 : lerp(0.9, 0.08, hl))
      } else {
        b.s.a = 1
        // кратность 1,5: вторая линия бледная
        if (b.order % 1) b.s.la[1] = 0.42
      }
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
  /** наименьший экранный радиус видимого шара (a > 0,5) на последнем кадре, px; Infinity — видимых нет */
  minScreenR(): number {
    const k = this.S.PX * this.S.view.zoom
    let m = Infinity
    for (const at of this.atoms) if (at.a > 0.5) m = Math.min(m, at.r * k)
    return m
  }
  /** охват видимых шаров на экране (px кадра) на последнем кадре: для проверок «всё в кадре» */
  screenBox(): { x0: number; y0: number; x1: number; y1: number } {
    const k = this.S.PX * this.S.view.zoom
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const at of this.atoms) {
      if (at.a <= 0.05) continue
      const [x, y] = this.S.px(at.x, at.y), r = at.r * k
      x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r)
    }
    return { x0, y0, x1, y1 }
  }
}

/** номера частиц по оболочкам роста (0 — затравка) */
export function byShell(st: Struct): number[][] {
  const out: number[][] = []
  for (const p of st.parts) (out[p.shell] ??= []).push(p.i)
  return out
}
