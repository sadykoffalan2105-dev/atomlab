// Общие блоки сцен «Как образуется» (acts): из них собираются генераторы архетипов (archetypes/<имя>.ts) и особые сцены.
// Описание API и правила тайминга — acts/README.md. Витрины: scenes/__acts.ts (часть 1), scenes/__acts2.ts (часть 2).
//   import { schemeAtom, sharedPairs, electronTransfer, … } from '../acts'
// часть 1: атомы, ковалентная связь, переход электронов, перенос H⁺, ОВР, пометки
export * from './atoms'
export * from './covalent'
export * from './transfer'
export * from './proton'
export * from './redox'
export * from './marks'
export { Trail, cueT, curve, dirDeg, frac, num, onRing, oxText, pairAt, qText } from './_util'
export type { Cue } from './_util'
// часть 2: растворы, энергия, ионные уравнения, итог-раствор
export * from './solution'
export * from './energy'
export * from './ionicEquation'
export * from './finalSolution'
