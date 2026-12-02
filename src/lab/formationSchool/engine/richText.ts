// Тексты сценария → HTML кадра: только <b>, <sub>, <sup>; Unicode-индексы (H₂SO₄, Fe³⁺) → <sub>/<sup>,
// потому что в шрифте Onest нет подстрочных цифр (вид — как в эскизах с <sub>2</sub>).
import type { L10n, Locale } from './types'

const SUB: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', '₊': '+', '₋': '−' }
const SUP: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '−' }

/** Unicode-индексы → <sub>/<sup> («SO₄²⁻» → «SO<sub>4</sub><sup>2−</sup>»); остальной текст не трогает */
export function richIndices(s: string): string {
  let out = '', mode: '' | 'sub' | 'sup' = ''
  for (const ch of s) {
    const m: '' | 'sub' | 'sup' = SUB[ch] ? 'sub' : SUP[ch] ? 'sup' : ''
    if (m !== mode) { if (mode) out += `</${mode}>`; if (m) out += `<${m}>`; mode = m }
    out += m === 'sub' ? SUB[ch] : m === 'sup' ? SUP[ch] : ch
  }
  if (mode) out += `</${mode}>`
  return out
}

const ALLOWED = /^<\/?(b|sub|sup)>$/

/** экранировать всё, кроме <b>, <sub>, <sup> (тексты сценариев пишут люди и агенты) */
export function safeHtml(s: string): string {
  return s.replace(/<\/?[a-zA-Z][^>]*>|[<>&]/g, (m) => {
    if (m.length > 1 && ALLOWED.test(m)) return m
    return m.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  }).replace(/&amp;(nbsp|thinsp|mdash|ndash|laquo|raquo);/g, '&$1;')
}

/** текст сценария → HTML кадра */
export const rich = (s: string): string => richIndices(safeHtml(s))

/** строка на нужном языке (запасной — русский) */
export function pick(l: L10n | string | undefined | null, loc: Locale): string {
  if (l == null) return ''
  if (typeof l === 'string') return l
  return l[loc] || l.ru || l.en || ''
}

/** длина текста без тегов (для проверок длины) */
export const plainLen = (s: string): number => [...s.replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ')].length
