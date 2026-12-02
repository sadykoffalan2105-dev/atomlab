// Служебная сцена: галерея финальных структур (structures/) — по очереди все виды, 3 с на вид, подпись вида внизу,
// счёт частиц и КЧ вверху. Не вещество каталога (id «__gallery»). Середина каждого шага — структура целиком с
// подсветкой «центр и его соседи». Проверка глазами:
//   node scripts/formation-school/render.mjs sheet __gallery [--theme dark] [--cols 4]
import { clamp, lin, rich, seg, win } from '../engine'
import type { L10n, Scenario, SceneGenerator, Stage } from '../engine'
import { chain, gas, hydrate, ionicLattice, layer, liquid, molecularCrystal, molecule3d, network } from '../structures'
import type { HydrateOpts, IonicLatticeOpts, Packing, Struct } from '../structures'

const DUR = 3
const L = (ru: string): L10n => ({ ru, uz: ru, en: ru })
type View = { id: string; title: string; text: string; build: (S: Stage) => (tl: number) => void }
/** появление и уход вида */
const fade = (tl: number): number => Math.min(seg(tl, 0, 0.3), 1 - seg(tl, DUR - 0.22, DUR))
/** подсветка соседей: середина шага (1,5 с) — максимум */
const hlAt = (tl: number): number => win(tl, 1.05, 1.35, 2.55, 2.8)
/** подпись-сводка сверху по центру */
const infoLabel = (S: Stage) => S.label('', { fixed: true, ax: 0.5, ay: 0, size: 17, cls: 'muted' })

// ---------------------------------------------------------------- виды
const lat = (id: string, kind: string, ions: IonicLatticeOpts['ions'], text: string, o: Partial<IonicLatticeOpts> & { pitch?: number } = {}): View => ({
  id, title: `ionicLattice · ${kind}`, text,
  build: (S) => {
    const st = ionicLattice(S, { kind, ions, ...o })
    const info = infoLabel(S), leg = S.label('', { fixed: true, ax: 0, size: 19 })
    const nC = st.parts.filter((p) => p.role === 'cation').length, nA = st.parts.length - nC
    const sp = st.species.map((s) => `${rich(s.f)} ${st.parts.filter((p) => p.f === s.f).length}`).join(' · ')
    return (tl) => {
      const a = fade(tl)
      S.view.zoom = 0.8
      st.pose({ c: [0, 0.1, 0], yaw: -0.62 + 0.2 * tl, pitch: o.pitch ?? 0.42, a, grow: lin(tl, 0.05, 1.0), hl: hlAt(tl) })
      leg.html = st.legend(S.theme); leg.x = 62; leg.y = 508; leg.a = a
      info.html = `${sp} · катионов ${nC}, анионов ${nA} · у центра соседей ${st.cnParts} (контактов ${st.cn})`
      info.x = 640; info.y = 112; info.a = a
    }
  },
})
const mol = (id: string, cid: string, text: string, o: { zoom?: number; orders?: number[] } = {}): View => ({
  id, title: `molecule3d · ${cid}`, text,
  build: (S) => {
    const m = molecule3d(S, cid, { orders: o.orders })
    const info = infoLabel(S)
    return (tl) => {
      const a = fade(tl)
      S.view.zoom = o.zoom ?? clamp(3.0 / m.extent, 0.7, 1.5)
      // каноническая поза модели: поворот вокруг вертикали ±0,5 рад — форма и угол видны
      m.pose({ c: [0, 0.25, 0], yaw: 0.5 * Math.sin(tl * 0.9), pitch: 0.18, a, angle: win(tl, 0.7, 1.1, 2.6, 2.85) })
      info.html = `${rich(m.model.f)} · атомов ${m.atoms.length} · связей ${m.bonds.length}` + (m.model.angle ? ` · угол ${m.model.angle.deg}°` : '')
      info.x = 640; info.y = 112; info.a = a
    }
  },
})
const gasView = (id: string, cid: string, text: string, mix?: Array<{ model: string; n: number }>): View => ({
  id, title: `gas · ${cid}`, text,
  build: (S) => {
    const m = molecule3d(S, cid), g = gas(S, cid, { n: 6, mix, seed: id.length * 7 })
    const info = infoLabel(S)
    return (tl) => {
      const a = fade(tl)
      S.view.zoom = 0.72
      m.pose({ c: [0, 0.2, 0], yaw: 0.3 * Math.sin(tl * 0.8), pitch: 0.2, a })
      g.pose({ t: tl, a })
      info.html = `молекул вокруг главной: ${g.fliers.length}`; info.x = 640; info.y = 112; info.a = a
    }
  },
})
/** структура целиком в кадре (масштаб по охвату), поворот, рост или счёт частиц, подсветка */
const fitPose = (st: Struct, S: Stage, tl: number, o: { pitch?: number; count?: number; grow?: boolean; hl?: boolean } = {}): number => {
  const a = fade(tl), scale = Math.min(1, 4.6 / st.extent)
  S.view.zoom = 0.8
  st.pose({ c: [0, 0.1, 0], yaw: -0.5 + 0.2 * tl, pitch: o.pitch ?? 0.38, a, scale, grow: o.grow === false ? undefined : lin(tl, 0.05, 1.0), count: o.count, hl: o.hl === false ? 0 : hlAt(tl) })
  return a
}
const crystal = (id: string, cid: string, packing: Packing, text: string): View => ({
  id, title: `molecularCrystal · ${packing}`, text,
  build: (S) => {
    const st = molecularCrystal(S, cid, { packing }), info = infoLabel(S)
    return (tl) => { info.a = fitPose(st, S, tl); info.html = `${rich(st.parts[0].f)} · молекул ${st.parts.length}`; info.x = 640; info.y = 112 }
  },
})
type Made = { st: Struct; info?: string; pitch?: number; count?: (tl: number) => number; frame?: (tl: number, a: number) => void }
const custom = (id: string, title: string, text: string, make: (S: Stage) => Made): View => ({
  id, title, text,
  build: (S) => {
    const m = make(S), info = infoLabel(S)
    return (tl) => {
      if (m.frame) { const a = fade(tl); m.frame(tl, a); info.a = a } else info.a = fitPose(m.st, S, tl, { count: m.count?.(tl), grow: !m.count, pitch: m.pitch })
      info.html = m.info ?? ''; info.x = 640; info.y = 112
    }
  },
})
const hyd = (id: string, f: string, o: HydrateOpts, text: string): View =>
  custom(id, `hydrate · ${f}`, text, (S) => {
    const st = hydrate(S, o)
    return {
      st, info: `${rich(f)} · воды ${st.waters.length}`,
      frame: (tl, a) => { S.view.zoom = 0.85; st.pose({ c: [0, 0.15, 0], yaw: -0.4 + 0.2 * tl, pitch: 0.3, a, embed: lin(tl, 0.1, 1.2), hl: win(tl, 1.9, 2.2, 2.6, 2.8) }) },
    }
  })
const liq = (id: string, cid: string, hb: boolean, text: string): View =>
  custom(id, `liquid · ${cid}`, text, (S) => {
    const st = liquid(S, cid, { n: 13, hbonds: hb })
    return {
      st, info: `молекул ${st.parts.length}` + (hb ? ` · водородных связей ${st.bonds.filter((b) => b.kind === 'dash').length}` : ''),
      frame: (tl, a) => { S.view.zoom = 0.8; st.poseAt(tl, { c: [0, 0.1, 0], yaw: 0.15 * Math.sin(tl * 0.6), pitch: 0.15, a, scale: Math.min(1, 4.8 / st.extent) }) },
    }
  })

const VIEWS: View[] = [
  lat('rocksalt', 'rocksalt', [{ f: 'Na⁺', n: 1 }, { f: 'Cl⁻', n: 1 }], 'NaCl, MgO, CaO, KCl, KBr, KI, LiCl, CaS, BaO, FeO … — КЧ 6 : 6'),
  lat('pyrite', 'rocksalt', [{ f: 'Fe²⁺', n: 1 }, { f: 'S₂²⁻', n: 1 }], 'FeS₂: гантели S₂²⁻ в узлах типа NaCl, оси по четырём диагоналям'),
  lat('hydride', 'rocksalt', [{ f: 'Na⁺', n: 1 }, { f: 'H⁻', n: 1 }], 'NaH, KH: H⁻ — анион в узлах типа NaCl'),
  lat('cscl', 'cscl', [{ f: 'NH₄⁺', n: 1 }, { f: 'Cl⁻', n: 1 }], 'NH₄Cl (тип CsCl): четыре куба — 18 Cl⁻ и 4 NH₄⁺, КЧ 8 : 8'),
  lat('fluorite', 'fluorite', [{ f: 'Ca²⁺', n: 1 }, { f: 'F⁻', n: 2 }], 'CaF₂: катионы ГЦК, анионы во всех тетраэдрических пустотах — КЧ 8 : 4'),
  lat('antifluorite', 'antifluorite', [{ f: 'Na⁺', n: 2 }, { f: 'O²⁻', n: 1 }], 'Li₂O, Na₂O, K₂O, Na₂S, K₂S — КЧ 4 : 8 (подсветка аниона)', { hlRole: 'anion' }),
  lat('sphalerite', 'sphalerite', [{ f: 'Zn²⁺', n: 1 }, { f: 'S²⁻', n: 1 }], 'ZnS, AgI (сфалерит) — КЧ 4 : 4'),
  lat('wurtzite', 'wurtzite', [{ f: 'Zn²⁺', n: 1 }, { f: 'O²⁻', n: 1 }], 'ZnO, BeO (вюрцит) — КЧ 4 : 4'),
  lat('zncl2', 'zncl2', [{ f: 'Zn²⁺', n: 1 }, { f: 'Cl⁻', n: 2 }], 'ZnCl₂ (схема): каркас тетраэдров — КЧ 4 : 2'),
  lat('corundum', 'corundum', [{ f: 'Al³⁺', n: 2 }, { f: 'O²⁻', n: 3 }], 'Al₂O₃, Fe₂O₃, Cr₂O₃ (корунд) — КЧ 6 : 4'),
  lat('rutile', 'rutile', [{ f: 'Mn⁴⁺', n: 1 }, { f: 'O²⁻', n: 2 }], 'MnO₂ (рутил) — КЧ 6 : 3'),
  lat('nias', 'nias', [{ f: 'Fe²⁺', n: 1 }, { f: 'S²⁻', n: 1 }], 'FeS (тип NiAs / троилит) — КЧ 6 : 6'),
  lat('layer', 'layer', [{ f: 'Ca²⁺', n: 1 }, { f: 'OH⁻', n: 2 }], 'Ca(OH)₂, Mg(OH)₂, Fe(OH)₂, MgCl₂, PbI₂ — слои CdI₂, КЧ 6 : 3', { pitch: 0.3 }),
  lat('layerPbI2', 'layeredCdI2', [{ f: 'Pb²⁺', n: 1 }, { f: 'I⁻', n: 2 }], 'PbI₂: те же слои с одноатомным анионом', { pitch: 0.3 }),
  lat('layeredMX3', 'layeredMX3', [{ f: 'Fe³⁺', n: 1 }, { f: 'Cl⁻', n: 3 }], 'FeCl₃, AlCl₃, CrCl₃: слой без каждого третьего катиона — КЧ 6 : 2', { pitch: 0.3 }),
  lat('litharge', 'litharge', [{ f: 'Pb²⁺', n: 1 }, { f: 'O²⁻', n: 1 }], 'PbO (глёт): Pb²⁺ над и под сеткой O²⁻ — КЧ 4 : 4', { pitch: 0.5 }),
  lat('calcite', 'calcite', [{ f: 'Ca²⁺', n: 1 }, { f: 'CO₃²⁻', n: 1 }], 'CaCO₃ (кальцит): Ca²⁺ и плоские треугольники CO₃²⁻ — КЧ 6 : 6'),
  lat('barite', 'barite', [{ f: 'Ba²⁺', n: 1 }, { f: 'SO₄²⁻', n: 1 }], 'BaSO₄ (барит): у Ba²⁺ 12 атомов O семи тетраэдров SO₄²⁻'),
  lat('cuprite', 'cuprite', [{ f: 'Cu⁺', n: 2 }, { f: 'O²⁻', n: 1 }], 'Cu₂O, Ag₂O (куприт) — КЧ 2 : 4'),
  lat('tenorite', 'tenorite', [{ f: 'Cu²⁺', n: 1 }, { f: 'O²⁻', n: 1 }], 'CuO (тенорит, идеализация PtS): квадрат CuO₄ — КЧ 4 : 4'),
  lat('chainCuCl2', 'chainCuCl2', [{ f: 'Cu²⁺', n: 1 }, { f: 'Cl⁻', n: 2 }], 'CuCl₂: цепи квадратов CuCl₄ — КЧ 4 : 2'),
  lat('chainHgO', 'chainHgO', [{ f: 'Hg²⁺', n: 1 }, { f: 'O²⁻', n: 1 }], 'HgO: зигзаг-цепи –Hg–O– — КЧ 2 : 2'),
  lat('dimer', 'dimerM2X6', [{ f: 'Au³⁺', n: 1 }, { f: 'Cl⁻', n: 3 }], 'AuCl₃: димеры Au₂Cl₆ — у Au 4 соседа'),
  lat('spinel', 'spinel', [{ f: 'Fe²⁺', n: 1 }, { f: 'Fe³⁺', n: 2 }, { f: 'O²⁻', n: 4 }], 'Fe₃O₄, Mn₃O₄ → schema: Fe²⁺ : Fe³⁺ : O²⁻ = 1 : 2 : 4'),
  lat('schema11', 'schema', [{ f: 'K⁺', n: 1 }, { f: 'MnO₄⁻', n: 1 }], 'schema 1 : 1 — KMnO₄ (тетраэдр MnO₄⁻)'),
  lat('schema12', 'schema', [{ f: 'Ca²⁺', n: 1 }, { f: 'NO₃⁻', n: 2 }], 'schema 1 : 2 — Ca(NO₃)₂ (треугольник NO₃⁻)'),
  lat('schema21', 'schema', [{ f: 'Na⁺', n: 2 }, { f: 'SO₄²⁻', n: 1 }], 'schema 2 : 1 — Na₂SO₄ (в центре — анион)'),
  lat('schema23', 'schema', [{ f: 'Al³⁺', n: 2 }, { f: 'SO₄²⁻', n: 3 }], 'schema 2 : 3 — Al₂(SO₄)₃'),
  lat('schema32', 'schema', [{ f: 'Ca²⁺', n: 3 }, { f: 'PO₄³⁻', n: 2 }], 'schema 3 : 2 — Ca₃(PO₄)₂ (подсветка катиона)', { hlRole: 'cation' }),
  lat('schemaPyr', 'schema', [{ f: 'Na⁺', n: 2 }, { f: 'SO₃²⁻', n: 1 }], 'schema — Na₂SO₃ (пирамида SO₃²⁻)'),
  lat('schemaDimer', 'schema', [{ f: 'K⁺', n: 2 }, { f: 'Cr₂O₇²⁻', n: 1 }], 'schema — K₂Cr₂O₇ (два тетраэдра с мостиком)'),
  lat('schemaAcid', 'schema', [{ f: 'Na⁺', n: 1 }, { f: 'HCO₃⁻', n: 1 }], 'schema — NaHCO₃ (HCO₃⁻ с группой O–H)'),
  lat('schemaC2', 'schema', [{ f: 'Ca²⁺', n: 1 }, { f: 'C₂²⁻', n: 1 }], 'schema — CaC₂ (гантель [C≡C]²⁻)'),
  lat('schemaMix', 'schema', [{ f: 'Cu²⁺', n: 2 }, { f: 'OH⁻', n: 2 }, { f: 'CO₃²⁻', n: 1 }], 'schema — (CuOH)₂CO₃: два вида анионов'),
  lat('schemaNH4', 'schema', [{ f: 'NH₄⁺', n: 2 }, { f: 'SO₄²⁻', n: 1 }], 'schema — (NH₄)₂SO₄ (оба иона многоатомные)'),
  mol('molH2O', 'h2o', 'molecule3d: H₂O — угол 104,5° (справочный; карточка поправлена)'),
  mol('molNH3', 'nh3', 'molecule3d: NH₃ — пирамида, 107°'),
  mol('molSO2', 'so2', 'molecule3d: SO₂ — две S=O, 119°'),
  mol('molH2SO4', 'h2so4', 'molecule3d: H₂SO₄ — кратности schoolBondOrders'),
  mol('molP4O10', 'tb_p4o10', 'molecule3d: P₄O₁₀ — клетка'),
  gasView('gasCO2', 'co2', 'gas: CO₂ — 6 молекул вокруг главной, без наложений'),
  gasView('gasMix', 'tb_n2o4', 'gas: смесь N₂O₄ ⇄ NO₂', [{ model: 'tb_n2o4', n: 1 }, { model: 'no2', n: 2 }]),
  liq('liqH2O', 'h2o', true, 'liquid: вода — плотная группа, водородные связи пунктиром'),
  liq('liqBr2', 'tb_br2', false, 'liquid: бром — без водородных связей'),
  crystal('crI2', 'tb_i2', 'herringbone', 'molecularCrystal: I₂ «ёлочкой»'),
  crystal('crS8', 'tb_s8', 'stackedRings', 'molecularCrystal: S₈ — стопки колец'),
  crystal('crP4', 'tb_p4', 'spheres', 'molecularCrystal: P₄ — тетраэдры в узлах'),
  crystal('crP4O10', 'tb_p4o10', 'cages', 'molecularCrystal: P₄O₁₀ — клетки'),
  crystal('crH3PO4', 'h3po4', 'rows', 'molecularCrystal: H₃PO₄ — ряды'),
  custom('quartz', 'network · quartz', 'network: каркас SiO₂ — тетраэдры SiO₄ вершинами (1 → 3 → 7 → 9)', (S) => {
    const st = network(S)
    return { st, info: `Si ${st.counts.Si} · O ${st.counts.O} · Si–O–Si ${st.bridgeAngle.toFixed(1)}°`, count: (tl) => (tl < 0.4 ? 1 : tl < 0.8 ? 1 + 2 * lin(tl, 0.4, 0.7) : tl < 1.2 ? 3 + 4 * lin(tl, 0.8, 1.1) : 7 + 2 * lin(tl, 1.2, 1.4)) }
  }),
  custom('chainSi', 'chain · SiO₃²⁻', 'chain: силикат — цепь тетраэдров, Na⁺ рядом', (S) => ({ st: chain(S, { unit: 'SiO₄', links: 4, side: 'O⁻', cation: { f: 'Na⁺', n: 2 } }), count: (tl) => 1 + 3 * lin(tl, 0.2, 1.0) })),
  custom('chainCr', 'chain · CrO₃', 'chain: CrO₃ — цепь тетраэдров CrO₄ (две Cr=O)', (S) => ({ st: chain(S, { unit: 'CrO₄', links: 4 }), count: (tl) => 1 + 3 * lin(tl, 0.2, 1.0) })),
  custom('chainP', 'chain · (HPO₃)ₙ', 'chain: метафосфорная кислота — P=O и P–O–H', (S) => ({ st: chain(S, { unit: 'PO₄', links: 4, side: 'O–H' }), count: (tl) => 1 + 3 * lin(tl, 0.2, 1.0) })),
  custom('chainH2SiO3', 'chain · H₂SiO₃', 'chain: кремниевая кислота — по две O–H у звена', (S) => ({ st: chain(S, { unit: 'SiO₄', links: 3, side: 'O–H' }), count: (tl) => 1 + 2 * lin(tl, 0.2, 1.0) })),
  custom('layerV2O5', 'layer · V₂O₅', 'layer: V₂O₅ (схема) — пирамиды VO₅, общие рёбра и вершины', (S) => ({ st: layer(S), pitch: 0.95, count: (tl) => 1 + 11 * lin(tl, 0.1, 1.0) })),
  hyd('hydCu', 'CuSO₄·5H₂O', { cation: 'Cu²⁺', ions: [{ f: 'SO₄²⁻', n: 1 }], water: { n: 5, near: 4, shape: 'square' } }, 'hydrate: CuSO₄·5H₂O — 4 H₂O квадратом у Cu²⁺, пятая — у SO₄²⁻'),
  hyd('hydFe', 'FeSO₄·7H₂O', { cation: 'Fe²⁺', ions: [{ f: 'SO₄²⁻', n: 1 }], water: { n: 7, near: 6, shape: 'octahedron' } }, 'hydrate: FeSO₄·7H₂O — октаэдр Fe(H₂O)₆²⁺'),
  hyd('hydNa', 'Na₂SO₄·10H₂O', { cation: 'Na⁺', ions: [{ f: 'SO₄²⁻', n: 1 }], water: { n: 10, shape: 'pair' } }, 'hydrate: Na₂SO₄·10H₂O — два октаэдра с общим ребром'),
  hyd('hydMg', 'KCl·MgCl₂·6H₂O', { cation: 'Mg²⁺', ions: [{ f: 'K⁺', n: 1 }, { f: 'Cl⁻', n: 3 }], water: { n: 6, near: 6 } }, 'hydrate: карналлит — Mg(H₂O)₆²⁺, K⁺ и Cl⁻ снаружи'),
]

export const scenario: Scenario = {
  v: 1, id: '__gallery', formula: 'structures', name: L('Галерея структур'), cls: 'simple', archetype: '__gallery', intro: 0.6,
  equation: { text: '', cond: null }, reactants: [], products: [],
  steps: VIEWS.map((v) => ({ id: v.id, dur: DUR, title: L(v.title), text: L(v.text) })),
  unique: { beat: '__gallery', text: L('служебная галерея') },
}

const gallery: SceneGenerator = (S, _sc, T) => {
  const frames = VIEWS.map((v) => v.build(S))
  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const i = T.index(t)
      if (i >= 0) frames[i](T.local(t, VIEWS[i].id))
    },
  }
}
export default gallery
