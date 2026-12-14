// Общие блоки сцен «Как образуется» по-школьному, часть 2 — ЭНЕРГИЯ (director.md § 3.9–3.10, § 6): мягкое свечение
// нагрева снизу (тёплое) и охлаждения (голубоватое), «выделяется тепло» (свечение вокруг продукта), значок «t°»,
// вспышка электрического разряда или УФ-света, значок катализатора. Без «спецэффектов»: только мягкие свечения
// (спрайты S.glow) и спокойные значки-подписи. Кадр — функция времени: pose({ t, k … }).
import type { Mesh, MeshBasicMaterial, PlaneGeometry } from 'three'
import { clamp, lerp, pulse, rich } from '../engine'
import type { Arrow, FreeLabel, Glow, L10n, Stage, Vec2 } from '../engine'
import { P2 } from './_phrases2'
import { SOL_BOX, bandTexture, boxBottom, quad, showQuad } from './solution'
import type { Box } from './solution'

/** тёплое свечение нагрева, голубое — охлаждения, бело-голубое — разряда, фиолетовое — УФ */
export const HEAT_COLORS = { warm: 0xff8a2a, cool: 0x5aa9ff, spark: 0xcfe2ff, uv: 0x9b6bff } as const

/** повторяющаяся вспышка: 0 → 1 → 0 за width секунд, раз в period секунд (для разряда, мигания значка) */
export function blink(t: number, period = 1.6, width = 0.5): number {
  if (t < 0) return 0
  return pulse(t % period, 0, width)
}

/** значок-«чип»: крупный знак (t°, УФ, формула катализатора) и подпись мелко рядом или под ним */
function chipHtml(sign: string, caption: string, o: { color: string; bg: string; column?: boolean; icon?: string }): string {
  // знак — одним элементом: иначе в inline-flex индексы <sub>/<sup> формулы расходятся с промежутками
  const main = `<span style="display:inline-flex;align-items:center;gap:0.3em;padding:0.1em 0.55em;border-radius:1em;background:${o.bg};color:${o.color};font-weight:800;font-size:1.2em">${o.icon ?? ''}${sign ? `<span>${sign}</span>` : ''}</span>`
  const cap = caption ? `<span style="font-weight:600;color:var(--muted);font-size:${o.column ? '0.78em' : '0.9em'}">${caption}</span>` : ''
  return `<span style="display:inline-flex;${o.column ? 'flex-direction:column;' : ''}align-items:center;gap:${o.column ? '0.2em' : '0.45em'}">${main}${cap}</span>`
}
/** молния (разряд) — тонкий контур цвета текста */
const BOLT = '<svg viewBox="0 0 16 22" style="display:block;width:0.62em;height:0.86em"><path d="M9.5 1L2.5 12.5h5L6 21l7.5-12h-5L9.5 1z" fill="currentColor"/></svg>'
/** поверхность катализатора — квадрат с сеткой точек */
const GRID = '<svg viewBox="0 0 16 16" style="display:block;width:0.8em;height:0.8em"><rect x="1" y="1" width="14" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
  '<circle cx="5.5" cy="5.5" r="1.4" fill="currentColor"/><circle cx="10.5" cy="5.5" r="1.4" fill="currentColor"/><circle cx="5.5" cy="10.5" r="1.4" fill="currentColor"/><circle cx="10.5" cy="10.5" r="1.4" fill="currentColor"/></svg>'

// ================================================================ нагрев / охлаждение / выделение тепла
export type HeatMode = 'heat' | 'cool' | 'release'
export type HeatGlowOpts = {
  /** heat — тёплое свечение снизу; cool — голубое снизу; release — тёплое свечение вокруг продукта (в центре коробки) */
  mode?: HeatMode
  /** где: у дна этой коробки (release — в её центре); по умолчанию — «стакан» SOL_BOX */
  box?: Box
  /** значок «t°» с подписью: место в единицах сцены, true — слева у дна коробки, false — без значка */
  badge?: boolean | Vec2
  /** своя подпись значка (по умолчанию «нагревание» / «охлаждение» / «выделяется тепло»); null — только «t°» */
  label?: L10n | string | null
}
export class HeatGlow {
  readonly S: Stage
  readonly mode: HeatMode
  readonly box: Box
  private readonly gs: Glow[]
  private readonly bands: Array<Mesh<PlaneGeometry, MeshBasicMaterial>>
  private readonly badge: FreeLabel | null
  private readonly o: HeatGlowOpts
  constructor(S: Stage, o: HeatGlowOpts = {}) {
    this.S = S; this.o = o; this.mode = o.mode ?? 'heat'; this.box = { ...(o.box ?? SOL_BOX) }
    const col = this.mode === 'cool' ? HEAT_COLORS.cool : HEAT_COLORS.warm
    // release — мягкие пятна вокруг продукта; heat / cool — полосы света вдоль дна (узкая яркая и широкая слабая)
    this.gs = this.mode === 'release' ? [S.glow(col), S.glow(col)] : []
    this.bands = this.mode === 'release' ? [] : [quad(S, bandTexture(S)), quad(S, bandTexture(S))]
    this.badge = o.badge === false ? null : S.label('', { size: 17, ax: 0, ay: 0.5 })
  }
  /** k — сила 0…1 (обычно T.seg …); t — секунды (мягкое «дыхание»); badge — значок 0…1 (по умолчанию = k) */
  pose(o: { t: number; k?: number; a?: number; badge?: number }): void {
    const S = this.S, b = this.box, k = clamp(o.k ?? 1) * (o.a ?? 1), t = o.t, dark = S.theme === 'dark'
    if (this.mode === 'release') {
      // тепло уходит от продукта во все стороны: мягкое пятно в центре, медленно «дышит»
      this.gs.forEach((g, j) => {
        g.x = b.x; g.y = b.y; g.z = -4
        g.s = Math.min(b.w, b.h) * (j ? 1.15 : 0.75) * (1 + 0.06 * Math.sin(t * 1.4 + j))
        g.a = k * (dark ? 0.36 : 0.3) * (j ? 0.6 : 1)
      })
    } else {
      // свет снизу: полоса вдоль дна, свет поднимается и слабеет кверху, медленно «дышит»
      const col = this.mode === 'cool' ? HEAT_COLORS.cool : HEAT_COLORS.warm, y0 = boxBottom(b)
      const br = 0.9 + 0.1 * Math.sin(t * 1.5), base = dark ? 0.55 : this.mode === 'cool' ? 0.42 : 0.4
      showQuad(this.bands[0], b.x, y0 + 0.05, -4, b.w * 1.08, 1.5, col, k * base * br)
      showQuad(this.bands[1], b.x, y0 + 0.6, -4.1, b.w * 1.2, 3.4, col, k * base * 0.45 * br)
    }
    if (this.badge) {
      const ka = clamp(o.badge ?? 1) * k
      this.badge.a = ka
      if (ka > 0.003) {
        const cap = this.o.label === null ? '' : S.txt(this.o.label ?? (this.mode === 'cool' ? P2.cooling() : this.mode === 'release' ? P2.heatOut() : P2.heating()))
        const cool = this.mode === 'cool'
        this.badge.html = chipHtml('t°', cap, { color: cool ? 'var(--accent)' : dark ? '#ffb020' : '#e2600a', bg: cool ? 'rgba(90,169,255,0.16)' : 'rgba(255,138,42,0.16)' })
        // по умолчанию: под левым краем дна (на полосе свечения, не на частицах) или под продуктом (release)
        const at = Array.isArray(this.o.badge) ? this.o.badge : [b.x - b.w / 2 + 0.1, this.mode === 'release' ? b.y - b.h * 0.42 : boxBottom(b) - 0.45]
        this.badge.x = at[0]; this.badge.y = at[1]
      }
    }
  }
}
/** нагрев (тёплое свечение снизу), охлаждение (голубоватое) или «выделяется тепло» (вокруг продукта) + значок «t°» */
export function heatGlow(S: Stage, o: HeatGlowOpts = {}): HeatGlow { return new HeatGlow(S, o) }

// ================================================================ вспышка: электрический разряд / УФ-свет
export type SparkOpts = {
  kind?: 'discharge' | 'uv'
  /** где вспыхивает (единицы сцены); по умолчанию центр «стакана» */
  at?: Vec2
  /** где значок с подписью (единицы сцены); по умолчанию над точкой вспышки; false — без значка */
  badge?: boolean | Vec2
  label?: L10n | string | null
  /** размер вспышки, единицы сцены (по умолчанию 3,2) */
  size?: number
  /** молния-зигзаг через точку вспышки: длина, единицы сцены (по умолчанию — нет) */
  bolt?: number
  /** кегль значка с подписью, px (по умолчанию 17) */
  badgeSize?: number
}
export class SparkFlash {
  readonly S: Stage
  private readonly core: Glow
  private readonly halo: Glow
  private readonly haloDark: Glow
  private readonly badge: FreeLabel | null
  private readonly bolt: Arrow[]
  private readonly o: SparkOpts
  constructor(S: Stage, o: SparkOpts = {}) {
    this.S = S; this.o = o
    const uv = o.kind === 'uv'
    // на светлом фоне белая вспышка не видна — ореол насыщеннее (свой на каждую тему), сердцевина светлая
    this.halo = S.glow(uv ? HEAT_COLORS.uv : 0x5d9cff)
    this.haloDark = S.glow(uv ? HEAT_COLORS.uv : HEAT_COLORS.spark)
    this.core = S.glow(uv ? 0xe4d9ff : 0xeef5ff)
    this.badge = o.badge === false ? null : S.label('', { size: o.badgeSize ?? 17 })
    this.bolt = o.bolt ? [0, 1, 2, 3].map(() => S.arrow({ tone: 'hot', w: 4, head: 'none' })) : []
  }
  /** flash — яркость вспышки сейчас 0…1 (T.pulse … или blink(t)); k — значок и подпись 0…1 */
  pose(o: { flash: number; k?: number; a?: number }): void {
    const S = this.S, A = o.a ?? 1, f = clamp(o.flash) * A, at = this.o.at ?? [SOL_BOX.x, SOL_BOX.y], size = this.o.size ?? 3.2
    const dark = S.theme === 'dark', H = dark ? this.haloDark : this.halo
    H.x = at[0]; H.y = at[1]; H.z = 2; H.s = size * lerp(0.7, 1.15, f); H.a = f * (dark ? 0.75 : 0.62)
    this.core.x = at[0]; this.core.y = at[1]; this.core.z = 2.1; this.core.s = size * 0.36 * lerp(0.6, 1, f); this.core.a = f * 0.9
    if (this.bolt.length) {
      // молния: зигзаг сверху вниз через точку вспышки, вспыхивает вместе с ней и чуть мерцает
      const L = this.o.bolt ?? 2, pts: Vec2[] = [[-0.25, 0.5], [0.22, 0.17], [-0.16, -0.12], [0.18, -0.5], [0.02, -0.62]]
      const fl = f > 0.05 ? clamp(f * 1.6) * (0.75 + 0.25 * Math.sin(f * 40)) : 0
      this.bolt.forEach((b, i) => {
        b.x0 = at[0] + pts[i][0] * L * 0.6; b.y0 = at[1] + pts[i][1] * L
        b.x1 = at[0] + pts[i + 1][0] * L * 0.6; b.y1 = at[1] + pts[i + 1][1] * L
        b.a = fl; b.k = 1
      })
    }
    if (this.badge) {
      const ka = clamp(o.k ?? 1) * A
      this.badge.a = ka
      if (ka > 0.003) {
        const uv = this.o.kind === 'uv'
        const cap = this.o.label === null ? '' : S.txt(this.o.label ?? (uv ? P2.uv() : P2.discharge()))
        const sign = uv ? S.tr({ ru: 'УФ', uz: 'UB', en: 'UV' }) : ''
        this.badge.html = chipHtml(sign, cap, {
          color: uv ? (dark ? '#b9a0ff' : '#7c4ddb') : 'var(--accent)', bg: uv ? 'rgba(155,107,255,0.16)' : 'rgba(90,169,255,0.16)',
          icon: uv ? '' : BOLT, column: true,
        })
        const bp = Array.isArray(this.o.badge) ? this.o.badge : [at[0], at[1] + size * 0.5 + 0.6]
        this.badge.x = bp[0]; this.badge.y = bp[1]
      }
    }
  }
}
/** вспышка электрического разряда или УФ-света: мягкое свечение и значок с подписью (без молний на весь кадр) */
export function sparkFlash(S: Stage, o: SparkOpts = {}): SparkFlash { return new SparkFlash(S, o) }

// ================================================================ катализатор
export type CatalystOpts = {
  /** формула катализатора: «V₂O₅», «Pt», «MnO₂», «Fe» */
  f: string
  /** место значка (единицы сцены); по умолчанию над центром «стакана» */
  at?: Vec2
  label?: L10n | string | null
}
export class CatalystChip {
  readonly S: Stage
  private readonly lab: FreeLabel
  private readonly glow: Glow
  private readonly o: CatalystOpts
  constructor(S: Stage, o: CatalystOpts) {
    this.S = S; this.o = o
    this.lab = S.label('', { size: 18 })
    this.glow = S.glow()
  }
  /** active — катализатор «работает» (мягкое свечение вокруг значка) */
  pose(o: { a?: number; active?: number }): void {
    const S = this.S, A = clamp(o.a ?? 1), at = this.o.at ?? [SOL_BOX.x, SOL_BOX.y + SOL_BOX.h / 2 - 0.2]
    this.lab.a = A
    if (A > 0.003) {
      const cap = this.o.label === null ? '' : S.txt(this.o.label ?? P2.catalyst())
      this.lab.html = chipHtml(rich(this.o.f), cap, { color: 'var(--chipink)', bg: 'var(--chip)', icon: GRID, column: true })
      this.lab.x = at[0]; this.lab.y = at[1]
    }
    const act = clamp(o.active ?? 0) * A
    this.glow.x = at[0]; this.glow.y = at[1] + 0.12; this.glow.z = -1; this.glow.s = 2.4 + 0.25 * act; this.glow.a = act * 0.45
  }
}
/** значок катализатора: формула на «чипе» с сеткой-поверхностью и подписью; active — мягкое свечение */
export function catalystChip(S: Stage, o: CatalystOpts): CatalystChip { return new CatalystChip(S, o) }
