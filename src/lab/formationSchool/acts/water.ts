// Блок «молекула воды — диполь» (как витрина __acts «polar»): схема O и двух H с общими парами, пары смещаются к
// кислороду (δ−, δ+), две неподелённые пары O; по желанию — переход в модель (уголок 104,5°, лепестки пар).
// Нужен архетипам hydration (вода поворачивается к катиону / к паре азота) и oxideWater (вода атакует оксид).
//   const w = waterScheme(S, T, { rot: -90, shiftAt: { step: 'water', at: 1.4 } })
//   w.frame(t, { x: 0, y: 0.9, kv, kM, a, yaw, pitch, angle })     // после — w.h[0].atom и т. п. для подписей
// Порядок в кадре: frame ставит атомы и пары; лепестки и модель — только при kM > 0.
import { D, seg } from '../engine'
import type { Stage, Timeline } from '../engine'
import type { Cue } from './_util'
import { schemeAtom } from './atoms'
import type { SchemeAtom } from './atoms'
import { lonePetals, sharedPairs, toModel } from './covalent'
import type { LonePetals, SharedPairs, ToModel } from './covalent'

export type WaterSchemeOpts = {
  /** направление биссектрисы угла H–O–H, ° (по умолчанию −90 — атомы H внизу, пары O вверху) */
  rot?: number
  /** когда общие пары смещаются к кислороду (появляются δ− и δ+); null — без смещения */
  shiftAt: Cue | null
  /** начало образования пар (по умолчанию −10 — пары уже общие) */
  start?: Cue
}
export type WaterPose = {
  /** где атом O (единицы сцены) */
  x: number
  y: number
  /** 0…1 — схема (кольца, электроны) */
  kv: number
  /** 0…1 — схема → модель (шарики, палочки, лепестки пар) */
  kM?: number
  a?: number
  yaw?: number
  pitch?: number
  /** 0…1 — дуга угла 104,5° на модели */
  angle?: number
  /** множитель прозрачности общих пар (0 — их ведёт другой блок, например перенос H⁺) */
  pairs?: [number, number]
}

/** схема O–H расстояние (кольца перекрываются), как в витрине и эталонах */
export const WATER_DS = 2.05

export class WaterScheme {
  readonly o: SchemeAtom
  readonly h: [SchemeAtom, SchemeAtom]
  readonly pairs: [SharedPairs, SharedPairs]
  readonly model: ToModel
  readonly petals: LonePetals
  /** направления O → H, ° */
  readonly dirs: [number, number]
  constructor(S: Stage, T: Timeline, o: WaterSchemeOpts) {
    const rot = o.rot ?? -90
    this.dirs = [rot - 52.25, rot + 52.25]
    this.o = schemeAtom(S, 'O', { mode: 'full', facing: rot })
    this.h = [schemeAtom(S, 'H', { mode: 'full', facing: this.dirs[0] + 180 }), schemeAtom(S, 'H', { mode: 'full', facing: this.dirs[1] + 180 })]
    const sh = o.shiftAt === null ? undefined : { to: 'a' as const, at: o.shiftAt, amount: 0.16 }
    const mk = (i: 0 | 1): SharedPairs => sharedPairs(S, T, { a: this.o, b: this.h[i], order: 1, dir: this.dirs[i], start: o.start ?? -10, shift: sh })
    this.pairs = [mk(0), mk(1)]
    const L = D(0.96), r = (d: number): number => (d * Math.PI) / 180
    this.model = toModel(S, [this.o.atom, this.h[0].atom, this.h[1].atom], {
      atoms: [{ p: [0, 0, 0] }, ...this.dirs.map((d) => ({ p: [L * Math.cos(r(d)), L * Math.sin(r(d)), 0] }))],
      bonds: [[0, 1, 1], [0, 2, 1]], angle: { c: 0, p: 1, q: 2, deg: 104.5, text: '104,5' },
    })
    // неподелённые пары O — против биссектрисы и из плоскости молекулы (почти тетраэдр)
    const ux = Math.cos(r(rot + 180)) * 0.58, uy = Math.sin(r(rot + 180)) * 0.58
    this.petals = lonePetals(S, { atom: this.o.atom, dirs: [[ux, uy, 0.82], [ux, uy, -0.82]], es: this.o.pairs.map(([i, j]) => [this.o.es[i], this.o.es[j]]) })
  }

  /** где стоит H номер i на схеме при атоме O в (x, y) */
  hAt(x: number, y: number, i: 0 | 1): [number, number] {
    const d = (this.dirs[i] * Math.PI) / 180
    return [x + WATER_DS * Math.cos(d), y + WATER_DS * Math.sin(d)]
  }

  frame(t: number, p: WaterPose): void {
    const a = p.a ?? 1, kM = p.kM ?? 0, off = 1 - seg(kM, 0, 0.5)
    this.o.at(p.x, p.y).view(p.kv, a)
    this.h.forEach((h, i) => { const q = this.hAt(p.x, p.y, i as 0 | 1); h.at(q[0], q[1]).view(p.kv, a) })
    this.pairs.forEach((pp, i) => pp.frame(t, a * off * (p.pairs?.[i] ?? 1)))
    this.model.frame(kM, { c: [p.x, p.y, 0], yaw: p.yaw ?? 0, pitch: p.pitch ?? 0.12, a, angle: p.angle ?? 0 })
    for (const at of [this.o.atom, this.h[0].atom, this.h[1].atom]) at.dqA *= 1 - seg(kM, 0, 0.4)
    this.petals.frame(kM, { yaw: p.yaw ?? 0, pitch: p.pitch ?? 0.12, a })
  }
}

export function waterScheme(S: Stage, T: Timeline, o: WaterSchemeOpts): WaterScheme { return new WaterScheme(S, T, o) }
