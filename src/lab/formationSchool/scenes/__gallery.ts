// Служебная сцена: галерея финальных структур (structures/) — по очереди все виды, 3 с на вид, подпись вида внизу,
// счёт частиц, КЧ и вписывание (FIT) вверху. Не вещество каталога (id «__gallery»). Середина каждого шага — структура
// целиком с подсветкой «центр и его соседи». Проверка глазами:
//   node scripts/formation-school/render.mjs sheet __gallery [--theme dark] [--cols 4]
// Проверка в коде: у каждого вида в узком кадре 390 px экранный радиус шара не меньше FIT.minPx390 (≈ 5 px) — при
// сборке (все виды) и на каждом кадре узкого кадра (selftest).
import { clamp, lin, rich, seg, win } from '../engine'
import type { L10n, Scenario, SceneGenerator, Stage } from '../engine'
import {
  FIT, chain, gas, hydrate, ionicLattice, layer, liquid, mixture, molecularCrystal, molecule3d, network, speciesRow,
} from '../structures'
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
const pct = (x: number): string => `${Math.round(x * 100)} %`

// ---------------------------------------------------------------- виды
type LatOpts = Partial<IonicLatticeOpts> & { ox?: boolean; tags?: boolean }
const lat = (id: string, kind: string, ions: IonicLatticeOpts['ions'], text: string, o: LatOpts = {}): View => ({
  id, title: `ionicLattice · ${kind}`, text,
  build: (S) => {
    const st = ionicLattice(S, { kind, ions, ...o })
    const info = infoLabel(S), leg = S.label('', { fixed: true, ax: 0, size: 19 })
    const nC = st.parts.filter((p) => p.role === 'cation').length, nA = st.parts.length - nC
    const sp = st.species.map((s) => `${rich(s.f)} ${st.parts.filter((p) => p.f === s.f).length}`).join(' · ')
    const fi = st.fitInfo
    return (tl) => {
      const a = fade(tl)
      S.view.zoom = FIT.zoom
      st.pose({ ...st.turn(tl), a, grow: lin(tl, 0.05, 1.0), hl: hlAt(tl), ox: o.ox ? seg(tl, 0.9, 1.3) : 0, oxRole: 'cation', tags: o.tags ? 1 : undefined })
      leg.html = st.legend(S.theme) + (st.formulaNote ? `&nbsp;&nbsp;&nbsp;&nbsp;<b>${rich(st.formulaNote)}</b>` : ''); leg.x = 62; leg.y = 508; leg.a = a
      info.html = `${sp} · кат. ${nC}, ан. ${nA} · у центра соседей ${st.cnParts} (контактов ${st.cn}) · масштаб ${fi.scale.toFixed(2)}` +
        (fi.trimmed ? `, обрезано ${fi.trimmed}` : '') + ` · группа ${pct(fi.hlFrac)}`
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
      // каноническая поза модели: покачивание вокруг вертикали — форма и угол видны
      m.pose({ c: [0, 0.25, 0], ...m.turn(tl), a, angle: win(tl, 0.7, 1.1, 2.6, 2.85) })
      info.html = `${rich(m.model.f)} · атомов ${m.atoms.length} · связей ${m.bonds.length}` + (m.model.angle ? ` · угол ${m.model.angle.deg}°` : '')
      info.x = 640; info.y = 112; info.a = a
    }
  },
})
const gasView = (id: string, cid: string, text: string, o: { mix?: Array<{ model: string; n: number }>; associates?: 'zigzag' } = {}): View => ({
  id, title: `gas · ${cid}`, text,
  build: (S) => {
    const m = molecule3d(S, cid), g = gas(S, cid, { n: 6, mix: o.mix, associates: o.associates, seed: id.length * 7 })
    const info = infoLabel(S)
    return (tl) => {
      const a = fade(tl)
      S.view.zoom = FIT.gasZoom
      m.pose({ c: [0, 0.2, 0], yaw: 0.3 * Math.sin(tl * 0.8), pitch: 0.2, a })
      g.pose({ t: tl, a })
      info.html = `молекул вокруг главной: ${g.fliers.length} · масштаб фона ${g.sc.toFixed(2)}`; info.x = 640; info.y = 112; info.a = a
    }
  },
})
/** структура по своему виду (st.turn), масштаб st.fit; рост или счёт частиц; подсветка */
const fitPose = (st: Struct, S: Stage, tl: number, o: { count?: number; grow?: boolean; hl?: boolean; tags?: number } = {}): number => {
  const a = fade(tl)
  S.view.zoom = FIT.zoom
  st.pose({ ...st.turn(tl), a, grow: o.grow === false ? undefined : lin(tl, 0.05, 1.0), count: o.count, hl: o.hl === false ? 0 : hlAt(tl), tags: o.tags })
  return a
}
const crystal = (id: string, cid: string, packing: Packing, text: string): View => ({
  id, title: `molecularCrystal · ${packing}`, text,
  build: (S) => {
    const st = molecularCrystal(S, cid, { packing }), info = infoLabel(S)
    return (tl) => { info.a = fitPose(st, S, tl); info.html = `${rich(st.parts[0].f)} · молекул ${st.parts.length} · масштаб ${st.fit.toFixed(2)}`; info.x = 640; info.y = 112 }
  },
})
type Made = { st: Struct; info?: string; count?: (tl: number) => number; frame?: (tl: number, a: number) => void; legend?: () => string }
const custom = (id: string, title: string, text: string, make: (S: Stage) => Made): View => ({
  id, title, text,
  build: (S) => {
    const m = make(S), info = infoLabel(S), leg = S.label('', { fixed: true, ax: 0, size: 19 })
    return (tl) => {
      if (m.frame) { const a = fade(tl); m.frame(tl, a); info.a = a } else info.a = fitPose(m.st, S, tl, { count: m.count?.(tl), grow: !m.count })
      info.html = m.info ?? ''; info.x = 640; info.y = 112
      if (m.legend) { leg.html = m.legend(); leg.x = 62; leg.y = 508; leg.a = info.a }
    }
  },
})
const hyd = (id: string, f: string, o: HydrateOpts, text: string): View =>
  custom(id, `hydrate · ${f}`, text, (S) => {
    const st = hydrate(S, o)
    return {
      st, info: `${rich(f)} · воды ${st.waters.length} (${st.units} форм. ед.) · масштаб ${st.fit.toFixed(2)}`, legend: () => st.legend(S.theme),
      frame: (tl, a) => { S.view.zoom = FIT.zoom; st.pose({ ...st.turn(tl), a, embed: lin(tl, 0.1, 1.2), hl: win(tl, 1.9, 2.2, 2.6, 2.8) }) },
    }
  })
const liq = (id: string, cid: string, hb: boolean, text: string): View =>
  custom(id, `liquid · ${cid}`, text, (S) => {
    const st = liquid(S, cid, { hbonds: hb })
    return {
      st, info: `молекул ${st.parts.length}` + (hb ? ` · водородных связей ${st.bonds.filter((b) => b.kind === 'dash').length}` : '') + ` · масштаб ${st.fit.toFixed(2)}`,
      frame: (tl, a) => { S.view.zoom = FIT.zoom; st.poseAt(tl, { ...st.turn(tl), a }) },
    }
  })
/** многоатомные ионы отдельными частицами: форма, кратности, заряд справа сверху */
const ions = (id: string, list: string[], text: string, cols?: number): View =>
  custom(id, 'ion3d · ионы целиком', text, (S) => {
    const st = speciesRow(S, list, { gap: 0.8, cols })
    return {
      st, info: list.map((f) => rich(f)).join(' · '),
      frame: (tl, a) => { S.view.zoom = FIT.zoom; st.pose({ ...st.turn(tl), a, labels: 0, tags: 1 }) },
    }
  })

const VIEWS: View[] = [
  lat('rocksalt', 'rocksalt', [{ f: 'Na⁺', n: 1 }, { f: 'Cl⁻', n: 1 }], 'NaCl, MgO, CaO, KCl, KBr, KI, LiCl, CaS, BaO, FeO … — КЧ 6 : 6'),
  lat('pyrite', 'rocksalt', [{ f: 'Fe²⁺', n: 1 }, { f: 'S₂²⁻', n: 1 }], 'FeS₂: гантели [S–S]²⁻ в узлах типа NaCl, оси по четырём диагоналям куба'),
  lat('cac2', 'schema', [{ f: 'Ca²⁺', n: 1 }, { f: 'C₂²⁻', n: 1 }], 'CaC₂: тип NaCl, гантели [C≡C]²⁻ параллельны (тройная связь)'),
  lat('ko2', 'schema', [{ f: 'K⁺', n: 1 }, { f: 'O₂⁻', n: 1 }], 'KO₂: надпероксид O₂⁻ — кратность 1,5 (вторая линия бледная)'),
  lat('na2o2', 'schema', [{ f: 'Na⁺', n: 2 }, { f: 'O₂²⁻', n: 1 }], 'Na₂O₂, K₂O₂: пероксид [O–O]²⁻ — одна гантель на два катиона'),
  lat('hydride', 'rocksalt', [{ f: 'Na⁺', n: 1 }, { f: 'H⁻', n: 1 }], 'NaH, KH: H⁻ — анион в узлах типа NaCl'),
  lat('cscl', 'cscl', [{ f: 'NH₄⁺', n: 1 }, { f: 'Cl⁻', n: 1 }], 'NH₄Cl (тип CsCl): тетраэдры NH₄⁺, атомы H — к четырём из восьми Cl⁻; КЧ 8 : 8'),
  lat('fluorite', 'fluorite', [{ f: 'Ca²⁺', n: 1 }, { f: 'F⁻', n: 2 }], 'CaF₂: катионы ГЦК, анионы во всех тетраэдрических пустотах — КЧ 8 : 4'),
  lat('antifluorite', 'antifluorite', [{ f: 'Na⁺', n: 2 }, { f: 'O²⁻', n: 1 }], 'Li₂O, Na₂O, K₂O, Na₂S, K₂S — КЧ 4 : 8 (подсветка аниона)', { hlRole: 'anion' }),
  lat('sphalerite', 'sphalerite', [{ f: 'Zn²⁺', n: 1 }, { f: 'S²⁻', n: 1 }], 'ZnS, AgI (сфалерит) — КЧ 4 : 4'),
  lat('wurtzite', 'wurtzite', [{ f: 'Zn²⁺', n: 1 }, { f: 'O²⁻', n: 1 }], 'ZnO, BeO (вюрцит, ось c вертикально) — КЧ 4 : 4'),
  lat('zncl2', 'zncl2', [{ f: 'Zn²⁺', n: 1 }, { f: 'Cl⁻', n: 2 }], 'ZnCl₂ (схема): каркас тетраэдров — КЧ 4 : 2'),
  lat('corundum', 'corundum', [{ f: 'Al³⁺', n: 2 }, { f: 'O²⁻', n: 3 }], 'Al₂O₃, Fe₂O₃, Cr₂O₃ (корунд) — КЧ 6 : 4'),
  lat('rutile', 'rutile', [{ f: 'Mn⁴⁺', n: 1 }, { f: 'O²⁻', n: 2 }], 'MnO₂ (рутил) — КЧ 6 : 3'),
  lat('rutileCaCl2', 'rutile', [{ f: 'Ca²⁺', n: 1 }, { f: 'Cl⁻', n: 2 }], 'CaCl₂, CrCl₂ — тип рутила (слабо искажённый), КЧ 6 : 3'),
  lat('troilite', 'troilite', [{ f: 'Fe²⁺', n: 1 }, { f: 'S²⁻', n: 1 }], 'FeS (троилит, тип NiAs) — КЧ 6 : 6'),
  lat('layerOH', 'layeredCdI2', [{ f: 'Ca²⁺', n: 1 }, { f: 'OH⁻', n: 2 }], 'Ca(OH)₂, Mg(OH)₂, Fe(OH)₂ — слои CdI₂ лежат стопкой, H наружу; КЧ 6 : 3'),
  lat('layerPbI2', 'layeredCdI2', [{ f: 'Pb²⁺', n: 1 }, { f: 'I⁻', n: 2 }], 'PbI₂: те же слои с одноатомным анионом'),
  lat('layerCdCl2', 'layeredCdCl2', [{ f: 'Mg²⁺', n: 1 }, { f: 'Cl⁻', n: 2 }], 'MgCl₂, FeCl₂, MnCl₂ — слои типа CdCl₂, КЧ 6 : 3'),
  lat('layeredMX3', 'layeredMX3', [{ f: 'Fe³⁺', n: 1 }, { f: 'Cl⁻', n: 3 }], 'FeCl₃, AlCl₃, CrCl₃: слой без каждого третьего катиона — КЧ 6 : 2'),
  lat('litharge', 'litharge', [{ f: 'Pb²⁺', n: 1 }, { f: 'O²⁻', n: 1 }], 'PbO (глёт): Pb²⁺ над и под сеткой O²⁻ — КЧ 4 : 4'),
  lat('calcite', 'calcite', [{ f: 'Ca²⁺', n: 1 }, { f: 'CO₃²⁻', n: 1 }], 'CaCO₃ (кальцит): Ca²⁺ и плоские треугольники CO₃²⁻ — КЧ 6 : 6'),
  lat('barite', 'barite', [{ f: 'Ba²⁺', n: 1 }, { f: 'SO₄²⁻', n: 1 }], 'BaSO₄ (барит): у Ba²⁺ 12 атомов O семи тетраэдров SO₄²⁻'),
  lat('cuprite', 'cuprite', [{ f: 'Cu⁺', n: 2 }, { f: 'O²⁻', n: 1 }], 'Cu₂O, Ag₂O (куприт) — КЧ 2 : 4'),
  lat('tenorite', 'tenorite', [{ f: 'Cu²⁺', n: 1 }, { f: 'O²⁻', n: 1 }], 'CuO (тенорит, идеализация PtS): квадрат CuO₄ — КЧ 4 : 4'),
  lat('chainCuCl2', 'chainCuCl2', [{ f: 'Cu²⁺', n: 1 }, { f: 'Cl⁻', n: 2 }], 'CuCl₂: ленты квадратов CuCl₄ с общими рёбрами — КЧ 4 : 2 (покачивание)'),
  lat('chainHgO', 'chainHgO', [{ f: 'Hg²⁺', n: 1 }, { f: 'O²⁻', n: 1 }], 'HgO: плоские зигзаг-цепи –Hg–O– — КЧ 2 : 2 (покачивание)'),
  lat('dimer', 'dimerM2X6', [{ f: 'Au³⁺', n: 1 }, { f: 'Cl⁻', n: 3 }], 'AuCl₃: плоские димеры Au₂Cl₆ стопкой — у Au 4 соседа'),
  lat('spinel', 'spinel', [{ f: 'Fe²⁺', n: 1 }, { f: 'Fe³⁺', n: 2 }, { f: 'O²⁻', n: 4 }], 'Fe₃O₄, Mn₃O₄ = FeO·Fe₂O₃: Fe²⁺ : Fe³⁺ : O²⁻ = 1 : 2 : 4, чипы +2 / +3, O²⁻ — серый каркас', { ox: true }),
  lat('schema11', 'schema', [{ f: 'K⁺', n: 1 }, { f: 'MnO₄⁻', n: 1 }], 'schema 1 : 1 — KMnO₄ (тетраэдр MnO₄⁻, заряд справа сверху)', { tags: true }),
  lat('schema12', 'schema', [{ f: 'Ca²⁺', n: 1 }, { f: 'NO₃⁻', n: 2 }], 'schema 1 : 2 — Ca(NO₃)₂ (треугольник NO₃⁻)'),
  lat('schema13', 'schema', [{ f: 'Al³⁺', n: 1 }, { f: 'OH⁻', n: 3 }], 'schema 1 : 3 — Al(OH)₃, Fe(OH)₃, Al(NO₃)₃: в центре анион'),
  lat('schema31', 'schema', [{ f: 'Na⁺', n: 3 }, { f: 'PO₄³⁻', n: 1 }], 'schema 3 : 1 — Na₃PO₄, Ag₃PO₄ (тетраэдр PO₄³⁻)'),
  lat('schema21', 'schema', [{ f: 'Na⁺', n: 2 }, { f: 'SO₄²⁻', n: 1 }], 'schema 2 : 1 — Na₂SO₄ (в центре — анион)'),
  lat('schema23', 'schema', [{ f: 'Al³⁺', n: 2 }, { f: 'SO₄²⁻', n: 3 }], 'schema 2 : 3 — Al₂(SO₄)₃'),
  lat('schema32', 'schema', [{ f: 'Ca²⁺', n: 3 }, { f: 'PO₄³⁻', n: 2 }], 'schema 3 : 2 — Ca₃(PO₄)₂ (подсветка катиона)', { hlRole: 'cation' }),
  lat('schemaPyr', 'schema', [{ f: 'Na⁺', n: 2 }, { f: 'SO₃²⁻', n: 1 }], 'schema — Na₂SO₃ (пирамида SO₃²⁻)'),
  lat('schemaClO3', 'schema', [{ f: 'K⁺', n: 1 }, { f: 'ClO₃⁻', n: 1 }], 'schema — KClO₃ (пирамида ClO₃⁻)'),
  lat('schemaDimer', 'schema', [{ f: 'K⁺', n: 2 }, { f: 'Cr₂O₇²⁻', n: 1 }], 'schema — K₂Cr₂O₇ (два тетраэдра с мостиком)'),
  lat('schemaAcid', 'schema', [{ f: 'Na⁺', n: 1 }, { f: 'HCO₃⁻', n: 1 }], 'schema — NaHCO₃ (HCO₃⁻ с группой O–H)'),
  lat('schemaMix', 'schema', [{ f: 'Cu²⁺', n: 2 }, { f: 'OH⁻', n: 2 }, { f: 'CO₃²⁻', n: 1 }], 'schema — (CuOH)₂CO₃: два вида анионов'),
  lat('schemaNH4', 'schema', [{ f: 'NH₄⁺', n: 2 }, { f: 'SO₄²⁻', n: 1 }], 'schema — (NH₄)₂SO₄ (оба иона многоатомные)'),
  ions('ions1', ['O₂²⁻', 'O₂⁻', 'S₂²⁻', 'C₂²⁻'], 'гантели: пероксид [O–O]²⁻, надпероксид O₂⁻ (кратность 1,5), [S–S]²⁻, [C≡C]²⁻'),
  ions('ions2', ['CO₃²⁻', 'NO₃⁻', 'SO₃²⁻', 'ClO₃⁻'], 'треугольники CO₃²⁻, NO₃⁻ и пирамиды SO₃²⁻, ClO₃⁻ (неподелённая пара у центра)'),
  ions('ions3', ['SO₄²⁻', 'PO₄³⁻', 'CrO₄²⁻', 'ClO₄⁻', 'MnO₄⁻', 'NH₄⁺'], 'тетраэдры SO₄²⁻, PO₄³⁻, CrO₄²⁻, ClO₄⁻, MnO₄⁻ и катион NH₄⁺', 3),
  custom('mixture', 'mixture · KCl·NaCl', 'сильвинит: два зерна типа NaCl (K⁺ крупнее Na⁺), граница зёрен подсвечена', (S) => {
    const st = mixture(S, { parts: [{ f: 'KCl' }, { f: 'NaCl' }] })
    return {
      st, info: `зёрна ${st.grainF.join(' и ')} · ионов ${st.parts.length} · на границе ${st.boundary.length} · масштаб ${st.fit.toFixed(2)}`, legend: () => st.legend(S.theme),
      frame: (tl, a) => { S.view.zoom = FIT.zoom; st.pose({ ...st.turn(tl), a, grow: lin(tl, 0.05, 0.9), join: seg(tl, 0.6, 1.4), boundary: win(tl, 1.4, 1.8, 2.6, 2.8) }) },
    }
  }),
  mol('molH2O', 'h2o', 'molecule3d: H₂O — угол 104,5° (справочный; карточка поправлена)'),
  mol('molNH3', 'nh3', 'molecule3d: NH₃ — пирамида, 107°'),
  mol('molSO2', 'so2', 'molecule3d: SO₂ — две S=O, 119°'),
  mol('molH2SO4', 'h2so4', 'molecule3d: H₂SO₄ — кратности schoolBondOrders'),
  mol('molP4O10', 'tb_p4o10', 'molecule3d: P₄O₁₀ — клетка'),
  gasView('gasCO2', 'co2', 'gas: CO₂ — 6 молекул вокруг главной, без наложений'),
  gasView('gasMix', 'tb_n2o4', 'gas: смесь N₂O₄ ⇄ NO₂', { mix: [{ model: 'tb_n2o4', n: 1 }, { model: 'no2', n: 2 }] }),
  gasView('gasHF', 'hf', 'gas: HF — ассоциаты (HF)₃ зигзагом, водородные связи пунктиром', { associates: 'zigzag' }),
  gasView('gasSiF4', 'tb_sif4', 'gas: SiF₄ — крупные молекулы фона чуть мельче'),
  liq('liqH2O', 'h2o', true, 'liquid: вода — плотная группа, водородные связи пунктиром'),
  liq('liqBr2', 'tb_br2', false, 'liquid: бром — без водородных связей'),
  liq('liqH2SO4', 'h2so4', false, 'liquid: крупные молекулы — меньше молекул, шары не мельче 0,32'),
  crystal('crI2', 'tb_i2', 'herringbone', 'molecularCrystal: I₂ «ёлочкой»'),
  crystal('crS8', 'tb_s8', 'stackedRings', 'molecularCrystal: S₈ — стопки колец'),
  crystal('crP4', 'tb_p4', 'spheres', 'molecularCrystal: P₄ — тетраэдры в узлах'),
  crystal('crP4O10', 'tb_p4o10', 'cages', 'molecularCrystal: P₄O₁₀ — 3–4 клетки крупно (ряд и ряд позади)'),
  crystal('crH3PO4', 'h3po4', 'rows', 'molecularCrystal: H₃PO₄ — 3–4 молекулы крупно'),
  custom('quartz', 'network · quartz', 'network: каркас SiO₂ — тетраэдры SiO₄ вершинами (1 → 3 → 7 → 9)', (S) => {
    const st = network(S)
    return { st, info: `Si ${st.counts.Si} · O ${st.counts.O} · Si–O–Si ${st.bridgeAngle.toFixed(1)}° · масштаб ${st.fit.toFixed(2)}`, count: (tl) => (tl < 0.4 ? 1 : tl < 0.8 ? 1 + 2 * lin(tl, 0.4, 0.7) : tl < 1.2 ? 3 + 4 * lin(tl, 0.8, 1.1) : 7 + 2 * lin(tl, 1.2, 1.4)) }
  }),
  custom('chainSi', 'chain · SiO₃²⁻', 'chain: метасиликат Na₂SiO₃ — цепь тетраэдров, Na⁺ рядом (SiO₃²⁻ — не отдельный ион)', (S) => ({ st: chain(S, { unit: 'SiO₄', links: 3, side: 'O⁻', cation: { f: 'Na⁺', n: 2 } }), count: (tl) => 1 + 2 * lin(tl, 0.2, 1.0) })),
  custom('chainCr', 'chain · CrO₃', 'chain: CrO₃ — цепь тетраэдров CrO₄ (две Cr=O)', (S) => ({ st: chain(S, { unit: 'CrO₄', links: 4 }), count: (tl) => 1 + 3 * lin(tl, 0.2, 1.0) })),
  custom('chainP', 'chain · (HPO₃)ₙ', 'chain: метафосфорная кислота — P=O и P–O–H', (S) => ({ st: chain(S, { unit: 'PO₄', links: 4, side: 'O–H' }), count: (tl) => 1 + 3 * lin(tl, 0.2, 1.0) })),
  custom('chainH2SiO3', 'chain · H₂SiO₃', 'chain: кремниевая кислота — по две O–H у звена', (S) => ({ st: chain(S, { unit: 'SiO₄', links: 3, side: 'O–H' }), count: (tl) => 1 + 2 * lin(tl, 0.2, 1.0) })),
  custom('layerV2O5', 'layer · V₂O₅', 'layer: V₂O₅ (схема) — пирамиды VO₅, общие рёбра и вершины', (S) => ({ st: layer(S), count: (tl) => 1 + 11 * lin(tl, 0.1, 1.0) })),
  hyd('hydCu', 'CuSO₄·5H₂O', { cation: 'Cu²⁺', ions: [{ f: 'SO₄²⁻', n: 1 }], water: { n: 5, near: 4, shape: 'square' } }, 'hydrate: CuSO₄·5H₂O — 4 H₂O квадратом у Cu²⁺, пятая — у SO₄²⁻'),
  hyd('hydFe', 'FeSO₄·7H₂O', { cation: 'Fe²⁺', ions: [{ f: 'SO₄²⁻', n: 1 }], water: { n: 7, near: 6, shape: 'octahedron' } }, 'hydrate: FeSO₄·7H₂O — октаэдр Fe(H₂O)₆²⁺'),
  hyd('hydNa', 'Na₂SO₄·10H₂O', { cation: 'Na⁺', ions: [{ f: 'SO₄²⁻', n: 1 }], water: { n: 10, shape: 'pair' } }, 'hydrate: Na₂SO₄·10H₂O — два октаэдра с общим ребром'),
  hyd('hydMg', 'KCl·MgCl₂·6H₂O', { cation: 'Mg²⁺', ions: [{ f: 'K⁺', n: 1 }, { f: 'Cl⁻', n: 3 }], water: { n: 6, near: 6 } }, 'hydrate: карналлит — Mg(H₂O)₆²⁺, K⁺ и Cl⁻ снаружи'),
  hyd('hydGyps', 'CaSO₄·2H₂O', { cation: 'Ca²⁺', ions: [{ f: 'SO₄²⁻', n: 1 }], water: { n: 2, shape: 'layers' } }, 'hydrate: гипс — слой Ca²⁺/SO₄²⁻, вода над и под слоем'),
]

export const scenario: Scenario = {
  v: 1, id: '__gallery', formula: 'structures', name: L('Галерея структур'), cls: 'simple', archetype: '__gallery', intro: 0.6,
  equation: { text: '', cond: null }, reactants: [], products: [],
  steps: VIEWS.map((v) => ({ id: v.id, dur: DUR, title: L(v.title), text: L(v.text) })),
  unique: { beat: '__gallery', text: L('служебная галерея') },
}

/** наименьший экранный радиус видимых шаров (a > 0,5) в кадре шириной w px при zoom сцены */
const minPx = (S: Stage, w: number): number => {
  let m = Infinity
  for (const at of S.atoms) if (at.a > 0.5) m = Math.min(m, at.r * S.view.zoom * (w / 20))
  return m
}

const gallery: SceneGenerator = (S, _sc, T) => {
  const frames = VIEWS.map((v) => v.build(S))
  // узкий кадр 390 px: у каждого вида в середине показа шар не мельче FIT.minPx390
  const small: string[] = []
  VIEWS.forEach((v, i) => {
    S.reset(); frames[i](DUR / 2)
    const px = minPx(S, 390)
    if (px < FIT.minPx390) small.push(`${v.id} ${px.toFixed(2)} px`)
  })
  S.reset()
  console.assert(!small.length, `__gallery: в кадре 390 px шары мельче ${FIT.minPx390} px:`, small.join(', '))
  return {
    duration: T.total,
    steps: T.steps,
    frame(t) {
      const i = T.index(t)
      if (i < 0) return
      frames[i](T.local(t, VIEWS[i].id))
      // кадр уже узкого (телефон): живая проверка экранного радиуса
      if (S.W < 760) {
        const px = minPx(S, S.W) * (390 / S.W)
        console.assert(px >= FIT.minPx390 || px === Infinity, `__gallery ${VIEWS[i].id}: в узком кадре шар ${px.toFixed(2)} px < ${FIT.minPx390}`)
      }
    },
  }
}
export default gallery
