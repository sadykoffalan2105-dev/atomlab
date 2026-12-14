// Блок «окислительно-восстановительная реакция»: чипы степеней окисления над атомами со сменой (0 → +2, вспышка в
// момент смены); доска электронного баланса слева внизу над подписью шага (полуреакции по столбцам, множители «| ×4»,
// роли «восстановитель» / «окислитель»); счётчик «отдано n = принято n» — общий с переносом электронов.
import { P, pulse, rich, seg, win } from '../engine'
import type { Atom, FreeLabel, L10n, LabelOpts, Stage, Timeline } from '../engine'
import type { ElectronTransfer } from './transfer'
import { cueT, oxText, winT } from './_util'
import type { Cue } from './_util'

// ---------------------------------------------------------------- чипы степеней окисления
export type OxChipSpec = {
  atom: Atom
  /** степень окисления до реакции */
  from: number
  /** после (если меняется) и момент смены (обычно — уход последнего / приход последнего электрона) */
  to?: number
  change?: Cue
  /** степень не меняется, а текст шага её называет (O в воде, Ca²⁺ и O²⁻ в извести): чип бледнее (О4) */
  muted?: boolean
}

/** чипы степеней окисления над атомами: появляются в show, меняются в свой момент со вспышкой, гаснут в hide */
export class OxChips {
  readonly list: Array<OxChipSpec & { tc: number }>
  private readonly t0: number
  private readonly t1: number
  private readonly dy: number
  constructor(T: Timeline, list: OxChipSpec[], o: { show: Cue; hide?: Cue; dy?: number }) {
    this.list = list.map((c) => ({ ...c, tc: c.change !== undefined && c.to !== undefined ? cueT(T, c.change) : Infinity }))
    this.t0 = cueT(T, o.show); this.t1 = o.hide !== undefined ? cueT(T, o.hide) : Infinity; this.dy = o.dy ?? 0
  }
  frame(t: number, a = 1): void {
    const w = winT(t, this.t0, this.t0 + 0.45, this.t1 - 0.4, this.t1)
    if (!(w > 0)) return
    for (const c of this.list) {
      const A = c.atom, tc = c.tc
      A.ox = oxText(t < tc ? c.from : (c.to ?? c.from))
      // смена: чип на миг гаснет, загорается новым числом и вспыхивает оранжевым
      A.oxA = Math.max(A.oxA, a * w * (c.muted ? 0.62 : 1) * (1 - 0.85 * pulse(t, tc - 0.22, tc + 0.22)))
      A.oxHot = Math.max(A.oxHot, win(t, tc, tc + 0.05, tc + 1.0, tc + 1.4))
      A.oxDy = this.dy
    }
  }
}

export function oxChips(T: Timeline, list: OxChipSpec[], o: { show: Cue; hide?: Cue; dy?: number }): OxChips { return new OxChips(T, list, o) }

// ---------------------------------------------------------------- доска баланса
export type BalanceRow = {
  /** полуреакция «Fe⁰ − 2e⁻ → Fe²⁺» (по стрелке делится на столбцы: левая часть, →, правая) */
  text: string
  /** множитель «| ×2» (не писать — 1 или нет) */
  mult?: number
  /** роль частицы слева: восстановитель / окислитель / свой текст */
  role?: 'reducer' | 'oxidizer' | L10n
  /** когда строка появляется */
  on: Cue
}

export type BoardOpts = {
  rows: BalanceRow[]
  /** счётчик последней строкой: от переноса (растёт с каждым принятым электроном) или готовое число с моментом */
  counter?: { transfer: ElectronTransfer; on?: Cue } | { n: number; on: Cue }
  /** когда доска гаснет */
  hide?: Cue
  /** место — px кадра 1280 × 720 (по умолчанию слева внизу над подписью шага), якорь — левый нижний угол */
  x?: number
  y?: number
  size?: number
}

/**
 * Доска электронного баланса (как в учебнике): строки полуреакций по столбцам, множители и роли; появляются по
 * очереди (обычно — по мере полётов: on = transfer.firstDepart(i) / firstLand(j)). Последней строкой — счётчик.
 */
export class BalanceBoard {
  readonly label: FreeLabel
  private readonly S: Stage
  private readonly rows: Array<BalanceRow & { t: number; lhs: string; rhs: string }>
  private readonly cnt: { tx: ElectronTransfer | null; n: number; t: number } | null
  private readonly t1: number
  constructor(S: Stage, T: Timeline, o: BoardOpts) {
    this.S = S
    const lo: LabelOpts = { size: o.size ?? 18 }
    this.label = S.board('', lo)
    if (o.x !== undefined) this.label.x = o.x
    if (o.y !== undefined) this.label.y = o.y
    this.rows = o.rows.map((r) => {
      const [l, rr] = r.text.split(/\s*→\s*/)
      return { ...r, t: cueT(T, r.on), lhs: rich(l ?? ''), rhs: rich(rr ?? '') }
    })
    const c = o.counter
    this.cnt = !c ? null : 'transfer' in c
      ? { tx: c.transfer, n: 0, t: c.on !== undefined ? cueT(T, c.on) : c.transfer.t0 - 0.4 }
      : { tx: null, n: c.n, t: cueT(T, c.on) }
    this.t1 = o.hide !== undefined ? cueT(T, o.hide) : Infinity
  }
  /** a — общая прозрачность доски */
  frame(t: number, a = 1): void {
    const first = Math.min(...this.rows.map((r) => r.t), this.cnt?.t ?? Infinity)
    const A = a * winT(t, first - 0.1, first + 0.35, this.t1 - 0.4, this.t1)
    this.label.a = A
    if (!(A > 0.003)) return
    const S = this.S, op = (x: number): string => (x >= 0.995 ? '' : ` style="opacity:${x.toFixed(2)}"`)
    let h = '<div class="bg">'
    for (const r of this.rows) {
      const k = seg(t, r.t, r.t + 0.45), s = op(k)
      const role = r.role === 'reducer' ? S.tr(P.reducer()) : r.role === 'oxidizer' ? S.tr(P.oxidizer()) : r.role ? S.tr(r.role) : ''
      h += `<span class="r"${s}>${r.lhs}</span><span${s}>→</span><span${s}>${r.rhs}</span>` +
        `<span class="m"${s}>${r.mult && r.mult > 1 ? `| ×${r.mult}` : ''}</span><span class="w"${s}>${role}</span>`
    }
    if (this.cnt) {
      const n = this.cnt.tx ? this.cnt.tx.count(t) : this.cnt.n, k = seg(t, this.cnt.t, this.cnt.t + 0.45)
      h += `<span class="c"${op(k)}>${S.tr(P.givenTaken(n))}</span>`
    }
    this.label.html = h + '</div>'
  }
}

export function balanceBoard(S: Stage, T: Timeline, o: BoardOpts): BalanceBoard { return new BalanceBoard(S, T, o) }
