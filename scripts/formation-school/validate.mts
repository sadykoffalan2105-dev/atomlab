/**
 * Проверка сценариев «Как образуется» по-школьному. Правила — CONTRACT.md §1–5, director.md §1–3 и машинный план
 * src/lab/formationSchool/plan/{plan.json, skeletons.json, terms.json}; код проверок — lib/core.mts, lib/focus.mts,
 * lib/chem.mts. Проверяется:
 *  • схема, id ∈ каталог, формула = карточке, класс; три языка, теги, длины, запреты terms.json (по языку; any — все);
 *  • уравнение: баланс атомов (balanceOf) и зарядов, reactants / products = уравнению; ionicFull / ionicNet — баланс;
 *  • скелет архетипа (skeletons.json): id и порядок шагов (необязательные можно пропустить, новых нельзя),
 *    dur ± durTolerance с учётом durBy, сумма в totalRange; исключения — только stepExceptions;
 *  • сверка с plan.json: archetype, variant, final.kind / lattice / cn / habit / tint, equation.text / cond, ionicFull /
 *    ionicNet — расхождение = ошибка, с полем "planDeviation": "почему" — предупреждение;
 *  • focus: обязательные ключи архетипа; AtomSpec.shells = слоям CONTRACT §2 (сумма = Z), ion.shells = shellsOf(el,
 *    заряд); «отдано = принято», полуреакции, степени окисления, общие пары и связи, частицы ↔ уравнение;
 *  • final: kind / lattice / habit / tint — из skeletons.json, «schema» ⇒ cn null, ионы складываются в формулу;
 *  • ровно 3 ярлыка, ссылки ярлыков и сносок на шаги; уникальность unique.text.ru и unique.beat (beat ≠ плану — ⚠);
 *  • генератор (нет — ⚠ «ожидает генератор»), актуальность registry.gen.ts (⚠).
 *
 *   npx tsx scripts/formation-school/validate.mts                 — все scenarios/*.json
 *   … --ids a,b,c                                                   — только эти (уникальность — по всем)
 *   … --dir <папка>                                                 — черновики из другой папки
 *   … --strict                                                      — предупреждения = ошибки (кроме генератора и реестра)
 *   … --json                                                        — машинный отчёт в stdout
 * Код выхода 1 при ошибках.
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { MOD, ROOT, loadPlan, validateDir } from './lib/core.mts'
import { STRICT_EXEMPT, type Issue } from './lib/report.mts'

const argv = process.argv.slice(2)
const opt = (name: string): string | null => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const STRICT = argv.includes('--strict'), JSON_OUT = argv.includes('--json')
const DIR = opt('--dir') ? path.resolve(opt('--dir')!) : path.join(MOD, 'scenarios')
const argIds = opt('--ids') ? new Set(opt('--ids')!.split(',').map((s) => s.trim()).filter(Boolean)) : null

const { reps, files } = validateDir(DIR, loadPlan())
const picked = reps.filter((r) => !argIds || argIds.has(r.id))
const global: Issue[] = []
if (argIds) for (const id of argIds) if (!files.includes(id + '.json')) global.push({ level: 'error', code: 'ids.missing', msg: `${id} — нет ${path.relative(ROOT, DIR).replace(/\\/g, '/')}/${id}.json` })
// реестр: параллельно пишут много сценариев — устаревший реестр только предупреждение
try {
  const { buildRegistry } = (await import(pathToFileURL(path.join(ROOT, 'scripts/formation-school/gen-registry.mjs')).href)) as { buildRegistry: () => { text: string } }
  if (fs.readFileSync(path.join(MOD, 'registry.gen.ts'), 'utf8') !== buildRegistry().text) global.push({ level: 'warn', code: 'registry.stale', msg: 'registry.gen.ts устарел — node scripts/formation-school/gen-registry.mjs' })
} catch (e) {
  global.push({ level: 'warn', code: 'registry.stale', msg: 'реестр не проверен: ' + (e as Error).message })
}
// --strict: предупреждения → ошибки (кроме «ожидает генератор» и «реестр устарел»)
const level = (i: Issue): Issue['level'] => (STRICT && i.level === 'warn' && !STRICT_EXEMPT.has(i.code) ? 'error' : i.level)
const count = (xs: Issue[], l: Issue['level']): number => xs.filter((i) => level(i) === l).length
const nErr = picked.reduce((s, r) => s + count(r.issues, 'error'), 0) + count(global, 'error')
const nWarn = picked.reduce((s, r) => s + count(r.issues, 'warn'), 0) + count(global, 'warn')

if (JSON_OUT) {
  const pack = (xs: Issue[], l: Issue['level']): { code: string; msg: string }[] => xs.filter((i) => level(i) === l).map(({ code, msg }) => ({ code, msg }))
  console.log(JSON.stringify({
    v: 1, dir: path.relative(ROOT, DIR).replace(/\\/g, '/'), strict: STRICT, ok: nErr === 0, errors: nErr, warnings: nWarn,
    scenarios: picked.map((r) => ({ id: r.id, ok: count(r.issues, 'error') === 0, info: r.info, errors: pack(r.issues, 'error'), warnings: pack(r.issues, 'warn') })),
    global: { errors: pack(global, 'error'), warnings: pack(global, 'warn') },
  }, null, 1))
} else {
  for (const r of picked) {
    console.log(`${count(r.issues, 'error') ? '✗' : '✓'} ${r.id} — ${r.info}`)
    for (const l of ['error', 'warn'] as const) for (const i of r.issues) if (level(i) === l) console.log(`    ${l === 'error' ? '✗' : '⚠'} [${i.code}] ${i.msg}`)
  }
  for (const i of global) console.log(`${level(i) === 'error' ? '✗' : '⚠'} [${i.code}] ${i.msg}`)
  console.log(`\nсценариев ${picked.length}, ошибок ${nErr}, предупреждений ${nWarn}${STRICT ? ' (--strict)' : ''}`)
}
process.exit(nErr ? 1 : 0)
