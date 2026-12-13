// Архетип simpleFromAtoms (director §3.1, эталон scenes/tb_cl2.ts): простое вещество из одинаковых атомов — группа G01.
// Три уровня по очереди: шарик → схема одного атома («2, <b>6</b> — внешний слой») → второй атом, неспаренные
// электроны светятся → общие пары по одной (кратная связь — одна за другой) → «внешний слой завершён» → ЭО «=»
// (пара ровно посередине) → модель карточки с формулой «O=O» → итог: газ / жидкость / молекулярный кристалл.
// Всё — из сценария: focus (atom, unpaired, lonePairs, bonds, shape), final, шаги, unique.beat. Уникальные моменты
// двухатомных — таблица BEATS; кольцо S₈, тетраэдр P₄ и озон — своя ветка (_simpleMulti.ts).
import { P, clamp, lerp, shellsOf, tintColor, win } from '../engine'
import type { Arrow, Glow, L10n, Scenario, SceneGenerator, SceneRuntime, Stage, Timeline } from '../engine'
import { getElement } from '../../../chemistry/data/atomicData'
import type { ElementSymbol } from '../../../chemistry/data/atomicData'
import { labelComplete, labelOuter, labelShells, schemeAtom } from '../acts/atoms'
import type { SchemeAtom } from '../acts/atoms'
import { sharedPairs, toModel } from '../acts/covalent'
import type { ModelSpec } from '../acts/covalent'
import { flame, puffs } from '../acts/props'
import type { Flame, Puffs } from '../acts/props'
import { num } from '../acts/_util'
import { FIT, gas, liquid, molModel, molecularCrystal } from '../structures'
import type { Gas, Struct } from '../structures'
import { layout, orientModel } from './covalentFromElements'
import { buildMulti } from './_simpleMulti'

export type SimpleFocus = {
  atom: { el: string; mode: 'full' | 'core' | 'valence'; shells: number[]; n: number }
  unpaired: number
  lonePairs: number | Record<string, number>
  bonds: Array<[number, number, number]>
  shape: 'diatomic' | 'crown' | 'tetrahedron' | 'bent'
  angle: number | null
  donor: Array<[number, number]> | null
  from: string
}
export type SimpleFinal = { kind: 'gas' | 'liquid' | 'molecularCrystal'; molecule?: string; count?: number; packing?: string; tint?: string; vapor?: boolean }

// ================================================================ уникальные моменты двухатомных
export type SimpleBeat = {
  /** «Неполярная связь»: все общие пары светятся вместе (N≡N, O=O) */
  litTogether?: boolean
  /** «Неполярная связь»: стрелки отталкивания между неподелёнными парами и «дыхание» связи ≤ 5 % (F₂) */
  repel?: boolean
  /** «Итог»: тлеющая лучинка вспыхивает (O₂) */
  splint?: boolean
  /** «Итог»: пар над жидкостью / кристаллом (Br₂ — бурый, I₂ — фиолетовый) */
  vapor?: { color: number; at: number }
}
const BEATS: Readonly<Record<string, SimpleBeat>> = {
  tripleBond: { litTogether: true },
  doubleBond: { litTogether: true, splint: true },
  weakBondF: { repel: true },
  brownLiquid: { vapor: { color: 0xa0402a, at: 2.2 } },
  sublimation: { vapor: { color: 0x8d3fb0, at: 3.4 } },
}
const L3 = (ru: string, uz: string, en: string): L10n => ({ ru, uz, en })
const enStr = (S: Stage, el: string): string => num(S, (getElement(el as ElementSymbol).electronegativity ?? 2).toFixed(2).replace('.', ','))
const BOND_CH: Record<number, string> = { 1: '–', 2: '=', 3: '≡' }

export type SimpleCtx = { S: Stage; sc: Scenario; T: Timeline; f: SimpleFocus; fin: SimpleFinal; A: SchemeAtom; B: SchemeAtom }
export type SimpleHooks = { beat?: SimpleBeat; setup?(c: SimpleCtx): void; frame?(t: number, c: SimpleCtx): void }

export function buildSimple(S: Stage, sc: Scenario, T: Timeline, hooks: SimpleHooks = {}): SceneRuntime {
  const f = sc.focus as unknown as SimpleFocus
  const fin = sc.final as unknown as SimpleFinal
  if (f.shape !== 'diatomic') return buildMulti(S, sc, T)
  const beat: SimpleBeat = { ...(BEATS[sc.unique.beat] ?? {}), ...hooks.beat }
  console.assert(['atom', 'meet', 'pair', 'nonpolar', 'molecule', 'final'].every((id) => T.has(id)), `${sc.id}: шаги архетипа`)
  const el = f.atom.el, sh = f.atom.shells, nOut = sh[sh.length - 1], order = f.bonds[0][2]
  console.assert(shellsOf(el).join() === sh.join(), `${sc.id}: слои ${el} = CONTRACT §2`)
  console.assert(f.unpaired === order && f.bonds.length === 1, `${sc.id}: неспаренных ${f.unpaired} — кратность ${order}`)

  // ---------------------------------------------------------------- атомы: неспаренные смотрят на соседа
  const lA = layout(nOut, [{ dir: 0, own: order }], 0, false), lB = layout(nOut, [{ dir: 180, own: order }], 0, false)
  console.assert(lA.lone.length === (typeof f.lonePairs === 'number' ? f.lonePairs : 0), `${sc.id}: неподелённых пар ${lA.lone.length}`)
  const A = schemeAtom(S, el, { mode: f.atom.mode, spec: lA.spec }), B = schemeAtom(S, el, { mode: f.atom.mode, spec: lB.spec })
  const R = A.R
  const dNear = 2 * R - (0.42 * R + 0.05), dFar = Math.max(2 * R + 1.6, 6.2)
  const subH = 1.2
  const ZA = clamp(Math.min(8.9 / (R + 0.4), 3.4 / (R + 0.1), 3.6 / (R + subH)), 0.6, 1.5)
  const ZF = clamp(Math.min(8.9 / (dFar / 2 + R + 0.3), 3.4 / (R + 0.1), 3.6 / (R + subH)), 0.55, 1.3)
  const ZC = clamp(Math.min(8.9 / (dNear / 2 + R + 0.3), 3.4 / (R + 0.1), 3.6 / (R + subH)), 0.55, 1.4)
  const cy = 0.3

  // ---------------------------------------------------------------- общие пары (по одной), без смещения
  const pD = T.dur('pair'), t0 = 1.7
  const stride = order > 1 ? clamp((pD - 1.9 - t0 - 0.9) / (order - 1), 0.6, 1.3) : 0
  const pairs = sharedPairs(S, T, {
    a: A, b: B, order: order as 1 | 2 | 3, dir: 0, ea: lA.bondE[0].map((i) => A.es[i]), eb: lB.bondE[0].map((i) => B.es[i]),
    start: { step: 'pair', at: t0 }, move: 0.9, gap: Math.max(-0.3, stride - 0.9),
  })
  const tDone = pairs.t1 - T.at('pair')
  console.assert(pairs.t1 <= T.end('pair', -1.0), `${sc.id}: общие пары не успевают за шаг pair`)

  // ---------------------------------------------------------------- подписи, модель, итог
  // ЭО — одной строкой под парой: «3,44 = 3,44», ниже — слово; «слой завершён» — одной подписью на оба атома
  const enLab = S.label('', { cls: 'sub', size: 20 }), doneLab = S.label('', { cls: 'sub', size: 17 })
  const model = orientModel(molModel(sc.id, { orders: [order] }), 0, [1], 'diatomic', false)
  const spec: ModelSpec = { atoms: model.atoms, bonds: model.bonds }
  const tm = toModel(S, [A.atom, B.atom], spec, { angle: false })
  const ZM = clamp(3.6 / model.R, 1.2, 2.0)
  const form = S.label(`${el}${BOND_CH[order]}${el}`, { size: 34 })
  // F₂: стрелки отталкивания неподелённых пар (сверху и снизу), «дыхание» связи
  const rep: Arrow[] = beat.repel ? [S.arrow({ head: 'both', tone: 'muted' }), S.arrow({ head: 'both', tone: 'muted' })] : []
  // O₂: лучинка вспыхивает
  const splintStick = beat.splint ? [S.atom('C'), S.atom('C')] : []
  const sStick = beat.splint ? S.stick(splintStick[0], splintStick[1], 1) : null
  const ember: Glow | null = beat.splint ? S.glow(0xff7a2a) : null
  const fl: Flame | null = beat.splint ? flame(S, { color: 0xffb347 }) : null
  const vap: Puffs | null = beat.vapor ? puffs(S, { kind: 'vapor', color: beat.vapor.color, n: 7, seed: 3, size: 1.3 }) : null
  const fk = fin.kind
  const gasSt: Gas | null = fk === 'gas' ? gas(S, model, { n: fin.count ?? 6 }) : null
  const bulk: Struct | null = fk === 'liquid' ? liquid(S, model, {})
    : fk === 'molecularCrystal' ? molecularCrystal(S, model, { packing: (fin.packing as 'herringbone') ?? 'rows' }) : null
  if (fin.tint && fin.tint !== 'white') S.tint.color = tintColor(fin.tint)
  const lackN = (sh.length === 1 ? 2 : 8) - nOut

  const ctx: SimpleCtx = { S, sc, T, f, fin, A, B }
  hooks.setup?.(ctx)
  const at = T.at
  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const kS = T.seg(t, 'atom', 1.0, 2.2), kTwo = T.seg(t, 'meet', 0, 1.4), kA = T.seg(t, 'pair', 0.3, 1.5)
      const kM = T.seg(t, 'molecule', 0, 1.4), kG = T.seg(t, 'final', 0, 1.4)
      const off = 1 - T.seg(t, 'molecule', 0, 0.8)
      const bulkOut = bulk ? 1 - T.seg(t, 'final', 0.1, 0.8) : 1
      const zFin = fk === 'gas' ? FIT.gasZoom : FIT.zoom
      S.view.zoom = lerp(lerp(lerp(lerp(lerp(1.5, ZA, kS), ZF, kTwo), ZC, kA), ZM, kM), zFin, kG)
      // F₂: связь «дышит» ≤ 5 %
      const breath = beat.repel ? 1 + 0.04 * Math.sin(T.local(t, 'nonpolar') * 4.2) * T.win(t, 'nonpolar', 1.6, 2.2, 4.6, 5.2) : 1
      const half = lerp(lerp(0, dFar / 2, kTwo), (dNear / 2) * breath, kA)
      A.at(-half, cy).view(kS * off, T.seg(t, 'atom', 0.1, 0.9))
      B.at(half, cy).view(T.seg(t, 'meet', 0.3, 1.4) * off, T.seg(t, 'meet', 0.3, 1.3))
      pairs.frame(t, off)
      // подсветка: внешние электроны первого атома, неспаренные при встрече, счёт до восьми (до двух у H)
      A.hot(T.pulse(t, 'atom', 3.2, 5.0))
      const seen = T.pulse(t, 'meet', 2.2, 4.4)
      A.hot(seen, lA.bondE[0]); B.hot(seen, lB.bondE[0])
      const cA = T.pulse(t, 'pair', tDone + 0.2, tDone + 1.2) * 0.85, cB = T.pulse(t, 'pair', tDone + 1.0, tDone + 2.0) * 0.85
      A.hot(cA); B.hot(cB); A.hot(cB, lA.bondE[0]); B.hot(cA, lB.bondE[0])
      if (beat.litTogether) { const k = T.pulse(t, 'nonpolar', 0.8, 2.6); A.hot(k, lA.bondE[0]); B.hot(k, lB.bondE[0]) }

      // подписи: слои → «не хватает» → «завершён» → ЭО «=»
      const early = t < at('nonpolar', 0.1)
      if (early) {
        // у первого атома: слои → «не хватает»; у обоих при встрече — слои (гаснут, пока атомы сближаются)
        const wOut = Math.max(win(t, at('atom', 2.4), at('atom', 3.0), at('atom', 3.5), at('atom', 3.8)), win(t, at('meet', 1.4), at('meet', 2.0), at('pair', 0), at('pair', 0.35)))
        A.sub(0, t < at('atom', 3.65) || t > at('meet', 0.8) ? labelOuter(S, sh) : labelShells(S, sh, P.lack(lackN, sh.length === 1 ? 2 : 8)),
          Math.max(wOut, win(t, at('atom', 3.8), at('atom', 4.2), at('atom', T.dur('atom') - 0.3), at('meet', 0.5))))
        B.sub(0, labelOuter(S, sh), win(t, at('meet', 1.4), at('meet', 2.0), at('pair', 0), at('pair', 0.35)))
      }
      const done = [...sh.slice(0, -1), sh.length === 1 ? 2 : 8]
      doneLab.html = labelComplete(S, done); doneLab.x = 0; doneLab.y = cy - R - 0.75
      doneLab.a = win(t, at('pair', tDone + 0.2), at('pair', tDone + 0.7), at('nonpolar', -0.3), at('nonpolar', 0))
      enLab.html = `<b>${enStr(S, el)}</b> = <b>${enStr(S, el)}</b><span class="s">${S.tr(P.en())}</span>`
      enLab.x = 0; enLab.y = cy - R - 0.8; enLab.a = T.win(t, 'nonpolar', 0.8, 1.4, T.dur('nonpolar') - 0.3, T.dur('nonpolar'))
      if (rep.length) {
        const k = T.win(t, 'nonpolar', 2.0, 2.6, T.dur('nonpolar') - 0.4, T.dur('nonpolar')) * off
        rep.forEach((ar, i) => {
          const sg = i ? -1 : 1, y = cy + sg * R * 0.75
          ar.x0 = -half + 0.25; ar.x1 = half - 0.25; ar.y0 = ar.y1 = y; ar.bend = sg * 0.35; ar.a = k; ar.w = 2.5
        })
      }

      // модель и итог
      const yaw = 0.8 * Math.sin(Math.max(0, T.local(t, 'molecule') - 1.1) * 0.62)
      if (kM > 0) {
        tm.frame(kM, { c: [0, 0.25, 0], yaw, pitch: 0.2, a: bulkOut })
        if (bulkOut < 1) { A.atom.a *= bulkOut; B.atom.a *= bulkOut }
      }
      form.x = 0; form.y = 0.25 - model.R - 0.2; form.a = win(t, at('molecule', 2.0), at('molecule', 2.6), at('final', -0.2), at('final', 0.2))
      if (kG > 0) {
        const tl = T.local(t, 'final')
        gasSt?.pose({ t: tl, a: kG })
        if (bulk) bulk.pose({ c: FIT.c, ...bulk.turn(tl), a: T.seg(t, 'final', 0.15, 1.2), grow: T.lin(t, 'final', 0.2, 1.8) })
        if (fin.tint && fin.tint !== 'white') S.tint.a = 0.2 * kG
      }
      if (vap && beat.vapor) vap.pose({ x: 0, y: 2.0, t: T.local(t, 'final'), k: T.win(t, 'final', beat.vapor.at, beat.vapor.at + 0.8, T.dur('final') + 1, T.dur('final') + 2), w: 6, h: 2.2 })
      if (sStick && ember && fl) {
        // лучинка справа внизу: тлеет → вспыхивает в кислороде
        const k = T.win(t, 'final', 1.8, 2.3, T.dur('final') + 1, T.dur('final') + 2), fk2 = T.seg(t, 'final', 3.0, 3.6)
        splintStick[0].at(8.6, -3.6, 1).set({ a: 0 }); splintStick[1].at(6.4, -1.9, 1).set({ a: 0 })
        sStick.a = k
        ember.x = 6.4; ember.y = -1.9; ember.z = 1.2; ember.s = 0.9 + 0.3 * Math.sin(t * 7); ember.a = k * (1 - fk2) * 0.9
        fl.pose({ x: 6.4, y: -1.8, t, k: k * fk2, h: 1.6 })
      }
      hooks.frame?.(t, ctx)
    },
  }
}

const gen: SceneGenerator = (S, sc, T) => buildSimple(S, sc, T)
export default gen
export { L3 }
