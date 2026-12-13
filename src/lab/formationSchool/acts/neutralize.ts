// Блоки нейтрализации (director §3.5, §6): схема «H⁺ + OH⁻ → H₂O» на уровне электронов и электроды прибора
// для проверки электропроводности (провода к лампочке conductivityBulb).
//
// waterScheme — ион OH⁻ (кислород: 2 внутренних e⁻, 7 своих внешних + электрон водорода в общей паре; три неподелённые
// пары) и ион H⁺ — голое ядро без электрона. H⁺ летит дугой к одной неподелённой паре кислорода, пара становится общей,
// заряд «−» уходит — получается молекула воды (две общие пары, две неподелённые, угол 104,5°). Донор H⁺ — свободный
// ион раствора (сильная кислота) или группа O–H молекулы слабой кислоты (H₃PO₄): тогда пара O–H остаётся у кислорода
// кислоты, и он получает заряд «−» (H₃PO₄ → H₂PO₄⁻). В конце схема сворачивается в маленькую модель молекулы воды
// в точке to — дальше сцена показывает ту же молекулу частицей раствора.
// Кадр — чистая функция времени: frame(t, pose) на каждом кадре, пока схема видна.
import { clamp, lens, lerp, rad, rich, seg, win } from '../engine'
import type { Arrow, Atom, Cap, Electron, FreeLabel, Stage, Stick, Timeline, Vec2 } from '../engine'
import { schemeAtom } from './atoms'
import type { SchemeAtom } from './atoms'
import { protonTransfer } from './proton'
import type { ProtonTransfer } from './proton'
import { cueT } from './_util'
import type { Cue } from './_util'
import { quad, showQuad } from './solution'
import { CanvasTexture, SRGBColorSpace } from 'three'

/** направления от кислорода к атомам H готовой молекулы воды (угол H–O–H = 104,5°) */
const A_OLD = -142.25
const A_NEW = -37.75
/** неподелённые пары воды — сверху, симметрично */
const A_LP: readonly [number, number] = [50, 130]
/** расстояние O–H на схеме (кольца перекрываются, как в эталонах) */
const D_SCH = 2.05
const dir = (deg: number, d = 1): Vec2 => [d * Math.cos(rad(deg)), d * Math.sin(rad(deg))]

export type WaterSchemeOpts = {
  /** центр кислорода иона OH⁻ на схеме */
  at: Vec2
  /** донор H⁺: null — свободный ион H⁺ раствора; иначе — группа O–H молекулы кислоты: центральный атом (шариком) и
   *  подписи частицы до и после (H₃PO₄ → H₂PO₄⁻) */
  donor?: { el: string; f0: string; f1: string } | null
  /** начало полёта H⁺ */
  start: Cue
  /** полёт, с (≥ 0,8) */
  fly?: number
}
export type WaterSchemePose = {
  a?: number
  /** 0 — шарики, 1 — схема (переход 1,2 с) */
  view: number
  /** 0…1 — схема сворачивается в маленькую модель молекулы воды в точке to */
  model?: number
  to?: Vec2
  /** подписи частиц (OH⁻ → H₂O, кислота) */
  labels?: number
}

/** схема «H⁺ + OH⁻ → H₂O» (или «HA + OH⁻ → A⁻ + H₂O») на уровне электронов */
export class WaterScheme {
  readonly S: Stage
  /** кислород иона OH⁻ и его водород; приходящий водород */
  readonly o: SchemeAtom
  readonly h1: SchemeAtom
  readonly h2: Atom
  /** донор (кислота): кислород группы O–H, водород со своим электроном, центральный атом шариком */
  readonly od: SchemeAtom | null
  readonly h2s: SchemeAtom | null
  readonly c: Atom | null
  readonly pt: ProtonTransfer
  /** когда H⁺ вылетел и когда сел на кислород */
  readonly t0: number
  readonly t1: number
  private readonly eC: Electron | null
  private readonly cap1: Cap
  private readonly capD: Cap | null
  private readonly capDH: Cap | null
  private readonly st1: Stick
  private readonly st2: Stick
  private readonly lab: FreeLabel
  private readonly labAcid: FreeLabel | null
  private readonly o_: WaterSchemeOpts

  constructor(S: Stage, T: Timeline, o: WaterSchemeOpts) {
    this.S = S; this.o_ = o
    // ион OH⁻: у кислорода 7 своих внешних электронов (6 + 1 лишний — отсюда заряд «−»): один в паре с водородом, три пары
    this.o = schemeAtom(S, 'O', { mode: 'full', charge: -1, spec: [{ a: A_OLD, n: 1 }, { a: A_NEW, n: 2 }, { a: A_LP[0], n: 2 }, { a: A_LP[1], n: 2 }] })
    this.h1 = schemeAtom(S, 'H', { mode: 'full' })
    this.cap1 = S.cap()
    const d = o.donor ?? null
    if (d) {
      // кислород группы O–H кислоты: 6 внешних — по одному к центральному атому и к водороду, две пары
      this.od = schemeAtom(S, 'O', { mode: 'full', spec: [{ a: 0, n: 1 }, { a: 180, n: 1 }, { a: 90, n: 2 }, { a: 270, n: 2 }] })
      this.h2s = schemeAtom(S, 'H', { mode: 'full' })
      this.h2 = this.h2s.atom
      this.c = S.atom(d.el, { mode: 'ball' })
      this.eC = S.electron()
      this.capD = S.cap(); this.capDH = S.cap()
    } else {
      this.od = null; this.h2s = null; this.c = null; this.eC = null; this.capD = null; this.capDH = null
      // H⁺ — ядро атома водорода без электрона; кольцо появится, когда пара кислорода станет общей
      this.h2 = S.atom('H', { mode: 'full' })
    }
    this.st1 = S.stick(this.o.atom, this.h1.atom, 1)
    this.st2 = S.stick(this.o.atom, this.h2, 1)
    const P0 = this.h2From(), P1: Vec2 = [o.at[0] + dir(A_NEW, D_SCH)[0], o.at[1] + dir(A_NEW, D_SCH)[1]]
    this.pt = protonTransfer(S, T, {
      h: this.h2,
      from: this.od && this.h2s
        ? { atom: this.od.atom, angle: 180, dist: D_SCH, pair: [this.od.es[1], this.h2s.es[0]], cap: this.capDH ?? undefined, q: ['', '−'] }
        : { x: P0[0], y: P0[1] },
      to: { atom: this.o.atom, angle: A_NEW, dist: D_SCH, pair: [this.o.es[1], this.o.es[2]], q: ['−', ''] },
      start: o.start, fly: o.fly ?? 1.3, ring: !!this.od, lift: Math.hypot(P1[0] - P0[0], P1[1] - P0[1]) * 0.3,
    })
    this.t0 = cueT(T, o.start); this.t1 = this.pt.t1
    this.lab = S.label('', { cls: 'tag', size: 21 })
    this.labAcid = d ? S.label('', { cls: 'tag', size: 20 }) : null
    // проверки: OH⁻ — 7 + 1 электрон внешнего слоя кислорода (с электроном H), у H₂O — 8; заряды −1 + 1 = 0
    console.assert(this.o.es.length === 7 && this.h1.es.length === 1 && (!this.od || this.od.es.length === 6), 'acts/neutralize: электроны схемы OH⁻ + H⁺')
  }

  /** откуда стартует H⁺ (свободный — справа; у кислоты — с её группы O–H) */
  private h2From(): Vec2 {
    const a = this.o_.at
    return this.o_.donor ? [a[0] + 3.15, a[1] - 0.55] : [a[0] + 3.3, a[1] + 0.35]
  }
  /** где стоит кислород донора и центральный атом */
  private donorAt(): { od: Vec2; c: Vec2 } {
    const h = this.h2From()
    return { od: [h[0] + D_SCH, h[1]], c: [h[0] + D_SCH + 2.0, h[1]] }
  }

  /** «Арка» схемы для сцены: левый, правый край и верх (подписи сцены — вне её) */
  extent(): { x0: number; x1: number; y0: number; y1: number } {
    const a = this.o_.at
    return { x0: a[0] + dir(A_OLD, D_SCH)[0] - 1.0, x1: this.o_.donor ? this.donorAt().c[0] + 0.6 : this.h2From()[0] + 0.6, y0: a[1] - 1.255 - 1.0, y1: a[1] + 1.55 + 0.9 }
  }

  frame(t: number, p: WaterSchemePose): void {
    const A = clamp(p.a ?? 1), km = clamp(p.model ?? 0)
    if (A <= 0.003) return
    const at = this.o_.at, to = p.to ?? at
    // схема → маленькая модель: сначала гаснут кольца и электроны, затем шарики съезжают в позу молекулы
    const kv = clamp(p.view) * (1 - seg(km, 0, 0.4)), kg = seg(km, 0.3, 1), fade = 1 - seg(km, 0.8, 1)
    const aA = A * fade
    // места: схема и модель (O сверху, два H снизу под углом 104,5°, O–H 0,58)
    const L = 0.58, half = rad(52.25)
    const mO: Vec2 = [to[0], to[1] + 0.12], mH1: Vec2 = [to[0] - Math.sin(half) * L, to[1] + 0.12 - Math.cos(half) * L], mH2: Vec2 = [to[0] + Math.sin(half) * L, mH1[1]]
    const sO = at, sH1: Vec2 = [at[0] + dir(A_OLD, D_SCH)[0], at[1] + dir(A_OLD, D_SCH)[1]]
    const g = (s: Vec2, m: Vec2): Vec2 => [lerp(s[0], m[0], kg), lerp(s[1], m[1], kg)]
    const pO = g(sO, mO), pH1 = g(sH1, mH1)
    this.o.at(pO[0], pO[1]).view(kv, aA)
    this.h1.at(pH1[0], pH1[1]).view(kv, aA)
    // приходящий H: до полёта — у донора; полёт ведёт ProtonTransfer (кадр ниже ставит его заново)
    const h0 = this.h2From()
    if (this.h2s) this.h2s.at(h0[0], h0[1]).view(kv, aA)
    else {
      const H = this.h2
      H.at(h0[0], h0[1]); H.a = aA; H.r = 0.36; H.zA = seg(kv, 0.4, 0.8)
      if (t < this.t1) { H.q = '+'; H.qA = aA }
    }
    // донор: кислород кислоты и центральный атом шариком (пара O–C — электрон кислорода и электрон центрального атома)
    const dA = aA * (1 - seg(km, 0, 0.5))
    if (this.od && this.c && this.eC && this.capD) {
      const dp = this.donorAt()
      this.od.at(dp.od[0], dp.od[1]).view(kv, dA)
      this.c.at(dp.c[0], dp.c[1]); this.c.a = dA; this.c.r = lerp(0.62, 0.55, kv)
      const lc = lens(this.od.atom, this.od.R, this.c, 0.95)
      const e1 = this.od.es[0], eA = this.od.eA * (1 - seg(km, 0, 0.4))
      e1.x = lc.x + lc.nx * 0.16; e1.y = lc.y + lc.ny * 0.16; e1.a = eA
      this.eC.x = lc.x - lc.nx * 0.16; this.eC.y = lc.y - lc.ny * 0.16; this.eC.a = eA
      this.capD.x = lc.x; this.capD.y = lc.y; this.capD.rot = Math.atan2(lc.uy, lc.ux); this.capD.a = eA
      if (this.capDH) this.capDH.a = eA
      // электрон водорода в паре O–H кислоты остаётся у её кислорода — гаснет вместе с донором
      if (this.h2s) this.h2s.es[0].a = this.od.es[1].a
    }
    // общая пара O–H иона OH⁻
    const l1 = lens(this.o.atom, this.o.R, this.h1.atom, 1.0), eAo = this.o.eA
    const e0 = this.o.es[0], eh = this.h1.es[0]
    e0.x = l1.x + l1.nx * 0.16; e0.y = l1.y + l1.ny * 0.16
    eh.x = l1.x - l1.nx * 0.16; eh.y = l1.y - l1.ny * 0.16; eh.a = eAo
    this.cap1.x = l1.x; this.cap1.y = l1.y; this.cap1.rot = Math.atan2(l1.uy, l1.ux); this.cap1.a = eAo
    // перенос H⁺ (на схеме); после посадки — к позе модели
    this.pt.frame(t, aA)
    if (t >= this.t1) {
      const H = this.h2, sH2: Vec2 = [at[0] + dir(A_NEW, D_SCH)[0], at[1] + dir(A_NEW, D_SCH)[1]], q = g(sH2, mH2)
      H.at(q[0], q[1])
    }
    if (!this.od) this.h2.ringsA(seg(t, this.t1 - 0.1, this.t1 + 0.5) * seg(kv, 0.25, 0.75))
    if (this.pt.capNew) this.pt.capNew.a *= 1 - seg(km, 0, 0.4)
    // шарики: ядра схемы → шарики модели, палочки O–H
    if (km > 0) {
      const rO = lerp(this.o.atom.r, 0.3, kg), rH = lerp(this.h1.atom.r, 0.2, kg)
      this.o.atom.r = rO; this.h1.atom.r = rH; this.h2.r = rH
      this.o.atom.zA *= 1 - seg(km, 0, 0.3); this.h1.atom.zA *= 1 - seg(km, 0, 0.3); this.h2.zA *= 1 - seg(km, 0, 0.3)
      this.o.atom.labA = this.h1.atom.labA = this.h2.labA = 1 - seg(km, 0.4, 0.8)
      this.h2.qA = 0
    }
    this.st1.a = aA * seg(km, 0.3, 0.6); this.st2.a = aA * seg(km, 0.3, 0.6)
    // подписи: OH⁻ → H₂O над кислородом; кислота над своим кислородом
    const kl = clamp(p.labels ?? 1) * aA * (1 - seg(km, 0, 0.35))
    this.lab.html = rich(t < this.t1 + 0.2 ? 'OH⁻' : 'H₂O')
    this.lab.x = at[0]; this.lab.y = at[1] + 1.55 + 0.5
    this.lab.a = kl * (1 - 0.85 * win(t, this.t1 - 0.1, this.t1 + 0.1, this.t1 + 0.3, this.t1 + 0.5))
    if (this.labAcid && this.o_.donor) {
      const dp = this.donorAt(), dn = this.o_.donor
      this.labAcid.html = rich(t < this.t1 ? dn.f0 : dn.f1)
      this.labAcid.x = (dp.od[0] + dp.c[0]) / 2; this.labAcid.y = dp.od[1] + 1.55 + 0.5
      this.labAcid.a = kl * (1 - seg(km, 0, 0.3)) * (1 - 0.85 * win(t, this.t1 - 0.3, this.t1 - 0.1, this.t1 + 0.1, this.t1 + 0.3))
    }
  }
}
/** схема «H⁺ + OH⁻ → H₂O» на уровне электронов (donor — группа O–H слабой кислоты) */
export function waterScheme(S: Stage, T: Timeline, o: WaterSchemeOpts): WaterScheme { return new WaterScheme(S, T, o) }

// ================================================================ электроды прибора для проверки электропроводности
const ROD = new WeakMap<Stage, CanvasTexture>()
/** текстура стержня: скруглённый прямоугольник с бликом слева */
function rodTexture(S: Stage): CanvasTexture {
  const old = ROD.get(S)
  if (old) return old
  const w = 16, h = 128, c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d') as CanvasRenderingContext2D
  const grd = g.createLinearGradient(0, 0, w, 0)
  grd.addColorStop(0, '#d9dde4'); grd.addColorStop(0.35, '#ffffff'); grd.addColorStop(1, '#8d95a3')
  g.fillStyle = grd
  g.beginPath(); g.roundRect(1, 1, w - 2, h - 2, 5); g.fill()
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace
  ROD.set(S, t); S.own(t)
  return t
}

export type ElectrodesPose = {
  a?: number
  /** изгиб проводов: −0,6 — дугой вверх, когда лампочка слева; +0,6 — когда справа */
  bend?: number
  /** середина между стержнями, верх и низ стержней (единицы сцены) */
  x: number
  top: number
  bottom: number
  /** расстояние между стержнями */
  gap?: number
  /** куда идут провода: лампочка (единицы сцены) */
  to: Vec2
}
/** два стержня-электрода в растворе и провода к лампочке */
export class Electrodes {
  readonly S: Stage
  private readonly rods: ReturnType<typeof quad>[]
  private readonly wires: Arrow[]
  constructor(S: Stage) {
    this.S = S
    const tex = rodTexture(S)
    this.rods = [quad(S, tex), quad(S, tex)]
    this.wires = [S.arrow({ tone: 'muted', w: 2.2, head: 'none' }), S.arrow({ tone: 'muted', w: 2.2, head: 'none' })]
  }
  pose(o: ElectrodesPose): void {
    const A = clamp(o.a ?? 1), gap = o.gap ?? 0.9, dark = this.S.theme === 'dark'
    const col = dark ? 0xaab4c4 : 0x7d8796, h = o.top - o.bottom
    this.rods.forEach((m, i) => {
      const x = o.x + (i ? 0.5 : -0.5) * gap
      showQuad(m, x, (o.top + o.bottom) / 2, -0.4, 0.16, h, col, A * 0.95)
      const w = this.wires[i]
      w.x0 = x; w.y0 = o.top; w.x1 = o.to[0] + (i ? 0.12 : -0.12); w.y1 = o.to[1]
      w.bend = (i ? -1 : 1) * 0.25 + (o.bend ?? -0.6); w.a = A * 0.9; w.k = 1
    })
  }
}
/** электроды и провода к лампочке (лампочка — conductivityBulb из acts/solution) */
export function electrodes(S: Stage): Electrodes { return new Electrodes(S) }
