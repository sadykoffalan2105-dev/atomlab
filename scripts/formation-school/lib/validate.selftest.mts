// Самопроверка валидатора сценариев: верные черновики 9 веществ (8 архетипов) → 0 ошибок; затем по одной поломке
// на копию в .tmp/fs/vtest/<случай>/ — каждая должна дать свой код замечания. В конце — CLI с --strict --json.
//   npx tsx scripts/formation-school/lib/validate.selftest.mts
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { compoundById } from '../../../src/data/compounds'
import { familyOf } from '../../../src/data/catalog/catalogFamilies'
import { FORMATION_SCRIPTS } from '../../../src/chemistry/formationScripts'
import { sidesOf } from './chem.mts'
import { ROOT, expectedDur, loadPlan, validateDir } from './core.mts'
import { newRep, type O } from './report.mts'

const plan = loadPlan()
const OUT = path.join(ROOT, '.tmp/fs/vtest')
const L = (ru: string, uz: string, en: string): O => ({ ru, uz, en })
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T

/** верный черновик по плану: шаги скелета с длительностями по durBy, тексты-заглушки, focus — свой */
function fixture(id: string, focus: O, skip: string[] = []): O {
  const p = plan.entries.get(id)!
  const sk = plan.sk.archetypes[p.archetype]
  const sides = sidesOf(p.equation.text)!
  const sc: O = {
    v: 1, id, formula: (compoundById[id] as { formulaUnicode: string }).formulaUnicode,
    name: L('Проба', 'Sinov', 'Test'), cls: familyOf(id)!.cls, archetype: p.archetype, variant: p.variant,
    equation: { text: p.equation.text, cond: p.equation.cond },
    reactants: sides.left.map(([n, f]) => ({ f, n, state: 's' })), products: sides.right.map(([n, f]) => ({ f, n, state: 's' })),
    focus: { ...focus, ...(p.ionicFull ? { ionicFull: p.ionicFull, ionicNet: p.ionicNet } : {}) },
    final: clone(p.final), steps: [] as O[],
  }
  const steps = sk.steps.filter((s) => !skip.includes(s.id))
  sc.steps = steps.map((s, i) => ({
    id: s.id, dur: expectedDur(newRep(id), s, sc),
    title: i === steps.length - 1 ? L('Итог', 'Xulosa', 'Summary') : L(`Шаг ${i + 1}`, `Qadam ${i + 1}`, `Step ${i + 1}`),
    text: L('Короткая фраза шага.', 'Qadamning qisqa jumlasi.', 'A short sentence of the step.'),
  }))
  const ids = steps.map((s) => s.id)
  sc.chips = [ids[2], ids[4], ids[ids.length - 1]].map((step, i) => ({ step, at: 1, text: L(`ярлык ${i + 1}`, `yorliq ${i + 1}`, `chip ${i + 1}`) }))
  sc.notes = [{ steps: [ids[1]], text: L('Схема: размеры условны', 'Sxema: oʻlchamlar shartli', 'Diagram: not to scale') }]
  sc.facts = { state25: 'solid' }
  sc.unique = { beat: p.unique.beat, text: L(p.unique.ru, `Noyob lahza ${id.replace(/\d/g, '')}`, `Unique moment ${id.replace(/\d/g, '')}`) }
  sc.textbook = p.textbook ? { grade: p.textbook.grade, section: p.textbook.section, page: p.textbook.page } : null
  return sc
}
const dEN = (id: string): number => (FORMATION_SCRIPTS[id] as { dEN: number }).dEN

const BASE: Record<string, O> = {
  nacl: fixture('nacl', {
    metal: { el: 'Na', mode: 'full', shells: [2, 8, 1], n: 1, ion: { f: 'Na⁺', shells: [2, 8] }, gives: 1, fromInner: 0 },
    nonmetal: { el: 'Cl', mode: 'full', shells: [2, 8, 7], n: 1, ion: { f: 'Cl⁻', shells: [2, 8, 8] }, takes: 1, source: { f: 'Cl₂', kind: 'molecule', bondOrder: 1 }, bondKept: null },
    extraCations: [], electrons: 1, halfReactions: ['Na⁰ − 1e⁻ → Na⁺', 'Cl⁰ + 1e⁻ → Cl⁻'], dEN: dEN('nacl'), covalentNote: false, metalSource: { kind: 'solid' },
  }),
  salt_fe3_cl: fixture('salt_fe3_cl', {
    metal: { el: 'Fe', mode: 'core', shells: [2, 8, 14, 2], n: 1, ion: { f: 'Fe³⁺', shells: [2, 8, 13] }, gives: 3, fromInner: 1 },
    nonmetal: { el: 'Cl', mode: 'full', shells: [2, 8, 7], n: 3, ion: { f: 'Cl⁻', shells: [2, 8, 8] }, takes: 1, source: { f: 'Cl₂', kind: 'molecule', bondOrder: 1 }, bondKept: null },
    electrons: 3, halfReactions: ['Fe⁰ − 3e⁻ → Fe³⁺ | ×2', 'Cl₂⁰ + 2e⁻ → 2Cl⁻ | ×3'], dEN: dEN('salt_fe3_cl'), covalentNote: true,
  }),
  tb_o2: fixture('tb_o2', { atom: { el: 'O', mode: 'full', shells: [2, 6], n: 2 }, unpaired: 2, lonePairs: 2, bonds: [[0, 1, 2]], shape: 'diatomic', angle: null, donor: null, from: 'atoms' }),
  co2: fixture('co2', {
    center: { el: 'C', mode: 'full', shells: [2, 4], n: 1 }, ligands: [{ el: 'O', mode: 'full', shells: [2, 6], n: 2 }],
    sources: [{ f: 'C', kind: 'solid' }, { f: 'O₂', kind: 'molecule', bondOrder: 2 }], excitation: { el: 'C', unpaired: 4 },
    pairs: [{ a: 'C', b: 'O', order: 2, count: 2, donor: null }], shift: { to: 'O', dEN: dEN('co2') }, lonePairs: { center: 0, ligand: 2 },
    shape: 'linear', angle: 180, dipole: 'none', oddElectron: null,
  }),
  salt_fe2_so4: fixture('salt_fe2_so4', {
    pattern: 'metalAcid',
    reducer: { f: 'Fe', el: 'Fe', from: 0, to: 2, e: 2, n: 1, atom: { el: 'Fe', mode: 'core', shells: [2, 8, 14, 2] } },
    oxidizer: { f: 'H⁺', el: 'H', from: 1, to: 0, e: 1, n: 2 },
    halfReactions: ['Fe⁰ − 2e⁻ → Fe²⁺', '2H⁺ + 2e⁻ → H₂⁰'], electrons: 2, covalent: false, spectators: ['SO₄²⁻'],
    gas: { f: 'H₂', tint: null, n: 1 }, colorChange: { from: null, to: 'pale-green' }, products: [{ f: 'Fe²⁺', n: 1 }, { f: 'SO₄²⁻', n: 1 }], isolate: 'evaporate',
  }),
  salt_na_so4: fixture('salt_na_so4', {
    acid: { f: 'H₂SO₄', n: 1, ions: [{ f: 'H⁺', n: 2 }, { f: 'SO₄²⁻', n: 1 }] },
    base: { f: 'NaOH', n: 2, soluble: true, tint: null, ions: [{ f: 'Na⁺', n: 2 }, { f: 'OH⁻', n: 2 }] },
    protons: 2, stepwise: null, remainsH: 0, salt: { cation: { f: 'Na⁺', n: 2 }, anion: { f: 'SO₄²⁻', n: 1 } },
    indicator: { name: 'litmus', from: 'red', to: 'violet' }, isolate: 'evaporate', solutionTint: { before: null, after: null },
  }),
  cu_oh_2: fixture('cu_oh_2', {
    solutions: [
      { f: 'CuSO₄', tint: 'blue', ions: [{ f: 'Cu²⁺', n: 1, tint: 'blue' }, { f: 'SO₄²⁻', n: 1 }] },
      { f: 'NaOH', tint: null, ions: [{ f: 'Na⁺', n: 2 }, { f: 'OH⁻', n: 2 }] },
    ],
    meet: [{ f: 'Cu²⁺', n: 1 }, { f: 'OH⁻', n: 2 }], spectators: ['Na⁺', 'SO₄²⁻'], sign: 'precipitate',
    product: { f: 'Cu(OH)₂', tint: 'blue', texture: 'jelly' }, byproducts: [], mechanism: null, after: null,
  }),
  mno2: fixture('mno2', {
    source: { f: 'KMnO₄', n: 2, ions: [{ f: 'K⁺', n: 2 }, { f: 'MnO₄⁻', n: 2 }], tint: 'dark-violet' }, direction: 'heat', condition: 't°',
    breaks: [{ in: 'MnO₄⁻', bond: 'Mn–O', n: 2 }],
    redox: { halfReactions: ['Mn⁺⁷ + 3e⁻ → Mn⁺⁴', 'Mn⁺⁷ + 1e⁻ → Mn⁺⁶', '2O⁻² − 4e⁻ → O₂⁰'], focusEl: 'Mn', from: 7, to: 4 },
    gas: { f: 'O₂', n: 1, test: 'splint' }, residue: [{ f: 'MnO₂', tint: 'black', focus: true }, { f: 'K₂MnO₄', tint: 'dark-green', focus: false }], anionChange: null,
  }),
  salt_nh4_cr2o7: fixture('salt_nh4_cr2o7', {
    acceptor: { f: 'NH₃', atom: 'N', lonePairs: 1, n: 2, kind: 'molecule' },
    donor: { f: 'H₂Cr₂O₇', protons: 2, n: 1, anion: 'Cr₂O₇²⁻', medium: 'solution' }, transfers: 2,
    cation: { f: 'NH₄⁺', shape: 'tetrahedron', angle: 109.5, n: 2 }, anion: { f: 'Cr₂O₇²⁻', n: 1, remainsH: 0 },
    pre: { eq: '2CrO₃ + H₂O → H₂Cr₂O₇' }, sign: 'crystals',
  }),
}

type Mut = (s: O) => void
type Case = [name: string, base: string, code: string, mut: Mut, level?: 'error' | 'warn']
const F = (s: O): O => s.focus as O
const st = (s: O): O[] => s.steps as O[]
const CASES: Case[] = [
  ['json', 'nacl', 'json', () => {}],
  ['schema-v', 'nacl', 'schema', (s) => { s.v = 2 }],
  ['catalog-formula', 'nacl', 'catalog', (s) => { s.formula = 'NaCI' }],
  ['l10n-missing-uz', 'nacl', 'l10n', (s) => { delete (st(s)[0].text as O).uz }],
  ['length-ru', 'nacl', 'length', (s) => { (st(s)[0].text as O).ru = 'а'.repeat(160) }],
  ['terms-uz', 'nacl', 'terms', (s) => { ((s.chips as O[])[0].text as O).uz = 'kovalent qutbli bogʻ' }],
  ['terms-any', 'nacl', 'terms', (s) => { (st(s)[1].text as O).en = 'Look at the atom!' }],
  ['terms-ru', 'nacl', 'terms', (s) => { (st(s)[1].text as O).ru = 'Атом хочет получить электрон.' }],
  ['skeleton-unknown-step', 'co2', 'skeleton', (s) => { st(s)[3].id = 'polarity'; (s.chips as O[]).forEach((c) => { if (c.step === 'polar') c.step = 'polarity' }) }],
  ['skeleton-order', 'co2', 'skeleton', (s) => { const x = st(s); [x[1], x[2]] = [x[2], x[1]] }],
  ['skeleton-missing-step', 'co2', 'skeleton', (s) => { s.steps = st(s).filter((x) => x.id !== 'polar') }],
  ['skeleton-net-skipped', 'cu_oh_2', 'skeleton', (s) => { s.steps = st(s).filter((x) => x.id !== 'net'); (s.chips as O[])[1].step = 'structure' }],
  ['skeleton-dur', 'nacl', 'skeleton.dur', (s) => { st(s)[0].dur = 7.5 }],
  ['skeleton-durBy-e3', 'salt_fe3_cl', 'skeleton.dur', (s) => { st(s)[2].dur = 6 }],
  ['skeleton-durBy-variant', 'tb_o2', 'skeleton.dur', (s) => { st(s)[2].dur = 5 }],
  ['total', 'nacl', 'total', (s) => { st(s).forEach((x) => { x.dur = 8 }) }],
  ['plan-archetype', 'nacl', 'plan.archetype', (s) => { s.archetype = 'redox' }],
  ['plan-variant', 'nacl', 'plan.variant', (s) => { s.variant = 'ab-chain' }],
  ['plan-equation-text', 'nacl', 'plan.equation', (s) => { (s.equation as O).text = '4Na + 2Cl₂ → 4NaCl'; (s.reactants as O[])[0].n = 4; (s.reactants as O[])[1].n = 2; (s.products as O[])[0].n = 4 }],
  ['plan-equation-cond', 'nacl', 'plan.equation', (s) => { (s.equation as O).cond = 't°' }],
  ['plan-final-lattice', 'nacl', 'plan.final', (s) => { (s.final as O).lattice = 'cscl' }],
  ['plan-final-cn', 'nacl', 'plan.final', (s) => { (s.final as O).cn = [8, 8] }],
  ['plan-final-habit', 'nacl', 'plan.final', (s) => { (s.final as O).habit = 'smoke' }],
  ['plan-final-tint', 'nacl', 'plan.final', (s) => { (s.final as O).tint = 'grey' }],
  ['plan-final-kind', 'tb_o2', 'plan.final', (s) => { (s.final as O).kind = 'liquid' }],
  ['plan-ionicNet', 'cu_oh_2', 'plan.ionic', (s) => { F(s).ionicNet = 'Cu²⁺ + 2OH⁻ → Cu(OH)₂' }],
  ['plan-deviation-warn', 'nacl', 'plan.variant', (s) => { s.variant = 'ab-chain'; s.planDeviation = 'проба отступления' }, 'warn'],
  ['plan-deviation-empty', 'nacl', 'plan', (s) => { s.planDeviation = 'проба' }, 'warn'],
  ['plan-beat-warn', 'nacl', 'plan.beat', (s) => { (s.unique as O).beat = 'selftestBeat' }, 'warn'],
  ['focus-required', 'nacl', 'focus.required', (s) => { delete F(s).electrons }],
  ['focus-unknown-warn', 'nacl', 'focus.unknown', (s) => { F(s).halfReaction = [] }, 'warn'],
  ['focus-shells', 'salt_fe3_cl', 'focus.shells', (s) => { (F(s).metal as O).shells = [2, 8, 16] }],
  ['focus-shellsZ', 'nacl', 'focus.shellsZ', (s) => { (F(s).metal as O).shells = [2, 8, 2] }],
  ['focus-mode', 'salt_fe3_cl', 'focus.mode', (s) => { (F(s).metal as O).mode = 'full' }],
  ['focus-ionShells', 'salt_fe3_cl', 'focus.ionShells', (s) => { ((F(s).metal as O).ion as O).shells = [2, 8, 14] }],
  ['focus-ionShells-poly', 'cu_oh_2', 'focus.ionShells', (s) => { ((F(s).solutions as O[])[0].ions as O[])[1].shells = [2, 8] }],
  ['focus-electrons', 'nacl', 'focus.electrons', (s) => { F(s).electrons = 2 }],
  ['focus-fromInner', 'salt_fe3_cl', 'focus.electrons', (s) => { delete (F(s).metal as O).fromInner }],
  ['focus-charge', 'nacl', 'focus.charge', (s) => { (F(s).nonmetal as O).takes = 2 }],
  ['focus-half-parse', 'nacl', 'focus.half', (s) => { F(s).halfReactions = ['Na - e = Na+', 'Cl⁰ + 1e⁻ → Cl⁻'] }],
  ['focus-half-unbalanced', 'nacl', 'focus.half', (s) => { F(s).halfReactions = ['Na⁰ − 2e⁻ → Na⁺', 'Cl⁰ + 1e⁻ → Cl⁻'] }],
  ['focus-balance-mult', 'salt_fe3_cl', 'focus.balance', (s) => { F(s).halfReactions = ['Fe⁰ − 3e⁻ → Fe³⁺ | ×2', 'Cl₂⁰ + 2e⁻ → 2Cl⁻ | ×2'] }],
  ['focus-redox-from-to', 'salt_fe2_so4', 'focus.redox', (s) => { (F(s).reducer as O).to = 3 }],
  ['focus-redox-balance', 'salt_fe2_so4', 'focus.balance', (s) => { (F(s).oxidizer as O).n = 1 }],
  ['focus-redox-os', 'salt_fe2_so4', 'focus.redox', (s) => { F(s).halfReactions = ['Fe⁺¹ − 1e⁻ → Fe²⁺', '2H⁺ + 2e⁻ → H₂⁰'] }],
  ['focus-decomp-os', 'mno2', 'focus.redox', (s) => { (F(s).redox as O).to = 3 }],
  ['focus-decomp-balance', 'mno2', 'focus.balance', (s) => { (F(s).redox as O).halfReactions = ['Mn⁺⁷ + 3e⁻ → Mn⁺⁴', '2O⁻² − 4e⁻ → O₂⁰'] }],
  ['focus-bonds-order', 'tb_o2', 'focus.bonds', (s) => { F(s).bonds = [[0, 1, 1]] }],
  ['focus-bonds-index', 'tb_o2', 'focus.bonds', (s) => { F(s).bonds = [[0, 2, 2]] }],
  ['focus-lonePairs-count', 'tb_o2', 'focus.lonePairs', (s) => { F(s).lonePairs = 3 }],
  ['focus-lonePairs-negative', 'tb_o2', 'focus.lonePairs', (s) => { F(s).lonePairs = -1 }],
  ['focus-pairs-count', 'co2', 'focus.pairs', (s) => { ((F(s).pairs as O[])[0]).count = 1 }],
  ['focus-pairs-element', 'co2', 'focus.pairs', (s) => { ((F(s).pairs as O[])[0]).b = 'N' }],
  ['focus-excitation', 'co2', 'focus.excitation', (s) => { delete F(s).excitation }],
  ['focus-lonePairs-ligand', 'co2', 'focus.lonePairs', (s) => { F(s).lonePairs = { center: 0, ligand: 3 } }],
  ['focus-composition', 'co2', 'focus.composition', (s) => { (F(s).ligands as O[])[0].n = 3 }],
  ['focus-protons', 'salt_na_so4', 'focus.protons', (s) => { F(s).protons = 1 }],
  ['focus-ions-salt', 'salt_na_so4', 'focus.ions', (s) => { ((F(s).salt as O).anion as O).f = 'SO₃²⁻' }],
  ['focus-species-n', 'salt_na_so4', 'focus.species', (s) => { (F(s).base as O).n = 1 }],
  ['focus-spectator', 'cu_oh_2', 'focus.ions', (s) => { F(s).spectators = ['Na⁺', 'SO₄²⁻', 'Cu²⁺'] }],
  ['focus-enum', 'cu_oh_2', 'focus.enum', (s) => { F(s).sign = 'smoke' }],
  ['focus-tint', 'cu_oh_2', 'tint', (s) => { (F(s).solutions as O[])[0].tint = 'sky-blue' }],
  ['focus-formula', 'salt_fe2_so4', 'focus.formula', (s) => { (F(s).gas as O).f = 'H2' }],
  ['focus-n', 'nacl', 'focus.n', (s) => { (F(s).metal as O).n = 0 }],
  ['focus-pre-missing', 'salt_nh4_cr2o7', 'focus.required', (s) => { delete F(s).pre }],
  ['focus-pre-unbalanced', 'salt_nh4_cr2o7', 'focus.equation', (s) => { F(s).pre = { eq: 'CrO₃ + H₂O → H₂Cr₂O₇' } }],
  ['final-kind', 'nacl', 'final', (s) => { (s.final as O).kind = 'molecule3d' }],
  ['final-kind-archetype', 'nacl', 'final', (s) => { (s.final as O).kind = 'gas' }],
  ['final-lattice', 'nacl', 'final', (s) => { (s.final as O).lattice = 'CdI2' }],
  ['final-habit', 'nacl', 'final', (s) => { (s.final as O).habit = 'powder' }],
  ['final-tint', 'nacl', 'final.tint', (s) => { (s.final as O).tint = 'sky-blue' }],
  ['final-schema-cn', 'cu_oh_2', 'final.cn', (s) => { (s.final as O).cn = [6, 3] }],
  ['final-ions', 'nacl', 'final.ions', (s) => { (s.final as O).ions = [{ f: 'Na⁺', n: 1 }, { f: 'Cl⁻', n: 2 }] }],
  ['chips-count', 'nacl', 'chips', (s) => { (s.chips as O[]).pop() }],
  ['chips-step', 'nacl', 'chips', (s) => { (s.chips as O[])[0].step = 'nope' }],
  ['notes-step', 'nacl', 'notes', (s) => { (s.notes as O[])[0].steps = ['nope'] }],
  ['equation-balance', 'nacl', 'equation', (s) => { (s.equation as O).text = 'Na + Cl₂ → NaCl' }],
  ['ionic-balance', 'cu_oh_2', 'ionic', (s) => { F(s).ionicNet = 'Cu²⁺ + OH⁻ → Cu(OH)₂↓' }],
  ['beat-of-other', 'nacl', 'unique.beat', (s) => { (s.unique as O).beat = plan.entries.get('co2')!.unique.beat }],
  ['generator-pending-warn', 'cu_oh_2', 'generator.pending', () => {}, 'warn'],
  ['focus-after-recrystallize', 'cu_oh_2', 'focus.after', (s) => { s.variant = 'precip-salt-recrystallize' }],
  ['focus-peroxide-bondKept', 'nacl', 'focus.bonds', (s) => { s.variant = 'peroxide' }],
  ['focus-species-warn', 'salt_fe2_so4', 'focus.species', (s) => { (F(s).gas as O).f = 'O₂' }, 'warn'],
  ['focus-dEN-warn', 'nacl', 'focus.dEN', (s) => { F(s).dEN = 1.0 }, 'warn'],
]

fs.rmSync(OUT, { recursive: true, force: true })
const write = (dir: string, sc: O, raw?: string): void => {
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, `${String(sc.id)}.json`), raw ?? JSON.stringify(sc, null, 2))
}
let fail = 0
// 1) верные черновики — без ошибок
const okDir = path.join(OUT, '_ok')
for (const sc of Object.values(BASE)) write(okDir, sc)
for (const r of validateDir(okDir, plan).reps) {
  const errs = r.issues.filter((i) => i.level === 'error'), warns = r.issues.filter((i) => i.level === 'warn' && i.code !== 'generator.pending')
  if (errs.length) fail++
  console.log(`${errs.length ? '✗' : '✓'} верный ${r.id}${errs.length ? ': ' + errs.map((i) => `[${i.code}] ${i.msg}`).join(' | ') : ''}${warns.length ? `  (⚠ ${warns.map((i) => i.code).join(', ')})` : ''}`)
}
// 2) поломки по одной
for (const [name, base, code, mut, level = 'error'] of CASES) {
  const sc = clone(BASE[base])
  mut(sc)
  const dir = path.join(OUT, name)
  write(dir, sc, name === 'json' ? '{ "v": 1, ' : undefined)
  const rep = validateDir(dir, plan).reps[0]
  const hit = rep.issues.filter((i) => i.code === code && i.level === level)
  const other = [...new Set(rep.issues.filter((i) => i.level === 'error' && i.code !== code).map((i) => i.code))]
  if (!hit.length) fail++
  console.log(`${hit.length ? '✓' : '✗'} ${name}: ждём ${level === 'error' ? '✗' : '⚠'} [${code}]${hit.length ? ' — ' + hit[0].msg : ' — НЕ ПОЙМАНО; есть: ' + rep.issues.map((i) => i.code).join(', ')}${other.length ? `  (+ ${other.join(', ')})` : ''}`)
}
// 3) дубли unique.text и unique.beat — два сценария в одной папке
{
  const dir = path.join(OUT, 'unique-dup')
  const a = clone(BASE.nacl), b = clone(BASE.salt_fe3_cl)
  ;(b.unique as O).text = clone((a.unique as O).text)
  ;(b.unique as O).beat = (a.unique as O).beat
  write(dir, a); write(dir, b)
  const rep = validateDir(dir, plan).reps.find((r) => r.id === 'salt_fe3_cl')!
  for (const code of ['unique.text', 'unique.beat']) {
    const ok = rep.issues.some((i) => i.code === code && i.level === 'error')
    if (!ok) fail++
    console.log(`${ok ? '✓' : '✗'} unique-dup: ждём ✗ [${code}]`)
  }
}
// 4) CLI: --strict --json — ⚠ plan.beat становится ошибкой, «ожидает генератор» — нет
{
  const dir = path.join(OUT, 'plan-beat-warn')
  const run = spawnSync(process.execPath, ['--import', 'tsx', path.join(ROOT, 'scripts/formation-school/validate.mts'), '--dir', dir, '--strict', '--json'], { cwd: ROOT, encoding: 'utf8' })
  let ok = false
  try {
    const j = JSON.parse(run.stdout) as { ok: boolean; scenarios: { errors: { code: string }[]; warnings: { code: string }[] }[] }
    const s = j.scenarios[0]
    ok = run.status === 1 && !j.ok && s.errors.some((e) => e.code === 'plan.beat') && !s.errors.some((e) => e.code === 'generator.pending')
  } catch (e) { console.log('   CLI: ' + (e as Error).message + ' ' + run.stderr.slice(0, 300)) }
  if (!ok) fail++
  console.log(`${ok ? '✓' : '✗'} CLI --strict --json: ⚠ plan.beat → ошибка, код выхода 1`)
}
console.log(`\nслучаев ${CASES.length + Object.keys(BASE).length + 3}, провалов ${fail} · копии: ${path.relative(ROOT, OUT)}`)
process.exit(fail ? 1 : 0)
