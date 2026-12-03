// Частицы в узлах решёток: разбор формулы иона и шаблоны многоатомных ионов (форма + кратности по школьной
// графической формуле). Без three — читается и в Node. Единица длины шаблона — связь «центр – лиганд» = 1.
import { chargeOf } from '../engine/equation'
import { add, cross, mul, norm, rotAxis } from './vec'
import type { V3 } from './vec'

const SUB: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' }

/** «SO₄²⁻» → [{S,1},{O,4}]; «[Zn(OH)₄]²⁻» → [{Zn,1},{O,4},{H,4}] (заряд отбрасывается; индексы — Unicode или цифры;
 *  скобки раскрываются; «·» — сумма частей, коэффициент после точки: «CuSO₄·5H₂O») */
export function parseElems(f: string): Array<{ el: string; n: number }> {
  const out: Array<{ el: string; n: number }> = []
  const put = (el: string, n: number): void => { const p = out.find((x) => x.el === el); if (p) p.n += n; else out.push({ el, n }) }
  for (const part0 of f.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻+\-−↓↑\s]/g, '').replace(/[₀-₉]/g, (c) => SUB[c]).split(/[·*]/)) {
    const km = /^(\d+)(.*)$/.exec(part0), k = km ? Number(km[1]) : 1, s = km ? km[2] : part0
    // разбор с вложенными скобками: стек множителей
    const stack: Array<Map<string, number>> = [new Map()]
    const add1 = (el: string, n: number): void => { const m = stack[stack.length - 1]; m.set(el, (m.get(el) ?? 0) + n) }
    for (let i = 0; i < s.length;) {
      const ch = s[i]
      if (ch === '(' || ch === '[') { stack.push(new Map()); i++; continue }
      if (ch === ')' || ch === ']') {
        let j = i + 1
        while (j < s.length && /\d/.test(s[j])) j++
        const n = j > i + 1 ? Number(s.slice(i + 1, j)) : 1, inner = stack.pop()!
        for (const [el, c] of inner) add1(el, c * n)
        i = j; continue
      }
      const m = /^([A-Z][a-z]?)(\d*)/.exec(s.slice(i))
      if (!m) { i++; continue }
      add1(m[1], m[2] ? Number(m[2]) : 1)
      i += m[0].length
    }
    while (stack.length > 1) { const inner = stack.pop()!; for (const [el, c] of inner) add1(el, c) }
    for (const [el, c] of stack[0]) put(el, c * k)
  }
  return out
}

export type IonShape =
  | 'mono' | 'dumbbell' | 'diatomic' | 'linear' | 'bent' | 'triangle' | 'pyramid' | 'tetrahedron' | 'ditetrahedron' | 'molecule'

export type IonAtom = { el: string; p: V3 }
export type IonTpl = {
  f: string
  charge: number
  shape: IonShape
  atoms: IonAtom[]
  /** [i, j, кратность] — школьная графическая формула */
  bonds: Array<[number, number, number]>
  /** атом, который стоит в узле решётки (−1 — середина частицы) */
  anchor: number
  /** «главная ось» шаблона: её решётка поворачивает по своему правилу ориентации */
  axis: V3
}

/** кратности по школьной графической формуле (Kimyo 8–9): [связи центр–O по порядку, …] */
const ORDERS: Record<string, number[]> = {
  'SO₄²⁻': [2, 2, 1, 1], 'PO₄³⁻': [2, 1, 1, 1], 'ClO₄⁻': [2, 2, 2, 1], 'CrO₄²⁻': [2, 2, 1, 1], 'MnO₄⁻': [2, 2, 2, 1],
  'MnO₄²⁻': [2, 2, 1, 1], 'SiO₄⁴⁻': [1, 1, 1, 1], 'CO₃²⁻': [2, 1, 1], 'NO₃⁻': [2, 1, 1], 'SiO₃²⁻': [2, 1, 1],
  'SO₃²⁻': [2, 1, 1], 'ClO₃⁻': [2, 2, 1], 'NO₂⁻': [2, 1], 'ClO₂⁻': [2, 1], 'AlO₂⁻': [2, 1], 'ZnO₂²⁻': [1, 1],
  // гантели: [C≡C]²⁻ — тройная; пероксид [O–O]²⁻ — одинарная; надпероксид O₂⁻ — кратность 1,5 (вторая линия бледная)
  'C₂²⁻': [3], 'O₂²⁻': [1], 'O₂⁻': [1.5], 'S₂²⁻': [1], 'ClO⁻': [1], 'OH⁻': [1],
}
/** углы X–A–X у изогнутых и пирамидальных ионов (справочные, градусы) */
const ANGLE: Record<string, number> = { 'NO₂⁻': 115, 'ClO₂⁻': 110.5, 'SO₃²⁻': 106, 'ClO₃⁻': 107 }
/** ионы, у которых при трёх лигандах — пирамида (неподелённая пара у центра) */
const PYRAMID_CENTER = new Set(['S', 'Cl', 'Br', 'I', 'P', 'As', 'Se'])

const T4: V3[] = [norm([1, 1, 1]), norm([-1, -1, 1]), norm([-1, 1, -1]), norm([1, -1, -1])]
/** H на атоме O: связь O–H 0,68 длины A–O, угол A–O–H ≈ 109° */
function hOn(center: V3, o: V3, side: V3): V3 {
  const u = norm([o[0] - center[0], o[1] - center[1], o[2] - center[2]])
  let w = cross(u, side)
  if (Math.hypot(w[0], w[1], w[2]) < 1e-6) w = cross(u, [0, 0, 1])
  const turn = rotAxis(w, (71 * Math.PI) / 180)
  return add(o, mul(turn(u), 0.68))
}

/** шаблон частицы по формуле: одноатомный ион, многоатомный ион или NH₄⁺ */
export function ionTpl(f: string): IonTpl {
  const charge = chargeOf(f), els = parseElems(f), key = f.replace(/\s/g, '')
  const tot = els.reduce((a, b) => a + b.n, 0)
  const tpl = (shape: IonShape, atoms: IonAtom[], bonds: Array<[number, number, number]>, anchor = 0, axis: V3 = [0, 0, 1]): IonTpl =>
    ({ f: key, charge, shape, atoms, bonds, anchor, axis })
  if (tot === 1) return tpl('mono', [{ el: els[0].el, p: [0, 0, 0] }], [])
  // гантели X₂ (O₂²⁻, O₂⁻, C₂²⁻, S₂²⁻) — вдоль оси z, узел — середина
  if (els.length === 1 && tot === 2) {
    const o = ORDERS[key]?.[0] ?? 1
    return tpl('dumbbell', [{ el: els[0].el, p: [0, 0, -0.5] }, { el: els[0].el, p: [0, 0, 0.5] }], [[0, 1, o]], -1)
  }
  const hasH = els.find((e) => e.el === 'H'), heavy = els.filter((e) => e.el !== 'H')
  // OH⁻, ClO⁻ … — двухатомные; у OH⁻ в узле стоит O, H — по оси
  if (tot === 2) {
    if (hasH) {
      const X = heavy[0].el
      return tpl('diatomic', [{ el: X, p: [0, 0, 0] }, { el: 'H', p: [0, 0, 0.68] }], [[0, 1, 1]], 0)
    }
    const a = els[0].el, b = els[1].el
    return tpl('diatomic', [{ el: a, p: [0, 0, -0.5] }, { el: b, p: [0, 0, 0.5] }], [[0, 1, ORDERS[key]?.[0] ?? 1]], -1)
  }
  // NH₄⁺ (и прочие AH₄): тетраэдр из H
  if (hasH && heavy.length === 1 && heavy[0].n === 1 && hasH.n === 4) {
    const atoms: IonAtom[] = [{ el: heavy[0].el, p: [0, 0, 0] }, ...T4.map((d) => ({ el: 'H', p: mul(d, 0.78) }))]
    return tpl('tetrahedron', atoms, [1, 2, 3, 4].map((i): [number, number, number] => [0, i, 1]), 0, T4[0])
  }
  // кислотные остатки: центр — элемент, не O и не H; лиганды — O
  const cen = heavy.find((e) => e.el !== 'O'), nO = els.find((e) => e.el === 'O')?.n ?? 0, nH = hasH?.n ?? 0
  if (!cen) return tpl('molecule', els.flatMap((e) => Array.from({ length: e.n }, (_, i) => ({ el: e.el, p: [i * 0.9, 0, 0] as V3 }))), [], -1)
  // дихромат Cr₂O₇²⁻ (и подобные A₂O₇): два тетраэдра с общим O-мостиком, угол A–O–A ≈ 126°
  if (cen.n === 2 && nO === 7) {
    const half = (126 / 2) * (Math.PI / 180), bx = Math.sin(half), bz = Math.cos(half)
    const A1: V3 = [-bx, 0, -bz], A2: V3 = [bx, 0, -bz]
    const atoms: IonAtom[] = [{ el: 'O', p: [0, 0, 0] }, { el: cen.el, p: A1 }, { el: cen.el, p: A2 }]
    const bonds: Array<[number, number, number]> = [[1, 0, 1], [2, 0, 1]]
    for (const [ci, A] of [[1, A1], [2, A2]] as Array<[number, V3]>) {
      // три концевых O вокруг оси «мостик → центр»
      const u = norm(A), w = norm(cross(u, [0, 1, 0])), v = cross(w, u)
      const ords = [2, 2, 1]
      for (let k = 0; k < 3; k++) {
        const ph = (k * 2 * Math.PI) / 3, c1 = Math.cos((109.5 - 90) * (Math.PI / 180))
        const d = norm(add(mul(u, Math.sin((19.5 * Math.PI) / 180)), add(mul(w, Math.cos(ph) * c1), mul(v, Math.sin(ph) * c1))))
        atoms.push({ el: 'O', p: add(A, d) })
        bonds.push([ci, atoms.length - 1, ords[k]])
      }
    }
    return tpl('ditetrahedron', atoms, bonds, 0, [1, 0, 0])
  }
  const ords = ORDERS[key] ?? []
  const atoms: IonAtom[] = [{ el: cen.el, p: [0, 0, 0] }]
  const bonds: Array<[number, number, number]> = []
  let dirs: V3[] = []
  let shape: IonShape = 'molecule'
  if (nO === 4) { dirs = T4; shape = 'tetrahedron' }
  else if (nO === 3) {
    if (PYRAMID_CENTER.has(cen.el)) {
      const th = ((ANGLE[key] ?? 107) * Math.PI) / 180, rho = Math.sqrt((2 * (1 - Math.cos(th))) / 3), h = Math.sqrt(Math.max(0, 1 - rho * rho))
      dirs = [0, 1, 2].map((i) => [rho * Math.cos((i * 2 * Math.PI) / 3), rho * Math.sin((i * 2 * Math.PI) / 3), -h] as V3)
      shape = 'pyramid'
    } else {
      dirs = [0, 1, 2].map((i) => [Math.cos(Math.PI / 2 + (i * 2 * Math.PI) / 3), Math.sin(Math.PI / 2 + (i * 2 * Math.PI) / 3), 0] as V3)
      shape = 'triangle'
    }
  } else if (nO === 2) {
    if (cen.el === 'N' || cen.el === 'Cl' || cen.el === 'S') {
      const th = ((ANGLE[key] ?? 117) * Math.PI) / 360
      dirs = [[Math.sin(th), 0, -Math.cos(th)], [-Math.sin(th), 0, -Math.cos(th)]]
      shape = 'bent'
    } else { dirs = [[0, 0, 1], [0, 0, -1]]; shape = 'linear' }
  } else if (nO === 1) { dirs = [[0, 0, 1]]; shape = 'diatomic' }
  dirs.forEach((d) => { atoms.push({ el: 'O', p: d }) })
  // кратности: из таблицы по самому иону; у кислых остатков (HSO₄⁻, H₂PO₄⁻, HCO₃⁻) — по иону без H, а O–H — на одинарных
  const base = nH ? baseOrders(cen.el, nO, charge - nH) : null
  const ord = base ?? (ords.length === dirs.length ? ords : dirs.map(() => 1))
  dirs.forEach((_, k) => bonds.push([0, k + 1, ord[k] ?? 1]))
  // атомы H кислого остатка садятся на одинарные связи с конца (P–OH, S–OH, C–OH)
  let left = nH
  for (let k = dirs.length - 1; k >= 0 && left > 0; k--) {
    if ((ord[k] ?? 1) !== 1) continue
    atoms.push({ el: 'H', p: hOn([0, 0, 0], dirs[k], dirs[(k + 1) % dirs.length]) })
    bonds.push([k + 1, atoms.length - 1, 1])
    left--
  }
  return tpl(shape, atoms, bonds, 0, shape === 'triangle' ? [0, 0, 1] : shape === 'pyramid' ? [0, 0, 1] : T4[0])
}

/** кратности иона без H (для кислых остатков): HSO₄⁻ → по SO₄²⁻, H₂PO₄⁻ → по PO₄³⁻, HCO₃⁻ → по CO₃²⁻ */
function baseOrders(cen: string, nO: number, charge: number): number[] | null {
  const sup = (n: number): string => (n === 1 ? '' : String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]))
  const k = `${cen}O${'₀₁₂₃₄₅₆₇₈₉'[nO]}${sup(-charge)}⁻`
  return ORDERS[k] ?? null
}

/** заряд для подписи у символа: 1 → «+», −2 → «2−» */
export function qText(z: number): string {
  if (!z) return ''
  const n = Math.abs(z)
  return (n === 1 ? '' : String(n)) + (z > 0 ? '+' : '−')
}
