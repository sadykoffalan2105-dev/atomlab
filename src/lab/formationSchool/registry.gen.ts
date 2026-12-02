// Сгенерировано scripts/formation-school/gen-registry.mjs — не править руками.
// Пересборка: node scripts/formation-school/gen-registry.mjs
import type { SceneModule } from './engine/types'

type Loader<T> = () => Promise<T>

/** вещества каталога, у которых есть школьный сценарий и генератор (особая сцена или архетип) */
export const SCHOOL_SCENARIO_IDS: readonly string[] = ['ca_oh_2', 'co2', 'h2so4', 'nacl', 'nh3', 'tb_cl2']
/** сценарии без генератора (ещё не смоделированы) */
export const PENDING_SCENARIO_IDS: readonly string[] = []
/** служебные сцены (scenes/__*.ts) — не вещества каталога */
export const SERVICE_SCENE_IDS: readonly string[] = ['__gallery']

export const SCENARIO_LOADERS: Readonly<Record<string, Loader<{ default: unknown }>>> = {
  ca_oh_2: () => import('./scenarios/ca_oh_2.json'),
  co2: () => import('./scenarios/co2.json'),
  h2so4: () => import('./scenarios/h2so4.json'),
  nacl: () => import('./scenarios/nacl.json'),
  nh3: () => import('./scenarios/nh3.json'),
  tb_cl2: () => import('./scenarios/tb_cl2.json'),
}

export const SCENE_LOADERS: Readonly<Record<string, Loader<SceneModule>>> = {
  __gallery: () => import('./scenes/__gallery'),
  ca_oh_2: () => import('./scenes/ca_oh_2'),
  co2: () => import('./scenes/co2'),
  h2so4: () => import('./scenes/h2so4'),
  nacl: () => import('./scenes/nacl'),
  nh3: () => import('./scenes/nh3'),
  tb_cl2: () => import('./scenes/tb_cl2'),
}

export const ARCHETYPE_LOADERS: Readonly<Record<string, Loader<SceneModule>>> = {
}

const READY = new Set(SCHOOL_SCENARIO_IDS)

/** есть ли у вещества каталога школьный «Как образуется» (сценарий + генератор) */
export function hasSchoolScenario(id: string): boolean {
  return READY.has(id)
}
