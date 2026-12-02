// Пересборка src/lab/formationSchool/registry.gen.ts по папкам scenarios/*.json, scenes/*.ts, archetypes/*.ts.
//   node scripts/formation-school/gen-registry.mjs           — записать (если изменилось)
//   node scripts/formation-school/gen-registry.mjs --check   — только проверить (код 1, если реестр устарел)
// Импорты — явные import('./…') (esbuild не понимает import.meta.glob). scenes/__*.ts — служебные сцены (галерея
// структур и т. п.): грузятся по id «__имя», но в список веществ каталога не попадают. Файлы «_имя.ts» — помощники.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const MOD = path.join(ROOT, 'src/lab/formationSchool')
const OUT = path.join(MOD, 'registry.gen.ts')

const list = (dir, ext) => {
  const d = path.join(MOD, dir)
  if (!fs.existsSync(d)) return []
  return fs.readdirSync(d)
    .filter((f) => f.endsWith(ext) && !f.endsWith('.d.ts') && !/\.(test|spec|selftest)\./.test(f))
    .map((f) => f.slice(0, -ext.length))
    .sort()
}
const helper = (n) => n.startsWith('_') && !n.startsWith('__')
const q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const key = (s) => (/^[A-Za-z_$][\w$]*$/.test(s) ? s : q(s))

/** содержимое registry.gen.ts и сводка */
export function buildRegistry() {
  const scenarios = list('scenarios', '.json').filter((n) => !helper(n))
  const scenes = list('scenes', '.ts').filter((n) => !helper(n) && n !== 'index')
  const archetypes = list('archetypes', '.ts').filter((n) => !helper(n) && n !== 'index')
  const arch = {}
  const problems = []
  for (const id of scenarios) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(MOD, 'scenarios', id + '.json'), 'utf8'))
      arch[id] = j.archetype
      if (j.id !== id) problems.push(`scenarios/${id}.json: id в файле «${j.id}»`)
    } catch (e) {
      problems.push(`scenarios/${id}.json: не читается (${e.message})`)
    }
  }
  const ready = scenarios.filter((id) => !id.startsWith('__') && (scenes.includes(id) || archetypes.includes(arch[id])))
  const noGen = scenarios.filter((id) => !id.startsWith('__') && !ready.includes(id))
  const service = scenes.filter((n) => n.startsWith('__'))
  const lines = [
    '// Сгенерировано scripts/formation-school/gen-registry.mjs — не править руками.',
    '// Пересборка: node scripts/formation-school/gen-registry.mjs',
    "import type { SceneModule } from './engine/types'",
    '',
    'type Loader<T> = () => Promise<T>',
    '',
    '/** вещества каталога, у которых есть школьный сценарий и генератор (особая сцена или архетип) */',
    `export const SCHOOL_SCENARIO_IDS: readonly string[] = [${ready.map(q).join(', ')}]`,
    '/** сценарии без генератора (ещё не смоделированы) */',
    `export const PENDING_SCENARIO_IDS: readonly string[] = [${noGen.map(q).join(', ')}]`,
    '/** служебные сцены (scenes/__*.ts) — не вещества каталога */',
    `export const SERVICE_SCENE_IDS: readonly string[] = [${service.map(q).join(', ')}]`,
    '',
    'export const SCENARIO_LOADERS: Readonly<Record<string, Loader<{ default: unknown }>>> = {',
    ...scenarios.map((id) => `  ${key(id)}: () => import('./scenarios/${id}.json'),`),
    '}',
    '',
    'export const SCENE_LOADERS: Readonly<Record<string, Loader<SceneModule>>> = {',
    ...scenes.map((id) => `  ${key(id)}: () => import('./scenes/${id}'),`),
    '}',
    '',
    'export const ARCHETYPE_LOADERS: Readonly<Record<string, Loader<SceneModule>>> = {',
    ...archetypes.map((n) => `  ${key(n)}: () => import('./archetypes/${n}'),`),
    '}',
    '',
    'const READY = new Set(SCHOOL_SCENARIO_IDS)',
    '',
    '/** есть ли у вещества каталога школьный «Как образуется» (сценарий + генератор) */',
    'export function hasSchoolScenario(id: string): boolean {',
    '  return READY.has(id)',
    '}',
    '',
  ]
  return { text: lines.join('\n'), scenarios, scenes, archetypes, ready, noGen, service, problems }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const r = buildRegistry()
  const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : ''
  for (const p of r.problems) console.log('! ' + p)
  if (process.argv.includes('--check')) {
    if (old !== r.text) { console.log('registry.gen.ts устарел — запусти node scripts/formation-school/gen-registry.mjs'); process.exit(1) }
    console.log('registry.gen.ts актуален')
  } else {
    if (old !== r.text) fs.writeFileSync(OUT, r.text)
    console.log(`registry.gen.ts: сценариев ${r.scenarios.length}, готовых ${r.ready.length}, без генератора ${r.noGen.length}` +
      ` (${r.noGen.join(', ') || '—'}), сцен ${r.scenes.length}, архетипов ${r.archetypes.length}, служебных ${r.service.length}` +
      (old === r.text ? ' — без изменений' : ' — записан'))
  }
  if (r.problems.length) process.exitCode = 1
}
