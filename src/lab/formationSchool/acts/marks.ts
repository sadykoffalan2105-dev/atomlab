// Пометки сцены: значки ↓ (выпадает в осадок) ↑ (улетает газом) ⇄ (обратимо) у продукта, квадратные скобки с зарядом
// вокруг многоатомного иона или комплекса, пунктир водородной связи, дуга угла с числом, стрелки притяжения «→ ←»
// (как в эталоне NaCl). Всё — в цвет темы, язык чисел («104,5°» / «104.5°») — на лету.
import { P, seg } from '../engine'
import type { AngleArc, Arrow, ArrowTone, Atom, Brackets, FreeLabel, L10n, Stage, Stick } from '../engine'
import { num } from './_util'

// ---------------------------------------------------------------- ↓ ↑ ⇄
export type MarkKind = 'down' | 'up' | 'eq'

/** значок у продукта: стрелки SVG (не символы шрифта), дорисовываются и чуть сдвигаются по ходу */
export class StateMark {
  readonly kind: MarkKind
  readonly arrows: Arrow[]
  private readonly L: number
  constructor(S: Stage, kind: MarkKind, o: { size?: number; tone?: ArrowTone; w?: number } = {}) {
    this.kind = kind; this.L = o.size ?? 0.9
    const mk = (): Arrow => S.arrow({ tone: o.tone ?? 'accent', w: o.w ?? 3.2 })
    this.arrows = kind === 'eq' ? [mk(), mk()] : [mk()]
  }
  /** x, y — середина значка (единицы сцены); k — 0…1 появление; a — прозрачность */
  frame(x: number, y: number, k: number, a = 1): void {
    const L = this.L, h = L / 2
    if (this.kind === 'eq') {
      const [top, bot] = this.arrows, g = 0.12
      top.x0 = x - h; top.y0 = y + g; top.x1 = x + h; top.y1 = y + g
      bot.x0 = x + h; bot.y0 = y - g; bot.x1 = x - h; bot.y1 = y - g
      top.k = seg(k, 0, 0.6); bot.k = seg(k, 0.35, 1); top.a = bot.a = a * Math.min(1, k * 3)
      return
    }
    const ar = this.arrows[0], s = this.kind === 'down' ? -1 : 1, drift = 0.22 * k * s
    ar.x0 = x; ar.y0 = y - s * h + drift; ar.x1 = x; ar.y1 = y + s * h + drift
    ar.k = seg(k, 0, 0.7); ar.a = a * Math.min(1, k * 3)
  }
}

export function stateMark(S: Stage, kind: MarkKind, o: { size?: number; tone?: ArrowTone; w?: number } = {}): StateMark { return new StateMark(S, kind, o) }

// ---------------------------------------------------------------- скобки иона
/** квадратные скобки с зарядом вокруг атомов многоатомного иона / комплекса: [SO₄]²⁻, [NH₄]⁺, [Zn(OH)₄]²⁻.
 *  rings — учитывать кольца схемы; pad — отступ (единицы сцены). Кадр: b.a = …, при смене заряда — b.q = … */
export function ionBrackets(S: Stage, atoms: Atom[], q: string, o: { pad?: number; rings?: boolean } = {}): Brackets {
  const b = S.bracket(atoms, q)
  if (o.pad !== undefined) b.pad = o.pad
  if (o.rings) b.rings = true
  return b
}

// ---------------------------------------------------------------- водородная связь
/** водородная связь пунктиром между H одной молекулы и O / N / F другой, с подписью (по желанию) */
export class HBond {
  readonly stick: Stick
  readonly label: FreeLabel | null
  constructor(S: Stage, h: Atom, x: Atom, o: { dashes?: number; label?: boolean | L10n } = {}) {
    this.stick = S.dashed(h, x, o.dashes ?? 6)
    this.label = o.label ? S.label(o.label === true ? P.hBond() : o.label, { cls: 'tag', size: 15 }) : null
  }
  /** k — 0…1 появление; dy — подъём подписи над серединой (единицы сцены) */
  frame(k: number, a = 1, dy = 0.45): void {
    this.stick.a = a * k
    if (this.label) {
      const A = this.stick.a0, B = this.stick.b0
      this.label.x = (A.x + B.x) / 2; this.label.y = (A.y + B.y) / 2 + dy; this.label.a = a * seg(k, 0.5, 1)
    }
  }
}

export function hBond(S: Stage, h: Atom, x: Atom, o: { dashes?: number; label?: boolean | L10n } = {}): HBond { return new HBond(S, h, x, o) }

// ---------------------------------------------------------------- дуга угла
/** дуга угла c: (c→p, c→q) с подписью «104,5°» (число по языку сцены) — обёртка S.angleArc */
export class AngleMark {
  readonly arc: AngleArc
  private readonly S: Stage
  private readonly deg: string
  private readonly R: number | undefined
  constructor(S: Stage, c: Atom, p: Atom, q: Atom, deg: string | number, o: { R?: number } = {}) {
    this.S = S; this.arc = S.angleArc(c, p, q); this.deg = String(deg); this.R = o.R
  }
  frame(a: number): void {
    this.arc.a = a; this.arc.text = num(this.S, this.deg) + '°'
    if (this.R !== undefined) this.arc.R = this.R
  }
}

export function angleMark(S: Stage, c: Atom, p: Atom, q: Atom, deg: string | number, o: { R?: number } = {}): AngleMark { return new AngleMark(S, c, p, q, deg, o) }

// ---------------------------------------------------------------- притяжение ионов
/** стрелки притяжения «→ ←» между двумя ионами (как в эталоне NaCl) */
export class Attraction {
  readonly label: FreeLabel
  private readonly A: Atom
  private readonly B: Atom
  constructor(S: Stage, A: Atom, B: Atom, o: { size?: number } = {}) {
    this.A = A; this.B = B
    this.label = S.label('→&nbsp;&nbsp;←', { cls: 'tag', size: o.size ?? 34 })
  }
  frame(a: number, dx = 0, dy = 0): void {
    this.label.x = (this.A.x + this.B.x) / 2 + dx; this.label.y = (this.A.y + this.B.y) / 2 + dy; this.label.a = a
  }
}

export function attraction(S: Stage, A: Atom, B: Atom, o: { size?: number } = {}): Attraction { return new Attraction(S, A, B, o) }
