// Блок «атом»: шарик ↔ схема (ядро +Z, электронные слои, внешние электроны парами и по одному) в режимах
// full / core / valence, подписи слоёв «2, 8, <b>7</b>» с мелкой строкой, подсветка внешних e⁻, условный радиус иона,
// формульная единица в валентном режиме (металлы столбиком слева, неметаллы справа).
// Кадр — чистая функция: сцена ставит атом (at) и вид (view) на каждом кадре, ДО блоков, которые двигают электроны.
import { P, VAL_R, clamp, elStyle, lerp, rad, seg, shellsOf, zOf } from '../engine'
import type { Atom, Electron, L10n, Stage, Vec2 } from '../engine'

/** группа внешних электронов на кольце: угол (°) и 1 — неспаренный, 2 — пара (как у S.valence) */
export type EGroup = { a: number; n?: number }

/**
 * Раскладка внешних электронов: неспаренные смотрят в сторону facing (°), пары — сзади (как в эталонах: у Cl
 * неспаренный к соседу и три пары; у O два неспаренных и две пары; у N три и одна пара; 8 — четыре пары крестом).
 */
export function facingSpec(n: number, facing = 0): Array<{ a: number; n: number }> {
  if (n <= 0) return []
  if (n > 8) return Array.from({ length: n }, (_, j) => ({ a: facing + 90 + (j / n) * 360 + 180 / n, n: 1 }))
  const s = n <= 4 ? n : 8 - n, p = (n - s) / 2
  const S1: Record<number, number[]> = { 0: [], 1: [0], 2: [40, -40], 3: [70, 0, -70], 4: [45, -45, 135, -135] }
  const P1: Record<number, number[]> = { 0: [], 1: [180], 2: [130, -130], 3: [90, 180, -90], 4: [0, 90, 180, -90] }
  return [...S1[s].map((d) => ({ a: facing + d, n: 1 })), ...P1[p].map((d) => ({ a: facing + d, n: 2 }))]
}

export type SchemeAtomOpts = {
  /** full — все слои (Z ≤ 20), core — свёрнутая сердцевина (Z > 20), valence — шарик и кольцо внешних e⁻, auto — full/core по Z */
  mode?: 'full' | 'core' | 'valence' | 'auto'
  /** заряд, с которым строится схема (обычно 0 — ионом атом становится по ходу сцены; O²⁻ готовым ионом — −2) */
  charge?: number
  /** предпоследний слой отдельным кольцом (core / valence): из него потом уйдёт электрон (Fe³⁺, Fe₃O₄) */
  penult?: boolean
  /** куда смотрят неспаренные электроны (°, 0 — вправо); spec — своя раскладка [{a, n}] */
  facing?: number
  spec?: readonly EGroup[]
  /** радиус шарика на уровне «частицы» (по умолчанию — палитра) и ядра на схеме (0,5, у H 0,36; в валентном
   *  режиме 0,42, у H 0,32 — чтобы между соседними шариками помещались общие пары) */
  rBall?: number
  rNuc?: number
  sym?: string
  color?: number
}

/** атом сцены со схемой: шарик движка + внешние электроны (S.valence) + знание, где неспаренные и пары */
export class SchemeAtom {
  readonly S: Stage
  readonly el: string
  readonly atom: Atom
  /** заряд, с которым построена схема (0 — атом; −2 — готовый ион O²⁻ …) */
  readonly charge: number
  /** внешние электроны (ведёт сцена), в порядке spec */
  readonly es: Electron[]
  /** слои атома (с учётом charge) */
  readonly shells: number[]
  /** внешних электронов */
  readonly nOuter: number
  /** раскладка внешних электронов */
  readonly spec: ReadonlyArray<{ a: number; n: number }>
  /** номера неспаренных электронов в es (сверху вниз) */
  readonly singles: number[]
  /** пары: номера электронов [i, j] */
  readonly pairs: Array<[number, number]>
  /** радиус внешнего кольца */
  readonly R: number
  readonly rBall: number
  readonly rNuc: number
  /** прозрачность электронов на этом кадре (её ставит view; блоки берут её для «пришедших» электронов) */
  eA = 0

  constructor(S: Stage, el: string, o: SchemeAtomOpts = {}) {
    this.S = S; this.el = el; this.charge = o.charge ?? 0
    this.atom = S.atom(el, { mode: o.mode ?? 'auto', charge: this.charge, penult: o.penult, sym: o.sym, color: o.color, r: o.rBall })
    this.shells = this.atom.shells
    this.nOuter = this.shells[this.shells.length - 1] ?? 0
    this.spec = o.spec ? o.spec.map((g) => ({ a: g.a, n: g.n ?? 1 })) : facingSpec(this.nOuter, o.facing ?? 0)
    console.assert(this.spec.reduce((s, g) => s + g.n, 0) === this.nOuter, `SchemeAtom ${el}: в раскладке не ${this.nOuter} электронов`)
    this.R = this.atom.ringRadius(this.atom.outer)
    this.es = S.valence(this.atom, this.atom.outer, this.spec)
    const singles: number[] = [], pairs: Array<[number, number]> = []
    let k = 0
    for (const g of this.spec) { if (g.n === 1) singles.push(k); else pairs.push([k, k + 1]); k += g.n }
    this.singles = singles.sort((a, b) => Math.sin(this.es[b].ang) - Math.sin(this.es[a].ang))
    this.pairs = pairs
    this.rBall = o.rBall ?? elStyle(el).r
    const val = this.atom.mode === 'valence'
    this.rNuc = o.rNuc ?? (el === 'H' ? (val ? 0.32 : 0.36) : val ? 0.42 : 0.5)
  }

  /** поставить атом */
  at(x: number, y: number, z = 0): this { this.atom.at(x, y, z); return this }

  /**
   * Вид: k = 0 — шарик (rBall), 1 — схема (ядро rNuc, кольца, заряд ядра +Z, внешние электроны на кольце);
   * между ними — по очереди: шарик сжимается → кольца → +Z → электроны (обратно — в обратном порядке).
   * a — общая прозрачность. Электроны встают «домой»; блоки, что их двигают, вызываются после.
   */
  view(k: number, a = 1): this {
    const A = this.atom
    A.a = a
    A.r = lerp(this.rBall, this.rNuc, seg(k, 0, 0.5))
    A.ringsA(seg(k, 0.25, 0.75))
    A.zA = seg(k, 0.4, 0.8)
    this.eA = a * seg(k, 0.55, 1)
    for (const e of this.es) e.go(this.eA)
    return this
  }

  /** подсветка внешних электронов (всех или по номерам) оранжевым свечением, h — 0…1 */
  hot(h: number, idx?: readonly number[]): this {
    for (const i of idx ?? this.es.map((_, j) => j)) { const e = this.es[i]; if (e) e.hot = Math.max(e.hot, h) }
    return this
  }

  /** подпись под атомом (слот 0…2; up — над атомом); подписи одного слота сменяют друг друга по времени */
  sub(i: number, html: string, a: number, up?: boolean): this {
    const A = this.atom
    A.sub[i] = html; A.subA[i] = a
    if (up !== undefined) A.subUp = up
    return this
  }

  /** угол (°) электрона i на кольце */
  angleOf(i: number): number { return (this.es[i].ang * 180) / Math.PI }

  /** мировая точка на внешнем кольце (или кольце R) под углом deg */
  ringPt(deg: number, R = this.R): Vec2 { return [this.atom.x + R * Math.cos(rad(deg)), this.atom.y + R * Math.sin(rad(deg))] }

  /** n электронов (сначала неспаренные), ближайших по углу к направлению deg — для общих пар с соседом */
  towards(deg: number, n: number, singlesOnly = true): Electron[] {
    const d = (i: number): number => { const x = Math.abs(((this.angleOf(i) - deg) % 360 + 540) % 360 - 180); return x }
    const pool = singlesOnly && this.singles.length >= n ? [...this.singles] : this.es.map((_, i) => i)
    return pool.sort((x, y) => d(x) - d(y)).slice(0, n).map((i) => this.es[i])
  }
}

export function schemeAtom(S: Stage, el: string, o: SchemeAtomOpts = {}): SchemeAtom { return new SchemeAtom(S, el, o) }

// ---------------------------------------------------------------- подписи
/** «2, 8, <b>7</b>» — слои, последний выделен */
export function shellsHtml(sh: readonly number[], boldLast = true): string {
  if (!sh.length) return '0'
  return sh.map((n, i) => (boldLast && i === sh.length - 1 ? `<b>${n}</b>` : String(n))).join(', ')
}
const note = (S: Stage, n?: L10n | string | null): string => (n ? `<span class="s">${typeof n === 'string' ? n : S.tr(n)}</span>` : '')

/** слои + мелкая строка под ними: labelShells(S, [2, 8, 7], P.outer(7)) */
export const labelShells = (S: Stage, sh: readonly number[], n?: L10n | string | null, boldLast = true): string => shellsHtml(sh, boldLast) + note(S, n)
/** «2, 8, <b>7</b>» + «внешний слой: 7 электронов» */
export const labelOuter = (S: Stage, sh: readonly number[]): string => labelShells(S, sh, P.outer(sh[sh.length - 1] ?? 0))
/** «2, 8, <b>6</b>» + «до восьми не хватает 2» (у водорода — «до двух») */
export function labelLack(S: Stage, sh: readonly number[]): string {
  const target = sh.length === 1 ? 2 : 8, last = sh[sh.length - 1] ?? 0
  return labelShells(S, sh, P.lack(Math.max(0, target - last), target))
}
/** завершённый слой: «2, 8, <b>8</b>» + «внешних электронов: 8» (у H⁻ — «слой завершён: 2 электрона, как у гелия») */
export function labelComplete(S: Stage, sh: readonly number[]): string {
  return labelShells(S, sh, sh.length === 1 ? P.likeHe() : P.outerCount(sh[sh.length - 1] ?? 0))
}
/** ион: «2, 8» + «11 протонов, 10 электронов» (как в эталоне NaCl) */
export function labelIon(S: Stage, el: string, z: number): string {
  const Z = zOf(el)
  return shellsHtml(shellsOf(el, z), false) + note(S, P.protonsElectrons(Z, Z - z))
}
/** крупное число и мелкая строка: «<b>8</b>» + «внешних электронов: 8» */
export const labelBig = (S: Stage, big: string | number, n?: L10n | string | null): string => `<b>${big}</b>` + note(S, n)

// ---------------------------------------------------------------- размеры ионов и формульная единица
/**
 * Условный радиус шарика иона: катион меньше атома (тем меньше, чем больше заряд), анион больше; H⁻ заметно больше
 * атома H (порядок как в справочниках; размеры на схеме условны — множители мягкие, чтобы подпись иона читалась).
 */
export function ionRadius(el: string, z: number, rAtom = elStyle(el).r): number {
  if (z > 0) return rAtom * (z === 1 ? 0.8 : z === 2 ? 0.74 : z === 3 ? 0.68 : 0.64)
  if (z < 0) return rAtom * (el === 'H' ? 1.7 : z === -1 ? 1.22 : z === -2 ? 1.3 : z === -3 ? 1.36 : 1.42)
  return rAtom
}

/**
 * Места формульной единицы в валентном режиме: nLeft атомов столбиком слева (металлы), nRight — справа (неметаллы),
 * столбцы сдвинуты «ёлочкой». zoom — масштаб, при котором всё влезает между шапкой и подписью шага.
 */
export function unitLayout(nLeft: number, nRight: number, o: { dx?: number; gap?: number; cy?: number } = {}): { left: Vec2[]; right: Vec2[]; zoom: number } {
  const dx = o.dx ?? 2.6, gap = o.gap ?? 2.35, cy = o.cy ?? -0.3
  const col = (n: number, x: number): Vec2[] => Array.from({ length: n }, (_, i): Vec2 => [x, cy + ((n - 1) / 2 - i) * gap])
  const n = Math.max(nLeft, nRight, 1)
  const span = (n - 1) * gap + 2 * (VAL_R + 0.35)
  return { left: col(nLeft, -dx), right: col(nRight, dx), zoom: clamp(7.0 / span, 0.6, 1.2) }
}
