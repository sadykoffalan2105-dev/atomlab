// Ядро валидатора сценариев «Как образуется» по-школьному. Источники правил: CONTRACT.md §1–5, director.md §1–3,
// машинный план src/lab/formationSchool/plan/{plan.json, skeletons.json, terms.json} (пишет только сборщик плана).
// Проверяет: схему и каталог, тексты (три языка, длины, теги, запреты terms.json), уравнение (balanceOf + заряды),
// скелет архетипа (id и порядок шагов, dur ± durTolerance с durBy, сумма), сверку с plan.json, focus (lib/focus.mts),
// итог (виды, решётки, облики, цвета, «schema» ⇒ cn null, ионы), ярлыки и сноски, уникальность unique.text.ru и beat.
// CLI — scripts/formation-school/validate.mts; самопроверка — lib/validate.selftest.mts.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CATALOG_TOP200 } from '../../../src/data/catalog/catalogTop200'
import { familyOf } from '../../../src/data/catalog/catalogFamilies'
import { compoundById } from '../../../src/data/compounds'
import { FORMATION_SCRIPTS } from '../../../src/chemistry/formationScripts'
import { chargeOf, eqTokens } from '../../../src/lab/formationSchool/engine/equation'
import { plainLen } from '../../../src/lab/formationSchool/engine/richText'
import { balanceProblem, coefIn, compOf, composeProblem, sideText, sidesOf, type Side } from './chem.mts'
import { checkFocus, checkTints } from './focus.mts'
import { err, int, isObj, newRep, num, objs, show, str, warn, type O, type Rep } from './report.mts'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
export const MOD = path.join(ROOT, 'src/lab/formationSchool')

// ---------------------------------------------------------------- план режиссёра
type SkStep = { id: string; dur: number; optional: boolean; durBy?: Record<string, number> }
type Skeleton = { steps: SkStep[]; focusRequired: string[]; focusOptional: string[]; finalKinds: string[]; variants: string[] }
type Skeletons = {
  durTolerance: number; totalRange: [number, number]; intro: number; chips: number
  archetypes: Record<string, Skeleton>; finalKinds: string[]; lattices: string[]; habits: string[]; tints: string[]
  stepExceptions: Record<string, string>
}
type PlanEntry = {
  id: string; formula: string; archetype: string; variant: string
  equation: { text: string; cond: string | null }; ionicFull?: string; ionicNet?: string
  unique: { ru: string; beat: string }; final: O & { kind: string }
  textbook: { grade: number; section?: string; page?: number } | null; flags: string[]
}
type Rule = { lang: string; re: RegExp; good: string; why: string }
export type Plan = { entries: Map<string, PlanEntry>; sk: Skeletons; rules: Rule[]; beatOwner: Map<string, string>; tints: Set<string> }

/** читает plan.json, skeletons.json, terms.json (ошибка чтения — исключение: без плана проверять нечего) */
export function loadPlan(): Plan {
  const read = (f: string): unknown => JSON.parse(fs.readFileSync(path.join(MOD, 'plan', f), 'utf8'))
  const list = read('plan.json') as PlanEntry[]
  const sk = read('skeletons.json') as Skeletons
  const terms = read('terms.json') as { forbidden: { lang: string; re: string; flags?: string; good: string; why: string }[] }
  return {
    entries: new Map(list.map((p) => [p.id, p])),
    sk,
    // флаги по director §1 — "iu"; правило может задать свои ("u" — с учётом регистра, чтобы 2S²⁻ не путать с 2s²)
    rules: terms.forbidden.map((t) => ({ lang: t.lang, re: new RegExp(t.re, t.flags ?? 'iu'), good: t.good, why: t.why })),
    beatOwner: new Map(list.map((p) => [p.unique.beat, p.id])),
    tints: new Set(sk.tints),
  }
}

const ARCHETYPES = new Set([
  'simpleFromAtoms', 'covalentFromElements', 'ionicFromElements', 'exchangeSolution', 'neutralization', 'redox',
  'oxideToSalt', 'oxideWater', 'dehydration', 'decomposition', 'protonTransfer', 'hydration', 'network',
])
const CLASSES = new Set(['simple', 'oxide', 'base', 'acid', 'salt', 'binary'])
const STATES25 = new Set(['solid', 'liquid', 'gas', 'solution'])
const PHASES = new Set(['s', 'l', 'g', 'aq'])
/** director.md §1: заголовок ≤ 32 (RU), текст ≤ 150 (RU), UZ / EN — не больше 170 */
const LIMITS = { titleRu: 32, titleOther: 40, textRu: 150, textOther: 170, chipRu: 40, stepsMin: 5, stepsMax: 7, durMin: 4, durMax: 8 }
const LANGS = ['ru', 'uz', 'en'] as const
const norm = (s: unknown): unknown => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : s)
const same = (a: unknown, b: unknown): boolean => JSON.stringify(norm(a ?? null)) === JSON.stringify(norm(b ?? null))
const stripTags = (s: string): string => s.replace(/<[^>]+>/g, '')

// ---------------------------------------------------------------- тексты
/** текст на трёх языках: все есть, только <b>, <sub>, <sup>, теги закрыты; длины */
function checkL10n(r: Rep, where: string, v: unknown, lim?: { ru: number; other: number; hard?: boolean }): v is Record<'ru' | 'uz' | 'en', string> {
  if (!isObj(v)) { err(r, 'l10n', `${where}: нет текста на трёх языках`); return false }
  let ok = true
  for (const lang of LANGS) {
    const s = v[lang]
    if (typeof s !== 'string' || !s.trim()) { err(r, 'l10n', `${where}.${lang}: пусто`); ok = false; continue }
    const bad = s.match(/<\/?(?!(?:b|sub|sup)>)[a-zA-Z][^>]*>/g)
    if (bad) err(r, 'l10n', `${where}.${lang}: запрещённые теги ${[...new Set(bad)].join(' ')}`)
    for (const tag of ['b', 'sub', 'sup']) {
      const o = (s.match(new RegExp(`<${tag}>`, 'g')) || []).length, c = (s.match(new RegExp(`</${tag}>`, 'g')) || []).length
      if (o !== c) err(r, 'l10n', `${where}.${lang}: не закрыт <${tag}>`)
    }
    const naked = s.replace(/<[^>]+>/g, ' ').match(/\b(?:[A-Z][a-z]?)+\d+[A-Za-z0-9()]*/g)?.filter((x) => /[A-Z][a-z]?\d/.test(x))
    if (naked?.length) warn(r, 'l10n', `${where}.${lang}: формулы обычными цифрами (${naked.slice(0, 3).join(', ')}) — нужны Unicode-индексы`)
    if (lim) {
      const n = plainLen(s), max = lang === 'ru' ? lim.ru : lim.other
      if (n > max) (lang === 'ru' && lim.hard !== false ? err : warn)(r, 'length', `${where}.${lang}: ${n} знаков > ${max}`)
    }
  }
  if (!ok) return false
  if (v.ru === v.en && /[а-яё]/i.test(String(v.ru))) err(r, 'l10n', `${where}.en: русский текст вместо английского`)
  if (v.ru === v.uz && /[а-яё]/i.test(String(v.ru))) err(r, 'l10n', `${where}.uz: русский текст вместо узбекского`)
  if (/[a-fh-np-z]['`’‘](?=[a-z])/i.test(String(v.uz))) warn(r, 'l10n', `${where}.uz: апостроф — нужен знак ʼ (U+02BC)`)
  return true
}
/** все тексты {ru, uz, en} сценария */
function eachL10n(x: unknown, p: string, cb: (v: O, p: string) => void): void {
  if (Array.isArray(x)) x.forEach((v, i) => eachL10n(v, `${p}[${i}]`, cb))
  else if (isObj(x)) {
    if (LANGS.some((k) => typeof x[k] === 'string')) { cb(x, p); return }
    for (const [k, v] of Object.entries(x)) eachL10n(v, p ? `${p}.${k}` : k, cb)
  }
}
/** запреты terms.json → forbidden: по языку, any — все языки; теги снимаются */
function checkTerms(r: Rep, sc: O, rules: Rule[]): void {
  eachL10n(sc, '', (v, p) => {
    for (const lang of LANGS) {
      const s = v[lang]
      if (typeof s !== 'string') continue
      const plain = stripTags(s), hit = new Set<string>()
      for (const t of rules) {
        if (t.lang !== lang && t.lang !== 'any') continue
        const m = t.re.exec(plain)
        if (!m || hit.has(m[0].toLowerCase())) continue // одно и то же место ловят два правила — сказать один раз
        hit.add(m[0].toLowerCase())
        err(r, 'terms', `${p}.${lang}: «${m[0]}» — пишем «${t.good}» (${t.why})`)
      }
    }
  })
}

// ---------------------------------------------------------------- скелет
const atomCount = (f: string): number => Object.values(compOf(f)).reduce((a, b) => a + b, 0)
/** значение для ключа durBy: e — focus.electrons, protons — focus.protons, pairs — число общих пар */
function durValue(key: string, sc: O): number | null {
  const f = isObj(sc.focus) ? sc.focus : {}
  if (key === 'e') return num(f.electrons) ? f.electrons : null
  if (key === 'protons') return num(f.protons) ? f.protons : null
  if (Array.isArray(f.pairs)) return objs(f.pairs).reduce((s, p) => s + (num(p.order) ? p.order : 0) * (num(p.count) ? p.count : 0), 0)
  if (Array.isArray(f.bonds)) return f.bonds.reduce((s: number, b: unknown) => s + (Array.isArray(b) && num(b[2]) ? b[2] : 0), 0)
  return null
}
/** длительность шага по скелету: dur, или самое большое из подходящих durBy (нужна и генераторам сценариев) */
export function expectedDur(r: Rep, ks: SkStep, sc: O): number {
  const hit: number[] = []
  for (const [key, v] of Object.entries(ks.durBy ?? {})) {
    const vm = /^variant:(.+)$/.exec(key)
    if (vm) { if (sc.variant === vm[1]) hit.push(v); continue }
    const m = /^(e|pairs|protons)(:|>=|<=|>|<)(\d+(?:\.\d+)?)$/.exec(key)
    if (!m) { warn(r, 'skeleton', `durBy «${key}» в skeletons.json не читается`); continue }
    const x = durValue(m[1], sc), y = Number(m[3])
    if (x === null) continue
    if ((m[2] === ':' && x === y) || (m[2] === '>=' && x >= y) || (m[2] === '<=' && x <= y) || (m[2] === '>' && x > y) || (m[2] === '<' && x < y)) hit.push(v)
  }
  // ionicFromElements: transfer 8 с и при трёх и более атомах в формульной единице (director §3.3)
  if (sc.archetype === 'ionicFromElements' && ks.id === 'transfer' && typeof sc.formula === 'string' && atomCount(sc.formula) >= 3) hit.push(8)
  return hit.length ? Math.max(...hit) : ks.dur
}
function checkSkeleton(r: Rep, sc: O, steps: O[], plan: Plan): void {
  const sk = plan.sk.archetypes[String(sc.archetype)]
  if (!sk) return
  const id = String(sc.id)
  if (plan.sk.stepExceptions[id]) { r.info += ' · шаги — исключение stepExceptions'; return }
  const ids = steps.map((s) => String(s.id)), kIds = sk.steps.map((s) => s.id)
  let last = -1, ordered = true
  for (const s of ids) {
    const k = kIds.indexOf(s)
    if (k < 0) { err(r, 'skeleton', `шаг «${s}» не из скелета ${String(sc.archetype)}: ${kIds.join(' → ')}`); continue }
    if (k < last) ordered = false
    last = Math.max(last, k)
  }
  if (!ordered) err(r, 'skeleton', `порядок шагов ${ids.join(' → ')} ≠ скелету ${kIds.join(' → ')}`)
  for (const s of sk.steps) if (!s.optional && !ids.includes(s.id)) err(r, 'skeleton', `нет шага «${s.id}» — обязательный в скелете ${String(sc.archetype)}`)
  for (const st of steps) {
    const ks = sk.steps.find((x) => x.id === st.id)
    if (!ks || !num(st.dur)) continue
    const want = expectedDur(r, ks, sc)
    if (Math.abs(st.dur - want) > plan.sk.durTolerance + 1e-9) err(r, 'skeleton.dur', `шаг «${ks.id}»: dur ${st.dur} с, по скелету ${want} ± ${plan.sk.durTolerance} с`)
  }
}

// ---------------------------------------------------------------- сверка с планом
/** ionicFull / ionicNet сценария: по director §3.0 — в focus; на верхнем уровне тоже читаем */
function ionicOf(r: Rep, sc: O): { full: string | null; net: string | null } {
  const f = isObj(sc.focus) ? sc.focus : {}
  const pick = (k: 'ionicFull' | 'ionicNet'): string | null => {
    if (sc[k] !== undefined) warn(r, 'schema', `${k} на верхнем уровне — по director §3.0 он в focus`)
    const v = f[k] ?? sc[k] ?? null
    if (v !== null && typeof v !== 'string') { err(r, 'ionic', `${k} — строка или null`); return null }
    return v as string | null
  }
  return { full: pick('ionicFull'), net: pick('ionicNet') }
}
function checkPlan(r: Rep, sc: O, p: PlanEntry, io: { full: string | null; net: string | null }): void {
  const dev = str(sc.planDeviation) ? sc.planDeviation.trim() : null
  if (sc.planDeviation !== undefined && !dev) err(r, 'schema', 'planDeviation — непустая строка: почему сценарий отступает от плана')
  let n = 0
  const diff = (code: string, what: string, a: unknown, b: unknown): void => {
    if (same(a, b)) return
    n++
    const msg = `${what}: в сценарии ${show(a)}, в плане ${show(b)}`
    if (dev) warn(r, code, `${msg} (planDeviation: ${dev})`)
    else err(r, code, msg)
  }
  const eq = isObj(sc.equation) ? sc.equation : {}
  const fin = isObj(sc.final) ? sc.final : {}
  diff('plan.archetype', 'archetype', sc.archetype, p.archetype)
  diff('plan.variant', 'variant', sc.variant, p.variant)
  diff('plan.equation', 'equation.text', eq.text, p.equation.text)
  diff('plan.equation', 'equation.cond', eq.cond, p.equation.cond)
  for (const k of ['kind', 'lattice', 'cn', 'habit', 'tint']) diff('plan.final', `final.${k}`, fin[k], p.final[k])
  for (const [k, a, b] of [['ionicFull', io.full, p.ionicFull], ['ionicNet', io.net, p.ionicNet]] as const) {
    if (a && b) diff('plan.ionic', k, a, b)
    else if (a && !b) diff('plan.ionic', k, a, undefined)
    else if (!a && b) warn(r, 'plan.ionic', `в плане есть ${k} — перенести в focus без изменений (director §3.0): ${b}`)
  }
  for (const [k, v] of Object.entries(p.final)) if (!['kind', 'lattice', 'cn', 'habit', 'tint'].includes(k) && fin[k] === undefined) warn(r, 'plan.final', `final.${k} есть в плане (${show(v)}), в сценарии нет`)
  const u = isObj(sc.unique) ? sc.unique : {}
  if (str(u.beat) && u.beat !== p.unique.beat) warn(r, 'plan.beat', `unique.beat «${u.beat}» ≠ плану «${p.unique.beat}»`)
  const tb = sc.textbook
  if (isObj(tb)) {
    if (!p.textbook) warn(r, 'plan.textbook', 'в плане textbook: null — ссылку на учебник не выдумывать, поле null (director §4.5)')
    else for (const k of ['grade', 'section', 'page'] as const) if (tb[k] !== undefined && !same(tb[k], p.textbook[k])) warn(r, 'plan.textbook', `textbook.${k} ${show(tb[k])} ≠ плану ${show(p.textbook[k])}`)
  }
  if (dev && !n) warn(r, 'plan', 'planDeviation есть, а расхождений с планом нет — убрать поле')
}

// ---------------------------------------------------------------- итог
function checkFinal(r: Rep, sc: O, plan: Plan): void {
  const fin = sc.final
  if (!isObj(fin) || typeof fin.kind !== 'string') { err(r, 'final', 'нет final.kind'); return }
  const sk = plan.sk.archetypes[String(sc.archetype)]
  if (!plan.sk.finalKinds.includes(fin.kind)) err(r, 'final', `final.kind «${fin.kind}» не из ${plan.sk.finalKinds.join(' | ')}`)
  else if (sk && !sk.finalKinds.includes(fin.kind)) err(r, 'final', `final.kind «${fin.kind}» не для ${String(sc.archetype)} (${sk.finalKinds.join(' | ')})`)
  if (fin.lattice !== undefined && !plan.sk.lattices.includes(String(fin.lattice))) err(r, 'final', `final.lattice «${String(fin.lattice)}» не из skeletons.json → lattices`)
  if (fin.habit !== undefined && !plan.sk.habits.includes(String(fin.habit))) err(r, 'final', `final.habit «${String(fin.habit)}» не из ${plan.sk.habits.join(' | ')}`)
  if (fin.cn !== undefined && fin.cn !== null) {
    if (!Array.isArray(fin.cn) || fin.cn.length !== 2 || !fin.cn.every((x: unknown) => x === null || int(x, 1))) err(r, 'final.cn', `final.cn ${JSON.stringify(fin.cn)} — нужно [у катиона, у аниона]: целые > 0 или null`)
    else if (fin.lattice === 'schema' && fin.cn.some((x: unknown) => x !== null)) err(r, 'final.cn', `lattice "schema" ⇒ cn [null, null], а не ${JSON.stringify(fin.cn)} (CONTRACT §4.1)`)
  }
  if (Array.isArray(fin.ions) && typeof sc.formula === 'string' && (fin.kind === 'ionicLattice' || fin.kind === 'hydrate')) {
    const target = fin.kind === 'hydrate' ? sc.formula.split('·').filter((x) => !/^\d*H₂O$/.test(x)).join('·') : sc.formula
    const p = composeProblem(objs(fin.ions).map((o) => ({ f: String(o.f), n: int(o.n, 1) ? o.n : 1 })), target, 1)
    if (p) err(r, 'final.ions', `final.ions: ${p}`)
  }
  checkTints(r, fin, 'final', plan.tints, 'final.tint')
}

// ---------------------------------------------------------------- один сценарий
export type Seen = { text: Map<string, string>; beat: Map<string, string> }

export function validateScenario(file: string, plan: Plan, seen: Seen): Rep {
  const id = path.basename(file, '.json')
  const r = newRep(id)
  let sc: O
  try { sc = JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { err(r, 'json', 'JSON не читается: ' + (e as Error).message); return r }
  if (!isObj(sc)) { err(r, 'json', 'не объект'); return r }
  try { validateObject(r, id, sc, plan, seen) } catch (e) { err(r, 'crash', `валидатор упал: ${(e as Error).stack?.split('\n').slice(0, 2).join(' ')}`) }
  return r
}

function validateObject(r: Rep, id: string, sc: O, plan: Plan, seen: Seen): void {
  const service = id.startsWith('__')
  const formula = typeof sc.formula === 'string' ? sc.formula : ''
  // --- схема и каталог
  if (sc.v !== 1) err(r, 'schema', `v = ${String(sc.v)}, нужна 1`)
  if (sc.id !== id) err(r, 'schema', `id «${String(sc.id)}» ≠ имени файла «${id}»`)
  if (!service) {
    const card = compoundById[id] as { formulaUnicode?: string } | undefined
    if (!CATALOG_TOP200.has(id)) err(r, 'catalog', 'id нет в CATALOG_TOP200_IDS')
    if (!card) err(r, 'catalog', 'нет карточки compoundById')
    else if (card.formulaUnicode !== formula) err(r, 'catalog', `формула «${formula}» ≠ формуле карточки «${card.formulaUnicode}»`)
    const fam = familyOf(id)
    if (!fam) err(r, 'catalog', 'нет в catalogFamilies')
    else if (fam.cls !== sc.cls) err(r, 'catalog', `cls «${String(sc.cls)}» ≠ класса каталога «${fam.cls}»`)
  }
  if (!CLASSES.has(String(sc.cls))) err(r, 'schema', `cls «${String(sc.cls)}» не из ${[...CLASSES].join('|')}`)
  const arche = typeof sc.archetype === 'string' && ARCHETYPES.has(sc.archetype) ? sc.archetype : null
  if (!arche) err(r, 'schema', `архетип «${String(sc.archetype)}» не из CONTRACT §4`)
  const sk = arche ? plan.sk.archetypes[arche] : undefined
  checkL10n(r, 'name', sc.name)
  if (!formula) err(r, 'schema', 'нет formula')
  else if (/\d/.test(formula.replace(/(^|·)\d+/g, '$1'))) err(r, 'schema', `formula «${formula}» — нужны Unicode-индексы`)
  if (sc.variant !== undefined && typeof sc.variant !== 'string') err(r, 'schema', 'variant — не строка')
  else if (sk && !sk.variants.includes(String(sc.variant))) err(r, 'variant', `variant «${String(sc.variant)}» не из skeletons.json → ${arche}.variants`)
  if (sc.focus !== undefined && !isObj(sc.focus)) err(r, 'schema', 'focus — не объект')
  // --- шаги и время
  const rawSteps = Array.isArray(sc.steps) ? sc.steps : []
  if (!Array.isArray(sc.steps)) err(r, 'schema', 'нет steps')
  const steps = rawSteps.filter(isObj)
  if (rawSteps.length < LIMITS.stepsMin || rawSteps.length > LIMITS.stepsMax) err(r, 'steps', `шагов ${rawSteps.length}, нужно ${LIMITS.stepsMin}–${LIMITS.stepsMax}`)
  const ids = new Set<string>()
  rawSteps.forEach((s: unknown, i: number) => {
    const w = `steps[${i}]${isObj(s) && s.id ? ' ' + String(s.id) : ''}`
    if (!isObj(s)) { err(r, 'schema', `${w}: не объект`); return }
    if (typeof s.id !== 'string' || !/^[a-z][A-Za-z0-9_-]*$/.test(s.id)) err(r, 'schema', `${w}: id «${String(s.id)}» (латиница, с маленькой буквы)`)
    else if (ids.has(s.id)) err(r, 'schema', `${w}: повтор id`)
    else ids.add(s.id)
    if (!num(s.dur) || s.dur < LIMITS.durMin || s.dur > LIMITS.durMax) err(r, 'steps', `${w}: dur ${String(s.dur)} вне ${LIMITS.durMin}–${LIMITS.durMax} с`)
    if (checkL10n(r, `${w}.title`, s.title, { ru: LIMITS.titleRu, other: LIMITS.titleOther })) {
      for (const lang of LANGS) if (/\.\s*$/.test(stripTags(s.title[lang]))) warn(r, 'style', `${w}.title.${lang}: заголовок без точки (director §1)`)
    }
    if (checkL10n(r, `${w}.text`, s.text, { ru: LIMITS.textRu, other: LIMITS.textOther })) {
      const sentences = (stripTags(s.text.ru).match(/[.!?…](?=\s|$)/g) || []).length
      if (sentences > 2) warn(r, 'style', `${w}.text.ru: ${sentences} фраз (нужно одна-две)`)
      // director §1: не больше одного <b> и одной формулы с индексами (по RU — переводы повторяют его)
      if ((s.text.ru.match(/<b>/g) || []).length > 1) warn(r, 'style', `${w}.text.ru: больше одного выделения <b> (director §1)`)
      const forms = [...new Set(stripTags(s.text.ru).match(/[^\s,.;:()«»—]*[₀-₉][^\s,.;:()«»—]*/g) || [])]
      if (forms.length > 1) warn(r, 'style', `${w}.text.ru: формул с индексами ${forms.length} (${forms.slice(0, 3).join(', ')}) — по director §1 не больше одной`)
    }
  })
  const last = steps[steps.length - 1]
  if (last && (!isObj(last.title) || last.title.ru !== 'Итог')) err(r, 'steps', 'последний шаг — не «Итог»')
  const intro = sc.intro ?? plan.sk.intro
  if (!num(intro) || intro < 2 || intro > 2.5) err(r, 'steps', `intro ${String(sc.intro)} вне 2–2,5 с`)
  const total = (num(intro) ? intro : 0) + steps.reduce((a, s) => a + (num(s.dur) ? s.dur : 0), 0)
  const [tMin, tMax] = plan.sk.totalRange
  if (total < tMin - 1e-6 || total > tMax + 1e-6) err(r, 'total', `длина ${total.toFixed(1)} с вне ${tMin}–${tMax} с`)
  if (sk && !service) checkSkeleton(r, sc, steps, plan)
  const stepRef = (w: string, a: unknown, code = 'steps'): void => {
    if (!isObj(a) || typeof a.step !== 'string' || !ids.has(a.step)) err(r, code, `${w}: нет шага «${isObj(a) ? String(a.step) : '?'}»`)
    else if (a.at !== undefined && !num(a.at)) err(r, code, `${w}: at — не число`)
  }
  // --- уравнение
  const eq = sc.equation
  let sides: { left: Side; right: Side } | null = null
  if (!isObj(eq) || typeof eq.text !== 'string') err(r, 'equation', 'нет equation.text')
  else {
    if (eq.cond !== null && typeof eq.cond !== 'string') err(r, 'equation', 'equation.cond — строка или null')
    const toks = eqTokens(eq.text), arrows = toks.filter((x) => x.kind === 'arr').length
    if (arrows !== 1) err(r, 'equation', `в уравнении стрелок ${arrows}`)
    sides = sidesOf(eq.text)
    if (!sides) err(r, 'equation', `уравнение не разбирается: «${eq.text}»`)
    else {
      const p = balanceProblem(eq.text)
      if (p) err(r, 'equation', `уравнение: ${p}`)
      const sameSide = (side: Side, list: unknown, w: string): void => {
        if (!Array.isArray(list)) { err(r, 'equation', `нет ${w}`); return }
        const a = side.map(([k, f]) => `${k} ${f}`).join(' + '), b = list.map((x) => (isObj(x) ? `${String(x.n ?? '?')} ${String(x.f ?? '?')}` : '?')).join(' + ')
        if (a !== b) err(r, 'equation', `${w} (${b}) ≠ уравнению (${a})`)
        list.forEach((x: unknown, i: number) => {
          if (!isObj(x)) return
          if (x.state !== undefined && !PHASES.has(String(x.state))) err(r, 'schema', `${w}[${i}].state «${String(x.state)}» не из s|l|g|aq`)
          if (x.label !== undefined) checkL10n(r, `${w}[${i}].label`, x.label, { ru: 40, other: 48, hard: false })
        })
      }
      sameSide(sides.left, sc.reactants, 'reactants')
      sameSide(sides.right, sc.products, 'products')
      if (!service && formula && !coefIn(sides.right, formula)) err(r, 'equation', `среди продуктов нет ${formula}`)
    }
    if (eq.on !== undefined) {
      if (!Array.isArray(eq.on) || eq.on.length !== toks.length) err(r, 'equation', `equation.on: нужно ${toks.length} моментов (по токенам)`)
      else eq.on.forEach((a: unknown, i: number) => stepRef(`equation.on[${i}]`, a))
    }
    if (eq.arrow !== undefined) stepRef('equation.arrow', eq.arrow)
    if (eq.final !== undefined) stepRef('equation.final', eq.final)
  }
  const io = ionicOf(r, sc)
  for (const [k, v] of [['ionicFull', io.full], ['ionicNet', io.net]] as const) {
    if (!v) continue
    const p = balanceProblem(v)
    if (p) err(r, 'ionic', `${k}: ${p}`)
  }
  // --- план, focus, итог
  const pe = service ? undefined : plan.entries.get(id)
  if (!service && !pe) err(r, 'plan', 'нет в plan.json')
  if (pe) checkPlan(r, sc, pe, io)
  if (arche && sk && isObj(sc.focus) && !service) {
    const fs0 = FORMATION_SCRIPTS[id] as { dEN?: number } | undefined
    checkFocus({
      r, formula, archetype: arche, variant: String(sc.variant ?? ''), focus: sc.focus, eq: sides,
      required: sk.focusRequired, optional: sk.focusOptional, tints: plan.tints, stepIds: [...ids],
      dEN: num(fs0?.dEN) ? fs0.dEN : null, modelFlag: !!pe?.flags.some((f) => f.startsWith('модель:')),
      productCoef: sides ? coefIn(sides.right, formula) || 1 : 1,
      ionic: { ...io, planNet: !!pe?.ionicNet },
    })
  } else if (arche && sk && !service && sc.focus === undefined) err(r, 'focus.required', `нет focus (обязательно для ${arche}: ${sk.focusRequired.join(', ')})`)
  checkFinal(r, sc, plan)
  // --- ярлыки, сноски, подписи
  const chips = Array.isArray(sc.chips) ? sc.chips : []
  if (!service && chips.length !== plan.sk.chips) err(r, 'chips', `ярлыков ${chips.length}, нужно ровно ${plan.sk.chips} (director §3.0)`)
  const order = [...ids]
  let prev = -Infinity
  chips.forEach((c: unknown, i: number) => {
    stepRef(`chips[${i}]`, c, 'chips')
    checkL10n(r, `chips[${i}].text`, isObj(c) ? c.text : undefined, { ru: LIMITS.chipRu, other: 48, hard: false })
    if (isObj(c) && typeof c.step === 'string' && ids.has(c.step)) {
      const t = order.indexOf(c.step) * 100 + (num(c.at) ? c.at : 0.5)
      if (t < prev) warn(r, 'chips', `chips[${i}] появляется раньше предыдущего ярлыка — порядок ①②③ (director §3.0)`)
      prev = t
    }
  })
  ;(Array.isArray(sc.notes) ? sc.notes : []).forEach((n: unknown, i: number) => {
    const st = isObj(n) && Array.isArray(n.steps) ? n.steps : null
    if (!st || !st.length || st.some((s: unknown) => typeof s !== 'string' || !ids.has(s))) err(r, 'notes', `notes[${i}].steps: неизвестные шаги ${JSON.stringify(st)}`)
    else {
      const idx = st.map((s: string) => order.indexOf(s))
      if (idx.some((v: number, k: number) => k > 0 && v < idx[k - 1])) err(r, 'notes', `notes[${i}].steps: не по порядку`)
    }
    checkL10n(r, `notes[${i}].text`, isObj(n) ? n.text : undefined, { ru: 90, other: 110, hard: false })
  })
  if (sc.labels !== undefined) {
    if (!isObj(sc.labels)) err(r, 'schema', 'labels — не объект { ключ: текст }')
    else for (const [k, v] of Object.entries(sc.labels)) checkL10n(r, `labels.${k}`, v)
  }
  // --- факты, учебник, уникальность
  if (isObj(sc.facts)) {
    if (sc.facts.state25 !== undefined && !STATES25.has(String(sc.facts.state25))) err(r, 'schema', `facts.state25 «${String(sc.facts.state25)}» не из solid|liquid|gas|solution`)
    if (sc.facts.color !== undefined) checkL10n(r, 'facts.color', sc.facts.color)
  } else warn(r, 'schema', 'нет facts')
  if (isObj(sc.textbook) && (!num(sc.textbook.grade) || sc.textbook.grade < 7 || sc.textbook.grade > 11)) err(r, 'schema', 'textbook.grade вне 7–11')
  const u = isObj(sc.unique) ? sc.unique : {}
  if (!str(u.beat)) err(r, 'unique', 'нет unique.beat')
  else {
    const other = seen.beat.get(u.beat), owner = plan.beatOwner.get(u.beat)
    if (other) err(r, 'unique.beat', `unique.beat «${u.beat}» как у ${other}`)
    else seen.beat.set(u.beat, id)
    if (owner && owner !== id) err(r, 'unique.beat', `unique.beat «${u.beat}» — по плану это уникальный момент ${owner}`)
  }
  if (checkL10n(r, 'unique.text', u.text, { ru: 150, other: 200, hard: false })) {
    const key = u.text.ru.trim().toLowerCase(), other = seen.text.get(key)
    if (other) err(r, 'unique.text', `unique.text.ru дословно как у ${other}`)
    else seen.text.set(key, id)
  }
  checkTerms(r, sc, plan.rules)
  // --- старые проверки химии (checks)
  const ch = sc.checks
  if (ch !== undefined && !isObj(ch)) err(r, 'checks', 'checks — не объект')
  else if (ch) checkChecks(r, sc, ch, sides)
  // --- генератор
  const scene = fs.existsSync(path.join(MOD, 'scenes', id + '.ts')), gen = arche ? fs.existsSync(path.join(MOD, 'archetypes', `${arche}.ts`)) : false
  if (!scene && !gen) warn(r, 'generator.pending', `ожидает генератор: нет ни scenes/${id}.ts, ни archetypes/${String(sc.archetype)}.ts`)
  r.info = `${total.toFixed(1)} с, ${rawSteps.length} шагов, ${String(sc.archetype)}/${String(sc.variant ?? '—')}${scene ? ` (scenes/${id}.ts)` : gen ? '' : ' (нет генератора)'}` + r.info
}

/** checks: ионы складываются в формулу; отдано e⁻ по уравнению (ionicFromElements); cn */
function checkChecks(r: Rep, sc: O, ch: O, sides: { left: Side; right: Side } | null): void {
  const formula = String(sc.formula ?? '')
  if (ch.ions !== undefined) {
    if (!Array.isArray(ch.ions) || !ch.ions.every((x) => typeof x === 'string')) err(r, 'checks', 'checks.ions — список строк')
    else {
      const ions = ch.ions as string[]
      const split = ionSplit(formula, ions)
      if (!split) err(r, 'checks', `ионы ${ions.join(', ')} не складываются в ${formula} с нулевым зарядом`)
      else {
        r.info += ` · ионы ${ions.map((f, i) => (split[i] > 1 ? split[i] : '') + f).join(' + ')}`
        if (ch.electronsTransferred !== undefined && sc.archetype === 'ionicFromElements' && int(ch.electronsTransferred, 0)) {
          const per = ions.reduce((s, f, i) => s + Math.max(0, chargeOf(f)) * split[i], 0)
          const prod = sides ? coefIn(sides.right, formula) || 1 : 1
          if (per * prod !== ch.electronsTransferred) err(r, 'checks', `checks.electronsTransferred ${ch.electronsTransferred} ≠ ${prod} × ${per} (заряды катионов по уравнению ${sides ? sideText(sides.right) : ''})`)
        }
      }
    }
  }
  if (ch.electronsTransferred !== undefined && !int(ch.electronsTransferred, 0)) err(r, 'checks', 'checks.electronsTransferred — целое ≥ 0')
  if (ch.cn !== undefined) {
    const cn = Array.isArray(ch.cn) ? ch.cn : [ch.cn]
    if (!cn.every((x) => int(x, 1))) err(r, 'checks', 'checks.cn — целые > 0')
  }
}
/** разложить формулу на ионы: n_i ≥ 1, Σ n_i·состав_i = состав, Σ n_i·заряд_i = 0 */
function ionSplit(formula: string, ions: string[]): number[] | null {
  const target = compOf(formula), keys = Object.keys(target)
  const comps = ions.map((f) => compOf(f)), qs = ions.map(chargeOf)
  const n = ions.map(() => 1)
  for (;;) {
    let ok = qs.reduce((s, q, i) => s + q * n[i], 0) === 0
    if (ok) {
      const sum: Record<string, number> = {}
      comps.forEach((c, i) => { for (const [e, x] of Object.entries(c)) sum[e] = (sum[e] ?? 0) + x * n[i] })
      ok = Object.keys(sum).length === keys.length && keys.every((e) => sum[e] === target[e])
    }
    if (ok) return [...n]
    let k = 0
    while (k < n.length && n[k] === 12) { n[k] = 1; k++ }
    if (k === n.length) return null
    n[k]++
  }
}

// ---------------------------------------------------------------- папка
export type DirReport = { reps: Rep[]; files: string[] }
/** все *.json папки (кроме «_помощников»; «__служебные» — да); уникальность — по всем файлам папки */
export function validateDir(dir: string, plan: Plan = loadPlan()): DirReport {
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json') && (!f.startsWith('_') || f.startsWith('__'))).sort() : []
  const seen: Seen = { text: new Map(), beat: new Map() }
  return { reps: files.map((f) => validateScenario(path.join(dir, f), plan, seen)), files }
}
