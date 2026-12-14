// HUD кадра «Как образуется» (как в эскизах): заставка, шапка (кикер, название, формула, чип класса), уравнение справа
// сверху (условия НАД стрелкой, стрелка тянется под ними), ярлыки, подпись шага, сегменты прогресса, сноска.
// Всё привязано к шагам; языки ru / uz / en меняются на лету. Узкий кадр (< 760 px): подпись шага — во внешний слот.
import { eqTokens } from './equation'
import type { EqToken } from './equation'
import { lerp, lin, seg } from './math'
import { pick, rich } from './richText'
import type { Stage } from './stage'
import type { StepSpan, Timeline } from './timeline'
import type { L10n, Locale, Scenario, SceneRuntime, StepAt, SubstanceClass } from './types'

export const KICKER: L10n = { ru: 'Как образуется', uz: 'Qanday hosil boʻladi', en: 'How it forms' }

export const CLASS_NAMES: Readonly<Record<SubstanceClass, L10n>> = {
  simple: { ru: 'Простое вещество', uz: 'Oddiy modda', en: 'Simple substance' },
  oxide: { ru: 'Оксид', uz: 'Oksid', en: 'Oxide' },
  base: { ru: 'Основание', uz: 'Asos', en: 'Base' },
  acid: { ru: 'Кислота', uz: 'Kislota', en: 'Acid' },
  salt: { ru: 'Соль', uz: 'Tuz', en: 'Salt' },
  binary: { ru: 'Бинарное соединение', uz: 'Binar birikma', en: 'Binary compound' },
}

export type HudOptions = {
  locale: Locale
  compact: boolean
  captionSlot?: HTMLElement | null
  progress?: boolean
  onSeekStep?: (i: number) => void
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html?: string): HTMLElementTagNameMap[K] => {
  const d = document.createElement(tag)
  if (cls) d.className = cls
  if (html != null) d.innerHTML = html
  parent.appendChild(d)
  return d
}

/** запись стиля без лишних обращений к DOM */
class Css {
  private readonly c = new Map<string, string>()
  readonly d: HTMLElement
  constructor(d: HTMLElement) { this.d = d }
  set(k: 'opacity' | 'transform' | 'width' | 'display' | 'color', v: string): void {
    if (this.c.get(k) === v) return
    this.c.set(k, v)
    this.d.style[k] = v
  }
}
const op = (x: number): string => (x >= 0.997 ? '1' : x <= 0.003 ? '0' : x.toFixed(3))

export class Hud {
  private readonly S: Stage
  private readonly sc: Scenario
  private readonly steps: readonly StepSpan[]
  private locale: Locale
  private compact: boolean
  private slot: HTMLElement | null
  private readonly onSeek?: (i: number) => void
  private readonly layer: HTMLElement
  private readonly toks: EqToken[]
  private readonly eqOn: number[]
  private readonly eqFin: number
  private readonly chipOn: number[]
  private readonly noteSpan: Array<[number, number]>
  // DOM
  private readonly intro: Css
  private readonly iK: HTMLElement; private readonly iN: HTMLElement; private readonly iF: HTMLElement; private readonly iC: HTMLElement
  private readonly hdr: Css
  private readonly hK: HTMLElement; private readonly hN: HTMLElement; private readonly hF: HTMLElement; private readonly hC: HTMLElement
  private readonly eq: Css
  private readonly eqEls: Css[] = []
  private readonly arrows: Array<{ box: HTMLElement; svg: SVGSVGElement; em: HTMLElement | null; eqm: boolean }> = []
  private readonly chipsBox: HTMLElement
  private readonly chipEls: Css[] = []
  private readonly cap: Css
  private readonly capT: HTMLElement; private readonly capX: HTMLElement
  private slotBox: HTMLElement | null = null
  private slotCss: Css | null = null
  private slotT: HTMLElement | null = null; private slotX: HTMLElement | null = null
  private readonly prog: Css
  private readonly progB: Css[] = []
  private readonly note: Css
  private readonly noteHtml: string[] = []
  private curNote = -2
  private curStep = -2
  private capHtml: Array<{ t: string; x: string }> = []

  constructor(S: Stage, sc: Scenario, rt: SceneRuntime, T: Timeline, o: HudOptions) {
    this.S = S; this.sc = sc; this.steps = rt.steps
    this.locale = o.locale; this.compact = o.compact; this.slot = o.captionSlot ?? null; this.onSeek = o.onSeekStep
    const L = (this.layer = S.hudLayer)
    L.textContent = ''
    // --- времена (абсолютные секунды): точные из сцены важнее сценария, сценарий важнее значений по умолчанию
    const at = (a: StepAt | undefined, dflt: number): number => {
      if (!a) return dflt
      if (!T.has(a.step)) { console.warn(`formationSchool ${sc.id}: нет шага «${a.step}»`); return Infinity }
      return T.at(a.step, a.at ?? 0)
    }
    const first = rt.steps[0], last = rt.steps[rt.steps.length - 1]
    this.toks = eqTokens(sc.equation.text)
    const ai = this.toks.findIndex((x) => x.kind === 'arr')
    const mid = rt.steps[Math.min(2, rt.steps.length - 1)]
    const arrowT = at(sc.equation.arrow, mid ? mid.t0 + 0.6 * mid.dur : T.total)
    this.eqOn = this.toks.map((_, i) => {
      if (rt.hud?.eq?.[i] !== undefined) return rt.hud.eq[i]
      if (sc.equation.on?.[i]) return at(sc.equation.on[i], 0)
      if (ai >= 0 && i >= ai) return arrowT
      return (first ? first.t0 : T.intro) + 0.4 + (i >= 1 ? 0.4 + 0.2 * (i - 1) : 0)
    })
    this.eqFin = rt.hud?.eqFinal ?? at(sc.equation.final, last ? last.t0 + 0.6 : T.total)
    this.chipOn = (sc.chips ?? []).map((c, i) => rt.hud?.chips?.[i] ?? at({ step: c.step, at: c.at ?? 0.5 }, Infinity))
    this.noteSpan = (sc.notes ?? []).map((n, i): [number, number] => {
      const h = rt.hud?.notes?.[i]
      if (h) return h
      const a = n.steps[0], b = n.steps[n.steps.length - 1]
      if (!a || !T.has(a) || !T.has(b)) return [Infinity, Infinity]
      return [T.t0(a) + (n.at ?? 0.4), T.t1(b) + (n.until ?? 0)]
    })

    // --- DOM
    const hdr = el('div', 'hdr', L)
    this.hK = el('div', 'k', hdr)
    const hn = el('div', 'n', hdr)
    this.hN = el('b', '', hn); this.hF = el('span', 'f', hn); this.hC = el('span', 'chipc', hn)
    this.hdr = new Css(hdr)
    const eq = el('div', 'eq', L)
    this.eq = new Css(eq)
    for (const tk of this.toks) {
      if (tk.kind === 'arr') {
        const box = el('span', 'arr', eq)
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        box.appendChild(svg)
        const em = sc.equation.cond ? el('em', '', box, rich(sc.equation.cond)) : null
        this.arrows.push({ box, svg, em, eqm: !!tk.eqm })
        this.eqEls.push(new Css(box))
      } else this.eqEls.push(new Css(el('span', '', eq, tk.kind === 'sp' ? rich(tk.text) : '+')))
    }
    this.chipsBox = el('div', 'chips', L)
    for (let i = 0; i < (sc.chips ?? []).length; i++) this.chipEls.push(new Css(el('div', '', this.chipsBox)))
    const cap = el('div', 'cap', L)
    this.capT = el('div', 't', cap); this.capX = el('div', 'x', cap)
    this.cap = new Css(cap)
    const prog = el('div', 'prog', L)
    this.prog = new Css(prog)
    rt.steps.forEach((_, i) => {
      const sp = el('span', '', prog)
      const b = el('b', '', el('i', '', sp))
      this.progB.push(new Css(b))
      sp.addEventListener('click', (ev) => { ev.stopPropagation(); this.onSeek?.(i) })
    })
    if (o.progress === false) prog.style.display = 'none'
    this.note = new Css(el('div', 'note', L))
    // сноска кончается до полоски шагов (она по центру внизу: n сегментов по 40 px, не уже 14 px, через 7 px) с
    // запасом 18 px: длинный текст переносится на вторую строку вверх, а не наезжает на полоску; низ сноски — на
    // 10 px от края кадра, чтобы и две строки не доставали до подписи шага (её низ — 44 px)
    const n = rt.steps.length, ns = this.note.d.style
    ns.maxWidth = `min(calc(560px * var(--s)), calc(50% - ${n} * max(7px, calc(20px * var(--s))) - ${((n - 1) * 3.5 + 64).toFixed(1)}px * var(--s)))`
    ns.lineHeight = '1.2'
    ns.bottom = 'calc(10px * var(--s))'
    const intro = el('div', 'intro', L)
    this.iK = el('div', 'k', intro); this.iN = el('div', 'n', intro); this.iF = el('div', 'f', intro)
    this.iC = el('div', 'chipc c', intro)
    this.intro = new Css(intro)
    this.applyLocale()
    this.setCompact(this.compact)
  }

  /** тексты на текущем языке */
  private applyLocale(): void {
    const loc = this.locale, sc = this.sc
    const name = rich(pick(sc.name, loc)), form = rich(sc.formula), cls = pick(CLASS_NAMES[sc.cls] ?? sc.cls, loc)
    this.hK.textContent = pick(KICKER, loc); this.hN.innerHTML = name; this.hF.innerHTML = form; this.hC.textContent = cls
    this.iK.textContent = pick(KICKER, loc); this.iN.innerHTML = name; this.iF.innerHTML = form; this.iC.textContent = cls
    ;(sc.chips ?? []).forEach((c, i) => { this.chipEls[i].d.innerHTML = rich(pick(c.text, loc)) })
    this.noteHtml.length = 0
    for (const n of sc.notes ?? []) this.noteHtml.push(rich(pick(n.text, loc)))
    this.capHtml = this.steps.map((s) => {
      const st = sc.steps.find((x) => x.id === s.id)
      return { t: rich(pick(st?.title, loc)), x: rich(pick(st?.text, loc)) }
    })
    this.curNote = -2; this.curStep = -2
    this.layout()
  }

  setLocale(loc: Locale): void { this.locale = loc; this.applyLocale() }

  setCompact(c: boolean): void {
    this.compact = c
    this.S.root.classList.toggle('fs-compact', c)
    this.mountSlot()
  }

  setCaptionSlot(slot: HTMLElement | null): void { this.slot = slot; this.mountSlot() }

  /** подпись шага во внешнем слоте (компактный режим) или в кадре */
  private mountSlot(): void {
    const want = this.compact && this.slot ? this.slot : null
    if (this.slotBox && this.slotBox.parentElement !== want) { this.slotBox.remove(); this.slotBox = null; this.slotCss = null }
    if (want && !this.slotBox) {
      const box = el('div', 'fs-capslot', want)
      box.dataset.theme = this.S.theme
      this.slotT = el('div', 't', box); this.slotX = el('div', 'x', box)
      this.slotBox = box; this.slotCss = new Css(box)
    }
    this.cap.set('display', this.slotBox ? 'none' : '')
    this.curStep = -2
  }

  /** перемерить уравнение (после загрузки шрифта, смены размера кадра): стрелки, а длинное уравнение
   *  (tb_cuoh2co3) не должно заходить на название — ужимаем его шрифт (не меньше 62 %, с запасом на пульс
   *  ×1,1 в итоге), а если и так не влезает — сужаем шапку, и название вписываем в неё (fitName) */
  layout(): void {
    const e = this.eq.d, h = this.hdr.d, s = this.S.s, gap = 28 * s
    e.style.fontSize = ''; h.style.maxWidth = ''
    this.resetName()
    this.layoutArrows()
    if (!e.offsetWidth || !h.offsetWidth || e.offsetParent !== h.offsetParent) { this.fitName(); return }
    const eqR = e.offsetLeft + e.offsetWidth, room = (): number => eqR - (h.offsetLeft + h.offsetWidth) - gap
    const need = e.offsetWidth * 1.1
    if (need > room()) {
      const fs = parseFloat(getComputedStyle(e).fontSize) || 25
      e.style.fontSize = `${(fs * Math.max(0.62, room() / need)).toFixed(2)}px`
      this.layoutArrows()
      const need2 = e.offsetWidth * 1.1
      if (need2 > room()) h.style.maxWidth = `${Math.max(0, eqR - need2 - gap - h.offsetLeft).toFixed(1)}px`
    }
    this.fitName()
  }

  /** название в шапке никогда не обрезается многоточием (B1: «меди(I…» читалось как медь(I)): если не влезает —
   *  сначала ужимаем кегль (до 70 %), потом переносим на две строки (кегль 84 → 60 %) */
  private resetName(): void {
    const b = this.hN
    b.style.fontSize = ''; b.style.width = ''; b.style.flex = ''; b.classList.remove('wrap')
  }

  private fitName(): void {
    const b = this.hN
    this.resetName()
    if (!b.offsetWidth) return
    const over = (): boolean => b.scrollWidth > b.clientWidth + 0.5
    if (!over()) return
    const base = parseFloat(getComputedStyle(b).fontSize) || 27
    const set = (k: number): void => { b.style.fontSize = `${(base * k).toFixed(2)}px` }
    for (let k = 0.95; k >= 0.699; k -= 0.05) { set(k); if (!over()) return }
    b.classList.add('wrap')
    for (let k = 0.84; k >= 0.599; k -= 0.04) {
      set(k)
      const lh = parseFloat(getComputedStyle(b).lineHeight) || base * k * 1.12
      if (!over() && b.scrollHeight <= lh * 2 + 1) break
    }
    // блок переносимого текста шире самой длинной строки — прижать формулу к названию
    const rg = document.createRange(); rg.selectNodeContents(b)
    const lines: Array<{ t: number; b: number; l: number; r: number }> = []
    for (const r of rg.getClientRects()) {
      if (r.width < 0.5 || r.height < 0.5) continue
      const L = lines.find((o) => Math.min(o.b, r.bottom) - Math.max(o.t, r.top) > 0.5 * Math.min(o.b - o.t, r.height))
      if (L) { L.l = Math.min(L.l, r.left); L.r = Math.max(L.r, r.right) } else lines.push({ t: r.top, b: r.bottom, l: r.left, r: r.right })
    }
    const w = Math.max(0, ...lines.map((o) => o.r - o.l))
    if (w > 0 && w < b.clientWidth) { b.style.width = `${Math.ceil(w + 2)}px`; b.style.flex = 'none' }
  }

  private layoutArrows(): void {
    if (!this.arrows.length) return
    const fs = parseFloat(getComputedStyle(this.eq.d).fontSize) || 25
    for (const a of this.arrows) {
      // без условий — как знак «→» шрифта (короткая жирная стрелка), с условиями — тянется под ними
      const condW = a.em ? a.em.offsetWidth : 0
      const sw = Math.max(1.4, fs * 0.112), hw = fs * 0.3, hh = fs * 0.29
      const w = Math.max(fs * (a.eqm ? 0.9 : 0.74), condW + fs * 0.26), h = fs * 0.62, y = h / 2, p = sw / 2
      let d: string
      if (a.eqm) {
        const g = fs * 0.12, y1 = y - g, y2 = y + g, hh2 = hh * 0.8
        d = `M${p} ${y1}H${w - p}M${w - hw} ${y1 - hh2}L${w - p} ${y1}M${w - p} ${y2}H${p}M${hw} ${y2 + hh2}L${p} ${y2}`
      } else d = `M${p} ${y}H${w - p * 1.6}M${w - hw} ${y - hh}L${w - p} ${y}L${w - hw} ${y + hh}`
      a.box.style.width = w.toFixed(1) + 'px'
      a.svg.setAttribute('width', w.toFixed(1)); a.svg.setAttribute('height', h.toFixed(1))
      a.svg.setAttribute('viewBox', `0 0 ${w.toFixed(2)} ${h.toFixed(2)}`)
      a.svg.innerHTML = `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${sw.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`
    }
  }

  /** тема поменялась — перекрасить внешний слот */
  applyTheme(): void { if (this.slotBox) this.slotBox.dataset.theme = this.S.theme }

  update(t: number): void {
    const s = this.S.s, steps = this.steps, T0 = steps.length ? steps[0].t0 : 2.2
    this.intro.set('opacity', op(Math.min(seg(t, 0.05, 0.55), 1 - seg(t, T0 - 0.55, T0 - 0.05))))
    this.intro.set('transform', `translateY(${((lerp(10, 0, seg(t, 0.05, 0.6)) - 16 * seg(t, T0 - 0.55, T0)) * s).toFixed(1)}px)`)
    const base = seg(t, T0 - 0.1, T0 + 0.45)
    this.hdr.set('opacity', op(base)); this.eq.set('opacity', op(base)); this.prog.set('opacity', op(base))
    // подпись шага
    let cur = -1
    for (let i = steps.length - 1; i >= 0; i--) if (t >= steps[i].t0) { cur = i; break }
    const capCss = this.slotCss ?? this.cap
    if (cur < 0) capCss.set('opacity', '0')
    else {
      const st = steps[cur], lastStep = cur === steps.length - 1
      capCss.set('opacity', op(Math.min(seg(t, st.t0 + 0.05, st.t0 + 0.4), lastStep ? 1 : 1 - seg(t, st.t1 - 0.3, st.t1))))
      if (!this.slotCss) this.cap.set('transform', `translateY(${(lerp(8, 0, seg(t, st.t0 + 0.05, st.t0 + 0.45)) * s).toFixed(1)}px)`)
      if (cur !== this.curStep) {
        const h = this.capHtml[cur]
        if (this.slotT && this.slotX) { this.slotT.innerHTML = h.t; this.slotX.innerHTML = h.x } else { this.capT.innerHTML = h.t; this.capX.innerHTML = h.x }
      }
    }
    this.curStep = cur
    steps.forEach((st, i) => this.progB[i].set('width', (lin(t, st.t0, st.t1) * 100).toFixed(1) + '%'))
    // уравнение: загорается по частям, в «Итоге» — целиком
    const fk = seg(t, this.eqFin, this.eqFin + 0.5)
    this.eqEls.forEach((d, i) => {
      const on = this.eqOn[i]
      d.set('opacity', op(lerp(0.24, 1, seg(t, on, on + 0.45))))
      d.set('color', fk > 0.5 ? 'var(--accent)' : '')
    })
    this.eq.set('transform', `scale(${(1 + 0.1 * fk).toFixed(3)})`)
    // ярлыки
    this.chipEls.forEach((d, i) => {
      const on = this.chipOn[i], k = seg(t, on, on + 0.45)
      d.set('display', t >= on ? '' : 'none')
      d.set('opacity', op(k)); d.set('transform', `translateX(${(lerp(14, 0, k) * s).toFixed(1)}px)`)
    })
    // сноска
    const ni = this.noteSpan.findIndex(([a, b]) => t >= a && t < b)
    if (ni >= 0) {
      if (ni !== this.curNote) this.note.d.innerHTML = this.noteHtml[ni] ?? ''
      const [a, b] = this.noteSpan[ni]
      this.note.set('opacity', op(base * Math.min(seg(t, a, a + 0.4), 1 - seg(t, b - 0.4, b))))
    } else this.note.set('opacity', '0')
    this.curNote = ni
  }

  dispose(): void {
    this.slotBox?.remove()
    this.layer.textContent = ''
  }
}
