// Движок эскизов «Как образуется»: школьная схема атома (ядро + электронные слои) поверх 3D-шариков.
// Главный принцип тот же, что у Cinema в ATOM LAB: кадр — чистая функция времени. Сцена каждый кадр
// выставляет всем «актёрам» положение и прозрачность по времени t; движок только рисует.
import * as THREE from './vendor/three.module.js'
import { RoomEnvironment } from './vendor/RoomEnvironment.js'

export const W = 1280, H = 720, PX = 64, CY = 316
const qs = new URLSearchParams(location.search)
export const THEME = qs.get('theme') === 'dark' ? 'dark' : 'light'
document.body.className = THEME
const DARK = THEME === 'dark'

// ---------------------------------------------------------------- математика времени
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a, b, k) => a + (b - a) * k
export const ease = (k) => { k = clamp(k); return k * k * k * (k * (k * 6 - 15) + 10) }
export const lin = (t, a, b) => clamp((t - a) / (b - a))
export const seg = (t, a, b) => ease((t - a) / (b - a))
/** появление a→b и (необязательно) исчезновение c→d */
export const win = (t, a, b, c, d) => Math.min(seg(t, a, b), c === undefined ? 1 : 1 - seg(t, c, d))
export const pulse = (t, a, b) => Math.sin(Math.PI * lin(t, a, b))
export const rad = (deg) => (deg * Math.PI) / 180
/** поворот точки: сначала вокруг вертикальной оси (yaw), затем наклон (pitch) */
export function rot3(p, yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
  const x = p[0] * cy + p[2] * sy, z0 = -p[0] * sy + p[2] * cy
  return [x, p[1] * cp - z0 * sp, p[1] * sp + z0 * cp]
}
/** точка на дуге между a и b (lift — подъём середины) */
export function arc(a, b, k, lift = 0.8) {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + lift
  const u = 1 - k
  return [u * u * a[0] + 2 * u * k * mx + k * k * b[0], u * u * a[1] + 2 * u * k * my + k * k * b[1]]
}

// ---------------------------------------------------------------- элементы
// Цвета — те же «семейства», что в ATOM LAB (O красный, N синий, Na фиолетовый, Cl зелёный…), но спокойнее.
// r — радиус шарика в модели (условный: порядок размеров сохранён), nuc — радиус ядра на схеме атома.
export const EL = {
  H: { Z: 1, c: 0xeef1f6, ink: '#1f2937', r: 0.39, nuc: 0.36 },
  C: { Z: 6, c: 0x414958, ink: '#ffffff', r: 0.55, nuc: 0.5 },
  N: { Z: 7, c: 0x3b6be8, ink: '#ffffff', r: 0.54, nuc: 0.5 },
  O: { Z: 8, c: 0xe8484f, ink: '#ffffff', r: 0.52, nuc: 0.5 },
  Na: { Z: 11, c: 0x8b5cf0, ink: '#ffffff', r: 0.95, nuc: 0.5 },
  S: { Z: 16, c: 0xf4c430, ink: '#3b2f00', r: 0.66, nuc: 0.5 },
  Cl: { Z: 17, c: 0x34b356, ink: '#ffffff', r: 0.64, nuc: 0.5 },
  Ca: { Z: 20, c: 0x2e9c8f, ink: '#ffffff', r: 1.0, nuc: 0.5 },
}
/** радиусы электронных слоёв на схеме (условные, как в учебнике) */
export const RING = [1.0, 1.55, 2.1, 2.62]
const COL = DARK
  ? { ring: 0x54648a, e: 0x66c4ff, hot: 0xffb020, stick: 0x8e9bbb, link: 0x6a7aa0, cap: 0x66a8ff }
  : { ring: 0xa9b4c6, e: 0x2563eb, hot: 0xf59e0b, stick: 0x9aa6ba, link: 0xa3aec2, cap: 0x2563eb }

// ---------------------------------------------------------------- общие ресурсы
const GEO = { sphere: new THREE.SphereGeometry(1, 56, 36), dot: new THREE.SphereGeometry(1, 20, 14), cyl: new THREE.CylinderGeometry(1, 1, 1, 20, 1), rings: {} }
function ringGeo(R) { return (GEO.rings[R] ||= new THREE.RingGeometry(R - 0.016, R + 0.016, 160)) }
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
const TEX = {
  glow: canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128)
  }),
  cap: canvasTex(128, 256, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(8, 8, 112, 240, 56); g.fill() }),
}
const el = (tag, cls, parent, html) => { const d = document.createElement(tag); if (cls) d.className = cls; if (html != null) d.innerHTML = html; parent.appendChild(d); return d }
const setHtml = (d, h) => { if (d.__h !== h) { d.__h = h; d.innerHTML = h } }
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1)

// ---------------------------------------------------------------- атом
class Atom {
  constructor(S, name, o = {}) {
    this.S = S; this.el = name; this.E = EL[name]
    this.inner = o.inner || []                  // сколько электронов на внутренних слоях (рисуются сами)
    this.nRings = o.rings ?? this.inner.length  // всего колец (последнее — внешний слой, его электроны ведёт сцена)
    this.baseR = o.r ?? this.E.r
    this.sym = o.sym ?? name
    this.mesh = new THREE.Mesh(GEO.sphere, new THREE.MeshPhysicalMaterial({ color: o.color ?? this.E.c, roughness: 0.34, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.28, transparent: true }))
    S.scene.add(this.mesh)
    this.rings = []; this.inE = []
    for (let n = 1; n <= this.nRings; n++) {
      const m = new THREE.Mesh(ringGeo(RING[n - 1]), new THREE.MeshBasicMaterial({ color: COL.ring, transparent: true, depthWrite: false, side: THREE.DoubleSide }))
      S.scene.add(m); this.rings.push(m)
    }
    this.inner.forEach((cnt, i) => {
      for (let j = 0; j < cnt; j++) {
        const m = new THREE.Mesh(GEO.dot, new THREE.MeshBasicMaterial({ color: COL.e, transparent: true }))
        m.userData = { ring: i, ang: Math.PI / 2 + (j / cnt) * Math.PI * 2 + (cnt === 2 ? 0 : Math.PI / cnt) }
        S.scene.add(m); this.inE.push(m)
      }
    })
    const L = S.dLabels
    this.dSym = el('div', 'lab sym', L); this.dDq = el('div', 'lab q', L)
    this.dSub = [el('div', 'lab sub', L), el('div', 'lab sub', L), el('div', 'lab sub', L)]
    this.reset()
  }
  reset() {
    this.x = 0; this.y = 0; this.z = 0; this.a = 0; this.r = this.baseR
    this.ra = this.rings.map(() => 0)   // прозрачность каждого кольца
    this.q = ''; this.qA = 0            // заряд иона — верхний индекс у символа
    this.dq = ''; this.dqA = 0; this.dqUp = 0   // частичный заряд δ+ / δ− — рядом с шариком (dqUp = 1 — строго над ним)
    this.zA = 0                         // подпись заряда ядра (+11) под символом
    this.labA = 1
    this.sub = ['', '', '']; this.subA = [0, 0, 0]; this.subDy = 0; this.subUp = false
  }
  at(x, y, z = 0) { this.x = x; this.y = y; this.z = z; return this }
  set(o) { Object.assign(this, o); return this }
  ringsA(a, upTo = this.nRings) { for (let i = 0; i < upTo; i++) this.ra[i] = a; return this }
  sync() {
    const S = this.S, vis = this.a > 0.003
    this.mesh.visible = vis
    if (vis) {
      this.mesh.position.set(this.x, this.y, this.z); this.mesh.scale.setScalar(this.r)
      this.mesh.material.opacity = this.a; this.mesh.material.depthWrite = this.a > 0.55
    }
    let reff = this.r
    this.rings.forEach((m, i) => {
      const o = this.a * this.ra[i]; m.visible = o > 0.003
      if (m.visible) { m.position.set(this.x, this.y, this.z - 0.45); m.material.opacity = o * (DARK ? 0.9 : 0.95) }
      reff = Math.max(reff, RING[i] * Math.sqrt(clamp(this.ra[i])))
    })
    for (const m of this.inE) {
      const u = m.userData, o = this.a * this.ra[u.ring]; m.visible = o > 0.003
      if (m.visible) {
        const R = RING[u.ring]; m.position.set(this.x + R * Math.cos(u.ang), this.y + R * Math.sin(u.ang), this.z + 0.35)
        m.scale.setScalar(0.085); m.material.opacity = o * 0.8
      }
    }
    const [px, py] = S.px(this.x, this.y), rp = this.r * PX * S.view.zoom
    const two = this.sym.replace(/<[^>]+>/g, '').length > 1
    const fs = clamp(rp * (two ? 0.72 : 0.92), 10, 58) * (this.zA > 0.5 ? 0.9 : 1)
    // подпись атома, который загорожен другим шариком, гаснет
    let occ = 1
    if (this.labA > 0.003 && this.a > 0.003) for (const o of S.atoms) {
      if (o === this || o.a < 0.5 || o.z <= this.z + 0.05) continue
      const dd = Math.hypot(o.x - this.x, o.y - this.y)
      occ = Math.min(occ, clamp((dd - (o.r - this.r * 0.4)) / (this.r * 0.9)))
    }
    const la = this.a * this.labA * occ
    this.dSym.style.opacity = la
    if (la > 0.003) {
      const sup = this.q && this.qA > 0.003 ? `<sup style="opacity:${this.qA.toFixed(3)}">${this.q}</sup>` : ''
      const zz = this.zA > 0.003 ? `<small style="opacity:${this.zA.toFixed(3)}">+${this.E.Z}</small>` : ''
      setHtml(this.dSym, this.sym + sup + zz)
      this.dSym.style.color = this.E.ink; this.dSym.style.fontSize = fs.toFixed(1) + 'px'
      this.dSym.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-50%)`
    }
    const da = this.a * this.dqA
    this.dDq.style.opacity = da
    if (da > 0.003) {
      setHtml(this.dDq, this.dq); this.dDq.className = 'lab q ' + (this.dq.includes('+') ? 'pos' : 'neg')
      this.dDq.style.fontSize = '21px'
      const z = PX * S.view.zoom, ox = lerp(this.r * 0.74 + 0.2, 0, this.dqUp) * z, oy = lerp(this.r * 0.74 + 0.2, this.r + 0.36, this.dqUp) * z
      this.dDq.style.transform = `translate(${(px + ox).toFixed(1)}px,${(py - oy).toFixed(1)}px) translate(-50%,-50%)`
    }
    this.dSub.forEach((d, i) => {
      const sa = this.a * this.subA[i]; d.style.opacity = sa
      if (sa > 0.003) {
        setHtml(d, this.sub[i])
        const off = (reff + 0.3 + this.subDy) * PX * S.view.zoom
        d.style.transform = this.subUp
          ? `translate(${px.toFixed(1)}px,${(py - off).toFixed(1)}px) translate(-50%,-100%)`
          : `translate(${px.toFixed(1)}px,${(py + off).toFixed(1)}px) translate(-50%,0)`
      }
    })
  }
}

// ---------------------------------------------------------------- сцена
export class Stage {
  constructor() {
    this.dLabels = document.getElementById('labels')
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: true, alpha: true, preserveDrawingBuffer: true }))
    r.setPixelRatio(window.devicePixelRatio || 1); r.setSize(W, H, false); r.setClearColor(0x000000, 0)
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0
    this.scene = new THREE.Scene()
    const pm = new THREE.PMREMGenerator(r)
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = DARK ? 0.42 : 0.5
    this.cam = new THREE.OrthographicCamera(-W / 2 / PX, W / 2 / PX, H / 2 / PX, -H / 2 / PX, -300, 300)
    this.cam.position.set(0, 0, 80)
    this.scene.add(new THREE.HemisphereLight(0xffffff, DARK ? 0x20284a : 0xdfe6f3, DARK ? 0.75 : 0.95))
    const key = new THREE.DirectionalLight(0xffffff, DARK ? 1.9 : 1.55); key.position.set(-5, 8, 10); this.scene.add(key)
    const fill = new THREE.DirectionalLight(0xdbe7ff, 0.45); fill.position.set(7, -2, 6); this.scene.add(fill)
    this.view = { x: 0, y: 0, zoom: 1 }
    this.atoms = []; this.es = []; this.sticks = []; this.caps = []; this.glows = []; this.labels = []
  }
  px(x, y) { const z = this.view.zoom; return [W / 2 + (x - this.view.x) * PX * z, CY - (y - this.view.y) * PX * z] }

  atom(name, o) { const a = new Atom(this, name, o); this.atoms.push(a); return a }
  /** электрон, которым управляет сцена */
  electron() {
    const m = new THREE.Mesh(GEO.dot, new THREE.MeshBasicMaterial({ color: COL.e, transparent: true }))
    const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: COL.hot, transparent: true, depthTest: false, depthWrite: false }))
    this.scene.add(h); this.scene.add(m)
    const e = { m, h, x: 0, y: 0, a: 0, hot: 0, s: 1, home: null, to(x, y, k) { const p = this.home(); this.x = lerp(p[0], x, k); this.y = lerp(p[1], y, k); return this }, go(a = 1) { const p = this.home(); this.x = p[0]; this.y = p[1]; this.a = a; return this } }
    this.es.push(e); return e
  }
  /** внешние электроны атома на слое n: spec = [{a: угол°, n: 1|2}] — одиночные и пары, как в электронных формулах */
  valence(atom, n, spec) {
    const R = RING[n - 1], out = []
    for (const g of spec) {
      const cnt = g.n || 1, d = 0.15 / R
      for (let i = 0; i < cnt; i++) {
        const ang = rad(g.a) + (cnt === 2 ? (i ? d : -d) : 0)
        const e = this.electron(); e.atom = atom; e.ang = ang; e.R = R
        e.home = () => [atom.x + R * Math.cos(ang), atom.y + R * Math.sin(ang)]
        e.at = (deg) => [atom.x + R * Math.cos(rad(deg)), atom.y + R * Math.sin(rad(deg))]
        out.push(e)
      }
    }
    return out
  }
  /** связь-палочка между шариками; order 1–3; sp — разведение линий кратной связи (0 — слиты в одну) */
  stick(a, b, order = 1, o = {}) {
    const s = { a0: a, b0: b, order, a: 0, sp: 1, la: [1, 1, 1], r: o.r ?? (o.link ? 0.045 : 0.085), link: !!o.link, ms: [] }
    for (let i = 0; i < order; i++) {
      const m = new THREE.Mesh(GEO.cyl, new THREE.MeshPhysicalMaterial({ color: o.link ? COL.link : COL.stick, roughness: 0.5, clearcoat: 0.2, transparent: true }))
      this.scene.add(m); s.ms.push(m)
    }
    this.sticks.push(s); return s
  }
  link(a, b) { return this.stick(a, b, 1, { link: true }) }
  /** подсветка общей электронной пары — вытянутая «капсула» */
  cap() { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.cap, color: COL.cap, transparent: true, depthTest: false, depthWrite: false })); this.scene.add(m); const c = { m, x: 0, y: 0, w: 0.34, h: 0.7, rot: 0, a: 0 }; this.caps.push(c); return c }
  glow(color = COL.hot) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color, transparent: true, depthTest: false, depthWrite: false })); this.scene.add(m); const g = { m, x: 0, y: 0, z: 0, s: 1, a: 0 }; this.glows.push(g); return g }
  /** свободная подпись в координатах сцены (fixed: true — в пикселях кадра) */
  label(html, o = {}) { const d = el('div', 'lab free ' + (o.cls || ''), this.dLabels, html); const l = { d, html, x: 0, y: 0, a: 0, size: o.size ?? 18, fixed: !!o.fixed, ax: o.ax ?? 0.5 }; this.labels.push(l); return l }

  setScene(sc) {
    this.sc = sc
    const g = (id) => document.getElementById(id)
    g('hName').textContent = sc.title.name; g('hForm').innerHTML = sc.title.formula; g('hCls').textContent = sc.title.cls
    g('iName').textContent = sc.title.name; g('iForm').innerHTML = sc.title.formula; g('iCls').textContent = sc.title.cls
    this.dEq = sc.eq.map((tk) => el('span', tk.cond ? 'arr' : '', g('eq'), tk.cond ? `<em>${tk.cond}</em>${tk.h}` : tk.h))
    this.dChips = (sc.chips || []).map((c) => el('div', '', g('chips'), c.h))
    this.dProg = sc.steps.map(() => el('b', '', el('i', '', g('prog'))))
    this.introEnd = sc.introEnd ?? 2.2
  }
  hud(t) {
    const sc = this.sc, g = (id) => document.getElementById(id), T0 = this.introEnd
    g('intro').style.opacity = Math.min(seg(t, 0.05, 0.55), 1 - seg(t, T0 - 0.55, T0 - 0.05))
    g('intro').style.transform = `translateY(${(lerp(10, 0, seg(t, 0.05, 0.6)) - 16 * seg(t, T0 - 0.55, T0)).toFixed(1)}px)`
    const base = seg(t, T0 - 0.1, T0 + 0.45)
    for (const id of ['hdr', 'eq', 'prog', 'note']) g(id).style.opacity = base
    let cur = sc.steps.findIndex((s) => t >= s.t0 && t < s.t1); if (cur < 0 && t >= sc.steps.at(-1).t1) cur = sc.steps.length - 1
    const cap = g('cap')
    if (cur < 0) cap.style.opacity = 0
    else {
      const s = sc.steps[cur], last = cur === sc.steps.length - 1
      cap.style.opacity = Math.min(seg(t, s.t0 + 0.05, s.t0 + 0.4), last ? 1 : 1 - seg(t, s.t1 - 0.3, s.t1))
      cap.style.transform = `translateY(${lerp(8, 0, seg(t, s.t0 + 0.05, s.t0 + 0.45)).toFixed(1)}px)`
      setHtml(g('capT'), s.title); setHtml(g('capX'), s.text)
    }
    sc.steps.forEach((s, i) => { this.dProg[i].style.width = (lin(t, s.t0, s.t1) * 100).toFixed(1) + '%' })
    const fin = sc.final ?? Infinity, fk = seg(t, fin, fin + 0.5)
    sc.eq.forEach((tk, i) => { const d = this.dEq[i]; d.style.opacity = lerp(0.24, 1, seg(t, tk.on, tk.on + 0.45)); d.style.color = fk > 0.5 ? 'var(--accent)' : '' })
    g('eq').style.transform = `scale(${(1 + 0.1 * fk).toFixed(3)})`
    ;(sc.chips || []).forEach((c, i) => { const k = seg(t, c.on, c.on + 0.45); this.dChips[i].style.opacity = k; this.dChips[i].style.transform = `translateX(${lerp(14, 0, k).toFixed(1)}px)`; this.dChips[i].style.display = t >= c.on ? '' : 'none' })
    const nt = (sc.notes || []).find((n) => t >= n.t0 && t < n.t1)
    if (nt) { setHtml(g('note'), nt.h); g('note').style.opacity = base * Math.min(seg(t, nt.t0, nt.t0 + 0.4), 1 - seg(t, nt.t1 - 0.4, nt.t1)) } else g('note').style.opacity = 0
  }
  reset() {
    this.view.x = 0; this.view.y = 0; this.view.zoom = 1
    for (const a of this.atoms) a.reset()
    for (const e of this.es) { e.a = 0; e.hot = 0; e.s = 1 }
    for (const s of this.sticks) { s.a = 0; s.sp = 1; s.la[0] = s.la[1] = s.la[2] = 1 }
    for (const c of this.caps) { c.a = 0; c.rot = 0; c.w = 0.34; c.h = 0.7 }
    for (const g of this.glows) { g.a = 0; g.s = 1; g.z = 0 }
    for (const l of this.labels) { l.a = 0 }
  }
  sync() {
    const v = this.view, cam = this.cam
    cam.zoom = v.zoom; cam.position.x = v.x; cam.position.y = v.y + (CY - H / 2) / (PX * v.zoom); cam.updateProjectionMatrix()
    for (const a of this.atoms) a.sync()
    for (const e of this.es) {
      e.m.visible = e.a > 0.003; e.h.visible = e.a * e.hot > 0.003
      if (e.m.visible) {
        e.m.position.set(e.x, e.y, 0.6); e.m.scale.setScalar(0.105 * e.s * (1 + 0.45 * e.hot)); e.m.material.opacity = e.a
        e.m.material.color.set(COL.e).lerp(_c.set(COL.hot), clamp(e.hot))
      }
      if (e.h.visible) { e.h.position.set(e.x, e.y, 0.5); e.h.scale.setScalar(0.95 * e.s); e.h.material.opacity = e.a * e.hot * 0.8 }
    }
    for (const s of this.sticks) {
      const A = s.a0, B = s.b0, al = s.a * Math.min(A.a, B.a)
      _a.set(A.x, A.y, A.z); _b.set(B.x, B.y, B.z); _d.subVectors(_b, _a); const len = _d.length()
      const ok = al > 0.003 && len > 1e-3
      for (const m of s.ms) m.visible = ok
      if (!ok) continue
      _d.multiplyScalar(1 / len)
      _a.addScaledVector(_d, A.r * 0.7); _b.addScaledVector(_d, -B.r * 0.7)
      _n.crossVectors(_d, _z); if (_n.lengthSq() < 1e-6) _n.set(1, 0, 0); _n.normalize()
      const offs = s.order === 1 ? [0] : s.order === 2 ? [0.15, -0.15] : [0, 0.23, -0.23]
      const rr = s.order === 1 ? s.r : s.r * 0.82, L = _b.distanceTo(_a)
      s.ms.forEach((m, i) => {
        const o = offs[i] * s.sp
        m.position.copy(_a).addScaledVector(_d, L / 2).addScaledVector(_n, o)
        m.quaternion.setFromUnitVectors(_up, _d); m.scale.set(rr, L, rr)
        m.material.opacity = al * s.la[i]; m.material.depthWrite = al * s.la[i] > 0.55; m.visible = al * s.la[i] > 0.003
      })
    }
    for (const c of this.caps) { c.m.visible = c.a > 0.003; if (c.m.visible) { c.m.position.set(c.x, c.y, 0.2); c.m.scale.set(c.w, c.h, 1); c.m.material.rotation = c.rot; c.m.material.opacity = c.a * (DARK ? 0.3 : 0.17) } }
    for (const g of this.glows) { g.m.visible = g.a > 0.003; if (g.m.visible) { g.m.position.set(g.x, g.y, g.z + 0.1); g.m.scale.setScalar(g.s); g.m.material.opacity = g.a } }
    for (const l of this.labels) {
      l.d.style.opacity = l.a
      if (l.a > 0.003) {
        setHtml(l.d, l.html)
        const [px, py] = l.fixed ? [l.x, l.y] : this.px(l.x, l.y)
        l.d.style.fontSize = l.size + 'px'
        l.d.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(${-l.ax * 100}%,-50%)`
      }
    }
    this.renderer.render(this.scene, cam)
  }
  renderAt(t) { this.reset(); this.sc.frame(t); this.hud(t); this.sync() }
}
const _c = new THREE.Color()
