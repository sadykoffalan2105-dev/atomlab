// Разбор уравнения сценария на части для HUD и валидатора (без DOM — читается и в Node).

/** токен уравнения: формула (с коэффициентом), «+» или стрелка */
export type EqToken = { kind: 'sp' | 'plus' | 'arr'; text: string; eqm?: boolean }

/** «2Na + Cl₂ → 2NaCl» → токены; «=» читается как «→», «⇄» / «⇌» — обратимая */
export function eqTokens(text: string): EqToken[] {
  return text.trim().split(/\s+/).filter(Boolean).map((p): EqToken => {
    if (p === '+') return { kind: 'plus', text: '+' }
    if (p === '→' || p === '=' || p === '⟶' || p === '->') return { kind: 'arr', text: '→' }
    if (p === '⇄' || p === '⇌' || p === '<=>') return { kind: 'arr', text: '⇄', eqm: true }
    return { kind: 'sp', text: p }
  })
}

const SUP_D: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' }

/** заряд частицы по верхнему индексу: «SO₄²⁻» → −2, «Na⁺» → 1, «e⁻» → −1, «H₂O» → 0 */
export function chargeOf(f: string): number {
  const m = /([⁰¹²³⁴⁵⁶⁷⁸⁹]*)([⁺⁻])$/.exec(f.replace(/[↓↑\s]/g, ''))
  if (!m) return 0
  const n = m[1] ? Number([...m[1]].map((c) => SUP_D[c]).join('')) : 1
  return m[2] === '⁺' ? n : -n
}

/** формула без коэффициента: «2NaCl» → «NaCl»; «3H₂» → «H₂» */
export function stripCoef(sp: string): { k: number; f: string } {
  const m = /^(\d+)(.+)$/.exec(sp)
  return m && /[A-Z([e]/.test(m[2].charAt(0)) ? { k: Number(m[1]), f: m[2] } : { k: 1, f: sp }
}
