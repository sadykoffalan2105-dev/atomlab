// Подписи блоков «растворы, энергия, ионные уравнения» (acts/solution, energy, ionicEquation, finalSolution) на трёх
// языках. Термины — по словарю director.md § 2 и brain/persona/uzGlossary.ts. Сцена берёт строку через S.tr(P2.xxx())
// или S.txt(…) — язык меняется на лету.
import type { L10n } from '../engine'

const l = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })

export const P2 = {
  /** «раствор» — подпись под «стаканом» */
  solution: (): L10n => l('раствор', 'eritma', 'solution'),
  /** «вода» */
  water: (): L10n => l('вода', 'suv', 'water'),
  /** «пар» — над выпариваемым раствором */
  steam: (): L10n => l('пар', 'bugʻ', 'steam'),
  /** «выпаривание» */
  evaporation: (): L10n => l('выпаривание', 'bugʻlatish', 'evaporation'),
  /** «кристаллы» */
  crystals: (): L10n => l('кристаллы', 'kristallar', 'crystals'),
  /** «осадок» */
  precipitate: (): L10n => l('осадок', 'choʻkma', 'precipitate'),
  /** «газ» */
  gas: (): L10n => l('газ', 'gaz', 'gas'),
  /** «фильтрование» */
  filtration: (): L10n => l('фильтрование', 'filtrlash', 'filtration'),
  /** ионы, которые не участвуют в реакции («зрители») */
  spectators: (): L10n => l('не участвуют в реакции', 'reaksiyada qatnashmaydi', 'spectator ions'),
  /** строки ионного уравнения */
  eqMolecular: (): L10n => l('молекулярное уравнение', 'molekulyar tenglama', 'molecular equation'),
  eqFull: (): L10n => l('полное ионное уравнение', 'toʻliq ionli tenglama', 'full ionic equation'),
  eqNet: (): L10n => l('сокращённое ионное уравнение', 'qisqa ionli tenglama', 'net ionic equation'),
  /** лампочка прибора для проверки электропроводности */
  bulbOn: (): L10n => l('лампочка горит: в растворе есть ионы', 'lampochka yonadi: eritmada ionlar bor', 'the bulb is on: there are ions'),
  bulbOff: (): L10n => l('лампочка гаснет: ионов не осталось', 'lampochka oʻchadi: ionlar qolmadi', 'the bulb goes out: no ions left'),
  /** «дым — мельчайшие кристаллы» */
  smoke: (): L10n => l('дым — мельчайшие кристаллы', 'tutun — juda mayda kristallar', 'smoke: tiny crystals'),
  /** энергия */
  heating: (): L10n => l('нагревание', 'qizdirish', 'heating'),
  cooling: (): L10n => l('охлаждение', 'sovitish', 'cooling'),
  heatOut: (): L10n => l('выделяется тепло', 'issiqlik ajraladi', 'heat is released'),
  catalyst: (): L10n => l('катализатор', 'katalizator', 'catalyst'),
  discharge: (): L10n => l('электрический разряд', 'elektr razryadi', 'electric discharge'),
  uv: (): L10n => l('ультрафиолет', 'ultrabinafsha nurlar', 'ultraviolet light'),
  /** «обратимо» — у знака ⇄ */
  reversible: (): L10n => l('обратимо', 'qaytar', 'reversible'),
}
