// Подписи плеера «Как образуется» (ru / uz / en). Живут в чанке плеера: стартовый вес сайта не растёт.
import type { L10n, Locale } from '../engine/types'

export const UI = {
  dialog: { ru: 'Как образуется', uz: 'Qanday hosil boʻladi', en: 'How it forms' },
  restart: { ru: 'Сначала', uz: 'Boshidan', en: 'Restart' },
  play: { ru: 'Смотреть (пробел)', uz: 'Koʻrish — Probel (boʻsh joy)', en: 'Play (Space)' },
  pause: { ru: 'Пауза (пробел)', uz: 'Pauza — Probel (boʻsh joy)', en: 'Pause (Space)' },
  replay: { ru: 'Смотреть ещё раз', uz: 'Yana koʻrish', en: 'Watch again' },
  steps: { ru: 'Шаги (← →)', uz: 'Qadamlar (← →)', en: 'Steps (← →)' },
  step: { ru: 'Шаг {i} из {n}', uz: 'Qadam {i} / {n}', en: 'Step {i} of {n}' },
  speed: { ru: 'Скорость', uz: 'Tezlik', en: 'Speed' },
  fullscreen: { ru: 'Во весь экран', uz: 'Toʻliq ekran', en: 'Full screen' },
  exitFullscreen: { ru: 'Выйти из полноэкранного режима', uz: 'Toʻliq ekrandan chiqish', en: 'Exit full screen' },
  close: { ru: 'Закрыть (Esc)', uz: 'Yopish (Esc)', en: 'Close (Esc)' },
  loading: { ru: 'Загрузка…', uz: 'Yuklanmoqda…', en: 'Loading…' },
  error: { ru: 'Не удалось показать сцену', uz: 'Sahnani koʻrsatib boʻlmadi', en: 'Could not show the scene' },
} satisfies Record<string, L10n>

export type UiKey = keyof typeof UI

/** строка плеера на языке приложения с подстановкой {x} */
export function ui(key: UiKey, loc: Locale, params?: Readonly<Record<string, string | number>>): string {
  let s = UI[key][loc] || UI[key].ru
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v))
  return s
}

/** «0,75×» / «0.75×»: десятичная запятая в ru и uz */
export function speedText(x: number, loc: Locale): string {
  const s = String(x)
  return (loc === 'en' ? s : s.replace('.', ',')) + '×'
}

/** «0:07» */
export function clockText(t: number): string {
  const s = Math.max(0, Math.floor(t + 1e-6))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
