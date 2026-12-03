// Отчёт валидатора сценариев: замечания с кодами (для --json и самопроверки) и общие помощники разбора JSON.

export type Level = 'error' | 'warn'
/** code — тип замечания («skeleton.dur», «focus.shells» …); по нему ловит самопроверка и фильтрует --strict */
export type Issue = { level: Level; code: string; msg: string }
export type Rep = { id: string; issues: Issue[]; info: string }

export const newRep = (id: string): Rep => ({ id, issues: [], info: '' })
export const err = (r: Rep, code: string, msg: string): void => { r.issues.push({ level: 'error', code, msg }) }
export const warn = (r: Rep, code: string, msg: string): void => { r.issues.push({ level: 'warn', code, msg }) }
/** предупреждения, которые --strict не превращает в ошибки */
export const STRICT_EXEMPT: ReadonlySet<string> = new Set(['generator.pending', 'registry.stale'])

export type O = Record<string, unknown>
export const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x)
export const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
export const int = (x: unknown, min = 0): x is number => num(x) && Number.isInteger(x) && x >= min
export const str = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0
/** объект или список объектов → список объектов */
export const objs = (x: unknown): O[] => (Array.isArray(x) ? x.filter(isObj) : isObj(x) ? [x] : [])
export const show = (x: unknown): string => (x === undefined ? '—' : typeof x === 'string' ? `«${x}»` : JSON.stringify(x))
