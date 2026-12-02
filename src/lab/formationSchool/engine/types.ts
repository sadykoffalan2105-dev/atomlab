// Типы «Как образуется» по-школьному: сценарий v1 (CONTRACT §5), сцена, плеер.
import type { Stage } from './stage'
import type { Timeline, StepSpan } from './timeline'

export type Locale = 'ru' | 'uz' | 'en'
export type Theme = 'light' | 'dark'
/** текст на трёх языках; разрешены только <b>, <sub>, <sup>; формулы — Unicode-индексы (H₂SO₄, Fe³⁺) */
export type L10n = { ru: string; uz: string; en: string }
/** класс вещества — как в catalogFamilies */
export type SubstanceClass = 'simple' | 'oxide' | 'base' | 'acid' | 'salt' | 'binary'
export type PhaseState = 's' | 'l' | 'g' | 'aq'

/** архетипы (CONTRACT §4); строка открыта — генератор ищется по имени файла archetypes/<name>.ts */
export type ArchetypeName =
  | 'simpleFromAtoms' | 'covalentFromElements' | 'ionicFromElements' | 'exchangeSolution' | 'neutralization' | 'redox'
  | 'oxideToSalt' | 'oxideWater' | 'dehydration' | 'decomposition' | 'protonTransfer' | 'hydration' | 'network'

/** момент внутри шага: id шага и секунды от его начала (могут быть отрицательными и больше длины шага) */
export type StepAt = { step: string; at?: number }

export type ScenarioSpecies = { f: string; n: number; state?: PhaseState; label?: L10n }
export type ScenarioStep = { id: string; dur: number; title: L10n; text: L10n }
/** ярлык справа: появляется в шаге step через at секунд (по умолчанию 0,5) и остаётся до конца */
export type ScenarioChip = { step: string; at?: number; text: L10n }
/** сноска внизу слева: с начала первого шага из steps + at (по умолчанию 0,4) до конца последнего + until (по умолчанию 0) */
export type ScenarioNote = { steps: string[]; at?: number; until?: number; text: L10n }

export type ScenarioEquation = {
  /** «2Na + Cl₂ → 2NaCl»; стрелки → ⇄ (= читается как →) */
  text: string
  /** условия над стрелкой: «t°», «Fe, t°, p», «kat. V₂O₅» */
  cond: string | null
  /** когда загорается каждая часть (по токенам: формулы, «+», стрелка); иначе — реагенты в первом шаге, стрелка по arrow */
  on?: StepAt[]
  /** когда загораются стрелка и продукты (если нет on) */
  arrow?: StepAt
  /** когда уравнение подсвечивается целиком (по умолчанию — «Итог» + 0,6 с) */
  final?: StepAt
}

export type Scenario = {
  v: 1
  /** id из CATALOG_TOP200_IDS (служебные сцены — «__имя») */
  id: string
  /** как в каталоге, Unicode-индексы */
  formula: string
  name: L10n
  cls: SubstanceClass
  archetype: ArchetypeName | (string & {})
  /** уточнение для генератора (свободная строка) */
  variant?: string
  /** длина заставки, с (по умолчанию 2,2) */
  intro?: number
  equation: ScenarioEquation
  reactants: ScenarioSpecies[]
  products: ScenarioSpecies[]
  /** параметры архетипа (состав описывает режиссёр, director.md) */
  focus?: Record<string, unknown>
  final?: { kind: string; [k: string]: unknown }
  steps: ScenarioStep[]
  chips?: ScenarioChip[]
  notes?: ScenarioNote[]
  /** подписи внутри сцены (ключ → текст на трёх языках); сцена берёт их через S.tr(sc.labels.key) */
  labels?: Record<string, L10n>
  facts?: { state25?: 'solid' | 'liquid' | 'gas' | 'solution'; mp?: string; bp?: string; color?: L10n; [k: string]: unknown }
  unique: { beat: string; text: L10n }
  textbook?: { grade: number; section?: string; page?: number }
  checks?: { electronsTransferred?: number; ions?: string[]; cn?: number | number[]; [k: string]: unknown }
}

/** Необязательные точные времена HUD (абсолютные секунды, посчитанные сценой через T.at …) — важнее сценария. */
export type HudTiming = {
  /** по токенам уравнения */
  eq?: number[]
  eqFinal?: number
  /** по ярлыкам сценария */
  chips?: number[]
  /** по сноскам сценария: [начало, конец] */
  notes?: Array<[number, number]>
}

export type SceneRuntime = {
  /** полная длина, с (заставка + шаги) — обычно T.total */
  duration: number
  /** шаги с абсолютными t0/t1 — обычно T.steps */
  steps: readonly StepSpan[]
  /** выставить всех «актёров» на момент t (Stage.reset() уже вызван движком) */
  frame(t: number): void
  dispose?(): void
  hud?: HudTiming
}

/** Генератор сцены: особая сцена scenes/<id>.ts или архетип archetypes/<name>.ts — default-экспорт этой сигнатуры. */
export type SceneGenerator = (S: Stage, sc: Scenario, T: Timeline) => SceneRuntime
/** модуль сцены; служебные сцены (scenes/__*.ts) могут отдать свой сценарий-заглушку */
export type SceneModule = { default: SceneGenerator; scenario?: Scenario }

// ---------------------------------------------------------------- плеер
export type PlayerState = {
  t: number
  duration: number
  playing: boolean
  ended: boolean
  speed: number
  /** текущий шаг (−1 — заставка) */
  step: number
  theme: Theme
  locale: Locale
  compact: boolean
}

export type ControllerStep = { id: string; i: number; t0: number; t1: number; title: string }

export type MountOptions = {
  theme?: Theme
  locale?: Locale
  autoplay?: boolean
  /** 0,75 / 1 / 1,25 … */
  speed?: number
  /** с начала после конца (для витрин) */
  loop?: boolean
  /** начальный момент, с */
  startAt?: number
  onState?: (s: PlayerState) => void
  /** узкий кадр: подпись шага — во внешний слот (его даёт плеер); 'auto' — по ширине кадра < 760 px */
  compact?: boolean | 'auto'
  /** внешний слот для подписи шага в компактном режиме */
  captionSlot?: HTMLElement | null
  /** сегменты шагов внизу кадра (по умолчанию да) */
  progress?: boolean
  /** клик по сегменту шага; по умолчанию — переход к шагу */
  onSeekStep?: (i: number) => void
  /** не очищать буфер кадра (скриншоты harness) */
  preserveDrawingBuffer?: boolean
  /** предел devicePixelRatio (по умолчанию 2) */
  maxPixelRatio?: number
}

export type Controller = {
  play(): void
  pause(): void
  toggle(): void
  seek(t: number): void
  seekStep(i: number): void
  setSpeed(x: number): void
  setTheme(theme: Theme): void
  setLocale(locale: Locale): void
  /** пересчитать размер кадра (обычно сам по ResizeObserver) */
  resize(): void
  readonly state: PlayerState
  readonly duration: number
  readonly steps: readonly ControllerStep[]
  readonly scenario: Scenario
  dispose(): void
}
