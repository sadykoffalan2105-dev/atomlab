// Движок сцен «Как образуется» по-школьному: схема атома (ядро + электронные слои) поверх 3D-шариков.
// Перенос sketch/engine.js без потери вида: те же атомы, электроны, палочки связей, «капсулы» общих пар, свечения и
// подписи; ортокамера, мир 20 × 11,25 единиц. Кадр — чистая функция времени: сцена после Stage.reset() выставляет
// «актёрам» положение и прозрачность на момент t, движок только рисует (Stage.sync()).
// Отличия от эскиза: кадр под размер контейнера (px на единицу = ширина / 20), DPR ≤ 2, минимальные размеры шрифтов,
// тема на лету (setTheme), dispose(), режимы атома: «полная схема», «свёрнутая сердцевина», «валентный», «шарик».
import {
  CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, HemisphereLight, Mesh,
  MeshBasicMaterial, MeshPhysicalMaterial, NeutralToneMapping, OrthographicCamera, PMREMGenerator, RingGeometry, Scene,
  SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three'
import { BufferAttribute, BufferGeometry } from 'three'
import type { Material, Object3D, Texture, WebGLRenderTarget } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { clamp, lerp, rad } from './math'
import type { Vec2 } from './math'
import { COLORS, CORE_R, CORE_STEP, RING, VAL_PEN_R, VAL_R, elColor, elStyle, shellsOf, shellsText, tintColor } from './palette'
import type { ElementStyle, StageColors } from './palette'
import { pick, rich } from './richText'
import { injectStyles } from './styles'
import type { L10n, Locale, Theme } from './types'

/** мир — 20 единиц по ширине (как 1280 px при 64 px на единицу) */
export const WORLD_W = 20
export const DESIGN_W = 1280
export const DESIGN_H = 720
/** вертикальный центр сцены: 316 из 720 px (внизу место под подпись шага) */
export const CY_RATIO = 316 / 720

// ---------------------------------------------------------------- подписи (DOM) с кэшем записей в style
class Lab {
  readonly d: HTMLDivElement
  private shown = true
  private op = ''
  private tf = ''
  private fs = ''
  private col = ''
  private cls = ''
  private h: string | null = null
  constructor(parent: HTMLElement, cls: string, html?: string) {
    this.d = document.createElement('div')
    this.setClass(cls)
    if (html != null) this.html(html)
    parent.appendChild(this.d)
    this.hide()
  }
  hide(): void { if (this.shown) { this.shown = false; this.d.style.display = 'none' } }
  show(o: number): void {
    if (!this.shown) { this.shown = true; this.d.style.display = '' }
    const v = o >= 0.997 ? '1' : o.toFixed(3)
    if (v !== this.op) { this.op = v; this.d.style.opacity = v }
  }
  html(h: string): void { if (h !== this.h) { this.h = h; this.d.innerHTML = h } }
  move(tf: string): void { if (tf !== this.tf) { this.tf = tf; this.d.style.transform = tf } }
  size(px: number): void { const v = px.toFixed(1) + 'px'; if (v !== this.fs) { this.fs = v; this.d.style.fontSize = v } }
  color(c: string): void { if (c !== this.col) { this.col = c; this.d.style.color = c } }
  setClass(c: string): void { if (c !== this.cls) { this.cls = c; this.d.className = c } }
  remove(): void { this.d.remove() }
}

const tr2 = (x: number, y: number, ax: string, ay: string): string =>
  `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(${ax},${ay})`

// ---------------------------------------------------------------- атом
export type AtomMode = 'full' | 'core' | 'valence' | 'ball'

export type AtomOpts = {
  /** как в эскизе: электроны внутренних слоёв (их рисует движок) … */
  inner?: number[]
  /** … и сколько всего колец (последнее — внешний слой, его электроны ведёт сцена через S.valence) */
  rings?: number
  /** режим по таблице слоёв: full — все кольца; core — свёрнутая сердцевина «2, 8, 14» + внешний слой (Z > 20);
   *  valence — шарик и одно кольцо с внешними электронами; ball — только шарик; auto — full при Z ≤ 20, иначе core */
  mode?: AtomMode | 'auto'
  /** заряд иона для слоёв (Cl⁻ → 2, 8, 8; Fe³⁺ → 2, 8, 13) */
  charge?: number
  /** core: показать предпоследний слой отдельным кольцом (переходные металлы, если из него уходит электрон);
   *  valence: добавить внутреннее кольцо предпоследнего слоя (Fe₃O₄ в валентном режиме). Свернуть его — AtomState.fold */
  penult?: boolean
  /** кто рисует электроны внешнего слоя: сцена через S.valence (по умолчанию) или движок (по Льюису) */
  outer?: 'scene' | 'engine'
  /** с какого угла движок начинает раскладку внешних электронов по Льюису (по умолчанию 90° — сверху) */
  outerFrom?: number
  /** радиус шарика (по умолчанию — из палитры) */
  r?: number
  /** подпись (HTML), по умолчанию символ элемента */
  sym?: string
  /** свой цвет шарика */
  color?: number
}

/** электрон внутреннего слоя, его рисует движок; a — множитель прозрачности на кадр (0 — спрятать: например, электрон
 *  предпоследнего слоя улетает, а его место занимает электрон сцены) */
export type InnerE = { ring: number; j: number; ang: number; a: number; m: Mesh; mat: MeshBasicMaterial }

/** изменяемое состояние атома на кадр (сбрасывается в reset) */
export type AtomState = {
  x: number; y: number; z: number
  /** прозрачность */
  a: number
  /** радиус шарика */
  r: number
  /** заряд иона у символа («+», «2−») и его прозрачность */
  q: string; qA: number
  /** частичный заряд «δ+» / «δ−» рядом с шариком; dqUp = 1 — строго над ним; dqDir — направление, ° (NaN — справа сверху),
   *  обычно со стороны, противоположной связи */
  dq: string; dqA: number; dqUp: number; dqDir: number
  /** подпись заряда ядра «+Z» под символом */
  zA: number
  /** прозрачность символа */
  labA: number
  /** степень окисления над шариком («0», «+2», «−1») */
  ox: string; oxA: number
  /** подсветка чипа степени окисления в момент смены (> 0,5 — оранжевый) и добавочный подъём чипа, единицы сцены */
  oxHot: number; oxDy: number
  /** 0…1 — предпоследний слой свёрнут (только при penult): core — в сердцевину «2, 8, 14», valence — кольцо скрыто */
  fold: number
  /** до трёх подписей под атомом (сменяют друг друга); subUp — над атомом; subDy — добавочный отступ */
  sub: string[]; subA: number[]; subDy: number; subUp: boolean
}

export class Atom implements AtomState {
  readonly S: Stage
  readonly el: string
  readonly E: ElementStyle
  readonly mode: AtomMode
  /** радиусы колец (в режиме core нулевое — край свёрнутой сердцевины) */
  readonly ringR: number[]
  readonly nRings: number
  /** номер внешнего кольца для S.valence(atom, atom.outer, …); 0 — колец нет */
  readonly outer: number
  /** слои атома/иона по таблице (если задан режим) */
  readonly shells: number[]
  /** подпись свёрнутой сердцевины «2, 8, 14» */
  readonly coreText: string
  /** подпись сердцевины, когда в неё свёрнут и предпоследний слой (fold = 1): «2, 8, 14» вместо «2, 8» */
  readonly coreTextFold: string
  /** номер кольца предпоследнего слоя (при penult), иначе −1 */
  readonly penRing: number
  readonly baseR: number
  readonly sym: string
  readonly inE: InnerE[] = []
  readonly mesh: Mesh
  readonly mat: MeshPhysicalMaterial
  private readonly ringMs: Mesh[] = []
  private readonly coreFill: Mesh | null = null
  private readonly ownColor: number | undefined
  private readonly dSym: Lab
  private readonly dDq: Lab
  private readonly dOx: Lab
  private readonly dCore: Lab | null = null
  private readonly dSub: Lab[]

  x = 0; y = 0; z = 0; a = 0; r = 0
  ra: number[] = []
  q = ''; qA = 0; dq = ''; dqA = 0; dqUp = 0; dqDir = NaN; zA = 0; labA = 1; ox = ''; oxA = 0; oxHot = 0; oxDy = 0; fold = 0
  sub = ['', '', '']; subA = [0, 0, 0]; subDy = 0; subUp = false

  constructor(S: Stage, el: string, o: AtomOpts = {}) {
    this.S = S; this.el = el; this.E = elStyle(el)
    this.baseR = o.r ?? this.E.r
    this.sym = o.sym ?? el
    this.ownColor = o.color
    // --- раскладка колец
    let mode: AtomMode
    let inner: number[] = []
    let shells: number[] = []
    let ringR: number[] = []
    let coreText = '', coreTextFold = '', penRing = -1
    const legacy = o.mode === undefined && (o.inner !== undefined || o.rings !== undefined)
    if (legacy) {
      mode = 'full'
      inner = o.inner ?? []
      const n = o.rings ?? inner.length
      ringR = RING.slice(0, n)
    } else {
      const want = o.mode ?? 'ball'
      mode = want === 'auto' ? (this.E.Z <= 20 ? 'full' : 'core') : want
      shells = shellsOf(el, o.charge ?? 0)
      if (mode === 'full') {
        ringR = RING.slice(0, shells.length)
        inner = o.outer === 'engine' ? shells : shells.slice(0, -1)
      } else if (mode === 'core') {
        const keep = o.penult && shells.length > 2 ? 2 : 1
        const core = shells.slice(0, shells.length - keep)
        coreText = shellsText(core)
        coreTextFold = shellsText(shells.slice(0, -1))
        ringR = [CORE_R]
        for (let i = 0; i < keep; i++) ringR.push(CORE_R + CORE_STEP * (i + 1))
        if (keep === 2) penRing = 1
        // электроны: у сердцевины — нет (подпись), у предпоследнего — движок, у внешнего — сцена или движок
        inner = [0]
        if (keep === 2) inner.push(shells[shells.length - 2])
        if (o.outer === 'engine') inner.push(shells[shells.length - 1])
      } else if (mode === 'valence') {
        if (o.penult && shells.length >= 2) {
          // внутреннее кольцо предпоследнего слоя (его электроны рисует движок) + внешнее
          ringR = [VAL_PEN_R, VAL_R]; penRing = 0
          inner = [shells[shells.length - 2]]
          if (o.outer === 'engine') inner.push(shells[shells.length - 1])
        } else {
          ringR = [VAL_R]
          inner = o.outer === 'engine' ? [shells[shells.length - 1] ?? 0] : []
        }
      }
    }
    this.mode = mode; this.ringR = ringR; this.nRings = ringR.length; this.outer = ringR.length
    this.shells = shells; this.coreText = coreText; this.coreTextFold = coreTextFold || coreText; this.penRing = penRing
    // --- шарик
    this.mat = new MeshPhysicalMaterial({
      color: o.color ?? elColor(el, S.theme), roughness: 0.34, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.28, transparent: true,
    })
    this.mesh = new Mesh(S.geo.sphere, this.mat)
    S.scene.add(this.mesh)
    // --- кольца (и заливка сердцевины)
    if (mode === 'core') {
      this.coreFill = new Mesh(S.circleGeo(CORE_R), new MeshBasicMaterial({ color: S.C.core, transparent: true, depthWrite: false }))
      S.scene.add(this.coreFill)
    }
    for (const R of ringR) {
      const m = new Mesh(S.ringGeo(R), new MeshBasicMaterial({ color: S.C.ring, transparent: true, depthWrite: false, side: DoubleSide }))
      S.scene.add(m); this.ringMs.push(m)
    }
    // --- электроны внутренних слоёв (раскладка как в эскизе: не на осях, где встают внешние)
    const lastIsOuter = !legacy && o.outer === 'engine'
    inner.forEach((cnt, i) => {
      const isOuter = lastIsOuter && i === inner.length - 1
      const angs = isOuter ? lewisAngles(cnt, ringR[i], o.outerFrom ?? 90) : []
      for (let j = 0; j < cnt; j++) {
        const mat = new MeshBasicMaterial({ color: S.C.e, transparent: true })
        const m = new Mesh(S.geo.dot, mat)
        const ang = isOuter ? angs[j] : Math.PI / 2 + (j / cnt) * Math.PI * 2 + (cnt === 2 ? 0 : Math.PI / cnt)
        S.scene.add(m); this.inE.push({ ring: i, j, ang, a: 1, m, mat })
      }
    })
    // --- подписи
    const L = S.labelsLayer
    if (mode === 'core') this.dCore = new Lab(L, 'lab core', coreText)
    this.dSym = new Lab(L, 'lab sym'); this.dDq = new Lab(L, 'lab q'); this.dOx = new Lab(L, 'lab ox')
    this.dSub = [new Lab(L, 'lab sub'), new Lab(L, 'lab sub'), new Lab(L, 'lab sub')]
    this.reset()
  }

  reset(): void {
    this.x = 0; this.y = 0; this.z = 0; this.a = 0; this.r = this.baseR
    this.ra = this.ringR.map(() => 0)
    this.q = ''; this.qA = 0
    this.dq = ''; this.dqA = 0; this.dqUp = 0; this.dqDir = NaN
    this.zA = 0; this.labA = 1; this.ox = ''; this.oxA = 0; this.oxHot = 0; this.oxDy = 0; this.fold = 0
    this.sub[0] = this.sub[1] = this.sub[2] = ''; this.subA[0] = this.subA[1] = this.subA[2] = 0; this.subDy = 0; this.subUp = false
    for (const e of this.inE) e.a = 1
  }
  at(x: number, y: number, z = 0): this { this.x = x; this.y = y; this.z = z; return this }
  set(o: Partial<AtomState>): this { Object.assign(this, o); return this }
  /** прозрачность колец 1…upTo (как в эскизе) */
  ringsA(a: number, upTo = this.nRings): this { for (let i = 0; i < upTo; i++) this.ra[i] = a; return this }
  /** радиус кольца n (1…nRings) */
  ringRadius(n: number): number { return this.ringR[n - 1] ?? RING[n - 1] ?? RING[RING.length - 1] }
  /** мировое положение k-го электрона внутреннего слоя */
  inPos(k: number): Vec2 {
    const e = this.inE[k], R = this.ringR[e.ring]
    return [this.x + R * Math.cos(e.ang), this.y + R * Math.sin(e.ang)]
  }
  /** индексы электронов слоя ring (0 — первое кольцо) в inE */
  inOf(ring: number): number[] { return this.inE.flatMap((e, k) => (e.ring === ring ? [k] : [])) }
  /** видимый радиус: шарик или (rings) самое большое видимое кольцо схемы */
  extent(rings = false): number {
    let R = this.r
    if (rings) this.ringR.forEach((rr, i) => { R = Math.max(R, rr * Math.sqrt(clamp(this.ra[i] ?? 0))) })
    return R
  }
  /** перекрасить после смены темы */
  applyTheme(C: StageColors): void {
    if (this.ownColor === undefined) this.mat.color.setHex(elColor(this.el, this.S.theme))
    for (const m of this.ringMs) (m.material as MeshBasicMaterial).color.setHex(C.ring)
    if (this.coreFill) (this.coreFill.material as MeshBasicMaterial).color.setHex(C.core)
    for (const e of this.inE) e.mat.color.setHex(C.e)
  }

  sync(): void {
    const S = this.S, C = S.C, vis = this.a > 0.003
    this.mesh.visible = vis
    if (vis) {
      this.mesh.position.set(this.x, this.y, this.z); this.mesh.scale.setScalar(this.r)
      this.mat.opacity = this.a; this.mat.depthWrite = this.a > 0.55
    }
    // свёрнутый предпоследний слой (fold): core — кромка сердцевины уходит на его кольцо, его электроны гаснут;
    // valence — внутреннее кольцо и его электроны гаснут
    const f = this.penRing >= 0 ? clamp(this.fold) : 0
    const coreS = this.mode === 'core' && this.penRing === 1 ? lerp(1, (CORE_R + CORE_STEP) / CORE_R, f) : 1
    const ringK = (i: number): number => (f > 0 && i === 0 ? 1 - f : 1)
    const eK = (ring: number): number => (f > 0 && ring === this.penRing ? 1 - f : 1)
    let reff = this.r
    this.ringMs.forEach((m, i) => {
      const o = this.a * this.ra[i] * ringK(i)
      m.visible = o > 0.003
      if (m.visible) { m.position.set(this.x, this.y, this.z - 0.45); (m.material as MeshBasicMaterial).opacity = o * C.ringA }
      reff = Math.max(reff, this.ringR[i] * Math.sqrt(clamp(this.ra[i] * ringK(i))))
    })
    if (this.coreFill) {
      const o = this.a * this.ra[0]
      this.coreFill.visible = o > 0.003
      if (this.coreFill.visible) {
        this.coreFill.position.set(this.x, this.y, this.z - 0.5); this.coreFill.scale.setScalar(coreS)
        ;(this.coreFill.material as MeshBasicMaterial).opacity = o * C.coreA
      }
    }
    for (const e of this.inE) {
      const o = this.a * this.ra[e.ring] * e.a * eK(e.ring)
      e.m.visible = o > 0.003
      if (e.m.visible) {
        const R = this.ringR[e.ring]
        e.m.position.set(this.x + R * Math.cos(e.ang), this.y + R * Math.sin(e.ang), this.z + 0.35)
        e.m.scale.setScalar(0.085); e.mat.opacity = o * 0.8
      }
    }
    const z = S.PX * S.view.zoom
    const [px, py] = S.px(this.x, this.y), rp = this.r * z
    const two = this.sym.replace(/<[^>]+>/g, '').length > 1
    const fs = clamp(rp * (two ? 0.72 : 0.92), Math.max(9, 10 * S.s), Math.max(10, 58 * S.s)) * (this.zA > 0.5 ? 0.9 : 1)
    // подпись атома, который загорожен другим шариком, гаснет
    let occ = 1
    if (this.labA > 0.003 && vis) for (const o of S.atoms) {
      if (o === this || o.a < 0.5 || o.z <= this.z + 0.05) continue
      const dd = Math.hypot(o.x - this.x, o.y - this.y)
      occ = Math.min(occ, clamp((dd - (o.r - this.r * 0.4)) / (this.r * 0.9)))
    }
    const la = this.a * this.labA * occ
    if (la > 0.003) {
      const sup = this.q && this.qA > 0.003 ? `<sup style="opacity:${this.qA.toFixed(3)}">${this.q}</sup>` : ''
      const zz = this.zA > 0.003 ? `<small style="opacity:${this.zA.toFixed(3)}">+${this.E.Z}</small>` : ''
      this.dSym.html(this.sym + sup + zz)
      this.dSym.color(this.E.ink); this.dSym.size(fs)
      this.dSym.move(tr2(px, py, '-50%', '-50%'))
      this.dSym.show(la)
    } else this.dSym.hide()
    const da = this.a * this.dqA
    if (da > 0.003) {
      this.dDq.html(this.dq); this.dDq.setClass('lab q ' + (this.dq.includes('+') ? 'pos' : 'neg'))
      let ox = lerp(this.r * 0.74 + 0.2, 0, this.dqUp) * z, oy = lerp(this.r * 0.74 + 0.2, this.r + 0.36, this.dqUp) * z
      if (Number.isFinite(this.dqDir)) { const d = (this.r + 0.34) * z, an = rad(this.dqDir); ox = Math.cos(an) * d; oy = Math.sin(an) * d }
      this.dDq.move(tr2(px + ox, py - oy, '-50%', '-50%'))
      this.dDq.show(da)
    } else this.dDq.hide()
    const xa = this.a * this.oxA
    if (xa > 0.003) {
      this.dOx.html(this.ox)
      this.dOx.setClass(this.oxHot > 0.5 ? 'lab ox hot' : 'lab ox')
      this.dOx.move(tr2(px, py - (this.r + 0.16 + this.oxDy) * z, '-50%', '-100%'))
      this.dOx.show(xa)
    } else this.dOx.hide()
    if (this.dCore) {
      // в момент сворачивания/разворачивания подпись гаснет и меняется («2, 8, 14» ↔ «2, 8»)
      const ca = this.a * this.ra[0] * (f > 0 && f < 1 ? clamp(Math.abs(2 * f - 1) * 1.6 - 0.3) : 1)
      if (ca > 0.003) {
        // подпись в нижней части затенённого круга, под ядром; размер — чтобы влезла в хорду
        const CR = CORE_R * coreS, txt = f > 0.5 ? this.coreTextFold : this.coreText
        this.dCore.html(txt)
        const yOff = -(Math.min(this.r, CR * 0.7) + CR) / 2
        const chord = 2 * Math.sqrt(Math.max(0.05, CR * CR - yOff * yOff)) * z
        const n = txt.length
        this.dCore.size(clamp(chord / (0.5 * n + 0.6), 7, Math.max(8, 13.5 * S.s * S.view.zoom)))
        const [cx, cy] = S.px(this.x, this.y + yOff)
        this.dCore.move(tr2(cx, cy, '-50%', '-50%'))
        this.dCore.show(ca)
      } else this.dCore.hide()
    }
    this.dSub.forEach((d, i) => {
      const sa = this.a * this.subA[i]
      if (sa > 0.003) {
        d.html(this.sub[i])
        const off = (reff + 0.3 + this.subDy) * z
        d.move(this.subUp ? tr2(px, py - off, '-50%', '-100%') : tr2(px, py + off, '-50%', '0'))
        d.show(sa)
      } else d.hide()
    })
  }
}

/** углы внешних электронов по Льюису: сначала по одному на сторону (сверху, справа, снизу, слева от from), потом пары */
function lewisAngles(n: number, R: number, from: number): number[] {
  // больше восьми (слой 13, 14, 18 …) — по Льюису не раскладывают: ровно по кругу, как внутренние слои
  if (n > 8) return Array.from({ length: n }, (_, j) => Math.PI / 2 + (j / n) * Math.PI * 2 + Math.PI / n)
  const d = 0.15 / R, out: number[] = []
  for (let k = 0; k < 4; k++) {
    const c = (n > k ? 1 : 0) + (n > 4 + k ? 1 : 0), a = rad(from - 90 * k)
    if (c === 1) out.push(a)
    if (c === 2) out.push(a - d, a + d)
  }
  return out
}

/** раскладка внешних электронов по Льюису для S.valence: n электронов, первая сторона — from° */
export function lewisSpec(n: number, from = 90): Array<{ a: number; n: number }> {
  if (n > 8) return Array.from({ length: n }, (_, j) => ({ a: 90 + (j / n) * 360 + 180 / n, n: 1 }))
  const out: Array<{ a: number; n: number }> = []
  for (let k = 0; k < 4; k++) {
    const c = (n > k ? 1 : 0) + (n > 4 + k ? 1 : 0)
    if (c) out.push({ a: from - 90 * k, n: c })
  }
  return out
}

// ---------------------------------------------------------------- электрон, связь, капсула, свечение, подпись
export class Electron {
  x = 0; y = 0; z = 0.6
  a = 0
  /** 0…1 — подсветка оранжевым свечением */
  hot = 0
  /** масштаб точки */
  s = 1
  /** атом и кольцо (у внешних электронов из S.valence) */
  atom: Atom | null = null
  ang = 0
  R = 0
  readonly m: Mesh
  readonly mat: MeshBasicMaterial
  readonly h: Sprite
  readonly hmat: SpriteMaterial
  constructor(m: Mesh, h: Sprite) {
    this.m = m; this.mat = m.material as MeshBasicMaterial; this.h = h; this.hmat = h.material as SpriteMaterial
  }
  /** «дом» электрона — место на кольце своего атома (у свободного — текущее положение) */
  home(): Vec2 {
    if (!this.atom) return [this.x, this.y]
    return [this.atom.x + this.R * Math.cos(this.ang), this.atom.y + this.R * Math.sin(this.ang)]
  }
  /** точка на том же кольце под углом deg */
  at(deg: number): Vec2 {
    const A = this.atom
    return A ? [A.x + this.R * Math.cos(rad(deg)), A.y + this.R * Math.sin(rad(deg))] : [this.x, this.y]
  }
  /** сдвиг от дома к (x, y) на долю k */
  to(x: number, y: number, k: number): this { const p = this.home(); this.x = lerp(p[0], x, k); this.y = lerp(p[1], y, k); return this }
  /** встать на дом с прозрачностью a */
  go(a = 1): this { const p = this.home(); this.x = p[0]; this.y = p[1]; this.a = a; return this }
}

export class Stick {
  readonly a0: Atom
  readonly b0: Atom
  readonly order: number
  readonly link: boolean
  readonly r: number
  /** пунктир: число штрихов (0 — сплошная); водородная связь, связь в растворе */
  readonly dash: number
  readonly ms: Mesh[] = []
  a = 0
  /** разведение линий кратной связи (0 — слиты в одну) */
  sp = 1
  /** прозрачность каждой линии кратной связи */
  la = [1, 1, 1]
  constructor(a: Atom, b: Atom, order: number, link: boolean, r: number, dash = 0) {
    this.a0 = a; this.b0 = b; this.order = order; this.link = link; this.r = r; this.dash = dash
  }
}

/** дуга угла между связями c–p и c–q (в плоскости экрана) с подписью «107°» */
export class AngleArc {
  readonly c: Atom
  readonly p: Atom
  readonly q: Atom
  /** радиус дуги, единицы сцены */
  R = 0.75
  a = 0
  /** подпись у дуги (HTML); пусто — без подписи */
  text = ''
  readonly mesh: Mesh
  readonly label: FreeLabel
  readonly pos: Float32Array
  constructor(c: Atom, p: Atom, q: Atom, mesh: Mesh, label: FreeLabel) {
    this.c = c; this.p = p; this.q = q; this.mesh = mesh; this.label = label
    this.pos = (mesh.geometry.getAttribute('position') as BufferAttribute).array as Float32Array
  }
}

/** вид «капсулы»: pair — общая пара; half — «половина пары» с пунктирной кромкой (кратность 1,5: надпероксид O₂⁻,
 *  трёхэлектронная связь); petal — «лепесток» неподелённой пары у модели (узкий конец — к атому, круглый — по +y спрайта) */
export type CapKind = 'pair' | 'half' | 'petal'
/** размеры по умолчанию (w, h), единицы сцены */
export const CAP_SIZE: Readonly<Record<CapKind, readonly [number, number]>> = { pair: [0.34, 0.7], half: [0.42, 0.88], petal: [0.52, 0.78] }

export class Cap {
  x = 0; y = 0; w = 0.34; h = 0.7; rot = 0; a = 0
  /** глубина (по умолчанию 0,2 — поверх схемы); у лепестков модели — по 3D-положению */
  z = 0.2
  readonly kind: CapKind
  readonly m: Sprite
  readonly mat: SpriteMaterial
  constructor(m: Sprite, kind: CapKind = 'pair') {
    this.m = m; this.mat = m.material as SpriteMaterial; this.kind = kind
    this.w = CAP_SIZE[kind][0]; this.h = CAP_SIZE[kind][1]
  }
}

export class Glow {
  x = 0; y = 0; z = 0; s = 1; a = 0
  readonly m: Sprite
  readonly mat: SpriteMaterial
  /** свечение цвета темы (hot) перекрашивается при смене темы */
  readonly themed: boolean
  constructor(m: Sprite, themed: boolean) { this.m = m; this.mat = m.material as SpriteMaterial; this.themed = themed }
}

export type LabelOpts = {
  /** классы: muted | big | tag | box | pos | neg | hot */
  cls?: string
  /** размер шрифта в px кадра 1280 × 720 (масштабируется с кадром) */
  size?: number
  /** x, y — в пикселях кадра 1280 × 720 (а не в единицах сцены) */
  fixed?: boolean
  /** точка привязки по горизонтали: 0 — левый край, 0,5 — центр, 1 — правый */
  ax?: number
  /** по вертикали: 0 — верх, 0,5 — центр, 1 — низ */
  ay?: number
  /** наименьший размер шрифта, px */
  min?: number
}

/** квадратные скобки с зарядом вокруг группы атомов: [SO₄]²⁻, [NH₄]⁺, [O–O]²⁻ — по видимым шарикам (и кольцам) */
export class Brackets {
  readonly atoms: Atom[]
  a = 0
  /** заряд за скобкой («2−», «+»; HTML) */
  q = ''
  /** отступ от шариков, единицы сцены */
  pad = 0.18
  /** учитывать видимые кольца схемы */
  rings = false
  readonly d: HTMLDivElement
  private readonly qd: HTMLElement
  private shown = true
  private st = ''
  private op = ''
  private qh: string | null = null
  constructor(parent: HTMLElement, atoms: Atom[]) {
    this.atoms = atoms
    this.d = document.createElement('div'); this.d.className = 'fs-br'
    this.d.innerHTML = '<i class="l"></i><i class="r"></i><b></b>'
    this.qd = this.d.querySelector('b') as HTMLElement
    parent.appendChild(this.d)
    this.hide()
  }
  hide(): void { if (this.shown) { this.shown = false; this.d.style.display = 'none' } }
  /** box — левый верхний угол и размер, px кадра */
  place(x: number, y: number, w: number, h: number, o: number): void {
    if (!this.shown) { this.shown = true; this.d.style.display = '' }
    const st = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)|${w.toFixed(1)}|${h.toFixed(1)}`
    if (st !== this.st) {
      this.st = st
      this.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; this.d.style.width = w.toFixed(1) + 'px'; this.d.style.height = h.toFixed(1) + 'px'
    }
    const v = o >= 0.997 ? '1' : o.toFixed(3)
    if (v !== this.op) { this.op = v; this.d.style.opacity = v }
    if (this.q !== this.qh) { this.qh = this.q; this.qd.innerHTML = this.q }
  }
}

export type ArrowTone = 'accent' | 'hot' | 'ink' | 'muted' | 'pos' | 'neg'
/** стрелка поверх сцены (SVG): прямая или дугой, дорисовывается от начала (k); концы — в единицах сцены */
export class Arrow {
  x0 = 0; y0 = 0; x1 = 0; y1 = 0
  /** изгиб: смещение середины поперёк хода, единицы сцены (+ — влево от направления хода) */
  bend = 0
  a = 0
  /** 0…1 — дорисовка от начала */
  k = 1
  /** отступы от концов, единицы сцены (чтобы не налезать на шарики) */
  gap0 = 0; gap1 = 0
  /** толщина линии, px кадра 1280 × 720 */
  w = 3
  /** цвет из токенов темы */
  tone: ArrowTone = 'accent'
  /** наконечники */
  head: 'end' | 'both' | 'none' = 'end'
  /** пунктир */
  dash = false
  readonly svg: SVGSVGElement
  private readonly path: SVGPathElement
  private shown = true
  private dd = ''
  private op = ''
  private cls = ''
  private sw = ''
  constructor(parent: HTMLElement) {
    const NS = 'http://www.w3.org/2000/svg'
    this.svg = document.createElementNS(NS, 'svg')
    this.path = document.createElementNS(NS, 'path')
    this.path.setAttribute('fill', 'none'); this.path.setAttribute('stroke', 'currentColor')
    this.path.setAttribute('stroke-linecap', 'round'); this.path.setAttribute('stroke-linejoin', 'round')
    this.svg.appendChild(this.path)
    parent.appendChild(this.svg)
    this.hide()
  }
  hide(): void { if (this.shown) { this.shown = false; this.svg.style.display = 'none' } }
  draw(d: string, o: number, sw: number, dash: string): void {
    if (!this.shown) { this.shown = true; this.svg.style.display = '' }
    const cls = 'fs-arrow ' + this.tone
    if (cls !== this.cls) { this.cls = cls; this.svg.setAttribute('class', cls) }
    if (d !== this.dd) { this.dd = d; this.path.setAttribute('d', d) }
    const s = sw.toFixed(2) + '|' + dash
    if (s !== this.sw) {
      this.sw = s; this.path.setAttribute('stroke-width', sw.toFixed(2))
      if (dash) this.path.setAttribute('stroke-dasharray', dash); else this.path.removeAttribute('stroke-dasharray')
    }
    const v = o >= 0.997 ? '1' : o.toFixed(3)
    if (v !== this.op) { this.op = v; this.svg.style.opacity = v }
  }
}

export class FreeLabel {
  /** HTML или текст на трёх языках (берётся по языку сцены) */
  html: string | L10n
  x = 0; y = 0; a = 0
  size: number
  fixed: boolean
  ax: number
  ay: number
  min: number
  readonly d: HTMLDivElement
  readonly lab: Lab
  constructor(parent: HTMLElement, html: string | L10n, o: LabelOpts) {
    this.html = html
    this.size = o.size ?? 18; this.fixed = !!o.fixed; this.ax = o.ax ?? 0.5; this.ay = o.ay ?? 0.5; this.min = o.min ?? 9
    this.lab = new Lab(parent, 'lab free ' + (o.cls || ''))
    this.d = this.lab.d
  }
}

// ---------------------------------------------------------------- сцена
export type StageOptions = {
  theme?: Theme
  locale?: Locale
  preserveDrawingBuffer?: boolean
  maxPixelRatio?: number
  /** размер кадра, если контейнер ещё не разложен */
  width?: number
  height?: number
}

type Disposable = { dispose(): void }

/** штрихов у второй линии полуторной связи (order 1,5) */
const HALF_DASHES = 4
const _a = new Vector3(), _b = new Vector3(), _d = new Vector3(), _n = new Vector3()
const _up = new Vector3(0, 1, 0), _z = new Vector3(0, 0, 1)
const _c = new Color()

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d') as CanvasRenderingContext2D)
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace
  return t
}

export class Stage {
  readonly host: HTMLElement
  /** корень кадра: холст + подписи + HUD */
  readonly root: HTMLDivElement
  readonly canvas: HTMLCanvasElement
  readonly labelsLayer: HTMLDivElement
  readonly hudLayer: HTMLDivElement
  readonly renderer: WebGLRenderer
  readonly scene: Scene
  readonly cam: OrthographicCamera
  /** камера сцены: центр (x, y) и увеличение */
  readonly view = { x: 0, y: 0, zoom: 1 }
  readonly atoms: Atom[] = []
  readonly es: Electron[] = []
  readonly sticks: Stick[] = []
  readonly caps: Cap[] = []
  readonly glows: Glow[] = []
  readonly labels: FreeLabel[] = []
  readonly arcs: AngleArc[] = []
  readonly brackets: Brackets[] = []
  readonly arrows: Arrow[] = []
  /** лёгкий тон фона (цвет раствора, нагрев): color — число или слово из TINTS, a — сила 0…1 (обычно 0,1–0,3) */
  readonly tint: { color: number | string; a: number } = { color: 0xffffff, a: 0 }
  theme: Theme
  locale: Locale
  /** цвета сцены по текущей теме */
  C: StageColors
  /** размер кадра, px */
  W = DESIGN_W
  H = DESIGN_H
  /** px на единицу сцены при zoom = 1 */
  PX = DESIGN_W / WORLD_W
  /** масштаб кадра относительно 1280 × 720 */
  s = 1
  /** вертикальный центр сцены, px */
  CY = DESIGN_H * CY_RATIO
  readonly geo: { sphere: SphereGeometry; dot: SphereGeometry; cyl: CylinderGeometry }
  readonly tex: { glow: CanvasTexture; cap: CanvasTexture; half: CanvasTexture; petal: CanvasTexture }
  private readonly rings = new Map<number, RingGeometry>()
  private readonly circles = new Map<number, CircleGeometry>()
  private readonly envRT: WebGLRenderTarget
  private readonly hemi: HemisphereLight
  private readonly key: DirectionalLight
  private readonly maxDpr: number
  private readonly resetFns: Array<() => void> = []
  private readonly themeFns: Array<(th: Theme, C: StageColors) => void> = []
  private readonly extra: Disposable[] = []
  private readonly tintEl: HTMLDivElement
  private tintCss = ''
  private disposed = false

  constructor(host: HTMLElement, o: StageOptions = {}) {
    injectStyles()
    this.host = host
    this.theme = o.theme ?? 'light'
    this.locale = o.locale ?? 'ru'
    this.C = COLORS[this.theme]
    this.maxDpr = o.maxPixelRatio ?? 2
    const root = (this.root = document.createElement('div'))
    root.className = 'fs-root'
    root.dataset.theme = this.theme
    this.tintEl = document.createElement('div'); this.tintEl.className = 'fs-tint'; root.appendChild(this.tintEl)
    this.canvas = document.createElement('canvas'); this.canvas.className = 'fs-gl'; root.appendChild(this.canvas)
    this.labelsLayer = document.createElement('div'); this.labelsLayer.className = 'fs-labels'; root.appendChild(this.labelsLayer)
    this.hudLayer = document.createElement('div'); this.hudLayer.className = 'fs-hud'; root.appendChild(this.hudLayer)
    host.appendChild(root)

    const r = (this.renderer = new WebGLRenderer({
      canvas: this.canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!o.preserveDrawingBuffer, powerPreference: 'high-performance',
    }))
    r.setClearColor(0x000000, 0)
    r.outputColorSpace = SRGBColorSpace; r.toneMapping = NeutralToneMapping; r.toneMappingExposure = 1.0
    this.scene = new Scene()
    const pm = new PMREMGenerator(r), room = new RoomEnvironment()
    this.envRT = pm.fromScene(room, 0.04)
    room.dispose(); pm.dispose()
    this.scene.environment = this.envRT.texture
    this.cam = new OrthographicCamera(-WORLD_W / 2, WORLD_W / 2, 5.625, -5.625, -300, 300)
    this.cam.position.set(0, 0, 80)
    this.hemi = new HemisphereLight(0xffffff, this.C.hemiGround, this.C.hemiI); this.scene.add(this.hemi)
    this.key = new DirectionalLight(0xffffff, this.C.keyI); this.key.position.set(-5, 8, 10); this.scene.add(this.key)
    const fill = new DirectionalLight(0xdbe7ff, 0.45); fill.position.set(7, -2, 6); this.scene.add(fill)
    this.scene.environmentIntensity = this.C.envI

    this.geo = { sphere: new SphereGeometry(1, 56, 36), dot: new SphereGeometry(1, 20, 14), cyl: new CylinderGeometry(1, 1, 1, 20, 1) }
    this.tex = {
      glow: canvasTex(128, 128, (g) => {
        const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)')
        g.fillStyle = gr; g.fillRect(0, 0, 128, 128)
      }),
      cap: canvasTex(128, 256, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(8, 8, 112, 240, 56); g.fill() }),
      // «половина пары»: бледная заливка и пунктирная кромка (прозрачность спрайта выше, чем у обычной капсулы)
      half: canvasTex(128, 256, (g) => {
        g.beginPath(); g.roundRect(10, 10, 108, 236, 54)
        g.fillStyle = 'rgba(255,255,255,0.4)'; g.fill()
        g.strokeStyle = '#fff'; g.lineWidth = 9; g.setLineDash([22, 15]); g.stroke()
      }),
      // «лепесток» неподелённой пары: узкий конец внизу (к атому), круглый — вверху
      petal: canvasTex(128, 192, (g) => {
        g.fillStyle = '#fff'; g.beginPath(); g.moveTo(64, 188)
        g.bezierCurveTo(26, 150, 8, 96, 14, 60); g.bezierCurveTo(20, 22, 44, 6, 64, 6)
        g.bezierCurveTo(84, 6, 108, 22, 114, 60); g.bezierCurveTo(120, 96, 102, 150, 64, 188)
        g.closePath(); g.fill()
      }),
    }
    this.resize(o.width, o.height)
  }

  // ------------------------------------------------------------ геометрия кадра
  /** точка сцены → пиксели кадра */
  px(x: number, y: number): Vec2 {
    const z = this.view.zoom
    return [this.W / 2 + (x - this.view.x) * this.PX * z, this.CY - (y - this.view.y) * this.PX * z]
  }
  /** размер кадра по контейнеру (или заданный); DPR ≤ maxPixelRatio */
  resize(w?: number, h?: number): void {
    if (this.disposed) return
    let W = w ?? this.host.clientWidth, H = h ?? this.host.clientHeight
    if (!(W > 0) || !(H > 0)) { W = DESIGN_W; H = DESIGN_H }
    this.W = W; this.H = H
    this.PX = W / WORLD_W; this.s = W / DESIGN_W; this.CY = H * CY_RATIO
    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, this.maxDpr)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(W, H, false)
    this.cam.left = -WORLD_W / 2; this.cam.right = WORLD_W / 2
    this.cam.top = H / 2 / this.PX; this.cam.bottom = -H / 2 / this.PX
    this.cam.updateProjectionMatrix()
    this.root.style.setProperty('--s', this.s.toFixed(4))
  }
  ringGeo(R: number): RingGeometry {
    let g = this.rings.get(R)
    if (!g) { g = new RingGeometry(R - 0.016, R + 0.016, 160); this.rings.set(R, g) }
    return g
  }
  circleGeo(R: number): CircleGeometry {
    let g = this.circles.get(R)
    if (!g) { g = new CircleGeometry(R, 96); this.circles.set(R, g) }
    return g
  }

  // ------------------------------------------------------------ актёры
  atom(el: string, o?: AtomOpts): Atom { const a = new Atom(this, el, o); this.atoms.push(a); return a }
  /** электрон, которым управляет сцена */
  electron(): Electron {
    const m = new Mesh(this.geo.dot, new MeshBasicMaterial({ color: this.C.e, transparent: true }))
    const h = new Sprite(new SpriteMaterial({ map: this.tex.glow, color: this.C.hot, transparent: true, depthTest: false, depthWrite: false }))
    this.scene.add(h); this.scene.add(m)
    const e = new Electron(m, h)
    this.es.push(e)
    return e
  }
  /** внешние электроны атома на кольце n: spec = [{a: угол°, n: 1|2}] — одиночные и пары, как в электронных формулах */
  valence(atom: Atom, n: number, spec: ReadonlyArray<{ a: number; n?: number }>): Electron[] {
    const R = atom.ringRadius(n), out: Electron[] = []
    for (const g of spec) {
      const cnt = g.n || 1, d = 0.15 / R
      for (let i = 0; i < cnt; i++) {
        const e = this.electron()
        e.atom = atom; e.R = R; e.ang = rad(g.a) + (cnt === 2 ? (i ? d : -d) : 0)
        out.push(e)
      }
    }
    return out
  }
  /** связь-палочка между шариками; order 1–3 или 1,5 (сплошная + пунктир: O₂⁻); dash — пунктир из стольких штрихов (водородная связь) */
  stick(a: Atom, b: Atom, order = 1, o: { r?: number; link?: boolean; dash?: number } = {}): Stick {
    const link = !!o.link, dash = Math.max(0, Math.round(o.dash ?? 0))
    const s = new Stick(a, b, dash ? 1 : order, link || !!dash, o.r ?? (link || dash ? 0.045 : 0.085), dash)
    const n = dash || (s.order === 1.5 ? 1 + HALF_DASHES : s.order)
    for (let i = 0; i < n; i++) {
      const m = new Mesh(this.geo.cyl, new MeshPhysicalMaterial({ color: link ? this.C.link : this.C.stick, roughness: 0.5, clearcoat: 0.2, transparent: true }))
      this.scene.add(m); s.ms.push(m)
    }
    this.sticks.push(s)
    return s
  }
  /** тонкая линия-соседство (решётка) */
  link(a: Atom, b: Atom): Stick { return this.stick(a, b, 1, { link: true }) }
  /** пунктир (водородная связь, координация в растворе) */
  dashed(a: Atom, b: Atom, dashes = 6): Stick { return this.stick(a, b, 1, { dash: dashes }) }
  /** «доска» внизу слева над подписью шага: полуреакции, баланс «отдано = принято» (html — строки через <br>) */
  board(html: string | L10n = '', o: LabelOpts = {}): FreeLabel {
    const l = this.label(html, { cls: 'board', size: 18, fixed: true, ax: 0, ay: 1, ...o })
    l.x = 46; l.y = 586
    return l
  }
  /** дуга угла c: (c→p, c→q) в плоскости экрана; подпись arc.text (например «107°») */
  angleArc(c: Atom, p: Atom, q: Atom): AngleArc {
    const N = 40, g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array((N + 1) * 2 * 3), 3))
    const idx: number[] = []
    for (let i = 0; i < N; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    g.setIndex(idx)
    const m = new Mesh(g, new MeshBasicMaterial({ color: this.C.accent, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide }))
    m.frustumCulled = false
    this.scene.add(m)
    const arc = new AngleArc(c, p, q, m, this.label('', { cls: 'tag', size: 17 }))
    this.arcs.push(arc)
    return arc
  }
  /** подсветка общей электронной пары — вытянутая «капсула»; half — «половина пары» (кратность 1,5), petal — лепесток */
  cap(kind: CapKind = 'pair'): Cap {
    const map = kind === 'half' ? this.tex.half : kind === 'petal' ? this.tex.petal : this.tex.cap
    const m = new Sprite(new SpriteMaterial({ map, color: this.C.cap, transparent: true, depthTest: false, depthWrite: false }))
    this.scene.add(m)
    const c = new Cap(m, kind)
    this.caps.push(c)
    return c
  }
  /** квадратные скобки с зарядом вокруг атомов (многоатомный ион, комплекс); q — «2−», «+» */
  bracket(atoms: Atom[], q = ''): Brackets {
    const b = new Brackets(this.labelsLayer, atoms)
    b.q = q
    this.brackets.push(b)
    return b
  }
  /** стрелка поверх сцены (SVG): прямая / дугой, тон темы; задать x0, y0, x1, y1, a (и bend, k, gap0, gap1) на кадр */
  arrow(o: { tone?: ArrowTone; w?: number; head?: 'end' | 'both' | 'none'; dash?: boolean } = {}): Arrow {
    const ar = new Arrow(this.labelsLayer)
    if (o.tone) ar.tone = o.tone
    if (o.w !== undefined) ar.w = o.w
    if (o.head) ar.head = o.head
    if (o.dash) ar.dash = true
    this.arrows.push(ar)
    return ar
  }
  /** мягкое свечение (по умолчанию — оранжевое «внимание» темы) */
  glow(color?: number): Glow {
    const m = new Sprite(new SpriteMaterial({ map: this.tex.glow, color: color ?? this.C.hot, transparent: true, depthTest: false, depthWrite: false }))
    this.scene.add(m)
    const g = new Glow(m, color === undefined)
    this.glows.push(g)
    return g
  }
  /** свободная подпись в координатах сцены (fixed: true — в пикселях кадра 1280 × 720) */
  label(html: string | L10n, o: LabelOpts = {}): FreeLabel {
    const l = new FreeLabel(this.labelsLayer, html, o)
    this.labels.push(l)
    return l
  }
  /** свой объект three (жидкость, пузырьки …): удалится и освободится в dispose() */
  add<T extends Object3D>(obj: T): T { this.scene.add(obj); return obj }
  /** освободить вместе со сценой (геометрии/текстуры, созданные сценой) */
  own<T extends Disposable>(x: T): T { this.extra.push(x); return x }
  /** вызывается в каждом reset() (сброс состояния своих объектов) */
  onReset(fn: () => void): void { this.resetFns.push(fn) }
  /** вызывается при смене темы (перекрасить свои материалы) */
  onTheme(fn: (th: Theme, C: StageColors) => void): void { this.themeFns.push(fn) }
  /** текст на языке сцены */
  tr(l: L10n | string | undefined | null): string { return pick(l, this.locale) }
  /** текст сценария на языке сцены → HTML (Unicode-индексы → <sub>/<sup>; только <b>, <sub>, <sup>) */
  txt(l: L10n | string | undefined | null): string { return rich(pick(l, this.locale)) }

  // ------------------------------------------------------------ тема
  setTheme(th: Theme): void {
    if (this.disposed) return
    this.theme = th; this.C = COLORS[th]
    const C = this.C
    this.root.dataset.theme = th
    this.hemi.groundColor.setHex(C.hemiGround); this.hemi.intensity = C.hemiI
    this.key.intensity = C.keyI
    this.scene.environmentIntensity = C.envI
    for (const a of this.atoms) a.applyTheme(C)
    for (const e of this.es) { e.mat.color.setHex(C.e); e.hmat.color.setHex(C.hot) }
    for (const s of this.sticks) for (const m of s.ms) (m.material as MeshPhysicalMaterial).color.setHex(s.link ? C.link : C.stick)
    for (const c of this.caps) c.mat.color.setHex(C.cap)
    for (const g of this.glows) if (g.themed) g.mat.color.setHex(C.hot)
    for (const a of this.arcs) (a.mesh.material as MeshBasicMaterial).color.setHex(C.accent)
    for (const fn of this.themeFns) fn(th, C)
  }

  // ------------------------------------------------------------ кадр
  /** сбросить всех актёров (перед frame(t)) */
  reset(): void {
    this.view.x = 0; this.view.y = 0; this.view.zoom = 1
    for (const a of this.atoms) a.reset()
    for (const e of this.es) { e.a = 0; e.hot = 0; e.s = 1; e.z = 0.6 }
    for (const s of this.sticks) { s.a = 0; s.sp = 1; s.la[0] = s.la[1] = s.la[2] = 1 }
    for (const c of this.caps) { c.a = 0; c.rot = 0; c.z = 0.2; c.w = CAP_SIZE[c.kind][0]; c.h = CAP_SIZE[c.kind][1] }
    for (const g of this.glows) { g.a = 0; g.s = 1; g.z = 0 }
    for (const l of this.labels) l.a = 0
    for (const a of this.arcs) { a.a = 0; a.R = 0.75 }
    for (const b of this.brackets) b.a = 0
    for (const ar of this.arrows) { ar.a = 0; ar.k = 1; ar.bend = 0; ar.gap0 = ar.gap1 = 0 }
    this.tint.a = 0
    for (const fn of this.resetFns) fn()
  }
  /** перенести состояние актёров в three и DOM и нарисовать */
  sync(): void {
    if (this.disposed) return
    const v = this.view, cam = this.cam, C = this.C
    cam.zoom = v.zoom; cam.position.x = v.x; cam.position.y = v.y + (this.CY - this.H / 2) / (this.PX * v.zoom); cam.updateProjectionMatrix()
    for (const a of this.atoms) a.sync()
    for (const e of this.es) {
      e.m.visible = e.a > 0.003; e.h.visible = e.a * e.hot > 0.003
      if (e.m.visible) {
        e.m.position.set(e.x, e.y, e.z); e.m.scale.setScalar(0.105 * e.s * (1 + 0.45 * e.hot)); e.mat.opacity = e.a
        e.mat.color.setHex(C.e).lerp(_c.setHex(C.hot), clamp(e.hot))
      }
      if (e.h.visible) { e.h.position.set(e.x, e.y, e.z - 0.1); e.h.scale.setScalar(0.95 * e.s); e.hmat.opacity = e.a * e.hot * 0.8 }
    }
    for (const s of this.sticks) {
      const A = s.a0, B = s.b0, al = s.a * Math.min(A.a, B.a)
      _a.set(A.x, A.y, A.z); _b.set(B.x, B.y, B.z); _d.subVectors(_b, _a)
      const len = _d.length(), ok = al > 0.003 && len > 1e-3
      for (const m of s.ms) m.visible = ok
      if (!ok) continue
      _d.multiplyScalar(1 / len)
      _a.addScaledVector(_d, A.r * 0.7); _b.addScaledVector(_d, -B.r * 0.7)
      _n.crossVectors(_d, _z); if (_n.lengthSq() < 1e-6) _n.set(1, 0, 0); _n.normalize()
      const L = _b.distanceTo(_a)
      if (s.dash) {
        // пунктир: штрихи и промежутки одной длины
        const dl = L / (2 * s.dash - 1), op = al * s.la[0]
        s.ms.forEach((m, i) => {
          const mat = m.material as MeshPhysicalMaterial
          m.position.copy(_a).addScaledVector(_d, dl * (2 * i + 0.5))
          m.quaternion.setFromUnitVectors(_up, _d); m.scale.set(s.r, dl, s.r)
          mat.opacity = op; mat.depthWrite = false; m.visible = op > 0.003
        })
        continue
      }
      if (s.order === 1.5) {
        // полуторная связь (O₂⁻): сплошная линия и рядом пунктир; la[0] — сплошная, la[1] — пунктир
        const rr = s.r * 0.82, nd = s.ms.length - 1, dl = L / (2 * nd - 1)
        s.ms.forEach((m, i) => {
          const mat = m.material as MeshPhysicalMaterial, op = al * s.la[i ? 1 : 0]
          if (i === 0) { m.position.copy(_a).addScaledVector(_d, L / 2).addScaledVector(_n, 0.15 * s.sp); m.scale.set(rr, L, rr) }
          else { m.position.copy(_a).addScaledVector(_d, dl * (2 * (i - 1) + 0.5)).addScaledVector(_n, -0.15 * s.sp); m.scale.set(rr * 0.85, dl, rr * 0.85) }
          m.quaternion.setFromUnitVectors(_up, _d)
          mat.opacity = op; mat.depthWrite = op > 0.55; m.visible = op > 0.003
        })
        continue
      }
      const offs = s.order === 1 ? [0] : s.order === 2 ? [0.15, -0.15] : [0, 0.23, -0.23]
      const rr = s.order === 1 ? s.r : s.r * 0.82
      s.ms.forEach((m, i) => {
        const o = offs[i] * s.sp, mat = m.material as MeshPhysicalMaterial, op = al * s.la[i]
        m.position.copy(_a).addScaledVector(_d, L / 2).addScaledVector(_n, o)
        m.quaternion.setFromUnitVectors(_up, _d); m.scale.set(rr, L, rr)
        mat.opacity = op; mat.depthWrite = op > 0.55; m.visible = op > 0.003
      })
    }
    for (const c of this.caps) {
      c.m.visible = c.a > 0.003
      if (c.m.visible) {
        const ka = c.kind === 'half' ? Math.min(1, C.capA * 2.4) : c.kind === 'petal' ? C.capA * 1.2 : C.capA
        c.m.position.set(c.x, c.y, c.z); c.m.scale.set(c.w, c.h, 1); c.mat.rotation = c.rot; c.mat.opacity = c.a * ka
      }
    }
    for (const g of this.glows) {
      g.m.visible = g.a > 0.003
      if (g.m.visible) { g.m.position.set(g.x, g.y, g.z + 0.1); g.m.scale.setScalar(g.s); g.mat.opacity = g.a }
    }
    for (const arc of this.arcs) this.syncArc(arc)
    // тон фона (цвет раствора): мягкое пятно в центре кадра под холстом
    const ta = clamp(this.tint.a)
    let tc = ''
    if (ta > 0.003) {
      const c = typeof this.tint.color === 'string' ? tintColor(this.tint.color) : this.tint.color
      const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255
      tc = `radial-gradient(62% 58% at 50% 46%, rgba(${r},${g},${b},${ta.toFixed(3)}) 0%, rgba(${r},${g},${b},${(ta * 0.45).toFixed(3)}) 62%, rgba(${r},${g},${b},0) 100%)`
    }
    if (tc !== this.tintCss) { this.tintCss = tc; this.tintEl.style.background = tc; this.tintEl.style.display = tc ? 'block' : 'none' }
    for (const l of this.labels) {
      // !(a > …): прозрачность NaN (ошибка в сцене) прячет подпись, а не показывает её навсегда
      if (!(l.a > 0.003)) { l.lab.hide(); continue }
      l.lab.html(typeof l.html === 'string' ? l.html : this.txt(l.html))
      const [px, py] = l.fixed ? [l.x * this.s, l.y * this.s] : this.px(l.x, l.y)
      l.lab.size(Math.max(l.min, l.size * this.s))
      l.lab.move(tr2(px, py, `${(-l.ax * 100).toFixed(0)}%`, `${(-l.ay * 100).toFixed(0)}%`))
      l.lab.show(l.a)
    }
    for (const b of this.brackets) this.syncBrackets(b)
    for (const ar of this.arrows) this.syncArrow(ar)
    this.renderer.render(this.scene, cam)
  }

  /** скобки: прямоугольник по видимым атомам группы (+ отступ), заряд — справа сверху */
  private syncBrackets(b: Brackets): void {
    if (!(b.a > 0.003)) { b.hide(); return }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, vis = 0
    for (const at of b.atoms) {
      if (at.a <= 0.05) continue
      const R = at.extent(b.rings)
      const [px0, py0] = this.px(at.x - R, at.y + R), [px1, py1] = this.px(at.x + R, at.y - R)
      x0 = Math.min(x0, px0); y0 = Math.min(y0, py0); x1 = Math.max(x1, px1); y1 = Math.max(y1, py1); vis = Math.max(vis, at.a)
    }
    if (!vis) { b.hide(); return }
    const p = b.pad * this.PX * this.view.zoom
    b.place(x0 - p, y0 - p, x1 - x0 + 2 * p, y1 - y0 + 2 * p, b.a * vis)
  }

  /** стрелка: квадратичная кривая Безье (изгиб bend), дорисовка k, наконечник по касательной */
  private syncArrow(ar: Arrow): void {
    const k = clamp(ar.k)
    if (!(ar.a > 0.003) || !(k > 0.001)) { ar.hide(); return }
    const dx = ar.x1 - ar.x0, dy = ar.y1 - ar.y0, L = Math.hypot(dx, dy)
    if (L < 1e-4) { ar.hide(); return }
    // контрольная точка — середина, сдвинутая влево от направления хода на bend
    const cx = (ar.x0 + ar.x1) / 2 - (dy / L) * ar.bend * 2, cy = (ar.y0 + ar.y1) / 2 + (dx / L) * ar.bend * 2
    const B = (u: number): Vec2 => {
      const v = 1 - u
      return [v * v * ar.x0 + 2 * v * u * cx + u * u * ar.x1, v * v * ar.y0 + 2 * v * u * cy + u * u * ar.y1]
    }
    // отступы от концов — по доле длины (кривая почти равномерна)
    const len = L * (1 + 0.6 * (ar.bend / L) ** 2)
    const u0 = clamp(ar.gap0 / len, 0, 0.45), u1 = 1 - clamp(ar.gap1 / len, 0, 0.45), ue = u0 + (u1 - u0) * k
    const N = 28, pts: Vec2[] = []
    for (let i = 0; i <= N; i++) pts.push(this.px(...B(u0 + ((ue - u0) * i) / N)))
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
    for (let i = 1; i <= N; i++) d += `L${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)}`
    // наконечник растёт вместе с линией (в начале дорисовки — не «уголок» без линии)
    const sw = Math.max(1.4, ar.w * this.s), hs = Math.max(6, sw * 3.4) * clamp(k * 4)
    const head = (tip: Vec2, from: Vec2): string => {
      const hx = tip[0] - from[0], hy = tip[1] - from[1], hl = Math.hypot(hx, hy) || 1, ux = hx / hl, uy = hy / hl
      const ax = tip[0] - ux * hs - uy * hs * 0.62, ay = tip[1] - uy * hs + ux * hs * 0.62
      const bx = tip[0] - ux * hs + uy * hs * 0.62, by = tip[1] - uy * hs - ux * hs * 0.62
      return `M${ax.toFixed(1)} ${ay.toFixed(1)}L${tip[0].toFixed(1)} ${tip[1].toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`
    }
    if (ar.head !== 'none' && N >= 2) {
      d += head(pts[N], pts[N - 2])
      if (ar.head === 'both') d += head(pts[0], pts[2])
    }
    ar.draw(d, ar.a, sw, ar.dash ? `${(sw * 2.4).toFixed(1)} ${(sw * 2.2).toFixed(1)}` : '')
  }

  /** дуга угла: полоска из треугольников по углу между проекциями связей на экран */
  private syncArc(arc: AngleArc): void {
    const c = arc.c, al = arc.a * Math.min(c.a, arc.p.a, arc.q.a)
    arc.mesh.visible = al > 0.003
    if (!arc.mesh.visible) return
    const a1 = Math.atan2(arc.p.y - c.y, arc.p.x - c.x), a2 = Math.atan2(arc.q.y - c.y, arc.q.x - c.x)
    let d = a2 - a1
    while (d > Math.PI) d -= 2 * Math.PI
    while (d < -Math.PI) d += 2 * Math.PI
    const N = arc.pos.length / 6 - 1, w = 0.024, R = arc.R, z = c.z + 0.8
    for (let i = 0; i <= N; i++) {
      const t = a1 + (d * i) / N, cs = Math.cos(t), sn = Math.sin(t), k = i * 6
      arc.pos[k] = c.x + (R - w) * cs; arc.pos[k + 1] = c.y + (R - w) * sn; arc.pos[k + 2] = z
      arc.pos[k + 3] = c.x + (R + w) * cs; arc.pos[k + 4] = c.y + (R + w) * sn; arc.pos[k + 5] = z
    }
    arc.mesh.geometry.getAttribute('position').needsUpdate = true
    ;(arc.mesh.material as MeshBasicMaterial).opacity = al
    if (arc.text) {
      const mid = a1 + d / 2
      arc.label.html = arc.text; arc.label.x = c.x + (R + 0.45) * Math.cos(mid); arc.label.y = c.y + (R + 0.45) * Math.sin(mid); arc.label.a = al
    }
  }

  /** освободить всё: геометрии, материалы, текстуры, рендерер (контекст WebGL), DOM */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    const geos = new Set<BufferGeometry>(), mats = new Set<Material>(), texs = new Set<Texture>()
    this.scene.traverse((o) => {
      const m = o as Mesh
      if (m.geometry) geos.add(m.geometry)
      const mm = m.material as Material | Material[] | undefined
      if (mm) for (const x of Array.isArray(mm) ? mm : [mm]) {
        mats.add(x)
        const map = (x as MeshBasicMaterial).map
        if (map) texs.add(map)
      }
    })
    for (const g of geos) g.dispose()
    for (const x of mats) x.dispose()
    for (const t of texs) t.dispose()
    for (const g of Object.values(this.geo)) g.dispose()
    for (const g of this.rings.values()) g.dispose()
    for (const g of this.circles.values()) g.dispose()
    for (const t of Object.values(this.tex)) t.dispose()
    for (const x of this.extra) { try { x.dispose() } catch { /* уже освобождено */ } }
    this.envRT.dispose()
    this.scene.clear()
    this.renderer.dispose()
    try { this.renderer.forceContextLoss() } catch { /* контекст уже потерян */ }
    this.root.remove()
    this.atoms.length = this.es.length = this.sticks.length = this.caps.length = this.glows.length = this.labels.length = 0
    this.arcs.length = this.brackets.length = this.arrows.length = 0
    this.resetFns.length = this.themeFns.length = 0
  }
  get isDisposed(): boolean { return this.disposed }
}
