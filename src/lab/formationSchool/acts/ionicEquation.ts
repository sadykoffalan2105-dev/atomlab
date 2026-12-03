// Общие блоки сцен «Как образуется» по-школьному, часть 2 — ИОННЫЕ УРАВНЕНИЯ (Kimyo 9; director.md § 3.4–3.5):
// строки «молекулярное → полное ионное → сокращённое ионное»; ионы-«зрители» зачёркиваются (черта растёт слева
// направо), сокращённое уравнение подсвечивается. Формулы — как в шапке кадра (engine/equation.ts: eqTokens,
// Unicode-индексы → <sub>/<sup>). Место: «доска» слева внизу (как S.board — над подписью шага), строка по центру внизу
// сцены или справа под главным уравнением (без захода в безопасную зону 46 px и на уравнение).
// Проверки (console.assert): в каждой строке сходятся атомы и заряд; «зрители» стоят слева и справа поровну;
// сокращённое уравнение = полное без «зрителей» (с точностью до общего множителя).
import { chargeOf, clamp, eqTokens, lerp, rich, stripCoef } from '../engine'
import type { EqToken, FreeLabel, L10n, Stage } from '../engine'
import { P2 } from './_phrases2'

// ================================================================ разбор и проверки
const SUBD: Readonly<Record<string, string>> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' }

/** состав формулы по элементам: скобки ( ) и [ ], кристаллизационная вода «·5H₂O»; заряды и ↓ ↑ не считаются */
export function atomsOf(f: string): Record<string, number> {
  const s = [...f.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻↓↑\s]/g, '')].map((c) => SUBD[c] ?? c).join('')
  const out: Record<string, number> = {}
  for (const raw of s.split(/[·*]/)) {
    const m = /^(\d+)(.*)$/.exec(raw)
    const k = m && /[A-Z([]/.test(m[2].charAt(0)) ? Number(m[1]) : 1
    const body = m && k !== 1 ? m[2] : raw
    const stack: Array<Record<string, number>> = [{}]
    let i = 0
    const num = (): number => { let d = ''; while (i < body.length && /\d/.test(body[i])) d += body[i++]; return d ? Number(d) : 1 }
    while (i < body.length) {
      const ch = body[i]
      if (ch === '(' || ch === '[') { stack.push({}); i++ }
      else if (ch === ')' || ch === ']') {
        i++
        const n = num(), top = stack.pop() as Record<string, number>, dst = stack[stack.length - 1]
        for (const [e, x] of Object.entries(top)) dst[e] = (dst[e] ?? 0) + x * n
      } else if (/[A-Z]/.test(ch)) {
        let el = ch
        i++
        if (i < body.length && /[a-z]/.test(body[i])) el += body[i++]
        const n = num(), dst = stack[stack.length - 1]
        dst[el] = (dst[el] ?? 0) + n
      } else i++
    }
    for (const [e, x] of Object.entries(stack[0])) out[e] = (out[e] ?? 0) + x * k
  }
  return out
}

type Side = Array<{ k: number; f: string }>
/** части уравнения: [{коэффициент, формула}] слева и справа (стрелки → ⇄ =) */
export function eqSides(eq: string): { left: Side; right: Side } | null {
  const toks = eqTokens(eq), ai = toks.findIndex((x) => x.kind === 'arr')
  if (ai < 0) return null
  const side = (ts: EqToken[]): Side => ts.filter((x) => x.kind === 'sp').map((x) => stripCoef(x.text))
  return { left: side(toks.slice(0, ai)), right: side(toks.slice(ai + 1)) }
}
/** атомы и заряд сходятся слева и справа */
export function ionicBalanced(eq: string): { atoms: boolean; charge: boolean } {
  const s = eqSides(eq)
  if (!s) return { atoms: false, charge: false }
  const tot = (side: Side): { a: Record<string, number>; q: number } => {
    const a: Record<string, number> = {}
    let q = 0
    for (const { k, f } of side) {
      q += k * chargeOf(f)
      for (const [e, n] of Object.entries(atomsOf(f))) a[e] = (a[e] ?? 0) + k * n
    }
    return { a, q }
  }
  const L = tot(s.left), R = tot(s.right), els = new Set([...Object.keys(L.a), ...Object.keys(R.a)])
  return { atoms: [...els].every((e) => (L.a[e] ?? 0) === (R.a[e] ?? 0)), charge: L.q === R.q }
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a))
/** вектор «сторона:формула → коэффициент», делённый на общий множитель */
function normVec(left: Side, right: Side, drop: Set<string>): Map<string, number> {
  const m = new Map<string, number>()
  const add = (side: string, list: Side): void => { for (const { k, f } of list) if (!drop.has(f.replace(/[↓↑]/g, ''))) m.set(`${side}:${f.replace(/[↓↑]/g, '')}`, (m.get(`${side}:${f.replace(/[↓↑]/g, '')}`) ?? 0) + k) }
  add('L', left); add('R', right)
  const g = [...m.values()].reduce((x, y) => gcd(x, y), 0) || 1
  for (const [key, v] of m) m.set(key, v / g)
  return m
}

// ================================================================ блок
export type IonicEqPlace = 'board' | 'bottom' | 'right' | { x: number; y: number; ax?: number; ay?: number }
export type IonicEqOpts = {
  /** молекулярное уравнение (обычно sc.equation.text) */
  molecular?: string | null
  /** полное ионное уравнение (focus.ionicFull) */
  full?: string | null
  /** сокращённое ионное уравнение (focus.ionicNet) */
  net?: string | null
  /** ионы-«зрители» (focus.spectators): «Na⁺», «SO₄²⁻» */
  spectators?: string[]
  /** board — «доска» слева внизу; bottom — строка по центру внизу сцены; right — справа под уравнением; или место в px кадра 1280 × 720 */
  place?: IonicEqPlace
  /** для right: верх блока в px кадра (по умолчанию 96 — сразу под уравнением; ниже ярлыков — ~230) */
  y?: number
  /** подписи строк «полное ионное уравнение» … (по умолчанию — да) */
  titles?: boolean
  /** размер шрифта в px кадра 1280 × 720 */
  size?: number
}
export type IonicEqPose = {
  a?: number
  /** появление строк 0…1 */
  molecular?: number
  full?: number
  net?: number
  /** 0…1 — «зрители» в полном ионном уравнении зачёркиваются */
  strike?: number
  /** 0…1 — сокращённое уравнение подсвечено (цвет акцента, крупнее) */
  hl?: number
}

type Row = { key: 'molecular' | 'full' | 'net'; toks: EqToken[]; title: L10n }

export class IonicEquation {
  readonly S: Stage
  readonly label: FreeLabel
  private readonly rows: Row[] = []
  private readonly spect: Set<string>
  private readonly o: IonicEqOpts

  constructor(S: Stage, o: IonicEqOpts) {
    this.S = S; this.o = o
    this.spect = new Set((o.spectators ?? []).map((x) => x.replace(/[↓↑\s]/g, '')))
    if (o.molecular) this.rows.push({ key: 'molecular', toks: eqTokens(o.molecular), title: P2.eqMolecular() })
    if (o.full) this.rows.push({ key: 'full', toks: eqTokens(o.full), title: P2.eqFull() })
    if (o.net) this.rows.push({ key: 'net', toks: eqTokens(o.net), title: P2.eqNet() })
    const pl = o.place ?? 'board', size = o.size ?? (pl === 'bottom' ? 19 : pl === 'right' ? 17 : 18)
    if (pl === 'board') this.label = S.board('', { size })
    else {
      const at = pl === 'bottom' ? { x: 640, y: 572, ax: 0.5, ay: 1 } : pl === 'right' ? { x: 1234, y: o.y ?? 96, ax: 1, ay: 0 } : pl
      this.label = S.label('', { cls: 'board', fixed: true, size, ax: at.ax ?? 0, ay: at.ay ?? 0 })
      this.label.x = at.x; this.label.y = at.y
    }
    // --- проверки: атомы и заряд строк, «зрители» поровну слева и справа, сокращённое = полное без «зрителей»
    for (const eq of [o.molecular, o.full, o.net]) {
      if (!eq) continue
      const b = ionicBalanced(eq)
      console.assert(b.atoms && b.charge, `acts/ionicEquation: не сходится ${b.atoms ? '' : 'число атомов'}${b.atoms || b.charge ? '' : ' и '}${b.charge ? '' : 'заряд'}: ${eq}`)
    }
    const full = o.full ? eqSides(o.full) : null
    if (full) {
      for (const sp of this.spect) {
        const n = (side: Side): number => side.filter((x) => x.f === sp).reduce((s, x) => s + x.k, 0)
        console.assert(n(full.left) > 0 && n(full.left) === n(full.right), `acts/ionicEquation: «зритель» ${sp} должен стоять слева и справа поровну`, o.full)
      }
      const net = o.net ? eqSides(o.net) : null
      if (net) {
        const a = normVec(full.left, full.right, this.spect), b = normVec(net.left, net.right, new Set())
        const same = a.size === b.size && [...a].every(([k, v]) => b.get(k) === v)
        console.assert(same, 'acts/ionicEquation: сокращённое уравнение ≠ полному без «зрителей»', o.full, '|', o.net)
      }
    }
  }

  /** выставить строки на кадр */
  pose(o: IonicEqPose): void {
    const S = this.S, A = clamp(o.a ?? 1)
    const want = { molecular: o.molecular, full: o.full, net: o.net }
    const show = this.rows.map((r) => clamp(want[r.key] ?? 0))
    this.label.a = A * Math.max(0, ...show)
    if (this.label.a <= 0.003) return
    const strike = clamp(o.strike ?? 0), hl = clamp(o.hl ?? 0), titles = this.o.titles !== false
    const right = this.o.place === 'right', center = this.o.place === 'bottom'
    const html = this.rows.map((r, i) => {
      const k = show[i]
      const eq = r.toks.map((tk) => {
        if (tk.kind === 'plus') return '<span style="color:var(--muted);font-weight:500">+</span>'
        if (tk.kind === 'arr') return `<span style="padding:0 0.12em">${tk.text}</span>`
        const isS = r.key === 'full' && this.spect.has(stripCoef(tk.text).f.replace(/[↓↑]/g, ''))
        if (isS && strike > 0.003) {
          return `<span style="background:linear-gradient(var(--pos),var(--pos)) no-repeat 0 56%/${(strike * 100).toFixed(1)}% 0.11em;opacity:${lerp(1, 0.5, strike).toFixed(3)}">${rich(tk.text)}</span>`
        }
        return `<span>${rich(tk.text)}</span>`
      }).join(' ')
      const big = r.key === 'net' ? `font-size:${(1 + 0.16 * hl).toFixed(3)}em;${hl > 0.5 ? 'color:var(--accent);font-weight:800;' : ''}` : ''
      const head = titles ? `<div style="font-size:0.66em;font-weight:600;color:var(--muted);line-height:1.25;margin-top:${i ? '0.35em' : '0'}">${S.txt(r.title)}</div>` : ''
      return `<div style="opacity:${k.toFixed(3)}">${head}<div style="${big}">${eq}</div></div>`
    }).join('')
    this.label.html = `<div style="text-align:${right ? 'right' : center ? 'center' : 'left'}">${html}</div>`
  }
}
/** ионное уравнение: строки «молекулярное → полное ионное → сокращённое», «зрители» зачёркиваются */
export function ionicEquation(S: Stage, o: IonicEqOpts): IonicEquation { return new IonicEquation(S, o) }
