// fromFinal(S, id, final) — финальная структура «Итога» прямо по полю final сценария / plan.json (director §3.14):
// ionicLattice · gas · liquid · molecularCrystal · hydrate · mixture · network · chain · layer · solution.
// Возвращает структуру, легенду и pose по умолчанию (вид структуры, вписано по FIT; сцена ставит S.view.zoom = FIT.zoom).
import type { Stage, Theme } from '../engine/index'
import { FIT } from './fit'
import { hydrate } from './hydrate'
import type { Hydrate, HydrateShape } from './hydrate'
import { ionicLattice } from './ionicLattice'
import type { IonSpec, IonicLattice } from './ionicLattice'
import { gas, liquid, molModel, molecularCrystal, molecule3d } from './molecule'
import type { Gas, GasOpts, Liquid, Packing } from './molecule'
import { mixture } from './mixture'
import type { Mixture, MixturePart } from './mixture'
import { chain, layer, network } from './network'
import type { ChainOpts } from './network'
import { compoundIdByFormula, speciesRow } from './particle'
import type { Struct, StructPose } from './struct'

/** поле final сценария (свободный объект; читаются поля из director §3) */
export type FinalSpec = {
  kind: string
  lattice?: string
  cn?: ReadonlyArray<number | null> | null
  ions?: IonSpec[]
  molecule?: string
  count?: number
  mix?: string[]
  associates?: string
  hbonds?: boolean
  packing?: string
  gen?: string
  unit?: string
  links?: number
  side?: string
  water?: { n: number; around?: string; nearCation?: number; shape?: string; layers?: boolean; shared?: boolean; extra?: unknown }
  parts?: MixturePart[]
  species?: string[]
  [k: string]: unknown
}
export type FinalPose = StructPose & {
  /** секунды от начала показа итога (поворот, газ, жидкость) */
  tl: number
  /** гидрат: вода встраивается; смесь: зёрна срастаются и граница */
  embed?: number
  join?: number
  boundary?: number
}
export type FinalBuilt = {
  kind: string
  /** главная структура (у газа — главная молекула в центре) */
  st: Struct
  /** газ: молекулы вокруг главной */
  gas?: Gas
  /** легенда ионов (решётка, гидрат, смесь) */
  legend?: (theme: Theme) => string
  /** pose по умолчанию: вид структуры (st.turn), центр FIT.c, масштаб st.fit; o — поверх */
  pose(o: FinalPose): void
}

export function fromFinal(S: Stage, id: string, fin: FinalSpec): FinalBuilt {
  const k = fin.kind
  const base = (st: Struct, legend?: (theme: Theme) => string): FinalBuilt => ({
    kind: k, st, legend,
    pose: (o) => st.pose({ c: FIT.c, ...st.turn(o.tl), ...o }),
  })
  if (k === 'ionicLattice') {
    const ions = fin.ions ?? []
    // метасиликаты: SiO₃²⁻ — не отдельный ион, а цепь тетраэдров SiO₄ с катионами между цепями (director §6)
    const si = ions.find((i) => i.f === 'SiO₃²⁻'), cat = ions.find((i) => i.f.endsWith('⁺'))
    if (si && cat) return base(chain(S, { unit: 'SiO₄', links: 3, side: 'O⁻', cation: { f: cat.f, n: cat.n / si.n } }))
    const st: IonicLattice = ionicLattice(S, { kind: fin.lattice ?? 'schema', ions, cn: fin.cn })
    return base(st, st.legend)
  }
  if (k === 'gas') {
    const mix = fin.mix?.map((f, n) => compoundIdByFormula(f, n ? undefined : id)).filter((x): x is string => !!x)
    const mainId = mix?.length ? mix[0] : compoundIdByFormula(fin.molecule ?? '', id) ?? id
    const main = molecule3d(S, mainId)
    const go: GasOpts = { n: fin.count ?? 6 }
    if (mix && mix.length > 1) go.mix = mix.map((m, i) => ({ model: molModel(m), n: i ? 2 : 1 }))
    if (fin.associates === 'zigzag') go.associates = 'zigzag'
    const g = gas(S, mainId, go)
    return {
      kind: k, st: main, gas: g,
      pose: (o) => { main.pose({ c: [0, 0.2, 0], ...main.turn(o.tl), ...o }); g.pose({ t: o.tl, a: o.a }) },
    }
  }
  if (k === 'liquid') {
    const st: Liquid = liquid(S, compoundIdByFormula(fin.molecule ?? '', id) ?? id, { hbonds: !!fin.hbonds })
    return { kind: k, st, pose: (o) => st.poseAt(o.tl, { c: FIT.c, ...st.turn(o.tl), ...o }) }
  }
  if (k === 'molecularCrystal') return base(molecularCrystal(S, compoundIdByFormula(fin.molecule ?? '', id) ?? id, { packing: (fin.packing as Packing) ?? 'rows' }))
  if (k === 'network') return base(network(S, { gen: fin.gen }))
  if (k === 'chain') return base(chain(S, { unit: fin.unit, links: fin.links, side: fin.side as ChainOpts['side'] }))
  if (k === 'layer') return base(layer(S))
  if (k === 'hydrate') {
    const w = fin.water ?? { n: 1 }, ions = fin.ions ?? []
    const around = w.around ?? ions.find((i) => i.f.endsWith('⁺'))?.f ?? 'Cu²⁺'
    const near = w.nearCation
    const shape: HydrateShape | undefined = w.layers ? 'layers' : (w.shape as HydrateShape | undefined) ?? (w.shared ? 'pair' : near === 4 ? 'square' : near === 3 ? 'fac' : undefined)
    // ионы вокруг: формульная единица без катиона(ов) в центре (у пары октаэдров — два катиона)
    const used = shape === 'pair' ? 2 : 1
    const others = ions.map((i) => (i.f === around ? { ...i, n: i.n - used } : i)).filter((i) => i.n > 0)
    const st: Hydrate = hydrate(S, { cation: around, ions: others, water: { n: w.n, near: shape === 'pair' || shape === 'layers' ? undefined : near, shape } })
    return { kind: k, st, legend: st.legend, pose: (o) => st.pose({ c: FIT.c, ...st.turn(o.tl), ...o }) }
  }
  if (k === 'mixture') {
    const st: Mixture = mixture(S, { parts: fin.parts ?? [{ f: 'KCl' }, { f: 'NaCl' }] })
    return { kind: k, st, legend: st.legend, pose: (o) => st.pose({ c: FIT.c, ...st.turn(o.tl), ...o }) }
  }
  if (k === 'solution') {
    const st = speciesRow(S, fin.species ?? [], { prefer: id })
    console.assert(!st.missing.length, `fromFinal ${id}: нет частиц ${st.missing.join(', ')}`)
    return base(st)
  }
  throw new Error(`formationSchool: fromFinal — неизвестный final.kind «${k}» (${id})`)
}
