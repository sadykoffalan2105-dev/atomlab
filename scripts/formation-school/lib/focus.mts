// Проверки focus сценария (director.md § 3): ключи скелета архетипа, AtomSpec / IonSpec (слои — CONTRACT § 2, функция
// движка shellsOf), «отдано = принято», полуреакции и степени окисления, общие пары и связи, частицы и уравнение.
import { SHELLS, shellsOf, zOf } from '../../../src/lab/formationSchool/engine/palette'
import { chargeOf } from '../../../src/lab/formationSchool/engine/equation'
import {
  atomsOf, balanceProblem, bare, coefIn, compOf, composeProblem, compText, monatomicIon, osOf, parseHalf, ratioComp,
  sidesOf, type Comp, type Half, type Sides,
} from './chem.mts'
import { err, int, isObj, num, objs, str, warn, type O, type Rep } from './report.mts'

export type FocusCtx = {
  r: Rep
  formula: string
  archetype: string
  variant: string
  focus: O
  /** части уравнения сценария (без ↓ ↑); null — не разобрано */
  eq: Sides | null
  required: readonly string[]
  optional: readonly string[]
  tints: ReadonlySet<string>
  stepIds: readonly string[]
  /** ΔЭО из formationScripts.ts */
  dEN: number | null
  /** у вещества в plan.json пометка «модель:» */
  modelFlag: boolean
  /** коэффициент вещества сцены в правой части уравнения */
  productCoef: number
  /** ionicFull / ionicNet сценария и плана */
  ionic: { full: string | null; net: string | null; planNet: boolean }
}

const outer = (el: string): number | null => { const s = SHELLS[el]; return s ? s[s.length - 1] : null }
/** неспаренных электронов в основном состоянии по числу внешних (школьная схема s, p): C 2, N 3, O 2, S 2, P 3 */
const GROUND = [0, 1, 0, 1, 2, 3, 2, 1, 0]
const fmt = (x: number): string => String(+x.toFixed(3))
const toFN = (o: O): { f: string; n: number } => ({ f: String(o.f), n: int(o.n, 1) ? o.n : 1 })

function oneOf(c: FocusCtx, w: string, v: unknown, list: readonly string[], nullable = false): void {
  if (v === undefined || (v === null && nullable)) return
  if (typeof v !== 'string' || !list.includes(v)) err(c.r, 'focus.enum', `${w} = ${JSON.stringify(v)} — нужно ${list.join(' | ')}`)
}
/** нейтральная частица должна стоять в нужной части уравнения (ионы и частицы «из раствора» не проверяются);
 *  простое вещество узнаётся и по символу: «S₈» ~ «S», «P₄» ~ «P» */
function inEq(c: FocusCtx, f: string, side: 'left' | 'right', w: string): void {
  if (!c.eq || chargeOf(f) !== 0 || coefIn(c.eq[side], f)) return
  const one = (x: string): string | null => { const k = Object.keys(compOf(x)); return k.length === 1 ? k[0] : null }
  const el = one(f)
  if (el && c.eq[side].some(([, x]) => one(x) === el && (bare(x) === el || bare(f) === el))) return
  warn(c.r, 'focus.species', `${w} «${f}» нет в ${side === 'left' ? 'левой' : 'правой'} части уравнения`)
}
function dEN(c: FocusCtx, v: unknown, w: string): void {
  if (v === undefined || v === null) return
  if (!num(v) || v < 0) { err(c.r, 'focus.misc', `${w} — число ≥ 0`); return }
  if (c.dEN !== null && Math.abs(v - c.dEN) > 0.011) warn(c.r, 'focus.dEN', `${w} = ${v}, а в formationScripts.ts ΔЭО = ${c.dEN}`)
}

// ---------------------------------------------------------------- общий обход: AtomSpec, IonSpec, n, f, tint, lonePairs
function walk(x: unknown, p: string, key: string, cb: (o: O, p: string, key: string) => void): void {
  if (Array.isArray(x)) x.forEach((v, i) => walk(v, `${p}[${i}]`, key, cb))
  else if (isObj(x)) {
    cb(x, p, key)
    for (const [k, v] of Object.entries(x)) walk(v, `${p}.${k}`, k, cb)
  }
}
const MODES = ['full', 'core', 'valence']
function atomSpec(c: FocusCtx, o: O, p: string): void {
  const el = String(o.el), Z = zOf(el)
  if (!Z) { err(c.r, 'focus.atom', `${p}.el «${el}» — не символ элемента`); return }
  if (!MODES.includes(String(o.mode))) err(c.r, 'focus.mode', `${p}.mode = ${JSON.stringify(o.mode)} — нужно full | core | valence (director §3.0)`)
  else if (o.mode === 'full' && Z > 20) err(c.r, 'focus.mode', `${p}: mode full у ${el} (Z = ${Z} > 20) — нужна свёрнутая сердцевина core (CONTRACT §2)`)
  else if (o.mode === 'core' && Z <= 20) err(c.r, 'focus.mode', `${p}: mode core у ${el} (Z = ${Z} ≤ 20) — нужна полная схема full (CONTRACT §2)`)
  const sh = o.shells
  if (!Array.isArray(sh)) err(c.r, 'focus.shells', `${p}: нет shells — у AtomSpec обязательно (director §3.0)`)
  else if (!sh.every((x) => int(x, 1))) err(c.r, 'focus.shells', `${p}.shells — список целых > 0`)
  else {
    const sum = sh.reduce((a: number, b: number) => a + b, 0), want = SHELLS[el]
    if (sum !== Z) err(c.r, 'focus.shellsZ', `${p}.shells [${sh.join(', ')}]: сумма ${sum} ≠ Z(${el}) = ${Z}`)
    else if (!want) err(c.r, 'focus.shells', `${p}: слоёв ${el} нет в CONTRACT §2 (engine/palette.ts SHELLS) — нужна запись у владельца движка`)
    else if (want.join() !== sh.join()) err(c.r, 'focus.shells', `${p}.shells [${sh.join(', ')}] ≠ CONTRACT §2: ${el} ${want.join(', ')}`)
  }
  if (isObj(o.ion) && typeof o.ion.f === 'string') {
    const ic = compOf(o.ion.f)
    if (!ic[el] || Object.keys(ic).length !== 1) err(c.r, 'focus.atom', `${p}.ion «${o.ion.f}» — не ион элемента ${el}`)
  }
}
function ionSpec(c: FocusCtx, o: O, p: string): void {
  const f = String(o.f), ion = monatomicIon(f), sh = o.shells
  if (!ion) { err(c.r, 'focus.ionShells', `${p}: shells — только у одноатомных ионов, а «${f}» не такой (director §3.0)`); return }
  if (!SHELLS[ion.el]) { err(c.r, 'focus.ionShells', `${p}: слоёв ${ion.el} нет в CONTRACT §2 (engine/palette.ts SHELLS)`); return }
  const want = shellsOf(ion.el, ion.q)
  if (!Array.isArray(sh) || !sh.every((x) => int(x, 1))) err(c.r, 'focus.ionShells', `${p}.shells — список целых > 0`)
  else if (want.join() !== sh.join()) err(c.r, 'focus.ionShells', `${p}.shells [${sh.join(', ')}] ≠ ${f}: ${want.join(', ') || 'нет электронов'} (CONTRACT §2)`)
}
function lonePairs(c: FocusCtx, v: unknown, p: string): void {
  if (v === null) return
  if (num(v)) { if (!int(v, 0)) err(c.r, 'focus.lonePairs', `${p} = ${v} — целое ≥ 0`); return }
  if (isObj(v)) {
    for (const [k, x] of Object.entries(v)) {
      if (isObj(x)) lonePairs(c, x, `${p}.${k}`)
      else if (x !== null && !int(x, 0)) err(c.r, 'focus.lonePairs', `${p}.${k} = ${JSON.stringify(x)} — целое ≥ 0`)
    }
    return
  }
  err(c.r, 'focus.lonePairs', `${p} — число или объект чисел`)
}
const TINT_PARENTS = new Set(['solutionTint', 'colorChange'])
/** любой цвет (tint*, solutionTint.before/after, colorChange.from/to) — из skeletons.json → tints */
export function checkTints(r: Rep, x: unknown, p: string, tints: ReadonlySet<string>, code = 'tint'): void {
  walk(x, p, '', (o, q, key) => {
    for (const [k, v] of Object.entries(o)) {
      const isTint = /^tint/.test(k) || (TINT_PARENTS.has(key) && ['from', 'to', 'before', 'after'].includes(k))
      if (isTint && v !== null && (typeof v !== 'string' || !tints.has(v))) err(r, code, `${q}.${k} = ${JSON.stringify(v)} — цвет не из skeletons.json → tints`)
    }
  })
}

// ---------------------------------------------------------------- полуреакции
type Agent = { el: string; e: number | null; n: number | null; from?: number; to?: number }
/** разбор и баланс полуреакций; agents — кто отдаёт / принимает (null — только баланс строк); totals — допустимые суммы e⁻ */
function halfReactions(c: FocusCtx, v: unknown, w: string, agents: { lost: Agent[]; gained: Agent[] } | null, totals: number[]): Half[] | null {
  if (!Array.isArray(v) || !v.length || !v.every(str)) { err(c.r, 'focus.half', `${w} — список строк вида «Fe⁰ − 3e⁻ → Fe³⁺»`); return null }
  const halves: Half[] = []
  v.forEach((s: string, i) => {
    const h = parseHalf(s)
    if (typeof h === 'string') err(c.r, 'focus.half', `${w}[${i}] «${s}»: ${h}`)
    else halves.push(h)
  })
  if (halves.length !== v.length) return null
  let lost = 0, gained = 0, explicit = false
  for (const h of halves) {
    const isLost = h.lost > 0, e = isLost ? h.lost : h.gained
    if (h.mult !== null) explicit = true
    let m = h.mult ?? 1
    if (agents) {
      const list = isLost ? agents.lost : agents.gained
      const cand = list.filter((a) => h.changing.includes(a.el))
      const ag = cand.find((a) => a.e === null || Math.abs(e / atomsOf(h.left, a.el) - a.e) < 1e-9) ?? cand[0]
      if (!ag) {
        err(c.r, 'focus.half', `${w}: «${h.text}» — ${isLost ? 'отдаёт' : 'принимает'} ${h.changing.join('/')}, а по focus ${isLost ? 'отдают' : 'принимают'} ${list.map((a) => a.el).join(', ') || 'никто'}`)
        continue
      }
      const atoms = atomsOf(h.left, ag.el)
      if (ag.e !== null && Math.abs(e / atoms - ag.e) > 1e-9) err(c.r, 'focus.half', `${w}: «${h.text}» — ${fmt(e / atoms)} e⁻ на атом ${ag.el}, а по focus ${ag.e}`)
      if (h.mult === null && ag.n !== null) m = ag.n / atoms
    }
    if (isLost) lost += e * m
    else gained += e * m
  }
  const how = explicit ? 'с множителями строк' : agents ? 'с множителями по n из focus' : 'без множителей'
  if (Math.abs(lost - gained) > 1e-9) err(c.r, 'focus.balance', `${w}: отдано ${fmt(lost)} e⁻ ≠ принято ${fmt(gained)} (${how})`)
  else if (totals.length && !totals.some((t) => Math.abs(t - lost) < 1e-9)) err(c.r, 'focus.balance', `${w}: по полуреакциям ${fmt(lost)} e⁻ (${how}), а focus.electrons = ${totals[0]}`)
  return halves
}
/** степени окисления from → to агента есть в полуреакциях (где их можно вычислить) */
function osMatch(c: FocusCtx, halves: Half[], agents: Agent[], w: string): void {
  for (const a of agents) {
    if (a.from === undefined || a.to === undefined) continue
    const known = halves.filter((h) => h.changing.includes(a.el) && osOf(h.left, a.el) !== null && osOf(h.right, a.el) !== null)
    const eq = (x: number | null, y: number): boolean => x !== null && Math.abs(x - y) < 1e-9
    if (known.length && !known.some((h) => eq(osOf(h.left, a.el), a.from!) && eq(osOf(h.right, a.el), a.to!)))
      err(c.r, 'focus.redox', `${w}: ${a.el} ${a.from} → ${a.to}, а в полуреакциях ${known.map((h) => `${fmt(osOf(h.left, a.el)!)} → ${fmt(osOf(h.right, a.el)!)}`).join(', ')}`)
  }
}

// ---------------------------------------------------------------- архетипы
function simpleFromAtoms(c: FocusCtx): void {
  const f = c.focus, a = isObj(f.atom) && typeof f.atom.el === 'string' ? f.atom : null
  oneOf(c, 'focus.shape', f.shape, ['diatomic', 'bent', 'tetrahedron', 'crown'])
  if (f.unpaired !== undefined && !int(f.unpaired, 0)) err(c.r, 'focus.misc', 'focus.unpaired — целое ≥ 0')
  if (!a) { if (f.atom !== undefined) err(c.r, 'focus.atom', 'focus.atom — AtomSpec { el, mode, shells, n }'); return }
  const el = String(a.el), want = compOf(c.formula)[el] ?? 0
  if (Object.keys(compOf(c.formula)).length !== 1 || !want) err(c.r, 'focus.composition', `focus.atom.el ${el}, а вещество ${c.formula}`)
  else if (a.n !== want) err(c.r, 'focus.composition', `focus.atom.n = ${JSON.stringify(a.n)}, а атомов ${el} в ${c.formula}: ${want}`)
  const N = want || (int(a.n, 1) ? a.n : 0)
  const SHAPE_N: Record<string, number> = { diatomic: 2, bent: 3, tetrahedron: 4, crown: 8 }
  if (typeof f.shape === 'string' && SHAPE_N[f.shape] && SHAPE_N[f.shape] !== N) err(c.r, 'focus.shape', `focus.shape ${f.shape} — это ${SHAPE_N[f.shape]} атома(ов), а в ${c.formula} их ${N}`)
  if (f.shape === 'diatomic' && f.angle !== null && f.angle !== undefined) err(c.r, 'focus.shape', 'focus.angle у двухатомной молекулы — null')
  if (typeof f.shape === 'string' && f.shape !== 'diatomic' && !num(f.angle)) err(c.r, 'focus.shape', `focus.angle — справочный угол для ${f.shape} (director §3.1)`)
  if (!Array.isArray(f.bonds)) return
  const deg: number[] = Array(N).fill(0), seen = new Set<string>(), parent = [...Array(N).keys()]
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])))
  const key = (i: number, j: number): string => `${Math.min(i, j)}-${Math.max(i, j)}`
  let ok = true
  f.bonds.forEach((b: unknown, i: number) => {
    if (!Array.isArray(b) || b.length !== 3 || !int(b[0]) || !int(b[1]) || !int(b[2], 1) || b[2] > 3 || b[0] >= N || b[1] >= N || b[0] === b[1]) {
      err(c.r, 'focus.bonds', `focus.bonds[${i}] = ${JSON.stringify(b)} — нужно [i, j, кратность 1–3], i ≠ j, индексы < ${N}`); ok = false; return
    }
    if (seen.has(key(b[0], b[1]))) { err(c.r, 'focus.bonds', `focus.bonds[${i}]: связь ${key(b[0], b[1])} повторяется`); ok = false }
    seen.add(key(b[0], b[1])); deg[b[0]] += b[2]; deg[b[1]] += b[2]; parent[root(b[0])] = root(b[1])
  })
  if (!ok) return
  if (N > 1 && new Set(deg.map((_, i) => root(i))).size > 1) err(c.r, 'focus.bonds', `focus.bonds: не все ${N} атома(ов) связаны в одну молекулу`)
  const donor = f.donor
  if (donor !== null && donor !== undefined) {
    if (!Array.isArray(donor)) err(c.r, 'focus.bonds', 'focus.donor — [[i, j], …] или null')
    else donor.forEach((d: unknown, i: number) => {
      if (!Array.isArray(d) || d.length !== 2 || !int(d[0]) || !int(d[1]) || !seen.has(key(d[0], d[1]))) err(c.r, 'focus.bonds', `focus.donor[${i}] = ${JSON.stringify(d)} — нет такой связи в focus.bonds`)
    })
  }
  // счёт электронов — у молекул из одинаковых атомов без донорно-акцепторной связи (у O₃ атомы разные по роли)
  const v = outer(el), lp = f.lonePairs, up = f.unpaired
  const plain = !(Array.isArray(donor) && donor.length) && (f.from === undefined || f.from === null || f.from === 'atoms')
  if (v === null || !int(lp, 0) || !int(up, 0) || !plain) return
  if (2 * lp + up !== v) err(c.r, 'focus.lonePairs', `2·lonePairs + unpaired = 2·${lp} + ${up} = ${2 * lp + up} ≠ ${v} внешних электронов ${el}`)
  const bad = deg.findIndex((d) => d !== up)
  if (bad >= 0) err(c.r, 'focus.bonds', `у атома ${bad} сумма кратностей связей ${deg[bad]} ≠ unpaired ${up}`)
  const full = el === 'H' ? 2 : 8
  if (2 * lp + 2 * up !== full) err(c.r, 'focus.octet', `после связи у ${el}: 2·${lp} неподелённых + 2·${up} общих = ${2 * lp + 2 * up} ≠ ${full}`)
}

function covalentFromElements(c: FocusCtx): void {
  const f = c.focus
  oneOf(c, 'focus.shape', f.shape, ['diatomic', 'linear', 'bent', 'pyramid', 'triangle', 'tetrahedron', 'cage'])
  oneOf(c, 'focus.dipole', f.dipole, ['none', 'molecule'])
  objs(f.sources).forEach((s, i) => {
    oneOf(c, `focus.sources[${i}].kind`, s.kind, ['molecule', 'ring', 'solid', 'liquid'])
    if (typeof s.f === 'string') inEq(c, s.f, 'left', `focus.sources[${i}]`)
  })
  if (isObj(f.shift)) dEN(c, f.shift.dEN, 'focus.shift.dEN')
  const center = isObj(f.center) && typeof f.center.el === 'string' ? f.center : null
  const ligs = objs(f.ligands).filter((l) => typeof l.el === 'string')
  if (f.ligands !== undefined && !ligs.length) err(c.r, 'focus.atom', 'focus.ligands — непустой список AtomSpec')
  if (!center || !ligs.length) return
  const cEl = String(center.el), nC = int(center.n, 1) ? center.n : 1
  const els = new Set([cEl, ...ligs.map((l) => String(l.el))])
  const got: Comp = { [cEl]: nC }
  for (const l of ligs) got[String(l.el)] = (got[String(l.el)] ?? 0) + (int(l.n, 1) ? l.n : 1)
  const k = ratioComp(got, compOf(c.formula))
  if (k === null || !Number.isInteger(k)) err(c.r, 'focus.composition', `center + ligands = ${compText(got)} — не ${c.formula}`)
  const atoms = Object.values(got).reduce((a, b) => a + b, 0)
  if (f.shape === 'diatomic' && atoms !== 2) err(c.r, 'focus.shape', `focus.shape diatomic, а атомов ${atoms}`)
  if (f.shape === 'diatomic' || f.shape === 'cage') { if (f.angle !== null && f.angle !== undefined) err(c.r, 'focus.shape', `focus.angle у ${f.shape} — null`) }
  else if (f.shape !== undefined && !(num(f.angle) && f.angle > 0 && f.angle <= 180)) err(c.r, 'focus.shape', `focus.angle — справочный угол (0–180°) для ${String(f.shape)}`)
  if (isObj(f.shift) && !els.has(String(f.shift.to))) err(c.r, 'focus.pairs', `focus.shift.to «${String(f.shift.to)}» — не из center / ligands`)
  const odd = f.oddElectron
  if (odd !== null && odd !== undefined && !els.has(String(odd))) err(c.r, 'focus.misc', `focus.oddElectron «${String(odd)}» — не из center / ligands`)
  // общие пары
  if (!Array.isArray(f.pairs)) return
  const pairs = f.pairs.filter(isObj)
  let ok = pairs.length === f.pairs.length && pairs.length > 0
  if (!ok) err(c.r, 'focus.pairs', 'focus.pairs — непустой список { a, b, order, count, donor }')
  pairs.forEach((p, i) => {
    const w = `focus.pairs[${i}]`
    if (!els.has(String(p.a)) || !els.has(String(p.b))) { err(c.r, 'focus.pairs', `${w}: «${String(p.a)}»–«${String(p.b)}» не из center / ligands`); ok = false }
    if (!int(p.order, 1) || p.order > 3) { err(c.r, 'focus.pairs', `${w}.order = ${JSON.stringify(p.order)} — 1, 2 или 3`); ok = false }
    if (!int(p.count, 1)) { err(c.r, 'focus.pairs', `${w}.count = ${JSON.stringify(p.count)} — целое ≥ 1`); ok = false }
    if (p.donor !== null && p.donor !== undefined && p.donor !== p.a && p.donor !== p.b) { err(c.r, 'focus.pairs', `${w}.donor «${String(p.donor)}» — должен быть a или b`); ok = false }
  })
  if (!ok) return
  const ps = pairs as { a: string; b: string; order: number; count: number; donor?: string | null }[]
  const touches = (p: (typeof ps)[number], el: string): boolean => p.a === el || p.b === el
  if (!ps.every((p) => touches(p, cEl) && p.a !== p.b)) return // связи не только с центром — счёт ниже не применим
  if (nC === 1) for (const l of ligs) {
    const cnt = ps.filter((p) => touches(p, String(l.el))).reduce((s, p) => s + p.count, 0)
    if (cnt !== got[String(l.el)]) err(c.r, 'focus.pairs', `связей ${cEl}–${String(l.el)}: ${cnt}, а атомов ${String(l.el)}: ${got[String(l.el)]}`)
  }
  // электроны: внешние = 2·неподелённые + вклад в общие пары (+ нечётный); у центра — неспаренные по excitation
  const lp = f.lonePairs
  const lpOf = (role: 'center' | 'ligand', el: string): number | null => {
    if (!isObj(lp)) return null
    const v = lp[role] ?? lp[el]
    return int(v, 0) ? v : isObj(v) && int(v[el], 0) ? v[el] : null
  }
  const share = (el: string): number => ps.filter((p) => touches(p, el)).reduce((s, p) => s + p.order * p.count + (p.donor === el ? p.count : p.donor ? -p.count : 0), 0)
  const count = (el: string, n: number, lpv: number | null, role: string): void => {
    const v = outer(el)
    if (v === null || lpv === null) return
    const per = share(el) / n, o = odd === el ? 1 : 0
    if (Math.abs(2 * lpv + per + o - v) > 1e-9) err(c.r, 'focus.lonePairs', `${role} ${el}: 2·${lpv} неподелённых + ${fmt(per)} в общих парах${o ? ' + 1 нечётный' : ''} = ${fmt(2 * lpv + per + o)} ≠ ${v} внешних электронов`)
  }
  count(cEl, nC, lpOf('center', cEl), 'центр')
  for (const el of els) if (el !== cEl) count(el, got[el], lpOf('ligand', el), 'лиганд')
  const vC = outer(cEl)
  if (vC === null || vC > 8) return
  const normal = ps.reduce((s, p) => s + p.order * p.count - (p.donor ? p.count : 0), 0) / nC + (odd === cEl ? 1 : 0)
  const ex = isObj(f.excitation) ? f.excitation : null
  if (ex) {
    if (ex.el !== cEl) err(c.r, 'focus.excitation', `focus.excitation.el «${String(ex.el)}» — не центр ${cEl}`)
    else if (ex.unpaired !== normal) err(c.r, 'focus.excitation', `focus.excitation.unpaired = ${JSON.stringify(ex.unpaired)}, а по общим парам у ${cEl} неспаренных ${fmt(normal)}`)
  } else if (normal !== GROUND[vC]) err(c.r, 'focus.excitation', `у ${cEl} в общих парах ${fmt(normal)} неспаренных e⁻, а в основном состоянии ${GROUND[vC]} — нужен focus.excitation { "el": "${cEl}", "unpaired": ${fmt(normal)} }`)
}

function ionicFromElements(c: FocusCtx): void {
  const f = c.focus
  oneOf(c, 'focus.metalSource.kind', isObj(f.metalSource) ? f.metalSource.kind : undefined, ['solid', 'liquid'])
  dEN(c, f.dEN, 'focus.dEN')
  if (num(f.dEN) && (f.dEN < 1.5 || c.modelFlag) && f.covalentNote !== true)
    warn(c.r, 'focus.misc', `ΔЭО ${f.dEN}${f.dEN < 1.5 ? ' < 1,5' : ''}${c.modelFlag ? ', в плане пометка «модель:»' : ''} — нужна сноска covalentNote: true (director §3.3)`)
  const metal = isObj(f.metal) && typeof f.metal.el === 'string' ? f.metal : null
  const non = isObj(f.nonmetal) && typeof f.nonmetal.el === 'string' ? f.nonmetal : null
  if (f.extraCations !== undefined && f.extraCations !== null && !Array.isArray(f.extraCations)) err(c.r, 'focus.atom', 'focus.extraCations — список { f, n, shells, gives }')
  const extras = objs(f.extraCations)
  if (!metal || !non) return
  const mEl = String(metal.el), nEl = String(non.el), comp = compOf(c.formula)
  const mN = int(metal.n, 1) ? metal.n : 0, nN = int(non.n, 1) ? non.n : 0
  const extraN = extras.filter((x) => monatomicIon(String(x.f))?.el === mEl).reduce((s, x) => s + (int(x.n, 1) ? x.n : 0), 0)
  if (mN + extraN !== (comp[mEl] ?? 0)) err(c.r, 'focus.composition', `атомов ${mEl}: metal.n ${mN}${extraN ? ` + extraCations ${extraN}` : ''} ≠ ${comp[mEl] ?? 0} в ${c.formula}`)
  if (nN !== (comp[nEl] ?? 0)) err(c.r, 'focus.composition', `атомов ${nEl}: nonmetal.n ${nN} ≠ ${comp[nEl] ?? 0} в ${c.formula}`)
  const others = Object.keys(comp).filter((e) => e !== mEl && e !== nEl)
  if (others.length) err(c.r, 'focus.composition', `в ${c.formula} есть ещё ${others.join(', ')}: ionicFromElements — только металл и неметалл`)
  const gives = metal.gives, takes = non.takes
  if (!(num(gives) && gives > 0)) err(c.r, 'focus.electrons', 'focus.metal.gives — число > 0')
  if (!(num(takes) && takes > 0)) err(c.r, 'focus.electrons', 'focus.nonmetal.takes — число > 0')
  // заряд иона = отдано (принято) e⁻ × атомов элемента в ионе (O₂²⁻ — два O по одному e⁻)
  const ionQ = (spec: O, sign: number, e: unknown, w: string): void => {
    const ion = isObj(spec.ion) && typeof spec.ion.f === 'string' ? spec.ion.f : null
    if (!ion) { err(c.r, 'focus.atom', `${w}.ion — нужен { f, shells }`); return }
    const atoms = compOf(ion)[String(spec.el)] ?? 0, q = chargeOf(ion)
    if (num(e) && atoms && Math.abs(q - sign * e * atoms) > 1e-9) err(c.r, 'focus.charge', `${w}.ion ${ion}: заряд ${q}, а ${sign > 0 ? 'отдано' : 'принято'} ${e} e⁻ × ${atoms} атом(а) = ${sign * e * atoms}`)
  }
  ionQ(metal, +1, gives, 'focus.metal')
  ionQ(non, -1, takes, 'focus.nonmetal')
  // электроны с предпоследнего слоя показываются явно (CONTRACT §2)
  const inner = (el: string, e: unknown, given: unknown, w: string): void => {
    const o = outer(el)
    if (o === null || !num(e)) return
    const need = Math.max(0, e - o), got = num(given) ? given : 0
    if (got !== need) err(c.r, 'focus.electrons', need ? `${w}: ${el} отдаёт ${e} e⁻, а на внешнем слое ${o} — нужно fromInner: ${need} (CONTRACT §2)` : `${w}.fromInner = ${got}, а ${el} отдаёт ${e} e⁻ с внешнего слоя (${o})`)
  }
  inner(mEl, gives, metal.fromInner, 'focus.metal')
  const lostAgents: Agent[] = [{ el: mEl, e: num(gives) ? gives : null, n: mN || null }]
  extras.forEach((x, i) => {
    const ion = monatomicIon(String(x.f))
    if (!ion || ion.q <= 0) { err(c.r, 'focus.atom', `focus.extraCations[${i}].f «${String(x.f)}» — одноатомный катион`); return }
    if (x.gives !== ion.q) err(c.r, 'focus.charge', `focus.extraCations[${i}]: ${String(x.f)}, а gives ${JSON.stringify(x.gives)}`)
    inner(ion.el, ion.q, x.fromInner, `focus.extraCations[${i}]`)
    lostAgents.push({ el: ion.el, e: ion.q, n: int(x.n, 1) ? x.n : null })
  })
  const given = (num(gives) ? gives * mN : 0) + extras.reduce((s, x) => s + (num(x.gives) && int(x.n, 1) ? x.gives * x.n : 0), 0)
  const taken = num(takes) ? takes * nN : 0
  if (Math.abs(given - taken) > 1e-9) err(c.r, 'focus.electrons', `отдано ${fmt(given)} e⁻ (Σ gives·n) ≠ принято ${fmt(taken)} (Σ takes·n)`)
  if (!int(f.electrons, 1)) { if (f.electrons !== undefined) err(c.r, 'focus.electrons', 'focus.electrons — целое ≥ 1 (на формульную единицу)') }
  else if (f.electrons !== given || f.electrons !== taken) err(c.r, 'focus.electrons', `focus.electrons = ${f.electrons}, а на формульную единицу отдано ${fmt(given)}, принято ${fmt(taken)}`)
  const totals = int(f.electrons, 1) ? [f.electrons, f.electrons * c.productCoef] : []
  if (f.halfReactions !== undefined) halfReactions(c, f.halfReactions, 'focus.halfReactions', { lost: lostAgents, gained: [{ el: nEl, e: num(takes) ? takes : null, n: nN || null }] }, totals)
  if (isObj(non.source)) {
    oneOf(c, 'focus.nonmetal.source.kind', non.source.kind, ['molecule', 'ring', 'solid', 'liquid'])
    if (typeof non.source.f === 'string') inEq(c, non.source.f, 'left', 'focus.nonmetal.source')
  }
  const kept = isObj(non.bondKept) ? non.bondKept.order : non.bondKept ?? null
  const wantKept = c.variant === 'peroxide' ? 1 : c.variant === 'superoxide' ? 1.5 : null
  if (kept !== wantKept) err(c.r, 'focus.bonds', wantKept === null ? `focus.nonmetal.bondKept = ${JSON.stringify(non.bondKept)} — связь неметалла остаётся только у пероксидов (director §6)` : `вариант ${c.variant}: нужно focus.nonmetal.bondKept = { "order": ${wantKept} } (director §6)`)
}

const PATTERNS = ['metalAcid', 'metalWater', 'metalHNO3', 'peroxideReduce', 'ionOxidation', 'disproportionation', 'comproportionation', 'oxidationO2', 'carbothermic', 'radicalPair']
function redox(c: FocusCtx): void {
  const f = c.focus
  oneOf(c, 'focus.pattern', f.pattern, PATTERNS)
  oneOf(c, 'focus.isolate', f.isolate, ['evaporate', 'none', 'solid'])
  if (f.covalent !== undefined && typeof f.covalent !== 'boolean') err(c.r, 'focus.misc', 'focus.covalent — true | false')
  const agent = (a: O, w: string, dir: number): Agent | null => {
    if (typeof a.el !== 'string' || !zOf(a.el)) { err(c.r, 'focus.redox', `${w}.el — символ элемента`); return null }
    if (!num(a.from) || !num(a.to)) { err(c.r, 'focus.redox', `${w}: from / to — степени окисления (числа)`); return null }
    const d = Math.abs(a.to - a.from)
    if (dir * (a.to - a.from) <= 0) err(c.r, 'focus.redox', `${w}: ${a.el} ${a.from} → ${a.to} — ${dir > 0 ? 'восстановитель повышает степень окисления' : 'окислитель понижает степень окисления'}`)
    if (a.e !== d) err(c.r, 'focus.redox', `${w}.e = ${JSON.stringify(a.e)}, а ${a.from} → ${a.to} — это ${d} e⁻ на атом`)
    if (!int(a.n, 1)) err(c.r, 'focus.redox', `${w}.n — сколько атомов ${a.el} меняют степень окисления (по уравнению)`)
    if (typeof a.f === 'string' && c.eq && chargeOf(a.f) === 0) {
      const avail = coefIn(c.eq.left, a.f) * (compOf(a.f)[a.el] ?? 0)
      if (!avail) inEq(c, a.f, 'left', w)
      else if (int(a.n, 1) && a.n > avail) err(c.r, 'focus.redox', `${w}.n = ${a.n}, а атомов ${a.el} в ${coefIn(c.eq.left, a.f)}${a.f} слева всего ${avail}`)
    }
    return { el: a.el, e: d, n: int(a.n, 1) ? a.n : null, from: a.from, to: a.to }
  }
  const R = objs(f.reducer).map((a, i, l) => agent(a, l.length > 1 ? `focus.reducer[${i}]` : 'focus.reducer', +1)).filter((x): x is Agent => !!x)
  const X = objs(f.oxidizer).map((a, i, l) => agent(a, l.length > 1 ? `focus.oxidizer[${i}]` : 'focus.oxidizer', -1)).filter((x): x is Agent => !!x)
  const sum = (xs: Agent[]): number => xs.reduce((s, a) => s + (a.e ?? NaN) * (a.n ?? NaN), 0)
  const given = sum(R), taken = sum(X)
  if (f.electrons !== undefined && !int(f.electrons, 1)) err(c.r, 'focus.balance', 'focus.electrons — целое ≥ 1 (по уравнению сцены)')
  else if (R.length && X.length && Number.isFinite(given) && Number.isFinite(taken)) {
    if (given !== taken) err(c.r, 'focus.balance', `отдано ${fmt(given)} e⁻ (reducer e·n) ≠ принято ${fmt(taken)} (oxidizer e·n)`)
    else if (int(f.electrons, 1) && given !== f.electrons) err(c.r, 'focus.balance', `focus.electrons = ${f.electrons}, а по reducer / oxidizer ${fmt(given)}`)
  }
  if (f.pattern !== 'radicalPair' && f.halfReactions !== undefined) {
    const halves = halfReactions(c, f.halfReactions, 'focus.halfReactions', { lost: R, gained: X }, int(f.electrons, 1) ? [f.electrons] : [])
    if (halves) osMatch(c, halves, [...R, ...X], 'focus.halfReactions')
  }
  if (isObj(f.gas) && typeof f.gas.f === 'string') inEq(c, f.gas.f, 'right', 'focus.gas')
  objs(f.products).forEach((p, i) => { if (typeof p.f === 'string') inEq(c, p.f, 'right', `focus.products[${i}]`) })
}

function neutralization(c: FocusCtx): void {
  const f = c.focus
  oneOf(c, 'focus.isolate', f.isolate, ['evaporate', 'precipitate', 'both'])
  if (isObj(f.indicator)) oneOf(c, 'focus.indicator.name', f.indicator.name, ['litmus', 'phenolphthalein', 'methylOrange'])
  for (const key of ['acid', 'base'] as const) {
    const s = f[key]
    if (!isObj(s) || typeof s.f !== 'string') continue
    const k = c.eq ? coefIn(c.eq.left, s.f) : 0
    if (c.eq && !k) err(c.r, 'focus.species', `focus.${key}.f «${s.f}» нет в левой части уравнения`)
    else if (k && s.n !== k) err(c.r, 'focus.species', `focus.${key}.n = ${JSON.stringify(s.n)}, а в уравнении ${k}${s.f}`)
    if (Array.isArray(s.ions)) { const p = composeProblem(objs(s.ions).map(toFN), s.f, k || undefined); if (p) err(c.r, 'focus.ions', `focus.${key}.ions: ${p}`) }
  }
  if (c.eq && int(f.protons, 1)) {
    const w = coefIn(c.eq.right, 'H₂O')
    if (f.protons !== w) err(c.r, 'focus.protons', `focus.protons = ${f.protons}, а молекул воды в уравнении ${w} (H⁺ + OH⁻ → H₂O)`)
  } else if (f.protons !== undefined && !int(f.protons, 1)) err(c.r, 'focus.protons', 'focus.protons — целое ≥ 1')
  if (isObj(f.salt) && isObj(f.salt.cation) && isObj(f.salt.anion) && str(f.salt.cation.f) && str(f.salt.anion.f)) {
    const p = composeProblem([toFN(f.salt.cation), toFN(f.salt.anion)], c.formula, 1)
    if (p) err(c.r, 'focus.ions', `focus.salt: ${p}`)
    if (f.remainsH !== undefined && f.remainsH !== null) {
      const h = compOf(f.salt.anion.f).H ?? 0
      if (f.remainsH !== h) err(c.r, 'focus.protons', `focus.remainsH = ${JSON.stringify(f.remainsH)}, а атомов H в анионе ${f.salt.anion.f}: ${h}`)
    }
  }
}

const SIGNS = ['precipitate', 'gas', 'weak', 'dissolve', 'color', 'distill', 'dehydrate']
function exchangeSolution(c: FocusCtx): void {
  const f = c.focus
  oneOf(c, 'focus.sign', f.sign, SIGNS)
  oneOf(c, 'focus.mechanism', f.mechanism, ['protonToAnion', 'condense', 'split', 'complex', 'dehydrate'], true)
  if (isObj(f.product)) {
    oneOf(c, 'focus.product.texture', f.product.texture, ['jelly', 'curdy', 'flakes', 'powder', 'crystals', 'needles', 'gel', 'oil'])
    if (typeof f.product.f === 'string') inEq(c, f.product.f, 'right', 'focus.product')
  }
  objs(f.byproducts).forEach((b, i) => {
    oneOf(c, `focus.byproducts[${i}].sign`, b.sign, SIGNS)
    if (typeof b.f === 'string') inEq(c, b.f, 'right', `focus.byproducts[${i}]`)
  })
  objs(f.solutions).forEach((s, i) => {
    if (typeof s.f !== 'string') { err(c.r, 'focus.species', `focus.solutions[${i}].f — формула`); return }
    const k = c.eq ? coefIn(c.eq.left, s.f) : 0
    if (c.eq && !k) err(c.r, 'focus.species', `focus.solutions[${i}].f «${s.f}» нет в левой части уравнения`)
    if (Array.isArray(s.ions)) { const p = composeProblem(objs(s.ions).map(toFN), s.f, k || undefined); if (p) err(c.r, 'focus.ions', `focus.solutions[${i}].ions: ${p}`) }
  })
  const full = c.ionic.full ? sidesOf(c.ionic.full) : null, net = c.ionic.net ? sidesOf(c.ionic.net) : null
  if (Array.isArray(f.spectators)) for (const s of f.spectators) {
    if (typeof s !== 'string') { err(c.r, 'focus.ions', 'focus.spectators — список формул ионов'); continue }
    if (full && (!coefIn(full.left, s) || !coefIn(full.right, s))) err(c.r, 'focus.ions', `зритель ${s} должен стоять в полном ионном уравнении и слева, и справа`)
    if (net && (coefIn(net.left, s) || coefIn(net.right, s))) err(c.r, 'focus.ions', `зритель ${s} есть в сокращённом ионном уравнении`)
  }
  if (net) objs(f.meet).forEach((m, i) => { if (typeof m.f === 'string' && !coefIn(net.left, m.f)) warn(c.r, 'focus.ions', `focus.meet[${i}] ${m.f} нет в левой части сокращённого уравнения`) })
  const hasNet = c.stepIds.includes('net')
  if (hasNet && !c.ionic.net) err(c.r, 'focus.required', 'шаг net есть, а focus.ionicNet нет')
  if (!hasNet && (c.ionic.net || c.ionic.planNet)) err(c.r, 'skeleton', 'шаг net пропущен, а сокращённое ионное уравнение есть (в сценарии или в плане) — пропускать можно только без него (director §3.4)')
  if (c.variant === 'precip-salt-recrystallize' && !(isObj(f.after) && f.after.text === 'recrystallize')) err(c.r, 'focus.after', 'вариант precip-salt-recrystallize: нужно focus.after = { "text": "recrystallize" } (director §3.4)')
}

function oxideToSalt(c: FocusCtx): void {
  const f = c.focus
  oneOf(c, 'focus.mechanism', f.mechanism, ['pairToCenter', 'protonToOxide', 'breakBridges'])
  oneOf(c, 'focus.medium', f.medium, ['solid', 'solution', 'melt'])
  if (isObj(f.donor)) {
    oneOf(c, 'focus.donor.particle', f.donor.particle, ['O²⁻', 'OH⁻', 'CO₃²⁻'])
    if (typeof f.donor.f === 'string') inEq(c, f.donor.f, 'left', 'focus.donor')
  }
  if (isObj(f.acceptor)) {
    oneOf(c, 'focus.acceptor.kind', f.acceptor.kind, ['molecule', 'framework', 'lattice'])
    if (typeof f.acceptor.f === 'string') inEq(c, f.acceptor.f, 'left', 'focus.acceptor')
  }
  const an = isObj(f.anion) ? f.anion : null
  if (an && typeof an.f === 'string' && Array.isArray(an.bonds) && (an.polymer === null || an.polymer === undefined)) {
    const cnt: Comp = {}
    let ok = true
    an.bonds.forEach((b: unknown, i: number) => {
      if (!Array.isArray(b) || b.length !== 4 || !str(b[0]) || !str(b[1]) || !int(b[2], 1) || b[2] > 3 || !int(b[3], 1)) { err(c.r, 'focus.bonds', `focus.anion.bonds[${i}] = ${JSON.stringify(b)} — нужно [центр, лиганд, кратность, сколько]`); ok = false }
      else cnt[b[1]] = (cnt[b[1]] ?? 0) + b[3]
    })
    if (ok) for (const [el, n] of Object.entries(cnt)) {
      const want = compOf(an.f)[el] ?? 0
      if (n !== want) err(c.r, 'focus.bonds', `focus.anion.bonds: лигандов ${el} ${n}, а в ${an.f} — ${want}`)
    }
  }
  if (c.eq && num(f.water) && f.water !== coefIn(c.eq.right, 'H₂O')) err(c.r, 'focus.water', `focus.water = ${f.water}, а H₂O в правой части уравнения: ${coefIn(c.eq.right, 'H₂O')}`)
}

function oxideWater(c: FocusCtx): void {
  const f = c.focus
  oneOf(c, 'focus.mechanism', f.mechanism, ['addWater', 'protonToOxide', 'openCage'])
  if (isObj(f.oxide)) {
    oneOf(c, 'focus.oxide.kind', f.oxide.kind, ['acidic', 'basic'])
    oneOf(c, 'focus.oxide.structure', f.oxide.structure, ['molecule', 'ions', 'cage'])
    if (typeof f.oxide.f === 'string') inEq(c, f.oxide.f, 'left', 'focus.oxide')
  }
  if (c.eq && num(f.water) && f.water !== coefIn(c.eq.left, 'H₂O')) err(c.r, 'focus.water', `focus.water = ${f.water}, а H₂O в левой части уравнения: ${coefIn(c.eq.left, 'H₂O')}`)
  const p = isObj(f.product) && typeof f.product.f === 'string' ? f.product : null
  if (!p) return
  const pf = String(p.f), h = compOf(pf).H ?? 0
  if (bare(pf) !== bare(c.formula)) warn(c.r, 'focus.species', `focus.product.f «${pf}» ≠ ${c.formula}`)
  if (p.groupsOH !== undefined && p.groupsOH !== h) err(c.r, 'focus.misc', `focus.product.groupsOH = ${JSON.stringify(p.groupsOH)}, а атомов H в ${pf}: ${h}`)
  if (p.hydroxides !== undefined && p.hydroxides !== h) err(c.r, 'focus.misc', `focus.product.hydroxides = ${JSON.stringify(p.hydroxides)}, а групп OH в ${pf}: ${h}`)
  if (num(p.groupsOH) && num(p.doubleO) && p.groupsOH + p.doubleO !== (compOf(pf).O ?? 0)) warn(c.r, 'focus.misc', `focus.product: groupsOH ${p.groupsOH} + doubleO ${p.doubleO} ≠ ${compOf(pf).O ?? 0} атомам O в ${pf} (мостики?)`)
}

function dehydration(c: FocusCtx): void {
  const f = c.focus
  if (isObj(f.source)) {
    oneOf(c, 'focus.source.kind', f.source.kind, ['hydroxide', 'acid'])
    if (typeof f.source.f === 'string') inEq(c, f.source.f, 'left', 'focus.source')
  }
  if (isObj(f.result)) oneOf(c, 'focus.result.kind', f.result.kind, ['oxideIon', 'bridge'])
  if (int(f.groups, 1) && int(f.waterOut, 1) && f.groups !== 2 * f.waterOut) warn(c.r, 'focus.water', `focus.groups ${f.groups} ≠ 2 × waterOut ${f.waterOut} (две группы O–H на молекулу воды)`)
  const w = c.eq ? coefIn(c.eq.right, 'H₂O') : 0
  if (w && f.waterOut !== undefined && f.waterOut !== w) err(c.r, 'focus.water', `focus.waterOut = ${JSON.stringify(f.waterOut)}, а H₂O в правой части уравнения: ${w}`)
  const agent = f.agent ?? null
  if (c.variant === 'anhydride-by-p2o5' && !agent) err(c.r, 'focus.required', 'вариант anhydride-by-p2o5: нужен focus.agent — водоотнимающее вещество (director §3.9)')
  if (agent !== null && c.variant !== 'anhydride-by-p2o5') warn(c.r, 'focus.misc', `focus.agent у варианта ${c.variant} — водоотнимающее вещество только у anhydride-by-p2o5`)
  if (typeof agent === 'string') inEq(c, agent, 'left', 'focus.agent')
}

function decomposition(c: FocusCtx): void {
  const f = c.focus
  oneOf(c, 'focus.direction', f.direction, ['heat', 'cool'])
  if (isObj(f.source) && typeof f.source.f === 'string') inEq(c, f.source.f, 'left', 'focus.source')
  if (isObj(f.gas)) {
    oneOf(c, 'focus.gas.test', f.gas.test, ['splint', 'limewater', 'none'])
    if (typeof f.gas.f === 'string') inEq(c, f.gas.f, 'right', 'focus.gas')
  }
  objs(f.residue).forEach((x, i) => { if (typeof x.f === 'string') inEq(c, x.f, 'right', `focus.residue[${i}]`) })
  const rx = isObj(f.redox) ? f.redox : null
  if (!rx) return
  const halves = halfReactions(c, rx.halfReactions, 'focus.redox.halfReactions', null, [])
  if (halves && typeof rx.focusEl === 'string' && num(rx.from) && num(rx.to)) osMatch(c, halves, [{ el: rx.focusEl, e: null, n: null, from: rx.from, to: rx.to }], 'focus.redox')
}

function protonTransfer(c: FocusCtx): void {
  const f = c.focus
  oneOf(c, 'focus.sign', f.sign, ['whiteSmoke', 'crystals', 'gasSmell'])
  const pre = isObj(f.pre) ? f.pre : null
  // донор H⁺ может получаться в focus.pre (2CrO₃ + H₂O → H₂Cr₂O₇) — тогда его нет в уравнении сцены
  const preRight = pre && str(pre.eq) ? sidesOf(pre.eq)?.right ?? [] : []
  if (isObj(f.donor)) {
    oneOf(c, 'focus.donor.medium', f.donor.medium, ['gas', 'solution', 'water'])
    if (typeof f.donor.f === 'string' && !coefIn(preRight, f.donor.f)) inEq(c, f.donor.f, 'left', 'focus.donor')
  }
  if (isObj(f.acceptor)) {
    oneOf(c, 'focus.acceptor.kind', f.acceptor.kind, ['molecule', 'ion'])
    if (typeof f.acceptor.f === 'string') inEq(c, f.acceptor.f, 'left', 'focus.acceptor')
  }
  if (f.transfers !== undefined && !int(f.transfers, 1)) err(c.r, 'focus.protons', 'focus.transfers — целое ≥ 1')
  if ((c.variant === 'via-carbonic' || c.variant === 'via-chromic') && !(pre && str(pre.eq))) err(c.r, 'focus.required', `вариант ${c.variant}: нужен focus.pre = { "eq": "…" } — откуда берутся H⁺ (director §3.11)`)
  if (pre && str(pre.eq)) { const p = balanceProblem(pre.eq); if (p) err(c.r, 'focus.equation', `focus.pre.eq: ${p}`) }
}

function hydration(c: FocusCtx): void {
  const f = c.focus
  oneOf(c, 'focus.kind', f.kind, ['hydrate', 'doubleHydrate', 'hbondEquilibrium', 'mixture'])
  const w = isObj(f.water) ? f.water : null
  if (w && (f.kind === 'hydrate' || f.kind === 'doubleHydrate')) {
    const part = c.formula.split('·').find((x) => /^\d*H₂O$/.test(x))
    const nW = part ? Number(/^(\d*)/.exec(part)![1] || 1) : 0
    if (w.n !== nW) err(c.r, 'focus.water', `focus.water.n = ${JSON.stringify(w.n)}, а в ${c.formula} молекул воды ${nW}`)
  }
  if (w && int(w.n, 1) && int(w.nearCation, 0) && w.nearCation > w.n) err(c.r, 'focus.water', `focus.water.nearCation ${w.nearCation} > water.n ${w.n}`)
  if (f.showInScene !== undefined) {
    if (!int(f.showInScene, 1) || f.showInScene > 7) err(c.r, 'focus.water', 'focus.showInScene — целое 1–7 (director §3.12)')
    else if (w && int(w.n, 1) && f.showInScene > w.n) err(c.r, 'focus.water', `focus.showInScene ${f.showInScene} > water.n ${w.n}`)
  }
  if (isObj(f.salt) && typeof f.salt.f === 'string' && Array.isArray(f.salt.ions)) {
    const p = composeProblem(objs(f.salt.ions).map(toFN), f.salt.f)
    if (p) err(c.r, 'focus.ions', `focus.salt.ions: ${p}`)
  }
}

function network(c: FocusCtx): void {
  const f = c.focus
  dEN(c, f.dEN, 'focus.dEN')
  if (str(f.ratio) && isObj(f.center) && isObj(f.ligand)) {
    const m = /^\s*(\d+)\s*:\s*(\d+)\s*$/.exec(f.ratio), comp = compOf(c.formula)
    const a = comp[String(f.center.el)] ?? 0, b = comp[String(f.ligand.el)] ?? 0
    if (!m) err(c.r, 'focus.misc', `focus.ratio «${f.ratio}» — запись «1 : 2»`)
    else if (!a || !b || a * Number(m[2]) !== b * Number(m[1])) err(c.r, 'focus.composition', `focus.ratio ${f.ratio}, а в ${c.formula} ${String(f.center.el)} : ${String(f.ligand.el)} = ${a} : ${b}`)
  }
  if (Array.isArray(f.growth) && !f.growth.every((x: unknown, i: number, l: unknown[]) => int(x, 1) && (i === 0 || x > (l[i - 1] as number))))
    err(c.r, 'focus.misc', `focus.growth ${JSON.stringify(f.growth)} — растущие целые (1, 3, 7)`)
}

const BY_ARCHETYPE: Record<string, (c: FocusCtx) => void> = {
  simpleFromAtoms, covalentFromElements, ionicFromElements, exchangeSolution, neutralization, redox,
  oxideToSalt, oxideWater, dehydration, decomposition, protonTransfer, hydration, network,
}

/** все проверки focus: ключи скелета, общий обход, архетип */
export function checkFocus(c: FocusCtx): void {
  const f = c.focus
  for (const k of c.required) if (f[k] === undefined || f[k] === null) err(c.r, 'focus.required', `нет focus.${k} (обязательно для ${c.archetype}, skeletons.json)`)
  const known = new Set([...c.required, ...c.optional, 'ionicFull', 'ionicNet'])
  for (const k of Object.keys(f)) if (!known.has(k)) warn(c.r, 'focus.unknown', `focus.${k} — нет в скелете ${c.archetype} (опечатка?)`)
  walk(f, 'focus', '', (o, p) => {
    if (typeof o.el === 'string' && ('shells' in o || 'mode' in o)) atomSpec(c, o, p)
    else if (typeof o.f === 'string' && 'shells' in o) ionSpec(c, o, p)
    if ('n' in o && !int(o.n, 1)) err(c.r, 'focus.n', `${p}.n = ${JSON.stringify(o.n)} — целое ≥ 1`)
    if (typeof o.f === 'string' && /\d/.test(o.f.replace(/(^|·)\d+/g, '$1'))) err(c.r, 'focus.formula', `${p}.f «${o.f}» — нужны Unicode-индексы (H₂SO₄, Fe³⁺)`)
    if ('lonePairs' in o) lonePairs(c, o.lonePairs, `${p}.lonePairs`)
  })
  checkTints(c.r, f, 'focus', c.tints)
  BY_ARCHETYPE[c.archetype]?.(c)
}
