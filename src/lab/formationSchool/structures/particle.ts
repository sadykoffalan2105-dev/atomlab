// Отдельные частицы: ion3d — ион целиком (одноатомный шар с зарядом; многоатомный — гантель, треугольник, пирамида,
// тетраэдр, NH₄⁺, комплекс [Zn(OH)₄]²⁻) с зарядом справа сверху; speciesRow — частицы раствора в ряд (итог `solution`:
// H₂CO₃, H⁺, HCO₃⁻ …); molByFormula — молекула карточки по формуле («CO₂» → co2).
import { compoundById } from '../../../data/compounds'
import { chargeOf } from '../engine/equation'
import { elStyle } from '../engine/palette'
import type { Stage } from '../engine/index'
import { sway } from './fit'
import type { StructView } from './fit'
import { ionR, oxText } from './ionicLattice'
import { ionTpl, parseElems, qText } from './ions'
import { molModel } from './molecule'
import type { MolModel } from './molecule'
import { Struct } from './struct'
import type { SAtomDef, SBondDef, SPartIn } from './struct'
import { add, centroid, mul, sub } from './vec'
import type { V3 } from './vec'

let byFormula: Map<string, string> | null = null
/** id карточки по формуле (Unicode-индексы): «CO₂» → 'co2'; prefer — id, если его формула совпадает */
export function compoundIdByFormula(f: string, prefer?: string): string | null {
  if (prefer && compoundById[prefer]?.formulaUnicode === f) return prefer
  if (!byFormula) {
    byFormula = new Map()
    for (const c of Object.values(compoundById)) if (!byFormula.has(c.formulaUnicode)) byFormula.set(c.formulaUnicode, c.id)
  }
  return byFormula.get(f) ?? null
}
/** модель молекулы по формуле (или null, если такой карточки нет) */
export function molByFormula(f: string, prefer?: string): MolModel | null {
  const id = compoundIdByFormula(f, prefer)
  return id ? molModel(id) : null
}

export type ParticleBuild = { defs: SAtomDef[]; bonds: SBondDef[]; part: SPartIn }

/** частица (ион или молекула) в начале координат: атомы, связи, часть Struct (номер part — pi, атомы — с base) */
export function particleDefs(f: string, pi: number, base: number, o: { L?: number; prefer?: string } = {}): ParticleBuild | null {
  const z = chargeOf(f), els = parseElems(f), tot = els.reduce((s, e) => s + e.n, 0)
  const defs: SAtomDef[] = [], bonds: SBondDef[] = []
  if (z !== 0) {
    // связь центр–лиганд 1,25 ед.; гантель X₂ длиннее (1,55), чтобы между шарами была видна палочка
    const T = ionTpl(f), L = o.L ?? (T.shape === 'dumbbell' ? 1.55 : 1.25)
    if (T.shape === 'mono') {
      defs.push({ el: T.atoms[0].el, p: [0, 0, 0], r: ionR(T.atoms[0].el, z), part: pi, q: qText(z), label: true, ox: oxText(z) })
    } else {
      // шаблон: связь центр–лиганд = L (гантель — L), атомы — шары элементов чуть меньше обычных
      const anchor = T.anchor >= 0 ? T.atoms[T.anchor].p : centroid(T.atoms.map((a) => a.p))
      T.atoms.forEach((a) => defs.push({ el: a.el, p: mul(sub(a.p, anchor), L), r: elStyle(a.el).r * 0.78, part: pi, label: a.el !== 'H' || tot <= 3 }))
      T.bonds.forEach(([i, j, ord]) => bonds.push({ a: base + i, b: base + j, order: ord, kind: 'bond' }))
    }
    const atoms = defs.map((_, i) => base + i)
    return { defs, bonds, part: { i: pi, f, role: z > 0 ? 'cation' : 'anion', charge: z, c: [0, 0, 0], atoms, nb: [], key: 0, tag: defs.length > 1 ? qText(z) : undefined } }
  }
  const m = molByFormula(f, o.prefer)
  if (!m) return null
  m.atoms.forEach((a) => defs.push({ el: a.el, p: [...a.p] as V3, r: elStyle(a.el).r * 0.86, part: pi, label: true }))
  m.bonds.forEach(([i, j, ord]) => bonds.push({ a: base + i, b: base + j, order: ord || 1, kind: ord ? 'bond' : 'dash' }))
  return { defs, bonds, part: { i: pi, f, role: 'mol', charge: 0, c: [0, 0, 0], atoms: defs.map((_, i) => base + i), nb: [], key: 0 } }
}

/** ион целиком: многоатомный — с зарядом справа сверху (pose({ tags: 1 })), одноатомный — заряд у символа */
export function ion3d(S: Stage, f: string, o: { L?: number; view?: StructView } = {}): Struct {
  const b = particleDefs(f, 0, 0, { L: o.L })
  if (!b) throw new Error(`formationSchool: ion3d — не ион «${f}»`)
  // проверка состава: атомы = формула иона
  const want = parseElems(f), have = b.defs.map((d) => d.el)
  console.assert(want.every((w) => have.filter((x) => x === w.el).length === w.n) && have.length === want.reduce((x, w) => x + w.n, 0), `ion3d ${f}: состав`, have.join(''))
  const st = new Struct(S, 'ion:' + f, b.defs, [b.part], b.bonds, { fit: 1, view: o.view ?? sway(0, 0.3, 0.5) })
  st.labelsDefault = 1
  return st
}

/** частицы раствора в ряд (слева направо, по центру; cols — по столько в строке, строки сверху вниз): ионы и молекулы
 *  итога `solution`; неизвестные формулы — пропуск (список в missing) */
export function speciesRow(S: Stage, species: readonly string[], o: { gap?: number; cols?: number; prefer?: string; view?: StructView } = {}): Struct & { missing: string[] } {
  const defs: SAtomDef[] = [], bonds: SBondDef[] = [], parts: SPartIn[] = [], missing: string[] = []
  const widths: number[] = [], heights: number[] = []
  for (const f of species) {
    const b = particleDefs(f, parts.length, defs.length, { prefer: o.prefer })
    if (!b) { missing.push(f); continue }
    defs.push(...b.defs); bonds.push(...b.bonds); parts.push(b.part)
    // частица вращается вокруг вертикали: полуширина — по радиусу в плоскости xz
    widths.push(Math.max(...b.defs.map((d) => Math.hypot(d.p[0], d.p[2]) + d.r)))
    heights.push(Math.max(...b.defs.map((d) => Math.abs(d.p[1]) + d.r)))
  }
  // раскладка: строки по cols частиц, в строке — частица за частицей с зазором gap; строки — с тем же зазором
  const gap = o.gap ?? 0.9, cols = Math.max(1, o.cols ?? parts.length), rows: number[][] = []
  parts.forEach((_, k) => (rows[Math.floor(k / cols)] ??= []).push(k))
  const rowH = rows.map((r) => Math.max(...r.map((k) => heights[k])))
  const totalH = rowH.reduce((s, h) => s + 2 * h, 0) + gap * Math.max(0, rows.length - 1)
  let y = totalH / 2
  rows.forEach((r, ri) => {
    const total = r.reduce((s, k) => s + 2 * widths[k], 0) + gap * Math.max(0, r.length - 1)
    let x = -total / 2
    const cy = y - rowH[ri]
    for (const k of r) {
      const p = parts[k], dx = x + widths[k]
      p.c = [dx, cy, 0]
      for (const ai of p.atoms) defs[ai].p = add(defs[ai].p, [dx, cy, 0])
      x += 2 * widths[k] + gap
    }
    y -= 2 * rowH[ri] + gap
  })
  parts.forEach((p, k) => { p.nb = [k - 1, k + 1].filter((j) => j >= 0 && j < parts.length) })
  const st = new Struct(S, 'species:' + species.join(','), defs, parts, bonds, { center: 0, view: o.view ?? sway(0, 0.2, 0.25) }) as Struct & { missing: string[] }
  st.labelsDefault = 1
  st.missing = missing
  return st
}
