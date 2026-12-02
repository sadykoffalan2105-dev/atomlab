/**
 * Проверка сценариев «Как образуется» по-школьному (CONTRACT §5): схема, три языка, длины, id ∈ каталог, формула =
 * формуле карточки, класс, баланс уравнения (код проекта: balanceOf), сохранение заряда, ионы и «отдано = принято»,
 * 5–7 шагов, 30–45 с, уникальность unique.text.ru, ссылки на шаги, генератор, актуальность реестра.
 *   npx tsx scripts/formation-school/validate.mts               — все scenarios/*.json
 *   npx tsx scripts/formation-school/validate.mts --ids a,b,c   — только эти
 *   npx tsx scripts/formation-school/validate.mts --dir <папка> — черновики из другой папки
 * Код выхода ≠ 0 при ошибках; предупреждения (⚠) проверку не роняют.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { CATALOG_TOP200 } from '../../src/data/catalog/catalogTop200'
import { familyOf } from '../../src/data/catalog/catalogFamilies'
import { compoundById } from '../../src/data/compounds'
import { balanceOf, equationSides, formulaComp } from '../../src/chemistry/formationEquation'
import { chargeOf, eqTokens } from '../../src/lab/formationSchool/engine/equation'
import { plainLen } from '../../src/lab/formationSchool/engine/richText'
import type { L10n, Scenario } from '../../src/lab/formationSchool/engine/types'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const MOD = path.join(ROOT, 'src/lab/formationSchool')
/** --dir <папка> — проверить черновики из другой папки (по умолчанию scenarios/ модуля) */
const DIR = (() => {
  const i = process.argv.indexOf('--dir')
  return i > 0 && process.argv[i + 1] ? path.resolve(process.argv[i + 1]) : path.join(MOD, 'scenarios')
})()

const ARCHETYPES = new Set([
  'simpleFromAtoms', 'covalentFromElements', 'ionicFromElements', 'exchangeSolution', 'neutralization', 'redox',
  'oxideToSalt', 'oxideWater', 'dehydration', 'decomposition', 'protonTransfer', 'hydration', 'network',
])
const CLASSES = new Set(['simple', 'oxide', 'base', 'acid', 'salt', 'binary'])
const STATES25 = new Set(['solid', 'liquid', 'gas', 'solution'])
const PHASES = new Set(['s', 'l', 'g', 'aq'])
const LIMITS = { titleRu: 32, titleOther: 40, textRu: 150, textOther: 200, chipRu: 40, stepsMin: 5, stepsMax: 7, durMin: 4, durMax: 8, totalMin: 30, totalMax: 45 }

const argIds = (() => {
  const i = process.argv.indexOf('--ids')
  return i > 0 && process.argv[i + 1] ? new Set(process.argv[i + 1].split(',').map((s) => s.trim()).filter(Boolean)) : null
})()

type Rep = { id: string; err: string[]; warn: string[]; info: string }
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

/** текст на трёх языках: все есть, только <b>, <sub>, <sup>, теги закрыты; длины */
function checkL10n(r: Rep, where: string, v: unknown, lim?: { ru: number; other: number; hard?: boolean }): v is L10n {
  if (!isObj(v)) { r.err.push(`${where}: нет текста на трёх языках`); return false }
  for (const lang of ['ru', 'uz', 'en'] as const) {
    const s = v[lang]
    if (typeof s !== 'string' || !s.trim()) { r.err.push(`${where}.${lang}: пусто`); continue }
    const bad = s.match(/<\/?(?!(?:b|sub|sup)>)[a-zA-Z][^>]*>/g)
    if (bad) r.err.push(`${where}.${lang}: запрещённые теги ${[...new Set(bad)].join(' ')}`)
    for (const tag of ['b', 'sub', 'sup']) {
      const o = (s.match(new RegExp(`<${tag}>`, 'g')) || []).length, c = (s.match(new RegExp(`</${tag}>`, 'g')) || []).length
      if (o !== c) r.err.push(`${where}.${lang}: не закрыт <${tag}>`)
    }
    const naked = s.replace(/<[^>]+>/g, ' ').match(/\b(?:[A-Z][a-z]?)+\d+[A-Za-z0-9()]*/g)?.filter((x) => /[A-Z][a-z]?\d/.test(x))
    if (naked?.length) r.warn.push(`${where}.${lang}: формулы обычными цифрами (${naked.slice(0, 3).join(', ')}) — нужны Unicode-индексы`)
    if (lim) {
      const n = plainLen(s), max = lang === 'ru' ? lim.ru : lim.other
      if (n > max) (lang === 'ru' && lim.hard !== false ? r.err : r.warn).push(`${where}.${lang}: ${n} знаков > ${max}`)
    }
  }
  if (v.ru === v.en && typeof v.ru === 'string' && /[а-яё]/i.test(v.ru)) r.err.push(`${where}.en: русский текст вместо английского`)
  if (v.ru === v.uz && typeof v.ru === 'string' && /[а-яё]/i.test(v.ru)) r.err.push(`${where}.uz: русский текст вместо узбекского`)
  if (typeof v.uz === 'string' && /[а-яё]/i.test(v.uz)) r.err.push(`${where}.uz: кириллица в узбекском (нужна латиница)`)
  if (typeof v.uz === 'string' && /[a-z]['`’‘](?=[a-z])/i.test(v.uz)) r.warn.push(`${where}.uz: апостроф вместо ʻ (oʻ, gʻ — U+02BB) или ʼ (U+02BC)`)
  return true
}

/** разложить формулу на ионы: n_i ≥ 1, Σ n_i·состав_i = состав, Σ n_i·заряд_i = 0 */
function ionSplit(formula: string, ions: string[]): number[] | null {
  const target = formulaComp(formula), keys = Object.keys(target)
  const comps = ions.map((f) => formulaComp(f)), qs = ions.map(chargeOf)
  const n = ions.map(() => 1)
  const MAX = 12
  for (;;) {
    let ok = qs.reduce((s, q, i) => s + q * n[i], 0) === 0
    if (ok) {
      const sum: Record<string, number> = {}
      comps.forEach((c, i) => { for (const [e, x] of Object.entries(c)) sum[e] = (sum[e] ?? 0) + x * n[i] })
      ok = Object.keys(sum).length === keys.length && keys.every((e) => sum[e] === target[e])
    }
    if (ok) return [...n]
    let k = 0
    while (k < n.length && n[k] === MAX) { n[k] = 1; k++ }
    if (k === n.length) return null
    n[k]++
  }
}

function validate(file: string, uniq: Map<string, string>): Rep {
  const id = path.basename(file, '.json')
  const r: Rep = { id, err: [], warn: [], info: '' }
  let sc: Scenario
  try { sc = JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { r.err.push('JSON не читается: ' + (e as Error).message); return r }
  if (!isObj(sc)) { r.err.push('не объект'); return r }
  // --- схема и каталог
  if (sc.v !== 1) r.err.push(`v = ${String(sc.v)}, нужна 1`)
  if (sc.id !== id) r.err.push(`id «${sc.id}» ≠ имени файла «${id}»`)
  const service = id.startsWith('__')
  const card = compoundById[id] as { formulaUnicode?: string } | undefined
  if (!service) {
    if (!CATALOG_TOP200.has(id)) r.err.push('id нет в CATALOG_TOP200_IDS')
    if (!card) r.err.push('нет карточки compoundById')
    else if (card.formulaUnicode !== sc.formula) r.err.push(`формула «${sc.formula}» ≠ формуле карточки «${card.formulaUnicode}»`)
    const fam = familyOf(id)
    if (!fam) r.err.push('нет в catalogFamilies')
    else if (fam.cls !== sc.cls) r.err.push(`cls «${sc.cls}» ≠ класса каталога «${fam.cls}»`)
  }
  if (!CLASSES.has(sc.cls)) r.err.push(`cls «${sc.cls}» не из ${[...CLASSES].join('|')}`)
  if (typeof sc.archetype !== 'string' || !ARCHETYPES.has(sc.archetype)) r.err.push(`архетип «${String(sc.archetype)}» не из CONTRACT §4`)
  checkL10n(r, 'name', sc.name)
  if (typeof sc.formula !== 'string' || !sc.formula) r.err.push('нет formula')
  else if (/\d/.test(sc.formula.replace(/^\d+/, ''))) r.err.push(`formula «${sc.formula}» — нужны Unicode-индексы`)
  if (sc.variant !== undefined && typeof sc.variant !== 'string') r.err.push('variant — не строка')
  if (sc.focus !== undefined && !isObj(sc.focus)) r.err.push('focus — не объект')
  if (sc.final !== undefined && (!isObj(sc.final) || typeof sc.final.kind !== 'string')) r.err.push('final.kind — нет')
  // --- шаги и время
  const steps = Array.isArray(sc.steps) ? sc.steps : []
  if (!Array.isArray(sc.steps)) r.err.push('нет steps')
  if (steps.length < LIMITS.stepsMin || steps.length > LIMITS.stepsMax) r.err.push(`шагов ${steps.length}, нужно ${LIMITS.stepsMin}–${LIMITS.stepsMax}`)
  const ids = new Set<string>()
  steps.forEach((s, i) => {
    const w = `steps[${i}]${s?.id ? ' ' + s.id : ''}`
    if (!isObj(s)) { r.err.push(`${w}: не объект`); return }
    if (typeof s.id !== 'string' || !/^[a-z][A-Za-z0-9_-]*$/.test(s.id)) r.err.push(`${w}: id «${String(s.id)}» (латиница, с маленькой буквы)`)
    else if (ids.has(s.id)) r.err.push(`${w}: повтор id`)
    else ids.add(s.id)
    if (!num(s.dur) || s.dur < LIMITS.durMin || s.dur > LIMITS.durMax) r.err.push(`${w}: dur ${String(s.dur)} вне ${LIMITS.durMin}–${LIMITS.durMax} с`)
    checkL10n(r, `${w}.title`, s.title, { ru: LIMITS.titleRu, other: LIMITS.titleOther })
    if (checkL10n(r, `${w}.text`, s.text, { ru: LIMITS.textRu, other: LIMITS.textOther })) {
      const sentences = (s.text.ru.replace(/<[^>]+>/g, '').match(/[.!?…](?=\s|$)/g) || []).length
      if (sentences > 2) r.warn.push(`${w}.text.ru: ${sentences} фраз (нужно одна-две)`)
    }
  })
  const last = steps[steps.length - 1]
  if (last && last.title?.ru !== 'Итог') r.err.push('последний шаг — не «Итог»')
  if (last && last.id !== 'final') r.warn.push(`id последнего шага «${last.id}» (принято «final»)`)
  const intro = sc.intro ?? 2.2
  if (!num(intro) || intro < 2 || intro > 2.5) r.err.push(`intro ${String(sc.intro)} вне 2–2,5 с`)
  const total = intro + steps.reduce((a, s) => a + (num(s?.dur) ? s.dur : 0), 0)
  if (total < LIMITS.totalMin - 1e-6 || total > LIMITS.totalMax + 1e-6) r.err.push(`длина ${total.toFixed(1)} с вне ${LIMITS.totalMin}–${LIMITS.totalMax} с`)
  const stepRef = (w: string, a: unknown): void => {
    if (!isObj(a) || typeof a.step !== 'string' || !ids.has(a.step)) r.err.push(`${w}: нет шага «${isObj(a) ? String(a.step) : '?'}»`)
    else if (a.at !== undefined && !num(a.at)) r.err.push(`${w}: at — не число`)
  }
  // --- уравнение
  const eq = sc.equation
  if (!isObj(eq) || typeof eq.text !== 'string') r.err.push('нет equation.text')
  else {
    if (eq.cond !== null && typeof eq.cond !== 'string') r.err.push('equation.cond — строка или null')
    const toks = eqTokens(eq.text), arrows = toks.filter((x) => x.kind === 'arr').length
    if (arrows !== 1) r.err.push(`в уравнении стрелок ${arrows}`)
    const sides = equationSides(eq.text.replace(/[↓↑]/g, ''))
    if (!sides) r.err.push(`уравнение не разбирается: «${eq.text}»`)
    else {
      const d = balanceOf(eq.text.replace(/[↓↑]/g, ''))
      if (!d || Object.keys(d).length) r.err.push(`уравнение не уравнено: ${JSON.stringify(d)} (слева − справа)`)
      const q = (side: [number, string][]): number => side.reduce((s, [k, f]) => s + k * chargeOf(f), 0)
      if (q(sides.left) !== q(sides.right)) r.err.push(`заряд не сохраняется: слева ${q(sides.left)}, справа ${q(sides.right)}`)
      const same = (side: [number, string][], list: unknown, w: string): void => {
        if (!Array.isArray(list)) { r.err.push(`нет ${w}`); return }
        const a = side.map(([k, f]) => `${k} ${f}`).join(' + '), b = list.map((x) => `${(x as { n?: number })?.n ?? '?'} ${(x as { f?: string })?.f ?? '?'}`).join(' + ')
        if (a !== b) r.err.push(`${w} (${b}) ≠ уравнению (${a})`)
        list.forEach((x, i) => {
          const s = x as { state?: string; label?: unknown }
          if (s.state !== undefined && !PHASES.has(s.state)) r.err.push(`${w}[${i}].state «${s.state}» не из s|l|g|aq`)
          if (s.label !== undefined) checkL10n(r, `${w}[${i}].label`, s.label, { ru: 40, other: 48, hard: false })
        })
      }
      same(sides.left, sc.reactants, 'reactants'); same(sides.right, sc.products, 'products')
      if (!service && sc.formula && !sides.right.some(([, f]) => f.replace(/[↓↑]/g, '') === sc.formula)) r.err.push(`среди продуктов нет ${sc.formula}`)
    }
    if (eq.on !== undefined) {
      if (!Array.isArray(eq.on) || eq.on.length !== toks.length) r.err.push(`equation.on: нужно ${toks.length} моментов (по токенам)`)
      else eq.on.forEach((a, i) => stepRef(`equation.on[${i}]`, a))
    }
    if (eq.arrow !== undefined) stepRef('equation.arrow', eq.arrow)
    if (eq.final !== undefined) stepRef('equation.final', eq.final)
  }
  // --- ярлыки, сноски, подписи
  ;(Array.isArray(sc.chips) ? sc.chips : []).forEach((c, i) => {
    stepRef(`chips[${i}]`, c)
    checkL10n(r, `chips[${i}].text`, c?.text, { ru: LIMITS.chipRu, other: 48, hard: false })
  })
  if (Array.isArray(sc.chips) && sc.chips.length > 4) r.warn.push(`ярлыков ${sc.chips.length} — много для правой колонки`)
  ;(Array.isArray(sc.notes) ? sc.notes : []).forEach((n, i) => {
    if (!Array.isArray(n?.steps) || !n.steps.length || n.steps.some((s) => !ids.has(s))) r.err.push(`notes[${i}].steps: неизвестные шаги`)
    else {
      const order = n.steps.map((s) => steps.findIndex((x) => x.id === s))
      if (order.some((v, k) => k > 0 && v < order[k - 1])) r.err.push(`notes[${i}].steps: не по порядку`)
    }
    checkL10n(r, `notes[${i}].text`, n?.text, { ru: 90, other: 110, hard: false })
  })
  if (sc.labels !== undefined) {
    if (!isObj(sc.labels)) r.err.push('labels — не объект')
    else for (const [k, v] of Object.entries(sc.labels)) checkL10n(r, `labels.${k}`, v)
  }
  // --- факты, уникальность, учебник
  if (sc.facts !== undefined) {
    if (sc.facts.state25 !== undefined && !STATES25.has(sc.facts.state25)) r.err.push(`facts.state25 «${sc.facts.state25}» не из solid|liquid|gas|solution`)
    if (sc.facts.color !== undefined) checkL10n(r, 'facts.color', sc.facts.color)
  } else r.warn.push('нет facts')
  if (!isObj(sc.unique) || typeof sc.unique.beat !== 'string' || !sc.unique.beat) r.err.push('нет unique.beat')
  if (checkL10n(r, 'unique.text', sc.unique?.text, { ru: 150, other: 200, hard: false })) {
    const key = sc.unique.text.ru.trim().toLowerCase()
    const other = uniq.get(key)
    if (other) r.err.push(`unique.text.ru дословно как у ${other}`)
    else uniq.set(key, id)
  }
  if (sc.textbook !== undefined && (!num(sc.textbook.grade) || sc.textbook.grade < 7 || sc.textbook.grade > 11)) r.err.push('textbook.grade вне 7–11')
  // --- проверки химии: ионы, электроны
  const ch = sc.checks
  if (ch !== undefined && !isObj(ch)) r.err.push('checks — не объект')
  else if (ch) {
    let split: number[] | null = null
    if (ch.ions !== undefined) {
      if (!Array.isArray(ch.ions) || !ch.ions.every((x) => typeof x === 'string')) r.err.push('checks.ions — список строк')
      else {
        split = ionSplit(sc.formula, ch.ions)
        if (!split) r.err.push(`ионы ${ch.ions.join(', ')} не складываются в ${sc.formula} с нулевым зарядом`)
        else r.info += ` ионы ${ch.ions.map((f, i) => (split![i] > 1 ? split![i] : '') + f).join(' + ')}`
      }
    }
    if (ch.electronsTransferred !== undefined) {
      if (!num(ch.electronsTransferred) || ch.electronsTransferred < 0 || !Number.isInteger(ch.electronsTransferred)) r.err.push('checks.electronsTransferred — целое ≥ 0')
      else if (sc.archetype === 'ionicFromElements' && split && Array.isArray(ch.ions)) {
        const per = ch.ions.reduce((s, f, i) => s + Math.max(0, chargeOf(f)) * split![i], 0)
        const prod = (Array.isArray(sc.products) ? sc.products : []).find((p) => p.f === sc.formula)?.n ?? 1
        if (per * prod !== ch.electronsTransferred) r.err.push(`отдано e⁻ ${ch.electronsTransferred} ≠ ${prod} × ${per} (заряды катионов по уравнению)`)
      }
    }
    if (ch.cn !== undefined) {
      const cn = Array.isArray(ch.cn) ? ch.cn : [ch.cn]
      if (!cn.every((x) => num(x) && x > 0 && Number.isInteger(x))) r.err.push('checks.cn — целые > 0')
    }
  }
  // --- генератор
  const scene = fs.existsSync(path.join(MOD, 'scenes', id + '.ts')), arch = fs.existsSync(path.join(MOD, 'archetypes', `${sc.archetype}.ts`))
  if (!scene && !arch) r.warn.push(`нет генератора: ни scenes/${id}.ts, ни archetypes/${sc.archetype}.ts`)
  r.info = `${total.toFixed(1)} с, ${steps.length} шагов, ${sc.archetype}${scene ? ` (scenes/${id}.ts)` : arch ? '' : ' (нет генератора)'}` + r.info
  return r
}

// ---------------------------------------------------------------- запуск
const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith('.json') && (!f.startsWith('_') || f.startsWith('__'))).sort() : []
const picked = files.filter((f) => !argIds || argIds.has(path.basename(f, '.json')))
if (argIds) for (const id of argIds) if (!files.includes(id + '.json')) console.log(`✗ ${id} — нет scenarios/${id}.json`)
// уникальность считаем по всем сценариям, даже если проверяем только часть
const uniq = new Map<string, string>()
const reps: Rep[] = []
for (const f of files) {
  const rep = validate(path.join(DIR, f), uniq)
  if (picked.includes(f)) reps.push(rep)
}
let nErr = argIds ? [...argIds].filter((id) => !files.includes(id + '.json')).length : 0, nWarn = 0
for (const r of reps) {
  console.log(`${r.err.length ? '✗' : '✓'} ${r.id} — ${r.info}`)
  for (const e of r.err) console.log(`    ✗ ${e}`)
  for (const w of r.warn) console.log(`    ⚠ ${w}`)
  nErr += r.err.length; nWarn += r.warn.length
}
// реестр
try {
  const { buildRegistry } = (await import(pathToFileURL(path.join(ROOT, 'scripts/formation-school/gen-registry.mjs')).href)) as { buildRegistry: () => { text: string } }
  const cur = fs.readFileSync(path.join(MOD, 'registry.gen.ts'), 'utf8')
  if (cur !== buildRegistry().text) { console.log('⚠ registry.gen.ts устарел — node scripts/formation-school/gen-registry.mjs'); nWarn++ }
} catch (e) {
  console.log('⚠ реестр не проверен: ' + (e as Error).message); nWarn++
}
console.log(`\nсценариев ${reps.length}, ошибок ${nErr}, предупреждений ${nWarn}`)
process.exit(nErr ? 1 : 0)

