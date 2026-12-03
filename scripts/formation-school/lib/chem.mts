// Химия для валидатора сценариев «Как образуется» (scripts/formation-school/validate.mts): состав частиц, заряды,
// баланс уравнений (атомы — кодом проекта balanceOf, заряды — по верхним индексам), полуреакции электронного баланса.
import { balanceOf, equationSides, formulaComp } from '../../../src/chemistry/formationEquation'
import { chargeOf } from '../../../src/lab/formationSchool/engine/equation'

export type Comp = Record<string, number>
export type Side = [number, string][]
export type Sides = { left: Side; right: Side }

/** формула без ↓ ↑ и пробелов */
export const bare = (f: string): string => f.replace(/[↓↑\s]/g, '')
/** состав частицы (заряд и ↓ ↑ не мешают): «SO₄²⁻» → { S: 1, O: 4 } */
export const compOf = (f: string): Comp => formulaComp(bare(f))

export function addComp(acc: Comp, c: Comp, k = 1): Comp {
  for (const [e, x] of Object.entries(c)) acc[e] = (acc[e] ?? 0) + x * k
  return acc
}
export function sameComp(a: Comp, b: Comp): boolean {
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (Math.abs((a[k] ?? 0) - (b[k] ?? 0)) > 1e-9) return false
  return true
}
/** a = k·b с одним k > 0 → k; иначе null */
export function ratioComp(a: Comp, b: Comp): number | null {
  let k: number | null = null
  for (const e of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[e] ?? 0, y = b[e] ?? 0
    if (!x && !y) continue
    if (!x || !y) return null
    if (k === null) k = x / y
    else if (Math.abs(k - x / y) > 1e-9) return null
  }
  return k
}
const SUB = '₀₁₂₃₄₅₆₇₈₉'
/** состав для сообщений: { C: 1, O: 3 } → «CO₃» */
export const compText = (c: Comp): string =>
  Object.entries(c).filter(([, x]) => x).map(([e, x]) => e + (x === 1 ? '' : String(+x.toFixed(3)).replace(/\d/g, (d) => SUB[+d]))).join('') || '∅'

/** части уравнения (↓ ↑ убраны) */
export const sidesOf = (text: string): Sides | null => equationSides(text.replace(/[↓↑]/g, ''))
/** коэффициент частицы в части уравнения (0 — её там нет) */
export const coefIn = (side: Side, f: string): number => side.filter(([, x]) => bare(x) === bare(f)).reduce((s, [k]) => s + k, 0)
/** «2Na + Cl₂» */
export const sideText = (side: Side): string => side.map(([k, f]) => (k > 1 ? k : '') + f).join(' + ')

/** баланс атомов (balanceOf) и заряда; null — сходится, иначе текст ошибки */
export function balanceProblem(text: string): string | null {
  const s = sidesOf(text)
  if (!s) return `не разбирается: «${text}»`
  const d = balanceOf(text.replace(/[↓↑]/g, ''))
  if (!d || Object.keys(d).length) return `атомы не сходятся ${JSON.stringify(d)} (слева − справа)`
  const q = (side: Side): number => side.reduce((a, [k, f]) => a + k * chargeOf(f), 0)
  if (q(s.left) !== q(s.right)) return `заряд не сходится: слева ${q(s.left)}, справа ${q(s.right)}`
  return null
}

/** частицы { f, n } складываются в k формульных единиц с нулевым зарядом → null; иначе текст ошибки.
 *  k — ожидаемое число единиц (по уравнению); не задано — любое целое ≥ 1. */
export function composeProblem(ions: { f: string; n: number }[], formula: string, k?: number): string | null {
  const sum: Comp = {}
  let q = 0
  for (const i of ions) { addComp(sum, compOf(i.f), i.n); q += chargeOf(i.f) * i.n }
  const want = compOf(formula)
  const got = ratioComp(sum, want)
  const list = ions.map((i) => (i.n > 1 ? i.n : '') + i.f).join(' + ')
  if (q !== 0) return `${list}: суммарный заряд ${q > 0 ? '+' : ''}${q}, нужен 0`
  if (got === null || !Number.isInteger(got) || got < 1) return `${list} = ${compText(sum)} — не кратно ${formula}`
  if (k !== undefined && got !== k) return `${list} = ${got}·${formula}, по уравнению нужно ${k}`
  return null
}

/** одноатомный ион: «Fe³⁺» → { el: 'Fe', q: 3 }; «Cl⁻» → { el: 'Cl', q: −1 }; иначе null */
export function monatomicIon(f: string): { el: string; q: number } | null {
  const m = /^([A-Z][a-z]?)([⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻])$/.exec(bare(f))
  return m ? { el: m[1], q: chargeOf(f) } : null
}

// ---------------------------------------------------------------- полуреакции
const SUPD = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const supNum = (s: string): number => Number([...s].map((c) => SUPD.indexOf(c)).join(''))

/** частица полуреакции: k — коэффициент, q — заряд всей частицы, os — степень окисления на атом (у одноэлементных) */
export type HalfSpecies = { k: number; f: string; comp: Comp; q: number; os: number | null }
export type Half = {
  text: string
  left: HalfSpecies[]
  right: HalfSpecies[]
  /** электронов отдано / принято (без множителя) */
  lost: number
  gained: number
  /** множитель «| ×2», «(×2)»; null — не указан */
  mult: number | null
  /** элементы, у которых меняется степень окисления (если её можно вычислить) */
  changing: string[]
}

/** «Mn⁺⁷» — степень окисления (знак, потом число, на атом); «Fe³⁺», «Cl⁻» — заряд частицы; «Fe⁰», «H₂⁰» — 0 */
function halfSpecies(tok: string): HalfSpecies | null {
  let k = 1, body = tok
  const mc = /^(\d+)(?=[A-Z([])/.exec(tok)
  if (mc) { k = Number(mc[1]); body = tok.slice(mc[1].length) }
  let q = 0, os: number | null = null, formula = body, m: RegExpExecArray | null
  if ((m = /^(.*?)([⁺⁻])([¹²³⁴⁵⁶⁷⁸⁹][⁰¹²³⁴⁵⁶⁷⁸⁹]*)$/.exec(body))) {
    formula = m[1]
    const c = formulaComp(formula), els = Object.keys(c)
    if (els.length !== 1) return null // степень окисления у частицы из разных элементов не читается однозначно
    os = (m[2] === '⁺' ? 1 : -1) * supNum(m[3])
    q = os * c[els[0]]
  } else if ((m = /^(.*?)⁰$/.exec(body))) { formula = m[1]; os = 0 }
  else if ((m = /^(.*?)([⁰¹²³⁴⁵⁶⁷⁸⁹]*)([⁺⁻])$/.exec(body))) { formula = m[1]; q = (m[3] === '⁺' ? 1 : -1) * (m[2] ? supNum(m[2]) : 1) }
  const c = formulaComp(formula), els = Object.keys(c)
  if (!els.length || /[^A-Za-z0-9₀-₉()[\]·]/.test(formula)) return null
  if (os === null && els.length === 1) os = q / c[els[0]]
  return { k, f: formula, comp: c, q, os }
}

/** атомов элемента в части полуреакции */
export const atomsOf = (side: HalfSpecies[], el: string): number => side.reduce((s, x) => s + x.k * (x.comp[el] ?? 0), 0)
/** степень окисления элемента в части полуреакции, если все его частицы одноэлементные и согласны; иначе null */
export function osOf(side: HalfSpecies[], el: string): number | null {
  const xs = side.filter((x) => x.comp[el])
  if (!xs.length || xs.some((x) => x.os === null || Object.keys(x.comp).length !== 1)) return null
  return xs.every((x) => x.os === xs[0].os) ? xs[0].os : null
}

/** разбор полуреакции «Fe⁰ − 3e⁻ → Fe³⁺ | ×2»: баланс атомов и заряда; строка — текст ошибки */
export function parseHalf(text: string): Half | string {
  let s = text.trim(), mult: number | null = null
  const mm = /\s*(?:\|\s*)?\(?\s*[×x*]\s*(\d+)\s*\)?\s*$/.exec(s)
  if (mm) { mult = Number(mm[1]); s = s.slice(0, mm.index).trim() }
  const parts = s.split(/\s*(?:→|⟶|->)\s*/)
  if (parts.length !== 2) return 'нужна одна стрелка «→»'
  const out: Half = { text, left: [], right: [], lost: 0, gained: 0, mult, changing: [] }
  let qL = 0, qR = 0
  for (const [i, part] of parts.entries()) {
    const toks = part.trim().split(/\s+/).filter(Boolean)
    let sign = 1
    for (let t = 0; t < toks.length; t++) {
      let tok = toks[t]
      if (tok === '+') { sign = 1; continue }
      if (tok === '−' || tok === '-' || tok === '–') { sign = -1; continue }
      if (/^\d+$/.test(tok) && toks[t + 1]) tok += toks[++t] // «3 e⁻»
      const e = /^(\d*)(?:e⁻|ē|e-|e)$/.exec(tok)
      if (e) {
        const k = e[1] ? Number(e[1]) : 1
        if (i === 0) { if (sign < 0) { out.lost += k; qL += k } else { out.gained += k; qL -= k } }
        else if (sign > 0) { out.lost += k; qR -= k }
        else return `«− ${tok}» справа от стрелки не читается`
      } else {
        if (sign < 0) return `«− ${tok}»: минус бывает только перед электронами`
        const sp = halfSpecies(tok)
        if (!sp) return `частица «${tok}» не читается (Fe⁰, Fe³⁺, Mn⁺⁷, 2O⁻², Cl₂⁰, C₂²⁻)`
        ;(i === 0 ? out.left : out.right).push(sp)
        if (i === 0) qL += sp.k * sp.q
        else qR += sp.k * sp.q
      }
      sign = 1
    }
  }
  if (!out.left.length || !out.right.length) return 'нет частиц слева или справа'
  if (out.lost && out.gained) return 'электроны и отдаются, и принимаются в одной строке'
  if (!out.lost && !out.gained) return 'нет электронов (± ne⁻)'
  const L = out.left.reduce((a, x) => addComp(a, x.comp, x.k), {} as Comp), R = out.right.reduce((a, x) => addComp(a, x.comp, x.k), {} as Comp)
  if (!sameComp(L, R)) return `атомы не сходятся: ${compText(L)} → ${compText(R)}`
  if (Math.abs(qL - qR) > 1e-9) return `заряд не сходится: слева ${+qL.toFixed(3)}, справа ${+qR.toFixed(3)}`
  out.changing = Object.keys(L).filter((el) => { const a = osOf(out.left, el), b = osOf(out.right, el); return a !== null && b !== null && a !== b })
  if (!out.changing.length) out.changing = Object.keys(L)
  return out
}
