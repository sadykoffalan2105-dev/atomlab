// ionicLattice(S, {kind, ions, …}) — фрагмент ионной решётки для «Итога» в стиле эскиза NaCl: аккуратные шарики-ионы,
// тонкие линии-соседства, рост от главной пары по оболочкам, подсветка «центральный ион и его соседи» (верное КЧ),
// медленный поворот (его задаёт сцена в pose). Многоатомные ионы стоят в узлах целиком (треугольник, тетраэдр, гантель …).
import { covalentRadiusPm, ionicRadiusPm } from '../../../chemistry/data/atomicData'
import type { ElementSymbol } from '../../../chemistry/data/atomicData'
import { chargeOf } from '../engine/equation'
import { elColor, elCss, elStyle, hexCss } from '../engine/palette'
import { rich } from '../engine/richText'
import type { Atom, Stage, Theme } from '../engine/index'
import { latticeFragment, latticeKind } from './crystal'
import type { Fragment, FragPart } from './crystal'
import { ionTpl, parseElems, qText } from './ions'
import type { IonTpl } from './ions'
import { Struct } from './struct'
import type { SAtomDef, SBondDef, SPart } from './struct'
import { add, dist, len, mul, norm, rotAxis, rotFromTo, sub } from './vec'
import type { V3 } from './vec'

export type IonSpec = { f: string; n: number }
export type IonicLatticeOpts = {
  /** вид решётки: rocksalt | cscl | fluorite | antifluorite | sphalerite | wurtzite | zncl2 | corundum | rutile | nias |
   *  layer | layeredMX3 | litharge | calcite | barite | cuprite | tenorite | chainCuCl2 | chainHgO | dimerM2X6 | schema
   *  (+ синонимы director.md: troilite, layeredCdI2, layeredCdCl2, spinel …) */
  kind: string
  /** ионы на формульную единицу, как final.ions: [{f: 'Ca²⁺', n: 1}, {f: 'OH⁻', n: 2}] */
  ions?: IonSpec[]
  /** короче для двух видов ионов */
  cation?: string
  anion?: string
  /** расстояние катион–анион в сцене (по умолчанию 2,2 — как в эскизе NaCl) */
  d?: number
  /** вписать фрагмент: по горизонтали (радиус в плоскости xz, по умолчанию 6,8) и по вертикали (|y|, по умолчанию
   *  4,3) — крупные фрагменты уменьшаются целиком; при повороте вокруг вертикали фрагмент остаётся в кадре */
  fit?: number
  fitV?: number
  /** чьих соседей подсвечивать: катиона (по умолчанию) или аниона */
  hlRole?: 'cation' | 'anion'
  /** атомы сцены для затравки (главная пара): центральная частица и её сосед — в порядке атомов шаблона */
  center?: Atom[]
  partner?: Atom[]
  /** кратности связей внутри многоатомных ионов (по умолчанию — как в школьной формуле) */
  orders?: boolean
  /** ожидаемые КЧ из сценария (final.cn) — проверяются console.assert */
  cn?: ReadonlyArray<number | null>
}

export type IonicLattice = Struct & {
  fragment: Fragment
  /** виды ионов: роль, формула, шаблон */
  species: Array<{ role: 'cation' | 'anion'; f: string; n: number; charge: number; tpl: IonTpl }>
  /** КЧ подсвеченной частицы: число атомов-соседей и число частиц-соседей */
  cn: number
  cnParts: number
  /** частицы, у которых во фрагменте ВСЕ соседи кристалла (для pose({hlPart}) — подсветка с полным КЧ) */
  complete: number[]
  /** легенда как в эскизе NaCl: цветные точки и формулы ионов (HTML) */
  legend(theme: Theme): string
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
/** радиусы ионов-«шаров» с атомами H (Шеннон / термохимические): узел решётки — сам ион */
const HYD_PM: Record<string, number> = { 'OH⁻': 137, 'NH₄⁺': 148, 'H₃O⁺': 100 }
/** смесь двух цветов 0xRRGGBB */
const mixHex = (a: number, b: number, k: number): number =>
  [16, 8, 0].reduce((s, sh) => s | (Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k) << sh), 0)
/** радиус атома внутри многоатомной частицы */
const groupR = (el: string): number => elStyle(el).r * (el === 'H' ? 0.55 : 0.52)

export function ionicLattice(S: Stage, o: IonicLatticeOpts): IonicLattice {
  const kind = latticeKind(o.kind)
  // --- виды ионов
  const list: IonSpec[] = o.ions?.length ? o.ions : [{ f: o.cation ?? 'Na⁺', n: 1 }, { f: o.anion ?? 'Cl⁻', n: 1 }]
  const species = list.map((s) => {
    const charge = chargeOf(s.f)
    return { role: (charge > 0 ? 'cation' : 'anion') as 'cation' | 'anion', f: s.f, n: s.n, charge, tpl: ionTpl(s.f) }
  })
  const cats = species.filter((s) => s.role === 'cation'), ans = species.filter((s) => s.role === 'anion')
  console.assert(cats.length > 0 && ans.length > 0, `ionicLattice ${o.kind}: нужны и катионы, и анионы`, list.map((s) => s.f).join(' '))
  // заряд формульной единицы = 0
  console.assert(species.reduce((x, s) => x + s.charge * s.n, 0) === 0, `ionicLattice ${o.kind}: формульная единица не нейтральна`, list.map((s) => `${s.n}·${s.f}`).join(' + '))
  const F = latticeFragment(kind, { cat: cats.map((s) => s.n), an: ans.map((s) => s.n), centerRole: kind === 'schema' ? undefined : o.hlRole })
  const spOf = (p: FragPart): (typeof species)[number] => (p.role === 'cation' ? cats[p.sp] ?? cats[0] : ans[p.sp] ?? ans[0])
  // два вида ионов одного элемента (Fe²⁺ и Fe³⁺): второй — светлее, чтобы различались и без подписей
  const seenEl = new Map<string, number>()
  const spColor = new Map(species.map((s) => {
    const el = s.tpl.atoms[0].el, n = seenEl.get(el) ?? 0
    seenEl.set(el, n + 1)
    return [s, n && s.tpl.shape === 'mono' ? mixHex(elColor(el, 'light'), 0xffffff, 0.42) : undefined] as const
  }))

  // --- масштаб: кратчайшее катион–анион → d единиц сцены
  // у schema с многоатомными ионами узлы реже (2,5): иначе тетраэдры соседей почти касаются
  const poly = species.some((s) => s.tpl.shape !== 'mono')
  const d = o.d ?? (kind === 'schema' && poly ? 2.5 : 2.2), k = d / F.dmin, sz = Math.min(1, d / 2.2), rs = F.rScale ?? 1
  const defs: SAtomDef[] = [], bonds: SBondDef[] = [], parts: Omit<SPart, 'shell' | 'order' | 'seed'>[] = []
  F.parts.forEach((p, pi) => {
    const sp = spOf(p), atoms: number[] = []
    const C = mul(p.c, k)
    if (p.atoms?.length) {
      // настоящие атомы группы (кальцит, барит): центр + лиганды, кратности — по школьной формуле иона
      p.atoms.forEach((a) => { atoms.push(defs.length); defs.push({ el: a.el, p: mul(a.p, k), r: groupR(a.el) * sz, part: pi }) })
      const ords = sp.tpl.bonds.map((b) => b[2])
      for (let n = 1; n < p.atoms.length; n++) bonds.push({ a: atoms[0], b: atoms[n], order: o.orders === false ? 1 : ords[n - 1] ?? 1, kind: 'bond' })
    } else if (sp.tpl.shape === 'mono') {
      const el = sp.tpl.atoms[0].el
      atoms.push(defs.length)
      defs.push({ el, p: C, r: ionR(el, sp.charge) * sz * rs, part: pi, q: qText(sp.charge), label: true, color: spColor.get(sp) })
    } else {
      // шаблон многоатомного иона: ось шаблона → направление узла, поворот вокруг оси; связь A–X = 0,34·d
      const T = sp.tpl, L = 0.34 * d * rs
      // OH⁻ и NH₄⁺: атом в узле — сам ион (радиус иона: OH⁻ 137, NH₄⁺ 148 пм, подпись «OH⁻», «NH₄⁺»), атомы H — у его края
      const heavy = T.atoms.filter((a) => a.el !== 'H')
      const hyd = T.anchor >= 0 && heavy.length === 1 && heavy.length < T.atoms.length
      const rA = (0.24 + 0.0022 * (HYD_PM[sp.f] ?? 140)) * sz * rs
      const R1 = rotFromTo(T.axis, p.dir ?? T.axis), ax = p.dir ?? T.axis
      const R2 = p.spin ? rotAxis(ax, p.spin) : (q: readonly number[]): V3 => [q[0], q[1], q[2]]
      const anchor = T.anchor >= 0 ? T.atoms[T.anchor].p : mul(T.atoms.reduce((s, a) => add(s, a.p), [0, 0, 0] as V3), 1 / T.atoms.length)
      T.atoms.forEach((a, n) => {
        const q = R2(R1(sub(a.p, anchor))), main = hyd && n === T.anchor
        atoms.push(defs.length)
        defs.push({
          el: a.el, p: add(C, hyd ? mul(norm(q), main ? 0 : rA + 0.1 * sz) : mul(q, L)), r: main ? rA : groupR(a.el) * sz * rs, part: pi,
          label: main, sym: main ? rich(sp.f.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+$/, '')) : undefined, q: main ? qText(sp.charge) : undefined,
        })
      })
      for (const [i, j, ord] of T.bonds) bonds.push({ a: atoms[i], b: atoms[j], order: o.orders === false ? 1 : ord, kind: 'bond' })
    }
    // проверка состава частицы: атомы = формула иона
    const want = parseElems(sp.f), have = atoms.map((i) => defs[i].el)
    console.assert(want.every((w) => have.filter((x) => x === w.el).length === w.n) && have.length === want.reduce((x, w) => x + w.n, 0),
      `ionicLattice ${kind}: состав частицы ${sp.f}`, have.join(''))
    parts.push({ i: pi, f: sp.f, role: p.role, charge: sp.charge, c: C, atoms, nb: [], key: p.key })
  })
  // --- линии-соседства: катион ↔ ближайший атом аниона (у групп с настоящими атомами — атом-лиганд контакта)
  const nbs = parts.map(() => new Set<number>())
  for (const ct of F.contacts) {
    nbs[ct.a].add(ct.b); nbs[ct.b].add(ct.a)
    const A = parts[ct.a], B = parts[ct.b]
    let ia = A.atoms[0], ib = ct.bi >= 0 ? B.atoms[ct.bi] : B.atoms[0], bd = Infinity
    if (ct.bi < 0) for (const x of A.atoms) for (const y of B.atoms) { const dd = dist(defs[x].p, defs[y].p); if (dd < bd) { bd = dd; ia = x; ib = y } }
    else for (const x of A.atoms) { const dd = dist(defs[x].p, defs[ib].p); if (dd < bd) { bd = dd; ia = x } }
    bonds.push({ a: ia, b: ib, order: 1, kind: 'link' })
  }
  parts.forEach((p, i) => { p.nb = [...nbs[i]] })

  // --- вписать в кадр: радиус в горизонтальной плоскости xz (поворот вокруг вертикали) и высота |y|
  const extH = Math.max(...defs.map((x) => Math.hypot(x.p[0], x.p[2]) + x.r)), extV = Math.max(...defs.map((x) => Math.abs(x.p[1]) + x.r))
  const fs = Math.min(1, (o.fit ?? 6.8) / extH, (o.fitV ?? 4.3) / extV)
  if (fs < 1) { for (const x of defs) { x.p = mul(x.p, fs); x.r *= fs } for (const p of parts) p.c = mul(p.c, fs) }
  // крупные одноатомные ионы не должны слипаться: сумма радиусов ≤ 62 % расстояния
  const dS = d * fs
  for (const ct of F.contacts) {
    const a = defs[parts[ct.a].atoms[0]], b = defs[parts[ct.b].atoms[0]]
    if (parts[ct.a].atoms.length === 1 && parts[ct.b].atoms.length === 1 && a.r + b.r > 0.62 * dS) {
      const s = (0.62 * dS) / (a.r + b.r)
      for (const x of defs) if (parts[x.part].atoms.length === 1) x.r *= s
      break
    }
  }

  // --- затравка: атомы сцены, если переданы
  const adopt = new Map<number, Atom>()
  const take = (pi: number, list?: Atom[]): void => {
    if (!list || pi < 0) return
    console.assert(list.length === parts[pi].atoms.length, `ionicLattice: затравке ${parts[pi].f} нужно атомов ${parts[pi].atoms.length}, дано ${list.length}`)
    parts[pi].atoms.forEach((ai, n) => { if (list[n]) adopt.set(ai, list[n]) })
  }
  // центр подсветки: по умолчанию — центральный катион; для аниона — ближайший к середине анион со всеми соседями
  let center = F.center
  if (o.hlRole && F.parts[center].role !== o.hlRole) {
    const inner = F.parts.map((p, i) => ({ p, i })).filter((x) => x.p.role === o.hlRole)
      .sort((x, y) => nbs[y.i].size - nbs[x.i].size || len(x.p.c) - len(y.p.c))
    if (inner.length) center = inner[0].i
  }
  take(center, o.center); take(F.partner, o.partner)
  const st = new Struct(S, 'ionicLattice:' + kind, defs, parts, bonds, { center, partner: F.partner, adopt }) as IonicLattice
  st.fragment = F
  st.species = species
  st.cn = F.contacts.filter((ct) => ct.a === center || ct.b === center).length
  st.cnParts = nbs[center].size
  // полное окружение: столько же контактов, сколько у иона этой роли в кристалле (у schema — у центра)
  st.complete = parts.map((p) => p.i).filter((i) => {
    const want = kind === 'schema' ? -1 : F.parts[i].role === 'cation' ? F.cnPeriodic[0] : F.cnPeriodic[1]
    const mine = F.contacts.filter((ct) => ct.a === i || ct.b === i)
    const have = F.parts[i].role === 'cation' ? mine.length : new Set(mine.map((ct) => ct.a)).size
    return want === null ? false : want < 0 ? i === center : have === want
  })
  st.legend = (theme: Theme): string => species.map((s) => {
    const el = s.tpl.shape === 'mono' ? s.tpl.atoms[0].el : (s.tpl.atoms.find((a) => a.el !== 'O' && a.el !== 'H') ?? s.tpl.atoms[0]).el
    const own = spColor.get(s)
    return `<i class="dot" style="background:${own !== undefined ? hexCss(own) : elCss(el, theme)}"></i>${rich(s.f)}`
  }).join('&nbsp;&nbsp;&nbsp;&nbsp;')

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
    for (const [n, s] of species.entries()) {
      const cnt = F.parts.filter((p) => spOf(p) === s).length
      console.assert(cnt * (nC / P) !== 0 || n < 0, `ionicLattice schema: нет ионов ${s.f}`)
    }
  }
  F.parts.forEach((p, i) => F.parts.forEach((q, j) => {
    if (j > i && p.role === q.role && dist(p.c, q.c) < F.dmin * 0.99) console.assert(false, `ionicLattice ${kind}: одноимённые ионы соседи`, i, j)
  }))
  return st
}
