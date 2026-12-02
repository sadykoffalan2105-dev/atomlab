// Частые подписи школьных схем на трёх языках (с русскими падежами чисел): «внешний слой: 7 электронов» …
// Сцена берёт строку через S.tr(P.outer(7)) — язык меняется на лету.
import type { L10n } from './types'

/** русская форма по числу: 1 электрон, 2 электрона, 5 электронов */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100, b = a % 10
  if (a > 10 && a < 20) return many
  if (b === 1) return one
  if (b >= 2 && b <= 4) return few
  return many
}
const ruE = (n: number): string => `${n} ${plural(n, 'электрон', 'электрона', 'электронов')}`
const enE = (n: number): string => `${n} electron${n === 1 ? '' : 's'}`

export const P = {
  /** «внешний слой: 7 электронов» */
  outer: (n: number): L10n => ({ ru: `внешний слой: ${ruE(n)}`, uz: `tashqi qavatda ${n} ta elektron`, en: `outer shell: ${enE(n)}` }),
  /** «внешний слой завершён» */
  complete: (): L10n => ({ ru: 'внешний слой завершён', uz: 'tashqi qavat tugallangan', en: 'outer shell complete' }),
  /** «электроотрицательность» */
  en: (): L10n => ({ ru: 'электроотрицательность', uz: 'elektromanfiylik', en: 'electronegativity' }),
  /** «8 электронов» / «2 электрона» */
  electrons: (n: number): L10n => ({ ru: ruE(n), uz: `${n} ta elektron`, en: enE(n) }),
  /** «электрон» / «электрона» / «электронов» без числа (подпись под крупной цифрой) */
  electronsWord: (n: number): L10n => ({ ru: plural(n, 'электрон', 'электрона', 'электронов'), uz: 'elektron', en: n === 1 ? 'electron' : 'electrons' }),
  /** «11 протонов, 10 электронов» */
  protonsElectrons: (p: number, e: number): L10n => ({
    ru: `${p} ${plural(p, 'протон', 'протона', 'протонов')}, ${ruE(e)}`,
    uz: `${p} ta proton, ${e} ta elektron`,
    en: `${p} proton${p === 1 ? '' : 's'}, ${enE(e)}`,
  }),
  /** «неподелённая пара» */
  lonePair: (): L10n => ({ ru: 'неподелённая пара', uz: 'taqsimlanmagan elektron juft', en: 'lone pair' }),
  lonePairs: (): L10n => ({ ru: 'неподелённые пары', uz: 'taqsimlanmagan elektron juftlar', en: 'lone pairs' }),
  /** «общая пара» */
  sharedPair: (): L10n => ({ ru: 'общая электронная пара', uz: 'umumiy elektron juft', en: 'shared electron pair' }),
  /** «угол H–N–H = 107°» */
  angle: (what: string, deg: string): L10n => ({ ru: `угол ${what} = ${deg}°`, uz: `${what} burchagi = ${deg}°`, en: `${what} angle = ${deg}°` }),
}
