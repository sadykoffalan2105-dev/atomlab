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
  /** «внешних электронов: 8» (после общих пар / перехода) */
  outerCount: (n: number): L10n => ({ ru: `внешних электронов: ${n}`, uz: `tashqi elektronlar: ${n} ta`, en: `outer electrons: ${n}` }),
  /** «до восьми не хватает 2» (у водорода — «до двух») */
  lack: (k: number, target = 8): L10n => ({
    ru: `до ${target === 2 ? 'двух' : 'восьми'} не хватает ${k}`,
    uz: `${target === 2 ? 'ikki' : 'sakkiz'}tagacha ${k} ta yetishmaydi`,
    en: `${k} short of ${target === 2 ? 'two' : 'eight'}`,
  }),
  /** «слой завершён: 2 электрона, как у гелия» (H⁻, Li⁺) */
  likeHe: (): L10n => ({ ru: 'слой завершён: 2 электрона, как у гелия', uz: 'qavat tugallangan: 2 ta elektron, geliydagidek', en: 'shell complete: 2 electrons, like helium' }),
  /** счётчик «отдано 6 = принято 6» (числа выделены) */
  givenTaken: (n: number): L10n => ({ ru: `отдано <b>${n}</b> = принято <b>${n}</b>`, uz: `berildi <b>${n}</b> = qabul qilindi <b>${n}</b>`, en: `lost <b>${n}</b> = gained <b>${n}</b>` }),
  /** «восстановитель» / «окислитель» */
  reducer: (): L10n => ({ ru: 'восстановитель', uz: 'qaytaruvchi', en: 'reducing agent' }),
  oxidizer: (): L10n => ({ ru: 'окислитель', uz: 'oksidlovchi', en: 'oxidising agent' }),
  /** «степень окисления» */
  oxState: (): L10n => ({ ru: 'степень окисления', uz: 'oksidlanish darajasi', en: 'oxidation state' }),
  /** «донорно-акцепторная связь» */
  dative: (): L10n => ({ ru: 'донорно-акцепторная связь', uz: 'donor-akseptor bogʻ', en: 'donor–acceptor bond' }),
  /** «донор» / «акцептор» */
  donor: (): L10n => ({ ru: 'донор', uz: 'donor', en: 'donor' }),
  acceptor: (): L10n => ({ ru: 'акцептор', uz: 'akseptor', en: 'acceptor' }),
  /** «нечётный электрон» (NO, NO₂, O₂⁻) */
  oddElectron: (): L10n => ({ ru: 'нечётный электрон', uz: 'toq elektron', en: 'odd electron' }),
  /** «неспаренный электрон» */
  unpaired: (): L10n => ({ ru: 'неспаренный электрон', uz: 'juftlashmagan elektron', en: 'unpaired electron' }),
  /** «водородная связь» */
  hBond: (): L10n => ({ ru: 'водородная связь', uz: 'vodorod bogʻ', en: 'hydrogen bond' }),
  /** «ионная связь» / «ковалентная полярная» / «ковалентная неполярная» */
  ionicBond: (): L10n => ({ ru: 'ионная связь', uz: 'ion bogʻ', en: 'ionic bond' }),
  polarBond: (): L10n => ({ ru: 'ковалентная полярная связь', uz: 'qutbli kovalent bogʻ', en: 'polar covalent bond' }),
  nonpolarBond: (): L10n => ({ ru: 'ковалентная неполярная связь', uz: 'qutbsiz kovalent bogʻ', en: 'non-polar covalent bond' }),
  /** «предпоследний слой» */
  penult: (): L10n => ({ ru: 'предпоследний слой', uz: 'tashqaridan ikkinchi qavat', en: 'next-to-outer shell' }),
  /** «электрон с предпоследнего слоя» */
  fromPenult: (): L10n => ({ ru: 'электрон с предпоследнего слоя', uz: 'tashqaridan ikkinchi qavat elektroni', en: 'electron from the next-to-outer shell' }),
  /** «ион водорода H⁺» */
  proton: (): L10n => ({ ru: 'ион водорода H⁺', uz: 'vodorod ioni H⁺', en: 'hydrogen ion H⁺' }),
}
