// Сгенерировано scripts/formation-school/gen-registry.mjs — не править руками.
// Пересборка: node scripts/formation-school/gen-registry.mjs
import type { SceneModule } from './engine/types'

type Loader<T> = () => Promise<T>

/** вещества каталога, у которых есть школьный сценарий и генератор (особая сцена или архетип) */
export const SCHOOL_SCENARIO_IDS: readonly string[] = ['ca_oh_2', 'co2', 'h2so4', 'nacl', 'nh3', 'tb_cl2']
/** сценарии без генератора (ещё не смоделированы) */
export const PENDING_SCENARIO_IDS: readonly string[] = ['ago', 'al2o3', 'al_oh_3', 'cao', 'co', 'cr2o3', 'cu_oh_2', 'cuo', 'fe2o3', 'fe3o4', 'fe_oh_2', 'fe_oh_3', 'h2co3', 'h2o', 'h2s', 'h2so3', 'h3po4', 'hbr', 'hcl', 'hf', 'hi', 'li2o', 'mg_oh_2', 'mgo', 'na2o2', 'naoh', 'nh3_h2o', 'no', 'p2o5', 'pbo', 'salt_al_cl', 'salt_al_s', 'salt_ba_cl', 'salt_ca_cl', 'salt_ca_s', 'salt_cr_cl', 'salt_cu_cl', 'salt_cu_s', 'salt_fe2_s', 'salt_fe3_cl', 'salt_k_br', 'salt_k_cl', 'salt_k_i', 'salt_k_s', 'salt_li_cl', 'salt_mg_cl', 'salt_mn_cl', 'salt_na_i', 'salt_na_s', 'salt_pb_s', 'salt_zn_cl', 'salt_zn_s', 'sio2', 'so2', 'tb_al4c3', 'tb_aucl3', 'tb_beo', 'tb_br2', 'tb_ca3p2', 'tb_cah2', 'tb_caso4_2h2o', 'tb_croh2', 'tb_croh3', 'tb_cs2', 'tb_cu2s', 'tb_cuoh2co3', 'tb_cuso4_5h2o', 'tb_f2', 'tb_feso4_7h2o', 'tb_h2', 'tb_hgo', 'tb_hpo3', 'tb_i2', 'tb_k2o2', 'tb_kcl_mgcl2_6h2o', 'tb_kcl_mgso4_3h2o', 'tb_kcl_nacl', 'tb_kh', 'tb_ko2', 'tb_n2', 'tb_na2so4_10h2o', 'tb_na2znoh4', 'tb_nah', 'tb_o2', 'tb_o3', 'tb_p4', 'tb_p4o10', 'tb_s8', 'tb_sif4', 'tb_v2o5', 'zn_oh_2', 'zno']
/** служебные сцены (scenes/__*.ts) — не вещества каталога */
export const SERVICE_SCENE_IDS: readonly string[] = ['__acts', '__acts2', '__gallery']

export const SCENARIO_LOADERS: Readonly<Record<string, Loader<{ default: unknown }>>> = {
  ago: () => import('./scenarios/ago.json'),
  al2o3: () => import('./scenarios/al2o3.json'),
  al_oh_3: () => import('./scenarios/al_oh_3.json'),
  ca_oh_2: () => import('./scenarios/ca_oh_2.json'),
  cao: () => import('./scenarios/cao.json'),
  co: () => import('./scenarios/co.json'),
  co2: () => import('./scenarios/co2.json'),
  cr2o3: () => import('./scenarios/cr2o3.json'),
  cu_oh_2: () => import('./scenarios/cu_oh_2.json'),
  cuo: () => import('./scenarios/cuo.json'),
  fe2o3: () => import('./scenarios/fe2o3.json'),
  fe3o4: () => import('./scenarios/fe3o4.json'),
  fe_oh_2: () => import('./scenarios/fe_oh_2.json'),
  fe_oh_3: () => import('./scenarios/fe_oh_3.json'),
  h2co3: () => import('./scenarios/h2co3.json'),
  h2o: () => import('./scenarios/h2o.json'),
  h2s: () => import('./scenarios/h2s.json'),
  h2so3: () => import('./scenarios/h2so3.json'),
  h2so4: () => import('./scenarios/h2so4.json'),
  h3po4: () => import('./scenarios/h3po4.json'),
  hbr: () => import('./scenarios/hbr.json'),
  hcl: () => import('./scenarios/hcl.json'),
  hf: () => import('./scenarios/hf.json'),
  hi: () => import('./scenarios/hi.json'),
  li2o: () => import('./scenarios/li2o.json'),
  mg_oh_2: () => import('./scenarios/mg_oh_2.json'),
  mgo: () => import('./scenarios/mgo.json'),
  na2o2: () => import('./scenarios/na2o2.json'),
  nacl: () => import('./scenarios/nacl.json'),
  naoh: () => import('./scenarios/naoh.json'),
  nh3: () => import('./scenarios/nh3.json'),
  nh3_h2o: () => import('./scenarios/nh3_h2o.json'),
  no: () => import('./scenarios/no.json'),
  p2o5: () => import('./scenarios/p2o5.json'),
  pbo: () => import('./scenarios/pbo.json'),
  salt_al_cl: () => import('./scenarios/salt_al_cl.json'),
  salt_al_s: () => import('./scenarios/salt_al_s.json'),
  salt_ba_cl: () => import('./scenarios/salt_ba_cl.json'),
  salt_ca_cl: () => import('./scenarios/salt_ca_cl.json'),
  salt_ca_s: () => import('./scenarios/salt_ca_s.json'),
  salt_cr_cl: () => import('./scenarios/salt_cr_cl.json'),
  salt_cu_cl: () => import('./scenarios/salt_cu_cl.json'),
  salt_cu_s: () => import('./scenarios/salt_cu_s.json'),
  salt_fe2_s: () => import('./scenarios/salt_fe2_s.json'),
  salt_fe3_cl: () => import('./scenarios/salt_fe3_cl.json'),
  salt_k_br: () => import('./scenarios/salt_k_br.json'),
  salt_k_cl: () => import('./scenarios/salt_k_cl.json'),
  salt_k_i: () => import('./scenarios/salt_k_i.json'),
  salt_k_s: () => import('./scenarios/salt_k_s.json'),
  salt_li_cl: () => import('./scenarios/salt_li_cl.json'),
  salt_mg_cl: () => import('./scenarios/salt_mg_cl.json'),
  salt_mn_cl: () => import('./scenarios/salt_mn_cl.json'),
  salt_na_i: () => import('./scenarios/salt_na_i.json'),
  salt_na_s: () => import('./scenarios/salt_na_s.json'),
  salt_pb_s: () => import('./scenarios/salt_pb_s.json'),
  salt_zn_cl: () => import('./scenarios/salt_zn_cl.json'),
  salt_zn_s: () => import('./scenarios/salt_zn_s.json'),
  sio2: () => import('./scenarios/sio2.json'),
  so2: () => import('./scenarios/so2.json'),
  tb_al4c3: () => import('./scenarios/tb_al4c3.json'),
  tb_aucl3: () => import('./scenarios/tb_aucl3.json'),
  tb_beo: () => import('./scenarios/tb_beo.json'),
  tb_br2: () => import('./scenarios/tb_br2.json'),
  tb_ca3p2: () => import('./scenarios/tb_ca3p2.json'),
  tb_cah2: () => import('./scenarios/tb_cah2.json'),
  tb_caso4_2h2o: () => import('./scenarios/tb_caso4_2h2o.json'),
  tb_cl2: () => import('./scenarios/tb_cl2.json'),
  tb_croh2: () => import('./scenarios/tb_croh2.json'),
  tb_croh3: () => import('./scenarios/tb_croh3.json'),
  tb_cs2: () => import('./scenarios/tb_cs2.json'),
  tb_cu2s: () => import('./scenarios/tb_cu2s.json'),
  tb_cuoh2co3: () => import('./scenarios/tb_cuoh2co3.json'),
  tb_cuso4_5h2o: () => import('./scenarios/tb_cuso4_5h2o.json'),
  tb_f2: () => import('./scenarios/tb_f2.json'),
  tb_feso4_7h2o: () => import('./scenarios/tb_feso4_7h2o.json'),
  tb_h2: () => import('./scenarios/tb_h2.json'),
  tb_hgo: () => import('./scenarios/tb_hgo.json'),
  tb_hpo3: () => import('./scenarios/tb_hpo3.json'),
  tb_i2: () => import('./scenarios/tb_i2.json'),
  tb_k2o2: () => import('./scenarios/tb_k2o2.json'),
  tb_kcl_mgcl2_6h2o: () => import('./scenarios/tb_kcl_mgcl2_6h2o.json'),
  tb_kcl_mgso4_3h2o: () => import('./scenarios/tb_kcl_mgso4_3h2o.json'),
  tb_kcl_nacl: () => import('./scenarios/tb_kcl_nacl.json'),
  tb_kh: () => import('./scenarios/tb_kh.json'),
  tb_ko2: () => import('./scenarios/tb_ko2.json'),
  tb_n2: () => import('./scenarios/tb_n2.json'),
  tb_na2so4_10h2o: () => import('./scenarios/tb_na2so4_10h2o.json'),
  tb_na2znoh4: () => import('./scenarios/tb_na2znoh4.json'),
  tb_nah: () => import('./scenarios/tb_nah.json'),
  tb_o2: () => import('./scenarios/tb_o2.json'),
  tb_o3: () => import('./scenarios/tb_o3.json'),
  tb_p4: () => import('./scenarios/tb_p4.json'),
  tb_p4o10: () => import('./scenarios/tb_p4o10.json'),
  tb_s8: () => import('./scenarios/tb_s8.json'),
  tb_sif4: () => import('./scenarios/tb_sif4.json'),
  tb_v2o5: () => import('./scenarios/tb_v2o5.json'),
  zn_oh_2: () => import('./scenarios/zn_oh_2.json'),
  zno: () => import('./scenarios/zno.json'),
}

export const SCENE_LOADERS: Readonly<Record<string, Loader<SceneModule>>> = {
  __acts: () => import('./scenes/__acts'),
  __acts2: () => import('./scenes/__acts2'),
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
