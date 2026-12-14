// Общие блоки сцен «Как образуется» по-школьному, часть 2 — ФИНАЛ «РАСТВОР» (final.kind = "solution",
// director.md § 3.4, § 3.8, § 3.14): «стакан» с цветом раствора, молекулы воды-фон, ионы / молекулы продукта с
// подписями, лёгкое движение. Сильный электролит — только ионы (HNO₃ в воде: H⁺ и NO₃⁻); слабый (weak) — в основном
// молекулы и немного ионов; обратимая реакция (reversible) — одна молекула то распадается на ионы, то собирается
// обратно, рядом знак ⇄; комплекс ([Zn(OH)₄]²⁻) — тетраэдр в квадратных скобках. Счёт частиц: заряд всегда 0.
import { chargeOf, clamp, lerp, seg } from '../engine'
import type { FreeLabel, L10n, Stage, Theme, Vec2 } from '../engine'
import { SOL_BOX, SolParticle, solution } from './solution'
import type { Box, ComplexSpec, SolIon, Solution } from './solution'
import { atomsOf } from './ionicEquation'
import { P2 } from './_phrases2'

/** вид частицы финала: формула или { f, n, complex, tint } */
export type FinalSpecies = string | { f: string; n?: number; complex?: ComplexSpec | null; tint?: string | null }
export type FinalSolutionOpts = {
  /** виды частиц (final.species): «H⁺», «NO₃⁻», «HNO₂», «[Zn(OH)₄]²⁻» … */
  species: FinalSpecies[]
  /** цвет раствора (final.tint) */
  tint?: string | null
  /** слабый электролит: в основном молекулы, ионов — один набор */
  weak?: boolean
  /** обратимо: одна молекула ⇄ ионы (true — подобрать по составу; или явно { from, to }) */
  reversible?: boolean | { from: string[]; to: string[] }
  /** комплекс из final.complex — применяется к виду с квадратными скобками */
  complex?: ComplexSpec | null
  /** «стакан» (по умолчанию SOL_BOX) */
  box?: Box
  water?: number
  seed?: number
  /** примерно сколько ионов у сильного электролита (по умолчанию 6; в маленьком «стакане» — 4) */
  ions?: number
  /** где молекула ⇄ ионы (единицы сцены; по умолчанию — слева вверху «стакана») */
  flipAt?: Vec2
  /** масштаб частиц (по умолчанию 1; в маленьком «стакане» — 0,8) */
  scale?: number
  /** ярлык под «стаканом» (по умолчанию — нет) */
  label?: string | L10n | null
  /** легенда видов слева внизу, как у решёток (по умолчанию — да) */
  legend?: boolean
  /** высота знака «⇄ обратимо» над молекулой, в долях масштаба (по умолчанию 1,3; крупной молекуле — больше) */
  signDy?: number
}
export type FinalSolutionPose = {
  /** секунды — движение частиц и ритм ⇄ */
  t: number
  a?: number
  /** подписи формул и легенда 0…1 */
  labels?: number
  /** «стакан»-облако 0…1 (по умолчанию 1) */
  cloud?: number
  /** вода-фон 0…1 (по умолчанию 1) */
  water?: number
  /** период ⇄, с (по умолчанию 6) */
  period?: number
  /** «стакан» меняет цвет (индикатор): к tintTo на долю tintK */
  tintTo?: string | null
  tintK?: number
}

type Norm = { f: string; n?: number; complex: ComplexSpec | null; tint: string | null; q: number }
const sumAtoms = (fs: string[]): string => {
  const m: Record<string, number> = {}
  for (const f of fs) for (const [e, n] of Object.entries(atomsOf(f))) m[e] = (m[e] ?? 0) + n
  return Object.keys(m).sort().map((e) => `${e}${m[e]}`).join('')
}

/** наименьший набор ионов с нулевым зарядом (по одному каждого вида, затем добираем недостающий знак) */
function balanceIons(ions: Norm[]): number[] {
  const n = ions.map(() => 1)
  for (let guard = 0; guard < 24; guard++) {
    const q = ions.reduce((s, x, i) => s + x.q * n[i], 0)
    if (q === 0) break
    // добавить частицу противоположного знака с наименьшим |заряд|, который не «перелетает» через ноль
    const cand = ions.map((x, i) => ({ x, i })).filter((c) => (q > 0 ? c.x.q < 0 : c.x.q > 0))
    if (!cand.length) break
    cand.sort((a, b) => Math.abs(a.x.q) - Math.abs(b.x.q))
    const fit = cand.find((c) => Math.abs(c.x.q) <= Math.abs(q)) ?? cand[0]
    n[fit.i]++
  }
  return n
}

export class FinalSolution {
  readonly S: Stage
  readonly sol: Solution
  readonly box: Box
  /** масштаб частиц (маленький «стакан» — 0,8) */
  readonly scale: number
  /** частицы ⇄: молекула(ы) и ионы, в которые она распадается */
  private readonly flip: { from: SolParticle[]; to: SolParticle[]; at: Vec2; sign: FreeLabel; known: Set<string>; dy: number } | null
  private readonly legendL: FreeLabel | null

  constructor(S: Stage, o: FinalSolutionOpts) {
    this.S = S
    const box = (this.box = { ...(o.box ?? SOL_BOX) })
    const norm: Norm[] = o.species.map((s) => {
      const x = typeof s === 'string' ? { f: s } : s
      const f = x.f.replace(/[↓↑\s]/g, '')
      return { f, n: x.n, complex: x.complex ?? (f.startsWith('[') ? o.complex ?? null : null), tint: x.tint ?? null, q: chargeOf(f) }
    })
    const ions = norm.filter((x) => x.q !== 0), mols = norm.filter((x) => x.q === 0)
    // --- счёт: ионы — наименьший нейтральный набор × копии; молекулы — у слабого электролита много, иначе по 2
    const base = balanceIons(ions)
    const set = base.reduce((s, x) => s + x, 0), area = box.w * box.h, small = area < 45
    // маленький «стакан» (два финала рядом): частицы мельче и их меньше
    const ks = (this.scale = o.scale ?? (small ? 0.8 : 1))
    const copies = ions.length ? (o.weak ? 1 : Math.max(1, Math.round((o.ions ?? (small ? 4 : 6)) / Math.max(1, set)))) : 0
    const list: SolIon[] = []
    // у слабого электролита молекул больше, чем ионов (+ ещё одна молекула ⇄); в маленьком «стакане» — меньше
    mols.forEach((m, i) => list.push({ f: m.f, n: m.n ?? (o.weak ? (i === 0 ? (small ? 2 : 4) : 1) : small ? 1 : 2), complex: m.complex, tint: m.tint }))
    ions.forEach((x, i) => list.push({ f: x.f, n: x.n ?? base[i] * copies, complex: x.complex, tint: x.tint }))
    const q = list.reduce((s, x) => s + chargeOf(x.f) * x.n, 0)
    console.assert(q === 0, `acts/finalSolution: заряд частиц = ${q}`, list.map((x) => `${x.n}·${x.f}`).join(' + '))
    // --- ⇄: молекула(ы) ↔ пара ионов того же состава
    let fromF: string[] | null = null, toF: string[] | null = null
    if (o.reversible && typeof o.reversible === 'object') { fromF = o.reversible.from; toF = o.reversible.to }
    else if (o.reversible) {
      const cats = ions.filter((x) => x.q > 0), ans = ions.filter((x) => x.q < 0)
      for (const from of [mols.slice(0, 1), mols.slice(0, 2)]) {
        if (!from.length || fromF) continue
        const key = sumAtoms(from.map((m) => m.f))
        for (const c of cats) for (const a of ans) if (!fromF && c.q + a.q === 0 && sumAtoms([c.f, a.f]) === key) { fromF = from.map((m) => m.f); toF = [c.f, a.f] }
      }
      if (!fromF) console.warn('acts/finalSolution: для ⇄ не нашлась пара ионов того же состава, что и молекула', o.species)
    }
    if (fromF && toF) {
      console.assert(sumAtoms(fromF) === sumAtoms(toF) && toF.reduce((s, f) => s + chargeOf(f), 0) === 0, 'acts/finalSolution: ⇄ — состав или заряд не сходятся', fromF.join(' + '), '⇄', toF.join(' + '))
    }
    // место ⇄ — слева вверху «стакана» (справа вверху кадра — ярлыки); частицы и вода его обходят
    const flipAt: Vec2 = o.flipAt ?? [box.x - box.w * 0.18, box.y + box.h * 0.12]
    const reserve = fromF ? [{ x: flipAt[0], y: flipAt[1] + 0.25 * ks, R: 1.75 * ks }] : []
    this.sol = solution(S, {
      sources: [{ f: o.species.map((s) => (typeof s === 'string' ? s : s.f)).join(' '), tint: o.tint ?? null, ions: list, label: o.label ?? null, sub: null }],
      box, water: o.water ?? clamp(Math.round(area / 6), 4, 12), seed: o.seed ?? 13, reserve, scale: ks,
    })
    // у частиц ⇄ подписи формул только для видов, которых нет в растворе (иначе подпись повторится)
    const known = new Set(this.sol.species.map((s) => s.f))
    this.flip = fromF && toF ? {
      from: fromF.map((f) => new SolParticle(S, f)), to: toF.map((f) => new SolParticle(S, f, { complex: f.startsWith('[') ? o.complex : null })),
      at: flipAt, sign: S.label('', { cls: 'muted', size: 19 }), known, dy: o.signDy ?? 1.3,
    } : null
    this.legendL = o.legend === false ? null : S.label('', { fixed: true, ax: 0, size: 19 })
  }

  /** легенда видов (HTML) */
  legend(th: Theme = this.S.theme): string { return this.sol.legend(th) }

  pose(o: FinalSolutionPose): void {
    const S = this.S, A = o.a ?? 1, t = o.t, lab = clamp(o.labels ?? 1)
    this.sol.pose({ t, a: A, clouds: o.cloud ?? 1, water: o.water ?? 1, labels: lab, cloudLabels: 1, ...(o.tintTo ? { tintTo: o.tintTo, tintK: o.tintK ?? 1 } : {}) })
    if (this.flip) {
      // ритм ⇄: молекула → (переход 0,6 с) → ионы расходятся → (0,6 с) → снова молекула
      const P = o.period ?? 6, u = ((t % P) + P) % P / P, ks = this.scale, F = this.flip
      const e = seg(u, 0.38, 0.48) - seg(u, 0.86, 0.96)
      const [x, y] = F.at
      for (const m of F.from) {
        const k = F.from.length > 1 ? (F.from.indexOf(m) ? 0.55 : -0.55) * ks : 0
        m.x = x + k; m.y = y; m.z = 0; m.a = A * (1 - e); m.s = ks; m.yaw = 0.4 + 0.25 * t; m.pitch = 0.3; m.hot = 0; m.strike = 0; m.labA = 1
        m.tagA = F.known.has(m.f) ? 0 : lab; m.haloA = 1
        m.apply()
      }
      F.to.forEach((p, i) => {
        const dir = i ? 1 : -1, d = lerp(0.2, 1.05, e) * ks
        p.x = x + dir * d; p.y = y - 0.1 * i; p.z = 0.1; p.a = A * e; p.s = ks; p.yaw = 0.3 + 0.2 * t; p.pitch = 0.25; p.hot = 0; p.strike = 0; p.labA = 1
        p.tagA = F.known.has(p.f) ? 0 : lab; p.haloA = 1
        p.apply()
      })
      // знак ⇄ над местом распада
      F.sign.html = `⇄ <span style="font-size:0.72em">${S.txt(P2.reversible())}</span>`
      F.sign.x = x; F.sign.y = y + F.dy * ks; F.sign.a = A * lab * 0.9
    }
    if (this.legendL) {
      const L = this.legendL
      L.html = this.sol.legend(S.theme); L.x = 62; L.y = 508; L.a = A * lab
    }
  }
}
/** финал «раствор»: «стакан» цвета раствора, вода-фон, ионы и молекулы продукта с подписями, лёгкое движение, ⇄ */
export function finalSolution(S: Stage, o: FinalSolutionOpts): FinalSolution { return new FinalSolution(S, o) }
