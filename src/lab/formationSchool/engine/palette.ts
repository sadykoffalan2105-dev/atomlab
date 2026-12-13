// Цвета, размеры и электронные слои элементов для школьных сцен (CONTRACT §1–2).
// Цвета — «семейства» приложения (src/chemistry/data/atomicData.ts, cpk), но спокойнее; у бывших в эскизах — как в эскизах.
import type { Theme } from './types'

/** Стиль элемента: c — цвет шарика, ink — цвет символа, r — радиус шарика в модели (условный, порядок размеров
 *  сохранён), nuc — радиус ядра на схеме атома, cDark — цвет шарика в тёмной теме (если нужен другой). */
export type ElementStyle = { Z: number; c: number; ink: string; r: number; nuc: number; cDark?: number }

const st = (Z: number, c: number, ink: string, r: number, nuc = 0.5, cDark?: number): ElementStyle => ({ Z, c, ink, r, nuc, cDark })
const W = '#ffffff'

export const EL: Readonly<Record<string, ElementStyle>> = {
  H: st(1, 0xeef1f6, '#1f2937', 0.39, 0.36),
  Li: st(3, 0xb084ea, W, 0.85),
  Be: st(4, 0xa3bf4c, '#24300a', 0.62),
  C: st(6, 0x414958, W, 0.55, 0.5, 0x5b6478),
  N: st(7, 0x3b6be8, W, 0.54),
  O: st(8, 0xe8484f, W, 0.52),
  F: st(9, 0x8fcf6a, '#173b0b', 0.48),
  Na: st(11, 0x8b5cf0, W, 0.95),
  Mg: st(12, 0xa8cc52, '#253005', 0.85),
  Al: st(13, 0xb3a2a8, '#2d2226', 0.78),
  Si: st(14, 0xd6b48e, '#3b2a14', 0.7),
  P: st(15, 0xf08a3c, W, 0.66),
  S: st(16, 0xf4c430, '#3b2f00', 0.66),
  Cl: st(17, 0x34b356, W, 0.64),
  K: st(19, 0x7650d8, W, 1.1),
  Ca: st(20, 0x2e9c8f, W, 1.0),
  V: st(23, 0x8d94a8, W, 0.85),
  Cr: st(24, 0x6f86c2, W, 0.84),
  Mn: st(25, 0x9277c2, W, 0.84),
  Fe: st(26, 0xc8693c, W, 0.84),
  Cu: st(29, 0xc98446, W, 0.82),
  Zn: st(30, 0x7b80ad, W, 0.8),
  Br: st(35, 0xa8423a, W, 0.72),
  Ag: st(47, 0xbcc2cc, '#1f2937', 0.92),
  I: st(53, 0x8d3f99, W, 0.86),
  Ba: st(56, 0x2f8aa6, W, 1.1),
  Au: st(79, 0xe2b53c, '#3b2a00', 0.84),
  Hg: st(80, 0xaeb3c8, '#1f2937', 0.88),
  Pb: st(82, 0x5d6170, W, 0.95, 0.5, 0x767b8c),
}

// порядковые номера всех элементов до урана — для подписи «+Z» у элементов вне таблицы
const SYMBOLS = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr ' +
  'Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl ' +
  'Pb Bi Po At Rn Fr Ra Ac Th Pa U').split(' ')

/** порядковый номер элемента (0 — неизвестный символ) */
export const zOf = (el: string): number => EL[el]?.Z ?? SYMBOLS.indexOf(el) + 1

/** стиль элемента; для элементов вне таблицы — нейтральный серый */
export function elStyle(el: string): ElementStyle {
  return EL[el] ?? st(zOf(el), 0x9aa3b2, W, 0.8)
}
/** цвет шарика элемента в теме */
export const elColor = (el: string, theme: Theme): number => {
  const s = elStyle(el)
  return theme === 'dark' && s.cDark !== undefined ? s.cDark : s.c
}
export const hexCss = (c: number): string => '#' + c.toString(16).padStart(6, '0')
/** цвет элемента для HTML (точки легенды и т. п.) */
export const elCss = (el: string, theme: Theme = 'light'): string => hexCss(elColor(el, theme))

// ---------------------------------------------------------------- электронные слои (школьная модель Бора, Kimyo 8 § 9–10)
export const SHELLS: Readonly<Record<string, readonly number[]>> = {
  H: [1], He: [2], Li: [2, 1], Be: [2, 2], B: [2, 3], C: [2, 4], N: [2, 5], O: [2, 6], F: [2, 7], Ne: [2, 8],
  Na: [2, 8, 1], Mg: [2, 8, 2], Al: [2, 8, 3], Si: [2, 8, 4], P: [2, 8, 5], S: [2, 8, 6], Cl: [2, 8, 7], Ar: [2, 8, 8],
  K: [2, 8, 8, 1], Ca: [2, 8, 8, 2],
  V: [2, 8, 11, 2], Cr: [2, 8, 13, 1], Mn: [2, 8, 13, 2], Fe: [2, 8, 14, 2], Cu: [2, 8, 18, 1], Zn: [2, 8, 18, 2],
  Br: [2, 8, 18, 7], Ag: [2, 8, 18, 18, 1], I: [2, 8, 18, 18, 7], Ba: [2, 8, 18, 18, 8, 2],
  Au: [2, 8, 18, 32, 18, 1], Hg: [2, 8, 18, 32, 18, 2], Pb: [2, 8, 18, 32, 18, 4],
}

/**
 * Слои атома или иона. Катион теряет электроны сначала с внешнего слоя, опустевший слой исчезает, дальше — с
 * предпоследнего (Fe 2,8,14,2 → Fe²⁺ 2,8,14 → Fe³⁺ 2,8,13; Au³⁺ …,18,16). Анион добавляет электроны на внешний слой
 * (Cl⁻ 2,8,8; O²⁻ 2,8; H⁻ 2).
 */
export function shellsOf(el: string, charge = 0): number[] {
  const base = SHELLS[el]
  let sh: number[]
  if (base) sh = [...base]
  else {
    // запасной путь для элементов вне таблицы: Z ≤ 20 — 2, 8, 8, 2; тяжелее — грубо по 2, 8, 18, 32 (дописать в SHELLS!)
    const Z = zOf(el), cap = Z <= 20 ? [2, 8, 8, 2] : [2, 8, 18, 32, 32, 18, 8]
    sh = []
    let left = Z
    for (const c of cap) { if (left <= 0) break; sh.push(Math.min(c, left)); left -= c }
    if (Z > 20) console.warn(`formationSchool: нет слоёв для ${el} в SHELLS — схема условная`)
  }
  if (charge > 0) {
    let k = charge
    while (k > 0 && sh.length) {
      const i = sh.length - 1
      const take = Math.min(k, sh[i])
      sh[i] -= take; k -= take
      if (sh[i] === 0) sh.pop()
    }
  } else if (charge < 0 && sh.length) sh[sh.length - 1] += -charge
  return sh
}

/** запись слоёв для подписи: «2, 8, 14» */
export const shellsText = (sh: readonly number[]): string => sh.join(', ')

// ---------------------------------------------------------------- схема атома
/** радиусы электронных слоёв на схеме (условные, как в учебнике); первые четыре — как в эскизах */
export const RING = [1.0, 1.55, 2.1, 2.62, 3.12, 3.6] as const
/** радиус свёрнутой сердцевины (затенённый круг «2, 8, 14») и шаг колец снаружи от неё */
export const CORE_R = 1.05
export const CORE_STEP = 0.55
/** радиус единственного кольца в режиме «валентный» (точки Льюиса вокруг шарика) */
export const VAL_R = 1.0
/** «валентный» с предпоследним слоем (penult): внутреннее кольцо между шариком и внешним (Fe₃O₄: e⁻ с предпоследнего) */
export const VAL_PEN_R = 0.74

// ---------------------------------------------------------------- цвета осадков и растворов (слова из director.md § 3)
/** справочные цвета осадков, растворов и кристаллов: focus.*.tint → цвет; новых слов не вводить без записи в отчёт */
export const TINTS: Readonly<Record<string, number>> = {
  white: 0xf4f5f7, black: 0x23262d, grey: 0x9aa1ad, 'dark-grey': 0x5b616d, 'lead-grey': 0x7c8594,
  blue: 0x3f86e0, 'pale-blue': 0xa9cdf5, green: 0x3fa34d, 'pale-green': 0xbfe3b4, 'dark-green': 0x2f6b3a, 'grey-green': 0x7f9a7a,
  yellow: 0xf2c230, 'pale-yellow': 0xf3e3a0, 'golden-yellow': 0xf0b429, 'brass-yellow': 0xd4b14a, 'yellow-green': 0xc5d64b,
  'pale-yellow-green': 0xdde8a8, orange: 0xf08a24, red: 0xd9363e, 'dark-red': 0x8f1d24, 'red-brown': 0x9c4a2f, 'yellow-red': 0xe0702e,
  brown: 0x8a5a3c, 'pale-brown': 0xc49a7a, 'dark-brown': 0x5a3a28, 'yellow-brown': 0xb8862f, 'brown-black': 0x3d2b22,
  violet: 0x7b4fc4, 'dark-violet': 0x4b2a7a, 'pale-violet': 0xc7b3e6, 'violet-black': 0x2f2238, 'pale-pink': 0xf3c9d3, 'waxy-white': 0xece6d4,
  // малиновый — фенолфталеин в щёлочи (только индикатор, не цвет вещества)
  crimson: 0xd6336c,
}
/** цвет по слову tint (неизвестное слово — серый и предупреждение) */
export function tintColor(word: string): number {
  const c = TINTS[word]
  if (c === undefined) { console.warn(`formationSchool: нет цвета «${word}» в TINTS`); return TINTS.grey }
  return c
}

// ---------------------------------------------------------------- цвета сцены по теме
export type StageColors = {
  ring: number; e: number; hot: number; stick: number; link: number; cap: number
  /** дуга угла и прочие пометки цветом акцента */
  accent: number
  /** прозрачность «капсулы» общей пары */
  capA: number
  /** множитель прозрачности колец */
  ringA: number
  /** заливка свёрнутой сердцевины и её прозрачность */
  core: number; coreA: number
  hemiGround: number; hemiI: number; keyI: number; envI: number
}

export const COLORS: Readonly<Record<Theme, StageColors>> = {
  light: {
    ring: 0xa9b4c6, e: 0x2563eb, hot: 0xf59e0b, stick: 0x9aa6ba, link: 0xa3aec2, cap: 0x2563eb, accent: 0x2563eb, capA: 0.17, ringA: 0.95,
    core: 0x9aa8c0, coreA: 0.2, hemiGround: 0xdfe6f3, hemiI: 0.95, keyI: 1.55, envI: 0.5,
  },
  dark: {
    ring: 0x54648a, e: 0x66c4ff, hot: 0xffb020, stick: 0x8e9bbb, link: 0x6a7aa0, cap: 0x66a8ff, accent: 0x6aa8ff, capA: 0.3, ringA: 0.9,
    core: 0x5d6f99, coreA: 0.3, hemiGround: 0x20284a, hemiI: 0.75, keyI: 1.9, envI: 0.42,
  },
}

/** CSS-переменные кадра (как в sketch/stage.html) */
export const CSS_VARS: Readonly<Record<Theme, Readonly<Record<string, string>>>> = {
  light: {
    '--bg1': '#ffffff', '--bg2': '#eef2f9', '--ink': '#101828', '--ink2': '#344054', '--muted': '#667085', '--line': '#d0d7e3',
    '--accent': '#2563eb', '--chip': '#e9effd', '--chipink': '#1d4ed8', '--pos': '#dc2626', '--neg': '#2563eb', '--dim': '#b6bfcd',
    '--ok': '#15803d', '--hot': '#f59e0b',
  },
  dark: {
    '--bg1': '#0c1226', '--bg2': '#121b36', '--ink': '#f2f5ff', '--ink2': '#d5ddf0', '--muted': '#98a6c4', '--line': '#2c3a5c',
    '--accent': '#6aa8ff', '--chip': '#1b2a52', '--chipink': '#a9c8ff', '--pos': '#ff7b7b', '--neg': '#6aa8ff', '--dim': '#4a5878',
    '--ok': '#4ade80', '--hot': '#ffb020',
  },
}
