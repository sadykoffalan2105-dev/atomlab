// Сборщик плана режиссёра «Как образуется» (школьный стиль, 200 веществ).
// Запуск:  npx tsx scripts/formation-school/plan/build.mts            — собрать и записать
//          npx tsx scripts/formation-school/plan/build.mts --check    — только самопроверка + сверка файлов на диске
// Вход:    src/chemistry/formationScripts.ts (таблица правил, не меняется), ./data.mjs (строка на вещество),
//          ./rules.mjs (решения 03.12: пути, решётки, сноски, условия, ионные уравнения, скелеты, запреты),
//          docs/plans/formation-school/director.md § 2 (словарь → terms.json), CONTRACT.md § 4 (счёт архетипов).
// Выход:   src/lab/formationSchool/plan/{plan.json, skeletons.json, terms.json}. Руками эти три файла не править.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { FORMATION_SCRIPTS } from '../../../src/chemistry/formationScripts'
import { CATALOG_TOP200_IDS } from '../../../src/data/catalog/catalogTop200'
import { balanceOf, equationSides, formulaComp } from '../../../src/chemistry/formationEquation'
// @ts-expect-error — режиссёрская таблица без типов
import { PLAN, G } from './data.mjs'
// @ts-expect-error — правила без типов
import * as R from './rules.mjs'

const ROOT = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '')
const OUT = `${ROOT}/src/lab/formationSchool/plan`
const CHECK_ONLY = process.argv.includes('--check')

type Script = { formula: string; type: string; route: string; routeKind: string; particles: string; lattice: string; latticeGen: string | null; special: string }
/** запись таблицы правил с учётом принятых замен пути (rules.mjs → ROUTES) */
const scriptOf = (id: string): Script | undefined => {
  const s = FORMATION_SCRIPTS[id] as unknown as Script | undefined
  return s && R.ROUTES[id] ? { ...s, ...R.ROUTES[id] } : s
}

// ── архетип по типу и виду пути (CONTRACT § 4)
function archetypeOf(type: string, kind: string): string {
  if (type === 'S') return 'simpleFromAtoms'
  if (type === 'N' || (type === 'PM' && kind === 'elements')) return 'network'
  if (kind === 'elements') return type === 'MP' ? 'covalentFromElements' : 'ionicFromElements'
  if (kind === 'exchange') return 'exchangeSolution'
  if (kind === 'neutralization') return 'neutralization'
  if (kind === 'redox') return 'redox'
  if (kind === 'baseAcidOxide' || kind === 'oxideAcid') return 'oxideToSalt'
  if (kind === 'oxideWater') return 'oxideWater'
  if (kind === 'dehydration') return 'dehydration'
  if (kind === 'decomposition') return 'decomposition'
  if (kind === 'protonTransfer') return 'protonTransfer'
  if (kind === 'hydration' || kind === 'mixture') return 'hydration'
  throw new Error('нет архетипа для ' + type + '/' + kind)
}
const ARCHETYPES = ['simpleFromAtoms', 'covalentFromElements', 'ionicFromElements', 'exchangeSolution', 'neutralization', 'redox', 'oxideToSalt', 'oxideWater', 'dehydration', 'decomposition', 'protonTransfer', 'hydration', 'network']
/** счёт архетипов — из строки «Счёт: …» CONTRACT § 4 (порядок = ARCHETYPES) */
function expectedCounts(): Record<string, number> | null {
  const md = readFileSync(`${ROOT}/docs/plans/formation-school/CONTRACT.md`, 'utf8')
  const m = /\*\*Счёт[^*]*\*\*[^\n]*?((?:\d+\s*\/\s*){12}\d+)\s*=\s*200/.exec(md)
  if (!m) return null
  const n = m[1].split('/').map((x) => +x.trim())
  return Object.fromEntries(ARCHETYPES.map((a, i) => [a, n[i]]))
}

// ── электронные слои (CONTRACT § 2)
const Z: Record<string, number> = { H: 1, Li: 3, Be: 4, C: 6, N: 7, O: 8, F: 9, Na: 11, Mg: 12, Al: 13, Si: 14, P: 15, S: 16, Cl: 17, K: 19, Ca: 20, V: 23, Cr: 24, Mn: 25, Fe: 26, Cu: 29, Zn: 30, Br: 35, Ag: 47, I: 53, Ba: 56, Au: 79, Hg: 80, Pb: 82 }
const SH: Record<string, number[]> = { H: [1], Li: [2, 1], Be: [2, 2], C: [2, 4], N: [2, 5], O: [2, 6], F: [2, 7], Na: [2, 8, 1], Mg: [2, 8, 2], Al: [2, 8, 3], Si: [2, 8, 4], P: [2, 8, 5], S: [2, 8, 6], Cl: [2, 8, 7], K: [2, 8, 8, 1], Ca: [2, 8, 8, 2], V: [2, 8, 11, 2], Cr: [2, 8, 13, 1], Mn: [2, 8, 13, 2], Fe: [2, 8, 14, 2], Cu: [2, 8, 18, 1], Zn: [2, 8, 18, 2], Br: [2, 8, 18, 7], Ag: [2, 8, 18, 18, 1], I: [2, 8, 18, 18, 7], Ba: [2, 8, 18, 18, 8, 2], Au: [2, 8, 18, 32, 18, 1], Hg: [2, 8, 18, 32, 18, 2], Pb: [2, 8, 18, 32, 18, 4] }
const SUP: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁺': '+', '⁻': '-' }
const SUB: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' }
const ascii = (f: string) => [...f].map((c) => SUB[c] ?? c).join('').replace(/·/g, '*').replace(/\s+/g, '')
const elementsOf = (f: string) => [...new Set(f.match(/[A-Z][a-z]?/g) ?? [])]

/** число атомов в формульной единице (скобки, гидраты) */
function atomCount(formula: string): number {
  return Object.values(formulaComp(formula)).reduce((a, b) => a + b, 0)
}

/** «2·Fe³⁺ + 3·O²⁻; переход 6 e⁻ …» → частицы и число электронов */
function parseParticles(p: string) {
  if (!p.includes(';')) return { ions: [] as { f: string; n: number }[], e: 0 }
  const [left, right] = p.split(';')
  const ions = left.split(' + ').map((t) => { const m = /^(?:(\d+)·)?(.+)$/.exec(t.trim())!; return { f: m[2], n: m[1] ? +m[1] : 1 } })
  const e = +(/переход (\d+) e/.exec(right)?.[1] ?? 0)
  return { ions, e }
}
const chargeOf = (ion: string) => { const m = /([⁰¹²³⁴⁵⁶⁷]?)([⁺⁻])$/.exec(ion); return m ? (m[1] ? +SUP[m[1]] : 1) * (m[2] === '⁺' ? 1 : -1) : 0 }

// ── решётка из текста таблицы; правило: "schema" ⇒ cn [null, null] (число соседей — только в final.source)
function latticeOf(s: Script): { lattice: string; cn: (number | null)[] } {
  const t = s.lattice
  const g = s.latticeGen
  if (g === 'nacl' || g === 'mgo' || g === 'cao') return { lattice: 'rocksalt', cn: [6, 6] }
  if (g === 'cscl') return { lattice: 'cscl', cn: [8, 8] }
  if (g === 'sphalerite') return { lattice: 'sphalerite', cn: [4, 4] }
  if (g === 'wurtzite') return { lattice: 'wurtzite', cn: [4, 4] }
  if (g === 'corundum') return { lattice: 'corundum', cn: [6, 4] }
  if (g === 'troilite') return { lattice: 'troilite', cn: [6, 6] }
  if (g === 'zncl2') return { lattice: 'zncl2', cn: [4, 2] }
  if (g === 'litharge') return { lattice: 'litharge', cn: [4, 4] }
  if (g === 'calcite') return { lattice: 'calcite', cn: [6, 6] }
  if (g === 'barite') return { lattice: 'barite', cn: [12, null] }
  if (/типа NaCl/.test(t)) return { lattice: 'rocksalt', cn: [6, 6] }
  if (/антифлюорит/.test(t)) return { lattice: 'antifluorite', cn: [4, 8] }
  if (/тенорит/.test(t)) return { lattice: 'tenorite', cn: [4, 4] }
  if (/вюрцит, 4:4/.test(t)) return { lattice: 'wurtzite', cn: [4, 4] }
  if (/типа ZnS/.test(t)) return { lattice: 'sphalerite', cn: [4, 4] }
  if (/рутил/.test(t)) return { lattice: 'rutile', cn: [6, 3] }
  if (/куприт/.test(t)) return { lattice: 'cuprite', cn: [2, 4] }
  if (/корунда/.test(t)) return { lattice: 'corundum', cn: [6, 4] }
  if (/CdCl₂/.test(t)) return { lattice: 'layeredCdCl2', cn: [6, 3] }
  if (/CdI₂/.test(t)) return { lattice: 'layeredCdI2', cn: [6, 3] }
  if (/слоистая, \S+ 6 : \S+ 2/.test(t)) return { lattice: 'layeredMX3', cn: [6, 2] }
  if (/шпинель/.test(t)) return { lattice: 'spinel', cn: [null, null] }
  if (/цепи CuCl₄/.test(t)) return { lattice: 'chainCuCl2', cn: [4, 2] }
  if (/зигзаг/.test(t)) return { lattice: 'chainHgO', cn: [2, 2] }
  if (/димеры/.test(t)) return { lattice: 'dimerM2X6', cn: [4, null] }
  return { lattice: 'schema', cn: [null, null] }
}
const TINT: Record<string, string> = {
  cuo: 'black', cu_oh_2: 'blue', fe_oh_3: 'brown', fe_oh_2: 'grey-green', tb_croh2: 'yellow', tb_croh3: 'grey-green', ago: 'brown-black', tb_cuoh2co3: 'green',
  salt_ag_br: 'pale-yellow', salt_ag_i: 'yellow', tb_ag3po4: 'yellow', salt_k2cr2o7: 'orange', salt_k_cro4: 'yellow', salt_nh4_cr2o7: 'orange', salt_k_mno4: 'dark-violet',
  tb_k2mno4: 'dark-green', mno2: 'black', cu2o: 'red', fe2o3: 'red-brown', fe3o4: 'black', cr2o3: 'green', feo: 'black', tb_cro: 'black', tb_mno: 'grey-green',
  tb_mn3o4: 'brown', tb_mn2o3: 'brown-black', salt_fe2_s: 'black', salt_pb_s: 'lead-grey', salt_cu_s: 'black', tb_cu2s: 'dark-grey', salt_pb_i: 'golden-yellow',
  pbo: 'yellow-red', tb_hgo: 'red', salt_fe3_cl: 'dark-brown', salt_cr_cl: 'violet', salt_cu_cl: 'yellow-brown', tb_aucl3: 'red', salt_mn_cl: 'pale-pink',
  tb_ko2: 'yellow', na2o2: 'pale-yellow', tb_k2o2: 'pale-yellow', tb_cuso4_5h2o: 'blue', tb_feso4_7h2o: 'pale-green', salt_cu_no3: 'blue', salt_fe3_no3: 'pale-violet', salt_cr_so4: 'violet',
  salt_al_s: 'pale-yellow', tb_al4c3: 'yellow', tb_ca3p2: 'red-brown', tb_cac2: 'grey', fes2: 'brass-yellow', salt_mn_so4: 'pale-pink', zno: 'white', tb_cah2po42: 'white',
  salt_fe3_so4: 'pale-yellow', // безводная соль светло-жёлтая; жёлто-бурый — раствор (решение 13.12)
}
// облик итога, который не выводится из варианта: CaHPO₄ малорастворим — осадок; CaOCl₂ получают из твёрдой извести и газа (решение 13.12)
const HABIT: Record<string, string> = { tb_cahpo4: 'precipitate', tb_caocl2: 'crystal' }
const WATER: Record<string, object> = {
  tb_cuso4_5h2o: { n: 5, around: 'Cu²⁺', nearCation: 4, extra: { n: 1, to: 'SO₄²⁻', bond: 'hydrogen' }, tintBefore: 'white' },
  tb_feso4_7h2o: { n: 7, around: 'Fe²⁺', nearCation: 6, shape: 'octahedron', extra: { n: 1, to: 'SO₄²⁻', bond: 'hydrogen' }, tintBefore: 'white' },
  tb_na2so4_10h2o: { n: 10, around: 'Na⁺', nearCation: 6, shared: true },
  tb_caso4_2h2o: { n: 2, around: 'Ca²⁺', layers: true },
  tb_kcl_mgcl2_6h2o: { n: 6, around: 'Mg²⁺', nearCation: 6, shape: 'octahedron' },
  tb_kcl_mgso4_3h2o: { n: 3, around: 'Mg²⁺', nearCation: 3 },
}
const PRECIP_VARIANT = /^(precip-(hydroxide|amphoteric|oxide|basic-salt|salt|3-2)|neutral-precip)/

// ── ссылки на учебник: точное уравнение пути → продукт → упоминание вещества
type Eq = { grade: number; kp: string; page: number; key: string; products: string[]; ionic: boolean }
const normSide = (side: string) => side.split(/\s\+\s/).map((x) => x.trim().replace(/^\d+(?=[A-Z(\[])/, '').replace(/\s+/g, '')).filter(Boolean).sort()
function eqKey(eq: string): { key: string; products: string[] } | null {
  const parts = eq.split(/\s*(?:<->|<=>|->|→|⇄|=)\s*/)
  if (parts.length !== 2) return null
  const l = normSide(parts[0]), r = normSide(parts[1])
  return { key: l.join('+') + '>' + r.join('+'), products: r }
}
const EQS: Eq[] = []
for (const g of [7, 8, 9, 10, 11]) {
  const j = JSON.parse(readFileSync(`${ROOT}/src/data/textbook/equations-g${g}.json`, 'utf8'))
  for (const u of j.units) for (const r of u.reactions ?? []) {
    const k = eqKey(String(r.equationAscii ?? ''))
    if (k) EQS.push({ grade: g, kp: String(u.kp), page: r.page ?? u.pageStart, key: k.key, products: k.products, ionic: !!r.isIonic })
  }
}
const SUBST: Record<string, { grade: number; section: string | null; page: number | null }> = {}
for (const g of [11, 10, 9, 8, 7]) {
  const j = JSON.parse(readFileSync(`${ROOT}/src/data/textbook/substances-g${g}.json`, 'utf8'))
  for (const s of j.substances) if (s.catalogId) {
    const sec = (s.sections as string[]).find((x) => /^\d/.test(x)) ?? null
    SUBST[s.catalogId] = { grade: g, section: sec, page: s.firstPage ?? null }
  }
}
function textbookOf(id: string, formula: string, route: string) {
  const k = eqKey(ascii(route).replace(/([^\s])(->|→|⇄)/g, '$1 $2').replace(/\+/g, ' + ').replace(/(→|⇄)/g, ' $1 '))
  if (k) { const hit = EQS.find((e) => e.key === k.key); if (hit) return { grade: hit.grade, section: '§ ' + hit.kp, page: hit.page, match: 'route' } }
  const f = ascii(formula)
  const prod = EQS.find((e) => !e.ionic && e.products.includes(f))
  if (prod) return { grade: prod.grade, section: '§ ' + prod.kp, page: prod.page, match: 'product' }
  const m = SUBST[id]
  if (m && m.section) return { grade: m.grade, section: '§ ' + m.section, page: m.page, match: 'mention' }
  return null
}

// ── подсказки по фокусу
const shellStr = (el: string) => SH[el].join(', ')
function focusHints(s: Script, arche: string): string {
  const els = elementsOf(s.formula).filter((e) => SH[e])
  const full = els.filter((e) => Z[e] <= 20).map((e) => `${e} ${shellStr(e)}`)
  const core = els.filter((e) => Z[e] > 20).map((e) => `${e} ${shellStr(e)}`)
  const n = atomCount(s.formula)
  const { ions, e } = parseParticles(s.particles)
  const bits: string[] = []
  if (full.length) bits.push(`Полная схема: ${full.join('; ')}.`)
  if (core.length) bits.push(`Свёрнутая сердцевина: ${core.join('; ')}.`)
  if (n >= 4) bits.push(`В формульной единице ${n} атомов — валентный режим, полная схема у одного атома каждого элемента.`)
  if (ions.length) {
    const txt = ions.map((i) => (i.n > 1 ? i.n + '·' : '') + i.f).join(' + ')
    const cat = ions.filter((i) => chargeOf(i.f) > 0 && SH[i.f.replace(/[⁰¹²³⁴⁵⁶⁷⁺⁻]/g, '')])
    const inner = cat.map((i) => { const el = i.f.replace(/[⁰¹²³⁴⁵⁶⁷⁺⁻]/g, ''); const out = SH[el][SH[el].length - 1]; const q = chargeOf(i.f); return q > out && Z[el] > 20 ? `${i.f}: ${out} e⁻ с внешнего слоя + ${q - out} с предпоследнего` : null }).filter(Boolean)
    if (arche === 'ionicFromElements') bits.push(`Частицы: ${txt}; отдано = принято = ${e} e⁻ на формульную единицу.`)
    else bits.push(`Частицы: ${txt}.`)
    if (inner.length) bits.push(inner.join('; ') + '.')
  }
  const sp = s.special.replace(/\s*\(исправлено[^)]*\)/g, '').replace(/\d[sp][¹²³⁴⁵⁶]/g, '').replace(/\s{2,}/g, ' ').trim()
  bits.push('Особое: ' + (sp.length > 190 ? sp.slice(0, 187).replace(/\s\S*$/, '') + '…' : sp))
  return bits.join(' ')
}

// ── уравнения: текст с ↓ ↑, условие над стрелкой, ионные уравнения
const problems: string[] = []
type Term = [number, string]
const arrowOf = (eq: string) => (eq.includes('⇄') ? '⇄' : '→')
const fmt = (side: Term[]) => side.map(([k, f]) => (k > 1 ? k : '') + f).join(' + ')
const bare = (f: string) => f.replace(/[↓↑]/g, '')
const ionCharge = (f: string) => { const m = /([¹²³⁴⁵⁶⁷]?)([⁺⁻])[↓↑]?$/.exec(f); return m ? (m[1] ? +SUP[m[1]] : 1) * (m[2] === '⁺' ? 1 : -1) : 0 }
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
function inSolution(arche: string, variant: string): boolean {
  const rule = R.IN_SOLUTION[arche]
  if (!rule) return false
  if (rule === true) return true
  if (rule.only) return rule.only.includes(variant)
  return !rule.except.includes(variant)
}
/** уравнение пути → текст сценария: ↓ у осадков и ↑ у газов, где реакция идёт в растворе или с твёрдым веществом */
function equationOf(id: string, route: string, sol: boolean) {
  const sides = equationSides(route)
  if (!sides) { problems.push('уравнение не разобрано: ' + id); return { text: route, cond: null } }
  const gasMark = sol || R.GAS_MARK_IDS.includes(id)
  // вода в правой части не стоит первой (SiO₂ + 2NaOH → Na₂SiO₃ + H₂O)
  if (sides.right.length > 1 && sides.right[0][1] === 'H₂O') sides.right.push(sides.right.shift()!)
  const right: Term[] = sides.right.map(([k, f]) => [k, f + (sol && R.PRECIPITATES.includes(f) ? '↓' : gasMark && R.GASES.includes(f) ? '↑' : '')])
  return { text: `${fmt(sides.left)} ${arrowOf(route)} ${fmt(right)}`, cond: (R.COND[id] ?? null) as string | null }
}
/** полное и сокращённое ионное уравнение из молекулярного (таблица DISS) */
function ionicOf(id: string, text: string): { ionicFull: string; ionicNet: string } | null {
  if (R.IONIC_MANUAL[id]) return R.IONIC_MANUAL[id]
  const sides = equationSides(text)!
  const expand = (side: Term[]): Term[] => {
    const out: Term[] = []
    for (const [k, f] of side) {
      const dis = R.DISS[bare(f)] as [string, number][] | undefined
      if (dis) for (const [ion, n] of dis) out.push([k * n, ion])
      else { if (!R.MOLECULAR.includes(bare(f)) && !R.PRECIPITATES.includes(bare(f)) && !R.GASES.includes(bare(f))) problems.push(`ионное уравнение ${id}: неизвестно, распадается ли ${f}`); out.push([k, f]) }
    }
    return out
  }
  const merge = (side: Term[]): Term[] => { const m = new Map<string, number>(); for (const [k, f] of side) m.set(f, (m.get(f) ?? 0) + k); return [...m].map(([f, k]) => [k, f]) }
  const L = merge(expand(sides.left)), Rt = merge(expand(sides.right))
  const ionicFull = `${fmt(L)} ${arrowOf(text)} ${fmt(Rt)}`
  // сокращение: одинаковые частицы слева и справа вычёркиваются, коэффициенты делятся на общий множитель
  const rMap = new Map(Rt.map(([k, f]) => [bare(f), k]))
  const nl: Term[] = [], nr: Term[] = []
  for (const [k, f] of L) { const c = Math.min(k, rMap.get(bare(f)) ?? 0); if (k - c > 0) nl.push([k - c, f]); rMap.set(bare(f), (rMap.get(bare(f)) ?? 0) - c) }
  for (const [, f] of Rt) { const k = rMap.get(bare(f)) ?? 0; if (k > 0) nr.push([k, f]) }
  const div = [...nl, ...nr].map(([k]) => k).reduce(gcd, 0) || 1
  // порядок как в учебнике: слева — вещество, катионы, анионы, вода; справа — осадок, катионы, анионы, вода и газ
  const rank = (f: string, left: boolean) => { const q = ionCharge(f); return q > 0 ? 1 : q < 0 ? 2 : left ? (f === 'H₂O' ? 3 : 0) : f.endsWith('↓') ? 0 : 3 }
  const order = (side: Term[], left: boolean): Term[] => side.map(([k, f], i) => [k / div, f, i] as [number, string, number]).sort((a, b) => rank(a[1], left) - rank(b[1], left) || a[2] - b[2]).map(([k, f]) => [k, f])
  if (!nl.length || !nr.length) { problems.push('ионное уравнение сократилось до пустого: ' + id); return null }
  return { ionicFull, ionicNet: `${fmt(order(nl, true))} ${arrowOf(text)} ${fmt(order(nr, false))}` }
}
/** суммарный заряд: слева − справа */
function chargeDiff(eq: string): number {
  const s = equationSides(eq)
  if (!s) return NaN
  return s.left.reduce((a, [k, f]) => a + k * ionCharge(f), 0) - s.right.reduce((a, [k, f]) => a + k * ionCharge(f), 0)
}

// ── сборка
const out: Record<string, unknown>[] = []
for (const id of CATALOG_TOP200_IDS) {
  const s = scriptOf(id)
  const row = PLAN[id]
  if (!s || !row) { problems.push('нет данных: ' + id); continue }
  const [g, variant, beat, uniq, finalOv, flags] = row as [string, string, string, string, Record<string, unknown> | null, string[]]
  const arche = archetypeOf(s.type, s.routeKind)
  const { ions } = parseParticles(s.particles)
  let final: Record<string, unknown>
  if (finalOv) {
    final = { ...finalOv }
    if (['gas', 'liquid', 'molecularCrystal'].includes(String(final.kind)) && !final.mix) final = { kind: final.kind, molecule: s.formula, ...Object.fromEntries(Object.entries(final).filter(([k]) => k !== 'kind')) }
  } else if (s.type === 'IH') {
    final = { kind: 'hydrate', lattice: 'schema', ions: ions.filter((i) => i.f !== 'H₂O'), water: WATER[id], ...(TINT[id] ? { tint: TINT[id] } : {}) }
    if (!WATER[id]) problems.push('нет данных о воде: ' + id)
  } else if (s.type === 'IB' || s.type === 'IC') {
    const ov = R.LATTICE[id] as { lattice: string; cn: (number | null)[]; source: string } | undefined
    const lat = ov ?? latticeOf(s)
    const habit = HABIT[id] ?? (PRECIP_VARIANT.test(variant) ? 'precipitate' : arche === 'exchangeSolution' || arche === 'neutralization' || (arche === 'redox' && /^(metal-|ion-|dispro)/.test(variant)) || (arche === 'oxideToSalt' && !/^melt|^oxide-ion/.test(variant)) || arche === 'oxideWater' || (arche === 'protonTransfer' && variant !== 'gas-smoke') ? 'crystalFromSolution' : variant === 'gas-smoke' ? 'smoke' : 'crystal')
    final = { kind: 'ionicLattice', lattice: lat.lattice, ...(s.latticeGen ? { gen: s.latticeGen } : {}), cn: lat.cn, ions, habit, tint: TINT[id] ?? 'white', source: ov?.source ?? s.lattice.replace(/\s*\(исправлено[^)]*\)/g, '') }
  } else { problems.push('нет итога (final) для молекулярного/полимерного: ' + id); final = { kind: '?' } }
  const tb = textbookOf(id, s.formula, s.route)
  const decided = R.DECISIONS[id] as string | undefined
  let fl = flags.map((f) => (f.startsWith('путь:') ? (decided ? decided : f + (tb && tb.match === 'route' ? ` [в Kimyo ${tb.grade} ${tb.section}, с. ${tb.page} путь записан именно так]` : ' [в уравнениях учебников Kimyo 7–11 такого пути нет]')) : f))
  if (decided && !fl.includes(decided)) fl = [decided, ...fl]
  const sol = inSolution(arche, variant)
  const equation = equationOf(id, s.route, sol)
  const ionic = sol ? ionicOf(id, equation.text) : null
  out.push({ id, formula: s.formula, archetype: arche, variant, group: G[g], equation, ...(ionic ?? {}), unique: { ru: uniq, beat }, final, focusHints: focusHints(s, arche), textbook: tb, ...(R.NOTES[id] ? { notes: R.NOTES[id] } : {}), flags: fl })
}

// ── skeletons.json и terms.json
const variantsOf = (a: string) => [...new Set(out.filter((o) => o.archetype === a).map((o) => o.variant as string))].sort()
const planLattices = [...new Set(out.map((o) => (o.final as { lattice?: string }).lattice).filter(Boolean) as string[])]
const skeletons = {
  v: 1, durTolerance: 1.5, totalRange: [30, 45], intro: 2.2, chips: 3,
  archetypes: Object.fromEntries(ARCHETYPES.map((a) => [a, { ...R.SKELETONS[a], variants: variantsOf(a) }])),
  finalKinds: R.FINAL_KINDS,
  lattices: [...R.LATTICES, ...planLattices.filter((l) => !R.LATTICES.includes(l))],
  habits: R.HABITS, tints: R.TINTS, stepExceptions: R.STEP_EXCEPTIONS,
}
const director = readFileSync(`${ROOT}/docs/plans/formation-school/director.md`, 'utf8')
const sec2 = director.slice(director.indexOf('## 2. Словарь'), director.indexOf('## 3. Архетипы'))
const preferred = [...sec2.matchAll(/^\| (\d+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)].map((m) => ({ ru: m[2].trim(), uz: m[3].trim(), en: m[4].trim() }))
const terms = { v: 1, forbidden: R.FORBIDDEN, preferred }

// ── самопроверка
const ids = out.map((o) => o.id as string)
const cat = new Set(CATALOG_TOP200_IDS)
const counts: Record<string, number> = {}
for (const o of out) counts[o.archetype as string] = (counts[o.archetype as string] ?? 0) + 1
const EXPECT = expectedCounts()
const uniqTexts = out.map((o) => (o.unique as { ru: string }).ru)
const beats = out.map((o) => (o.unique as { beat: string }).beat)
const dup = (a: string[]) => a.filter((x, i) => a.indexOf(x) !== i)
const groups: Record<string, number> = {}
for (const o of out) groups[o.group as string] = (groups[o.group as string] ?? 0) + 1
const extra = Object.keys(PLAN).filter((k) => !cat.has(k))
const tooLong = out.filter((o) => (o.unique as { ru: string }).ru.length > 90).map((o) => `${o.id} (${(o.unique as { ru: string }).ru.length})`)
type Fin = { kind: string; lattice?: string; cn?: (number | null)[]; habit?: string; tint?: string }
const fin = (o: Record<string, unknown>) => o.final as Fin
const unbalanced: string[] = []
for (const o of out) {
  const eq = o.equation as { text: string }
  for (const [name, text] of [['equation', eq.text], ['ionicFull', o.ionicFull], ['ionicNet', o.ionicNet]] as [string, string | undefined][]) {
    if (!text) continue
    const d = balanceOf(text)
    if (!d || Object.keys(d).length) unbalanced.push(`${o.id}.${name}: ${text} ${JSON.stringify(d)}`)
    if (name !== 'equation' && chargeDiff(text) !== 0) unbalanced.push(`${o.id}.${name}: заряд не сходится (${chargeDiff(text)}) ${text}`)
  }
  // продукт сцены стоит в правой части уравнения
  const right = equationSides(eq.text)?.right.map(([, f]) => bare(f)) ?? []
  if (!right.includes(o.formula as string)) unbalanced.push(`${o.id}: в правой части уравнения нет ${o.formula}`)
}
const needIonic = out.filter((o) => inSolution(o.archetype as string, o.variant as string))
const schemaCn = out.filter((o) => fin(o).lattice === 'schema' && fin(o).cn && fin(o).cn!.some((x) => x !== null)).map((o) => o.id)
const badFinal = out.filter((o) => !R.SKELETONS[o.archetype as string]?.finalKinds.includes(fin(o).kind) || !R.FINAL_KINDS.includes(fin(o).kind)).map((o) => `${o.id}:${fin(o).kind}`)
const badLattice = out.filter((o) => fin(o).kind === 'ionicLattice' && !R.LATTICES.includes(fin(o).lattice!)).map((o) => `${o.id}:${fin(o).lattice}`)
const badHabit = out.filter((o) => fin(o).kind === 'ionicLattice' && fin(o).habit && !R.HABITS.includes(fin(o).habit!)).map((o) => `${o.id}:${fin(o).habit}`)
const badTint = out.filter((o) => fin(o).tint && !R.TINTS.includes(fin(o).tint!)).map((o) => `${o.id}:${fin(o).tint}`)
const badVariant = out.filter((o) => !skeletons.archetypes[o.archetype as string]?.variants.includes(o.variant as string)).map((o) => o.id)
const skelBad: string[] = []
for (const a of ARCHETYPES) {
  const sk = R.SKELETONS[a] as { steps: { id: string; dur: number; optional: boolean; durBy?: Record<string, number> }[] } | undefined
  if (!sk) { skelBad.push('нет скелета ' + a); continue }
  const all = sk.steps.reduce((x, st) => x + st.dur, 0) + 2.2
  const longest = sk.steps.reduce((x, st) => x + Math.max(st.dur, ...Object.values(st.durBy ?? {})), 0) + 2.2
  const shortest = sk.steps.filter((st) => !st.optional).reduce((x, st) => x + st.dur, 0) + 2.2
  if (sk.steps.length < 5 || sk.steps.length > 7 || sk.steps[sk.steps.length - 1].id !== 'final') skelBad.push(a + ': шагов ' + sk.steps.length)
  if (shortest < 30 || all > 45 || longest > 45) skelBad.push(`${a}: длительность ${shortest}…${longest}`)
  if (new Set(sk.steps.map((st) => st.id)).size !== sk.steps.length) skelBad.push(a + ': повтор id шага')
}
const reBad: string[] = []
for (const f of R.FORBIDDEN as { lang: string; re: string; good: string }[]) {
  let re: RegExp
  try { re = new RegExp(f.re, 'iu') } catch (e) { reBad.push(`не компилируется: ${f.re} (${(e as Error).message})`); continue }
  if (f.good !== '—' && re.test(f.good)) reBad.push(`правило «${f.re}» запрещает собственную замену «${f.good}»`)
  for (const p of preferred) for (const lang of ['ru', 'uz', 'en'] as const) if ((f.lang === lang || f.lang === 'any') && re.test(p[lang])) reBad.push(`правило «${f.re}» запрещает термин словаря «${p[lang]}»`)
}
const notesBad = Object.keys(R.NOTES).concat(Object.keys(R.LATTICE), Object.keys(R.ROUTES), Object.keys(R.DECISIONS), Object.keys(R.COND), Object.keys(R.IONIC_MANUAL), Object.keys(R.STEP_EXCEPTIONS), R.GAS_MARK_IDS).filter((k) => !cat.has(k))
const serialize = {
  'plan.json': '[\n' + out.map((o) => '  ' + JSON.stringify(o)).join(',\n') + '\n]\n',
  'skeletons.json': JSON.stringify(skeletons, null, 1).replace(/\n {3,}/g, ' ').replace(/\n {2}(?=[\]}])/g, ' ') + '\n',
  'terms.json': '{\n "v": 1,\n "forbidden": [\n' + terms.forbidden.map((f: object) => '  ' + JSON.stringify(f)).join(',\n') + '\n ],\n "preferred": [\n' + terms.preferred.map((p) => '  ' + JSON.stringify(p)).join(',\n') + '\n ]\n}\n',
} as Record<string, string>
for (const [name, text] of Object.entries(serialize)) { try { JSON.parse(text) } catch { problems.push('не JSON: ' + name) } }
const stale = Object.entries(serialize).filter(([name, text]) => !existsSync(`${OUT}/${name}`) || readFileSync(`${OUT}/${name}`, 'utf8') !== text).map(([name]) => name)

const checks: [string, boolean, string][] = [
  ['ровно 200 объектов', out.length === 200, String(out.length)],
  ['каждый id ровно один раз', new Set(ids).size === 200 && dup(ids).length === 0, dup(ids).join(',')],
  ['все id есть в CATALOG_TOP200_IDS, лишних нет', ids.every((i) => cat.has(i)) && extra.length === 0 && notesBad.length === 0, extra.concat(notesBad).join(',')],
  ['архетипы из списка CONTRACT § 4', out.every((o) => ARCHETYPES.includes(o.archetype as string)), ''],
  ['числа по архетипам = строке «Счёт» CONTRACT § 4', !!EXPECT && ARCHETYPES.every((k) => counts[k] === EXPECT[k]), ARCHETYPES.map((a) => counts[a]).join(' / ') + (EXPECT ? '' : ' (строка «Счёт» в CONTRACT не найдена)')],
  ['unique.ru попарно различны', dup(uniqTexts).length === 0, dup(uniqTexts).join(' | ')],
  ['unique.ru ≤ 90 знаков', tooLong.length === 0, tooLong.join(', ')],
  ['unique.beat попарно различны', dup(beats).length === 0, dup(beats).join(',')],
  ['в группе не больше 16 веществ', Object.values(groups).every((n) => n <= 16), Object.entries(groups).sort().map(([k, n]) => k.slice(0, 3) + ' ' + n).join(', ')],
  ['у всех есть final.kind из списка архетипа', out.every((o) => typeof fin(o).kind === 'string') && badFinal.length === 0, badFinal.join(', ')],
  ['нет проблем сборки', problems.length === 0, problems.join('; ')],
  ['уравнения уравнены (balanceOf), заряды в ионных сходятся, продукт стоит справа', unbalanced.length === 0, unbalanced.join(' ; ')],
  ['у реакций в растворе есть ionicFull и ionicNet', needIonic.every((o) => o.ionicFull && o.ionicNet), needIonic.filter((o) => !o.ionicNet).map((o) => o.id).join(',') || String(needIonic.length)],
  ['lattice "schema" ⇒ cn [null, null]', schemaCn.length === 0, schemaCn.join(',')],
  ['решётки, облики и цвета итога — из списков skeletons.json', badLattice.length + badHabit.length + badTint.length === 0, [...badLattice, ...badHabit, ...badTint].join(', ')],
  ['variants плана ⊂ skeletons.json', badVariant.length === 0, badVariant.join(',')],
  ['скелеты: 5–7 шагов, последний final, 30–45 с', skelBad.length === 0, skelBad.join('; ')],
  ['terms.json: правила компилируются и не запрещают словарь', reBad.length === 0 && preferred.length >= 150, reBad.join('; ') || 'терминов ' + preferred.length],
]
if (CHECK_ONLY) checks.push(['файлы на диске совпадают со сборкой', stale.length === 0, stale.join(', ')])
let ok = true
const SHOW = /^(числа|в группе|у реакций|terms)/
for (const [name, pass, info] of checks) { if (!pass) ok = false; console.log((pass ? 'OK   ' : 'FAIL ') + name + (info && (!pass || SHOW.test(name)) ? ' — ' + info : '')) }
const tbStat: Record<string, number> = {}
for (const o of out) { const k = o.textbook ? (o.textbook as { match: string }).match : 'null'; tbStat[k] = (tbStat[k] ?? 0) + 1 }
console.log('учебник:', JSON.stringify(tbStat))
const kinds: Record<string, number> = {}
for (const o of out) { const k = fin(o).kind; kinds[k] = (kinds[k] ?? 0) + 1 }
console.log('итоги:', JSON.stringify(kinds))
console.log('с пометками:', out.filter((o) => (o.flags as string[]).length).length, '· со сносками (notes):', out.filter((o) => o.notes).length, '· путь под вопросом:', out.filter((o) => (o.flags as string[]).some((f) => f.startsWith('путь:'))).map((o) => o.id).join(', ') || '—')
if (process.argv.includes('--eq')) for (const o of out) console.log(' ', o.id, '|', (o.equation as { text: string }).text, '|', (o.equation as { cond: string | null }).cond ?? '', o.ionicNet ? '| ' + o.ionicFull + ' | ' + o.ionicNet : '')
if (process.argv.includes('--notb')) console.log('без точного пути в учебнике:', out.filter((o) => !o.textbook || (o.textbook as { match: string }).match !== 'route').map((o) => o.id).join(', '))
if (!ok) process.exitCode = 1
if (!CHECK_ONLY && ok) {
  mkdirSync(OUT, { recursive: true })
  for (const [name, text] of Object.entries(serialize)) writeFileSync(`${OUT}/${name}`, text, 'utf8')
  console.log('записано: src/lab/formationSchool/plan/{plan.json, skeletons.json, terms.json}')
}
