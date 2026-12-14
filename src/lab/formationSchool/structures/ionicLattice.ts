// ionicLattice(S, {kind, ions, …}) — фрагмент ионной решётки для «Итога» в стиле эскиза NaCl: аккуратные шарики-ионы,
// тонкие линии-соседства, рост от главной пары по оболочкам, подсветка «центральный ион и его соседи» (верное КЧ),
// медленный поворот (st.turn). Многоатомные ионы стоят в узлах целиком — гантель, треугольник, пирамида, тетраэдр
// (NH₄⁺ тоже) — с зарядом справа сверху. Вписано по правилам кадра FIT: подсвеченная группа ≥ 45 % рабочей зоны,
// шары не мельче 0,32 ед.; что не влезает при таком масштабе — обрезано снаружи.
import { covalentRadiusPm, ionicRadiusPm } from '../../../chemistry/data/atomicData'
import type { ElementSymbol } from '../../../chemistry/data/atomicData'
import { chargeOf } from '../engine/equation'
import { elColor, elCss, elStyle, hexCss } from '../engine/palette'
import { rich } from '../engine/richText'
import { pose as place } from '../engine/index'
import type { Atom, Stage, Theme } from '../engine/index'
import { latticeFragment, latticeKind } from './crystal'
import type { Fragment, FragPart } from './crystal'
import { FIT, SPIN, fitScale, fitsBox, frameBox, hlScale, partBalls, sphereSize, sway } from './fit'
import type { Ball, StructView } from './fit'
import { ionTpl, parseElems, qText } from './ions'
import type { IonTpl } from './ions'
import { Struct } from './struct'
import type { SAtomDef, SBondDef, SPartIn } from './struct'
import { add, dist, len, mul, norm, rotAxis, rotFromTo, sub } from './vec'
import type { V3 } from './vec'

export type IonSpec = { f: string; n: number }
export type IonicLatticeOpts = {
  /** вид решётки (final.lattice): rocksalt | cscl | sphalerite | wurtzite | corundum | troilite | zncl2 | litharge |
   *  calcite | barite | antifluorite | fluorite | rutile | cuprite | tenorite | layeredCdCl2 | layeredCdI2 | layeredMX3 |
   *  spinel | chainCuCl2 | chainHgO | dimerM2X6 | schema (и синонимы: nias, layer, nacl, cdi2 …) */
  kind: string
  /** ионы на формульную единицу, как final.ions: [{f: 'Ca²⁺', n: 1}, {f: 'OH⁻', n: 2}] */
  ions?: IonSpec[]
  /** короче для двух видов ионов */
  cation?: string
  anion?: string
  /** кратчайшее катион–анион в сцене до вписывания (по умолчанию 2,2 — как в эскизе NaCl; schema с многоатомными — 2,5) */
  d?: number
  /** место в кадре: полуширина и полувысота, ед. при zoom 0,8 (по умолчанию FIT.boxH = 6,8 и FIT.boxV = 4,3) */
  fit?: number
  fitV?: number
  /** zoom сцены на шаге с решёткой, если не 0,8: правила кадра пересчитываются */
  zoom?: number
  /** false — без вписывания (масштаб 1, без обрезки): своя композиция сцены */
  autoFit?: boolean
  /** чьих соседей подсвечивать: катиона (по умолчанию) или аниона */
  hlRole?: 'cation' | 'anion'
  /** атомы сцены для затравки (главная пара): центральная частица и её сосед — в порядке атомов шаблона */
  center?: Atom[]
  partner?: Atom[]
  /** кратности связей внутри многоатомных ионов (по умолчанию — как в школьной формуле) */
  orders?: boolean
  /** ожидаемые КЧ из сценария (final.cn) — проверяются console.assert; null — не проверять */
  cn?: ReadonlyArray<number | null> | null
  /** вид на «Итоге» (по умолчанию: цепи и димеры покачиваются, остальное медленно вращается) */
  view?: Partial<StructView>
  /** слоистые типы (layeredCdI2, layeredCdCl2, layeredMX3): сколько слоёв показать (по умолчанию 1, как в эталоне Ca(OH)₂) */
  layers?: number
  /** компактная схема для солей с многоатомными ионами (тетраэдр, треугольник, пирамида, Cr₂O₇): узел-многогранник
   *  одной ориентации, лиганды ближе и мельче, линии — к центру частицы, у schema — блок 3 × 2 × 2 (меньше узлов, ионы
   *  крупнее), один анион — крупно с подписями атомов. По умолчанию — если такие ионы есть; false — как раньше */
  compact?: boolean
}

export type LatticeSpecies = { role: 'cation' | 'anion'; f: string; n: number; charge: number; tpl: IonTpl }
export type IonicLattice = Struct & {
  fragment: Fragment
  /** решётка после синонимов: 'rocksalt', 'layer', 'schema' …; spinel — 'spinel' */
  lattice: string
  /** виды ионов: роль, формула, шаблон */
  species: LatticeSpecies[]
  /** КЧ подсвеченной частицы: число атомов-соседей и число частиц-соседей */
  cn: number
  cnParts: number
  /** частицы, у которых во фрагменте ВСЕ соседи кристалла (для pose({hlPart}) — подсветка с полным КЧ) */
  complete: number[]
  /** легенда как в эскизе NaCl: цветные точки и формулы ионов (HTML) */
  legend(theme: Theme): string
  /** «FeO·Fe₂O₃» — запись смешанного оксида (шпинель), иначе '' */
  formulaNote: string
  /** компактная схема (многоатомные ионы): решётку покачивать по st.turn, а не вращать */
  compact: boolean
  /** вписывание: масштаб (запечён в координаты), сколько частиц обрезано, диаметр подсвеченной группы (ед.) и его доля
   *  рабочей зоны */
  fitInfo: { scale: number; trimmed: number; hlSize: number; hlFrac: number }
}

/** радиус иона в сцене по радиусу Шеннона (пм): Na⁺ 102 → 0,46, Cl⁻ 181 → 0,64 (как в эскизе NaCl) */
export function ionR(el: string, z: number): number {
  let pm: number | null
  try { pm = ionicRadiusPm(el as ElementSymbol, z) } catch { pm = null }
  if (!pm) {
    let cov = 75
    try { cov = covalentRadiusPm(el as ElementSymbol) } catch { /* элемента нет в таблице */ }
    pm = z < 0 ? cov + 45 * Math.abs(z) : Math.max(45, cov * 0.62)
  }
  return 0.24 + 0.0022 * pm
}
/** радиусы ионов-«шаров» с атомом H (Шеннон / термохимические): узел решётки — сам ион */
const HYD_PM: Record<string, number> = { 'OH⁻': 137, 'HS⁻': 207 }
/** смесь двух цветов 0xRRGGBB */
export const mixHex = (a: number, b: number, k: number): number =>
  [16, 8, 0].reduce((s, sh) => s | (Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k) << sh), 0)
/** радиус атома внутри многоатомной частицы */
export const groupR = (el: string): number => elStyle(el).r * (el === 'H' ? 0.55 : 0.52)
/** степень окисления для чипа: 2 → «+2», −1 → «−1» */
export const oxText = (z: number): string => (z > 0 ? '+' : z < 0 ? '−' : '') + Math.abs(z)
/** гантели, которые в кристалле параллельны друг другу (тип CaC₂ — «вытянутый NaCl»: CaC₂, KO₂, BaO₂, Na₂O₂ …);
 *  S₂²⁻ пирита смотрит по четырём диагоналям куба */
const DUMB_PARALLEL = new Set(['C₂²⁻', 'O₂²⁻', 'O₂⁻'])
/** многоатомные частицы-«многогранники» (ревью Fable О2): в компактной схеме все смотрят одинаково — вершиной тетраэдра
 *  вверх, треугольник плашмя, у пирамиды O внизу, у Cr₂O₇ мостик сверху — решётка читается рядами, а не клубком */
const POLY_DIR: Readonly<Record<string, V3>> = { tetrahedron: [0, 1, 0], triangle: [0, 1, 0], pyramid: [0, 1, 0], bent: [0, 1, 0], ditetrahedron: [1, 0, 0] }
const isPoly = (T: IonTpl): boolean => T.shape in POLY_DIR
/** компактная схема — один слой 4 × 3 узла лицом к зрителю (шахматный порядок катионов и анионов): в блоке из
 *  двух слоёв многогранники задних узлов ложатся на передние и снова получается клубок */
const SCHEMA_DIMS: readonly [number, number, number] = [4, 3, 1]
/** значок частицы для легенды: проекция шаблона (в ориентации компактной схемы) — центр и лиганды с палочками */
function polyGlyph(T: IonTpl, theme: Theme): string {
  // ориентация как в решётке, затем наклон к зрителю (плоский треугольник иначе виден ребром)
  // гантель / линейная / OH⁻ — лёжа, без наклона
  const poly = isPoly(T), R1 = rotFromTo(T.axis, POLY_DIR[T.shape] ?? [1, 0, 0])
  const tilt = rotAxis([1, 0, 0], poly ? 0.85 : 0), turnY = rotAxis([0, 1, 0], poly ? 0.35 : 0)
  const pts = T.atoms.map((a) => { const q = turnY(tilt(R1(a.p))); return { x: q[0], y: -q[1], el: a.el } })
  const x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x)), y0 = Math.min(...pts.map((p) => p.y)), y1 = Math.max(...pts.map((p) => p.y))
  const W = 24, H = 18, k = Math.min((W - 8) / Math.max(0.01, x1 - x0), (H - 8) / Math.max(0.01, y1 - y0))
  const P = pts.map((p) => ({ ...p, x: 4 + (p.x - x0) * k + ((W - 8) - (x1 - x0) * k) / 2, y: 4 + (p.y - y0) * k + ((H - 8) - (y1 - y0) * k) / 2 }))
  const line = T.bonds.map(([i, j]) => `<line x1="${P[i].x.toFixed(1)}" y1="${P[i].y.toFixed(1)}" x2="${P[j].x.toFixed(1)}" y2="${P[j].y.toFixed(1)}" stroke="#9aa6b8" stroke-width="1.3"/>`).join('')
  const big = (el: string): boolean => (el !== 'O' && el !== 'H') || !T.atoms.some((a) => a.el !== 'O' && a.el !== 'H')
  const dots = P.map((p, i) => ({ p, i })).sort((a, b) => Number(big(a.p.el)) - Number(big(b.p.el)))
    .map(({ p }) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${big(p.el) ? 3.6 : 2.6}" fill="${elCss(p.el, theme)}"/>`).join('')
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="vertical-align:-0.3em;margin-right:0.3em">${line}${dots}</svg>`
}

/** легенда как в эскизе NaCl: цветная точка и формула каждого иона (цвет — главного элемента: у многоатомного — центра) */
export function ionLegend(fs: readonly string[], theme: Theme, own?: (f: string) => number | undefined, glyphs = false): string {
  return fs.map((f) => {
    const T = ionTpl(f), el = T.shape === 'mono' ? T.atoms[0].el : (T.atoms.find((a) => a.el !== 'O' && a.el !== 'H') ?? T.atoms[0]).el, c = own?.(f)
    // многоатомная частица — значком из её атомов (у O₂²⁻ не одна красная точка, а гантель; ревью Fable)
    if (glyphs && T.shape !== 'mono' && T.atoms.length > 1) return polyGlyph(T, theme) + rich(f)
    return `<i class="dot" style="background:${c !== undefined ? hexCss(c) : elCss(el, theme)}"></i>${rich(f)}`
  }).join('&nbsp;&nbsp;&nbsp;&nbsp;')
}

type Assembled = { defs: SAtomDef[]; bonds: SBondDef[]; parts: SPartIn[]; nbs: Array<Set<number>> }

/** узлы фрагмента → атомы сцены (единицы сцены до вписывания), связи внутри частиц и линии-соседства */
function assemble(F: Fragment, spOf: (p: FragPart) => LatticeSpecies, spColor: Map<LatticeSpecies, number | undefined>,
  o: { d: number; k: number; sz: number; rs: number; orders: boolean; kind: string; compact?: boolean; detail?: number }): Assembled {
  const { d, k, sz, rs } = o
  const defs: SAtomDef[] = [], bonds: SBondDef[] = [], parts: SPartIn[] = []
  F.parts.forEach((p, pi) => {
    const sp = spOf(p), atoms: number[] = []
    const C = mul(p.c, k)
    let tag: string | undefined
    // компактная схема: лиганды многогранника ближе к центру и мельче; «подробный» анион — крупнее, с подписями атомов
    // двойной тетраэдр Cr₂O₇²⁻ длиннее шага узлов — у него лиганды ещё ближе и мельче (между ионами — зазор, ревью Fable)
    const cp = !!o.compact && isPoly(sp.tpl), det = cp && pi === o.detail, di = sp.tpl.shape === 'ditetrahedron'
    const lk = !cp ? 1 : det ? (di ? 0.95 : 1.3) : di ? 0.64 : 0.86, rk = !cp ? 1 : det ? (di ? 1.05 : 1.25) : di ? 0.7 : 0.8
    if (p.atoms?.length) {
      // настоящие атомы группы (кальцит, барит): центр + лиганды, кратности — по школьной формуле иона
      const c0 = mul(p.atoms[0].p, k)
      p.atoms.forEach((a, n) => {
        atoms.push(defs.length)
        const q = mul(a.p, k)
        defs.push({ el: a.el, p: n ? add(c0, mul(sub(q, c0), lk)) : q, r: groupR(a.el) * sz * (n ? rk : det ? 1.1 : 1), part: pi, ...(det ? { label: true, labAlways: true } : {}) })
      })
      const ords = sp.tpl.bonds.map((b) => b[2])
      for (let n = 1; n < p.atoms.length; n++) bonds.push({ a: atoms[0], b: atoms[n], order: o.orders ? ords[n - 1] ?? 1 : 1, kind: 'bond' })
      tag = qText(sp.charge)
    } else if (sp.tpl.shape === 'mono') {
      const el = sp.tpl.atoms[0].el
      atoms.push(defs.length)
      defs.push({ el, p: C, r: ionR(el, sp.charge) * sz * rs, part: pi, q: qText(sp.charge), label: true, color: spColor.get(sp), ox: oxText(sp.charge) })
    } else {
      // шаблон многоатомного иона: ось шаблона → направление узла, поворот вокруг оси; связь A–X = 0,34·d
      // (гантель X₂ — 0,45·d, чтобы палочка была видна; катион NH₄⁺ — 0,42·d: иначе тетраэдр теряется среди анионов)
      const T = sp.tpl, L = (T.shape === 'dumbbell' ? 0.45 : sp.charge > 0 ? 0.42 : 0.34) * d * rs * lk
      // OH⁻ (HS⁻): атом в узле — сам ион (радиус иона 137 пм, подпись «OH⁻»), атом H — у его края
      const hyd = T.shape === 'diatomic' && T.anchor >= 0 && T.atoms.some((a) => a.el === 'H')
      const rA = (0.24 + 0.0022 * (HYD_PM[sp.f] ?? 140)) * sz * rs
      const R1 = rotFromTo(T.axis, p.dir ?? T.axis), ax = p.dir ?? T.axis
      const R2 = p.spin ? rotAxis(ax, p.spin) : (q: readonly number[]): V3 => [q[0], q[1], q[2]]
      const anchor = T.anchor >= 0 ? T.atoms[T.anchor].p : mul(T.atoms.reduce((s, a) => add(s, a.p), [0, 0, 0] as V3), 1 / T.atoms.length)
      T.atoms.forEach((a, n) => {
        const q = R2(R1(sub(a.p, anchor))), main = hyd && n === T.anchor
        atoms.push(defs.length)
        defs.push({
          el: a.el, p: add(C, hyd ? mul(norm(q), main ? 0 : rA + 0.1 * sz) : mul(q, L)), r: main ? rA : groupR(a.el) * sz * rs * (cp && n !== T.anchor ? rk : det ? 1.1 : 1), part: pi,
          label: main || det, labAlways: det || undefined, sym: main ? rich(sp.f.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+$/, '')) : undefined, q: main ? qText(sp.charge) : undefined,
        })
      })
      for (const [i, j, ord] of T.bonds) bonds.push({ a: atoms[i], b: atoms[j], order: o.orders ? ord : 1, kind: 'bond' })
      if (!hyd) tag = qText(sp.charge)
    }
    // проверка состава частицы: атомы = формула иона
    const want = parseElems(sp.f), have = atoms.map((i) => defs[i].el)
    console.assert(want.every((w) => have.filter((x) => x === w.el).length === w.n) && have.length === want.reduce((x, w) => x + w.n, 0),
      `ionicLattice ${o.kind}: состав частицы ${sp.f}`, have.join(''))
    parts.push({ i: pi, f: sp.f, role: p.role, charge: sp.charge, c: C, atoms, nb: [], key: p.key, tag })
  })
  // линии-соседства: катион ↔ ближайший атом аниона (у групп с настоящими атомами — атом-лиганд контакта)
  const nbs = parts.map(() => new Set<number>())
  // компактная схема: линия — к центру многогранника (у Cr₂O₇ — к ближнему атому), одна на пару частиц
  const core = (pi: number): number => {
    const T = spOf(F.parts[pi]).tpl
    return o.compact && isPoly(T) && T.shape !== 'ditetrahedron' ? parts[pi].atoms[F.parts[pi].atoms?.length ? 0 : Math.max(0, T.anchor)] : -1
  }
  const drawn = new Set<string>()
  for (const ct of F.contacts) {
    const fresh = !nbs[ct.a].has(ct.b)
    nbs[ct.a].add(ct.b); nbs[ct.b].add(ct.a)
    const A = parts[ct.a], B = parts[ct.b]
    const ca = core(ct.a), cb = core(ct.b)
    if (ca >= 0 || cb >= 0) {
      const key = `${ct.a}:${ct.b}`
      if (!fresh || drawn.has(key)) continue
      drawn.add(key)
      let ia = ca >= 0 ? ca : A.atoms[0], ib = cb >= 0 ? cb : B.atoms[0], bd = Infinity
      if (ca < 0) for (const x of A.atoms) { const dd = dist(defs[x].p, defs[ib].p); if (dd < bd) { bd = dd; ia = x } }
      if (cb < 0) { bd = Infinity; for (const y of B.atoms) { const dd = dist(defs[ia].p, defs[y].p); if (dd < bd) { bd = dd; ib = y } } }
      bonds.push({ a: ia, b: ib, order: 1, kind: 'link' })
      continue
    }
    let ia = A.atoms[0], ib = ct.bi >= 0 ? B.atoms[ct.bi] : B.atoms[0], bd = Infinity
    if (ct.bi < 0) for (const x of A.atoms) for (const y of B.atoms) { const dd = dist(defs[x].p, defs[y].p); if (dd < bd) { bd = dd; ia = x; ib = y } }
    else for (const x of A.atoms) { const dd = dist(defs[x].p, defs[ib].p); if (dd < bd) { bd = dd; ia = x } }
    bonds.push({ a: ia, b: ib, order: 1, kind: 'link' })
  }
  parts.forEach((p, i) => { p.nb = [...nbs[i]] })
  return { defs, bonds, parts, nbs }
}

/** сдвинуть фрагмент по вертикали так, чтобы его шары были поровну выше и ниже центра (вращение — вокруг вертикали) */
function centerY(A: Assembled): void {
  const y0 = Math.min(...A.defs.map((x) => x.p[1] - x.r)), y1 = Math.max(...A.defs.map((x) => x.p[1] + x.r)), dy = (y0 + y1) / 2
  if (Math.abs(dy) < 1e-6) return
  for (const x of A.defs) x.p = [x.p[0], x.p[1] - dy, x.p[2]]
  for (const p of A.parts) p.c = [p.c[0], p.c[1] - dy, p.c[2]]
}

/** фрагмент без обрезанных частиц (keep[i] = false): контакты, центр и затравка — по новым номерам */
function subFragment(F: Fragment, keep: boolean[]): Fragment {
  const map = new Map<number, number>()
  F.parts.forEach((_, i) => { if (keep[i]) map.set(i, map.size) })
  return {
    ...F,
    parts: F.parts.filter((_, i) => keep[i]),
    contacts: F.contacts.filter((c) => map.has(c.a) && map.has(c.b)).map((c) => ({ ...c, a: map.get(c.a)!, b: map.get(c.b)! })),
    center: map.get(F.center) ?? 0,
    partner: F.partner >= 0 ? map.get(F.partner) ?? -1 : -1,
  }
}

/** центр подсветки: центральный катион; для hlRole 'anion' — анион со всеми соседями ближе всех к середине */
function pickCenter(F: Fragment, nbs: Array<Set<number>>, role?: 'cation' | 'anion'): number {
  if (!role || F.parts[F.center].role === role) return F.center
  const inner = F.parts.map((p, i) => ({ p, i })).filter((x) => x.p.role === role)
    .sort((x, y) => nbs[y.i].size - nbs[x.i].size || len(x.p.c) - len(y.p.c))
  return inner.length ? inner[0].i : F.center
}

export function ionicLattice(S: Stage, o: IonicLatticeOpts): IonicLattice {
  const spinel = o.kind === 'spinel'
  const kind = latticeKind(o.kind)
  // --- виды ионов
  const list: IonSpec[] = o.ions?.length ? o.ions : [{ f: o.cation ?? 'Na⁺', n: 1 }, { f: o.anion ?? 'Cl⁻', n: 1 }]
  const species: LatticeSpecies[] = list.map((s) => {
    const charge = chargeOf(s.f)
    return { role: charge > 0 ? 'cation' : 'anion', f: s.f, n: s.n, charge, tpl: ionTpl(s.f) }
  })
  const cats = species.filter((s) => s.role === 'cation'), ans = species.filter((s) => s.role === 'anion')
  console.assert(cats.length > 0 && ans.length > 0, `ionicLattice ${o.kind}: нужны и катионы, и анионы`, list.map((s) => s.f).join(' '))
  // заряд формульной единицы = 0
  console.assert(species.reduce((x, s) => x + s.charge * s.n, 0) === 0, `ionicLattice ${o.kind}: формульная единица не нейтральна`, list.map((s) => `${s.n}·${s.f}`).join(' + '))
  if (species.some((s) => s.f === 'SiO₃²⁻')) console.warn('ionicLattice: SiO₃²⁻ — не отдельный ион, а цепь тетраэдров: chain({ unit: \'SiO₄\', side: \'O⁻\', cation })')
  const compact = o.compact ?? species.some((s) => isPoly(s.tpl))
  let F = latticeFragment(kind, { cat: cats.map((s) => s.n), an: ans.map((s) => s.n), centerRole: kind === 'schema' ? undefined : o.hlRole, layers: o.layers, dims: compact && kind === 'schema' ? SCHEMA_DIMS : undefined })
  const spOf = (p: FragPart): LatticeSpecies => (p.role === 'cation' ? cats[p.sp] ?? cats[0] : ans[p.sp] ?? ans[0])
  // компактная схема: многогранники одной ориентации
  if (compact) for (const p of F.parts) { const T = spOf(p).tpl; if (isPoly(T) && !p.atoms?.length) { p.dir = POLY_DIR[T.shape]; p.spin = 0 } }
  // гантели типа CaC₂ — параллельно (вертикально в кадре); S₂²⁻ пирита — по диагоналям куба (как задала решётка)
  for (const p of F.parts) if (spOf(p).tpl.shape === 'dumbbell' && DUMB_PARALLEL.has(spOf(p).f)) { p.dir = [0, 1, 0]; p.spin = 0 }
  // цвета: два вида ионов одного элемента (Fe²⁺ и Fe³⁺) — второй светлее; O²⁻ шпинели — тот же красный, что на шаге
  // частиц (был серым, потом бледно-розовым — цвет кислорода менялся посреди ролика, ревью fe3o4)
  const seenEl = new Map<string, number>()
  const spColor = new Map(species.map((s) => {
    const el = s.tpl.atoms[0].el, n = seenEl.get(el) ?? 0
    seenEl.set(el, n + 1)
    const own = n && s.tpl.shape === 'mono' ? mixHex(elColor(el, 'light'), 0xffffff, 0.42) : undefined
    return [s, own] as const
  }))

  // --- сборка в единицах сцены: кратчайшее катион–анион → d (у schema с многоатомными ионами узлы реже — 2,5)
  const poly = species.some((s) => s.tpl.shape !== 'mono')
  // крупные анионы (Cr₂O₇²⁻ — два тетраэдра) в компактной схеме — узлы реже, иначе ион длиной с расстояние до соседа
  const big = compact && species.some((s) => s.tpl.shape === 'ditetrahedron')
  const d = o.d ?? (kind === 'schema' && poly ? (big ? 3.1 : 2.5) : 2.2), k = d / F.dmin, sz = Math.min(1, d / 2.2), rs = F.rScale ?? 1
  const fv = F.view ?? {}
  // компактная схема — покачивание с видом спереди-сверху (при полном обороте блок встаёт ребром и ряды сливаются)
  const view: StructView = { ...(F.face ? sway() : compact && kind === 'schema' ? sway(-0.12, 0.36, 0.3) : SPIN), ...Object.fromEntries(Object.entries(fv).filter(([, v]) => v !== undefined)), ...o.view }
  // «подробный» анион (крупнее, с подписями атомов): многоатомный анион ближе всех к зрителю и к середине кадра
  const detailOf = (G: Fragment): number => {
    if (!compact) return -1
    const cand = G.parts.map((p, i) => ({ p, i })).filter((x) => x.p.role === 'anion' && isPoly(spOf(x.p).tpl))
    const score = (c: readonly number[]): number => { const w = place(c, [0, 0, 0], view.yaw, view.pitch, 0); return w[2] - 0.45 * Math.abs(w[0]) - 0.45 * Math.abs(w[1]) }
    cand.sort((x, y) => score(y.p.c) - score(x.p.c))
    return cand.length ? cand[0].i : -1
  }
  const aOpts = { d, k, sz, rs, orders: o.orders !== false, kind, compact, detail: detailOf(F) }
  let A = assemble(F, spOf, spColor, aOpts)
  let center = pickCenter(F, A.nbs, o.hlRole)
  const box = frameBox(o.zoom, o.fit, o.fitV)
  const groupOf = (X: Assembled, c: number): Ball[] => [c, ...X.parts[c].nb].flatMap((pi) => partBalls(X.parts[pi].atoms, X.defs))

  // --- вписывание (FIT): подсвеченная группа ≥ 45 % рабочей зоны (крупные фрагменты — до 58 %); не влезающее при этом
  // масштабе — обрезать снаружи
  let s = 1, trimmed = 0
  if (o.autoFit !== false) {
    const g0 = groupOf(A, center), s45 = hlScale(g0, box), sPref = hlScale(g0, box, FIT.hlPref), sFit = fitScale(A.defs, view, box)
    const target = Math.min(1, Math.max(sFit, sPref))
    // компактная схема: узлов меньше — ионы крупнее (до 1,35 при вписывании)
    s = Math.min(compact ? 1.35 : 1, sFit)
    // обрезать, если без этого группа меньше 45 % или так она станет заметно крупнее (≥ 6 %); schema не режем —
    // соотношение ионов во фрагменте точное
    if (kind !== 'schema' && target > sFit * 1.0001 && (sFit < s45 || target > sFit * 1.06)) {
      s = target
      // остаются всегда: центр подсветки, центр фрагмента (по нему проверяется КЧ), их соседи и затравка
      const must = new Set([center, F.center, F.partner, ...A.parts[center].nb, ...A.parts[F.center].nb])
      let keep = F.parts.map((_, i) => must.has(i) || fitsBox(partBalls(A.parts[i].atoms, A.defs), view, s, box))
      // частицы без соседей среди оставшихся — тоже прочь
      keep = keep.map((kp, i) => kp && (must.has(i) || A.parts[i].nb.some((j) => keep[j])))
      trimmed = keep.filter((x) => !x).length
      const old = F.parts[center]
      F = subFragment(F, keep)
      A = assemble(F, spOf, spColor, { ...aOpts, detail: detailOf(F) })
      center = F.parts.indexOf(old)
      // обязательные частицы (центр и соседи) могли остаться за краем — тогда чуть мельче, но всё в кадре
      centerY(A)
      s = Math.min(s, fitScale(A.defs, view, box))
    }
  }
  // масштаб — в координаты (решётка вписана: pose по умолчанию со scale 1)
  for (const x of A.defs) { x.p = mul(x.p, s); x.r *= s }
  for (const p of A.parts) p.c = mul(p.c, s)
  // крупные одноатомные ионы не должны слипаться: сумма радиусов ≤ 62 % расстояния
  const dS = d * s
  let shrink = 1
  for (const ct of F.contacts) {
    const pa = A.parts[ct.a], pb = A.parts[ct.b]
    if (pa.atoms.length === 1 && pb.atoms.length === 1) shrink = Math.min(shrink, (0.62 * dS) / (A.defs[pa.atoms[0]].r + A.defs[pb.atoms[0]].r))
  }
  if (shrink < 1) for (const x of A.defs) if (A.parts[x.part].atoms.length === 1) x.r *= shrink

  // --- затравка: атомы сцены, если переданы
  const adopt = new Map<number, Atom>()
  const take = (pi: number, list?: Atom[]): void => {
    if (!list || pi < 0) return
    console.assert(list.length === A.parts[pi].atoms.length, `ionicLattice: затравке ${A.parts[pi].f} нужно атомов ${A.parts[pi].atoms.length}, дано ${list.length}`)
    A.parts[pi].atoms.forEach((ai, n) => { if (list[n]) adopt.set(ai, list[n]) })
  }
  take(center, o.center); take(F.partner, o.partner)
  const st = new Struct(S, 'ionicLattice:' + (spinel ? 'spinel' : kind), A.defs, A.parts, A.bonds, { center, partner: F.partner, adopt, fit: 1, view }) as IonicLattice
  st.fragment = F
  st.lattice = spinel ? 'spinel' : kind
  st.species = species
  st.compact = compact
  st.cn = F.contacts.filter((ct) => ct.a === center || ct.b === center).length
  st.cnParts = A.nbs[center].size
  // полное окружение: столько же контактов, сколько у иона этой роли в кристалле (у schema — у центра)
  st.complete = A.parts.map((p) => p.i).filter((i) => {
    const want = kind === 'schema' ? -1 : F.parts[i].role === 'cation' ? F.cnPeriodic[0] : F.cnPeriodic[1]
    const mine = F.contacts.filter((ct) => ct.a === i || ct.b === i)
    const have = F.parts[i].role === 'cation' ? mine.length : new Set(mine.map((ct) => ct.a)).size
    return want === null ? false : want < 0 ? i === center : have === want
  })
  st.legend = (theme: Theme): string => ionLegend(species.map((sp) => sp.f), theme, (f) => spColor.get(species.find((sp) => sp.f === f)!), true)
  // смешанный оксид: M²⁺ и M³⁺ одного элемента с O²⁻ → «MO·M₂O₃»
  const mEl = cats[0]?.tpl.atoms[0].el
  st.formulaNote = cats.length === 2 && cats.every((c) => c.tpl.atoms[0].el === mEl) && ans.length === 1 && ans[0].f === 'O²⁻'
    && cats.some((c) => c.charge === 2) && cats.some((c) => c.charge === 3) ? `${mEl}O·${mEl}₂O₃` : ''
  const hlSize = sphereSize(groupOf(A, center))
  st.fitInfo = { scale: s, trimmed, hlSize, hlFrac: hlSize / box.work }

  // --- проверки (CONTRACT §2): КЧ центра = справочному, одноимённые ионы не соседи, соотношение у schema точное
  if (kind !== 'schema') {
    const want = F.parts[F.center].role === 'cation' ? F.cn[0] : F.cn[1]
    const cnC = F.contacts.filter((ct) => ct.a === F.center || ct.b === F.center).length
    console.assert(cnC === want && F.cnPeriodic[0] === F.cn[0] && (F.cn[1] === null || F.cnPeriodic[1] === F.cn[1]),
      `ionicLattice ${kind}: КЧ центра ${cnC}, в кристалле ${F.cnPeriodic.join(':')}, ожидалось ${F.cn.join(':')}`)
    if (o.cn) {
      const [c0, c1] = o.cn
      console.assert((c0 == null || c0 === F.cnPeriodic[0]) && (c1 == null || F.cnPeriodic[1] === null || c1 === F.cnPeriodic[1]),
        `ionicLattice ${kind}: КЧ сценария ${o.cn.join(':')} ≠ решётке ${F.cnPeriodic.join(':')}`)
    }
  } else {
    const nC = F.parts.filter((p) => p.role === 'cation').length, nA = F.parts.length - nC, [P, Q] = F.ratio!
    const q = F.parts.reduce((x, p) => x + spOf(p).charge, 0)
    console.assert(nC * Q === nA * P && q === 0, `ionicLattice schema: катионов ${nC}, анионов ${nA} (нужно ${P}:${Q}), заряд ${q}`)
    for (const sp of species) console.assert(F.parts.some((p) => spOf(p) === sp), `ionicLattice schema: нет ионов ${sp.f}`)
  }
  F.parts.forEach((p, i) => F.parts.forEach((q, j) => {
    if (j > i && p.role === q.role && dist(p.c, q.c) < F.dmin * 0.99) console.assert(false, `ionicLattice ${kind}: одноимённые ионы соседи`, i, j)
  }))
  return st
}
