// Правила и решения плана «Как образуется» (школьный стиль) — вторая половина исходных данных сборщика.
// Запуск: npx tsx scripts/formation-school/plan/build.mts [--check]. Здесь всё, что не «строка на вещество»:
// замены путей, решётки, сноски, условия над стрелкой, таблица диссоциации для ионных уравнений,
// скелеты архетипов (→ skeletons.json) и запреты терминов (→ terms.json).

// ───────── 1. Пути, заменённые решением главного агента 03.12.2026 (formationScripts.ts с ними уже синхронизирован — встройка в сайт 483739ce, 14.12.2026)
export const ROUTES = {
  n2o5: { route: '2HNO₃ + P₂O₅ → N₂O₅ + 2HPO₃', routeKind: 'dehydration', special: 'P₂O₅ отнимает воду у двух молекул HNO₃ (2HNO₃ − H₂O): O₂N–O–NO₂ — два плоских треугольника NO₂ через мостиковый O; в кристалле — NO₂⁺NO₃⁻ (сказать честно одной строкой).' },
  salt_nh4_cr2o7: { route: '2NH₃ + 2CrO₃ + H₂O → (NH₄)₂Cr₂O₇', routeKind: 'protonTransfer', special: 'CrO₃ с водой даёт двухромовую кислоту H₂Cr₂O₇; два NH₃ принимают по H⁺ (донорно-акцепторная связь) → 2NH₄⁺ и Cr₂O₇²⁻ (два тетраэдра с мостиком Cr–O–Cr); оранжевые кристаллы.' },
  salt_pb_i: { route: 'Pb(NO₃)₂ + 2KI → PbI₂ + 2KNO₃', routeKind: 'exchange', special: 'обмен Pb²⁺ + 2I⁻ → жёлтый осадок; при перекристаллизации из горячей воды — золотистые чешуйки («золотой дождь»).' },
  salt_pb_cl: { route: 'Pb(NO₃)₂ + 2NaCl → PbCl₂ + 2NaNO₃', routeKind: 'exchange', special: 'обмен Pb²⁺ + 2Cl⁻ → белый осадок; малорастворим, в горячей воде растворяется.' },
}

// ───────── 2. Решётки и координационные числа (правило: lattice "schema" ⇒ cn [null, null])
export const LATTICE = {
  salt_ca_cl: { lattice: 'rutile', cn: [6, 3], source: 'искажённый рутил, Ca²⁺ 6 : Cl⁻ 3 (показываем упрощённо как рутил)' },
  tb_crcl2: { lattice: 'rutile', cn: [6, 3], source: 'искажённый рутил, Cr²⁺ 6 : Cl⁻ 3 (показываем упрощённо как рутил)' },
  ca_oh_2: { lattice: 'layeredCdI2', cn: [6, 3], source: 'слои (тип CdI₂): слой Ca²⁺ между двумя слоями OH⁻; в ионе OH⁻ связь O–H ковалентная полярная' },
  mg_oh_2: { lattice: 'layeredCdI2', cn: [6, 3], source: 'слои (тип CdI₂): слой Mg²⁺ между двумя слоями OH⁻; в ионе OH⁻ связь O–H ковалентная полярная' },
  fe_oh_2: { lattice: 'layeredCdI2', cn: [6, 3], source: 'слои (тип CdI₂): слой Fe²⁺ между двумя слоями OH⁻; в ионе OH⁻ связь O–H ковалентная полярная' },
}

// ───────── 3. Честные сноски (RU; сценарист переводит и ставит в notes сценария на нужные шаги)
export const NOTES = {
  fe2o3: ['Так идёт прокаливание порошка железа на воздухе; в чистом кислороде железо сгорает до Fe₃O₄'],
  salt_cu_s: ['При сильном нагреве получается в основном Cu₂S; CuS чаще осаждают из раствора'],
  tb_ag3po4: ['Осадок растворяется в сильных кислотах; в лаборатории берут раствор фосфата'],
  tb_cro: ['Упрощённая запись: нагревание без воздуха, в инертной атмосфере'],
  tb_k2o2: ['При недостатке кислорода; в избытке O₂ калий сгорает до KO₂'],
  salt_pb_cl: ['PbCl₂ малорастворим: в горячей воде осадок растворяется'],
  salt_ca_cl: ['Упрощённо: настоящая решётка — искажённый рутил'],
  tb_crcl2: ['Упрощённо: настоящая решётка — искажённый рутил'],
  n2o5: ['В кристалле N₂O₅ состоит из ионов NO₂⁺ и NO₃⁻; молекула с мостиком — в газе'],
  tb_o3: ['Реакция идёт в электрическом разряде: в грозу и в озонаторе'],
  no: ['Реакция идёт только при очень высокой температуре — например, в разряде молнии'],
  salt_ag_no3: ['Азотная кислота концентрированная'],
  salt_zn_no3: ['Азотная кислота разбавленная'],
  tb_kclo: ['Раствор щёлочи холодный; в горячем растворе получается KClO₃'],
}

// ───────── 4. Принятые решения по путям — заменяют пометку «путь:» в flags
const KEEP = 'решение 03.12: путь учебника оставлен, честная сноска — в notes'
export const DECISIONS = {
  n2o5: 'решение 03.12: путь заменён на 2HNO₃ + P₂O₅ → N₂O₅ + 2HPO₃ (dehydration, как tb_cl2o7); прежний 4NO₂ + O₂ химически неверен',
  salt_nh4_cr2o7: 'решение 03.12: путь заменён на 2NH₃ + 2CrO₃ + H₂O → (NH₄)₂Cr₂O₇ (protonTransfer); прежний обмен K₂Cr₂O₇ + NH₄Cl до конца не идёт',
  salt_pb_i: 'решение 03.12: путь заменён на обмен Pb(NO₃)₂ + 2KI → PbI₂↓ + 2KNO₃ (exchangeSolution; Kimyo 11, § 10)',
  salt_pb_cl: 'решение 03.12: путь заменён на обмен Pb(NO₃)₂ + 2NaCl → PbCl₂↓ + 2NaNO₃ (exchangeSolution)',
  salt_ba_so4: 'решение 03.12: остаётся нейтрализация Ba(OH)₂ + H₂SO₄ («лампочка гаснет»): вода и осадок сразу, variant neutral-precip, без выпаривания',
  fe2o3: KEEP + '; условие «t°», горение с искрами не показывать (оно у fe3o4)',
  salt_cu_s: KEEP,
  tb_ag3po4: KEEP,
  tb_cro: KEEP,
  tb_k2o2: KEEP + '; у tb_ko2 — «в избытке O₂»',
}

// ───────── 5. Условия над стрелкой (только нейтральные к языку: t°, катализатор, температура). Нет в таблице — null.
const T = ('co2 hcl h2o so2 co h2s no p2o5 hbr hi tb_cs2 tb_p4o10 sio2 tb_v2o5 ' +
  'cuo cao salt_ca_cl al2o3 salt_fe3_cl fe2o3 salt_zn_cl zno salt_al_cl mgo salt_cu_cl salt_ba_cl fe3o4 salt_mg_cl salt_fe2_s tb_cah2 tb_nah cr2o3 salt_na_s li2o na2o2 ' +
  'salt_mn_cl salt_zn_s salt_cu_s salt_al_s salt_pb_s pbo tb_k2o2 salt_k_s tb_aucl3 salt_ca_s tb_hgo salt_cr_cl tb_al4c3 tb_kh tb_beo tb_cu2s tb_ca3p2 tb_ko2 ' +
  'tb_cac2 na2o fes2 k2o salt_k_clo3 tb_bao2 salt_na_sio3 salt_ca_sio3 tb_naalo2 tb_na2zno2 h3po4 feo tb_cro tb_mno ' +
  'mno2 bao tb_k2mno4 n2o salt_na_no2 salt_k_no2').split(/\s+/)
export const COND = {
  ...Object.fromEntries(T.map((id) => [id, 't°'])),
  nh3: 'Fe, t°, p',
  so3: 'V₂O₅, t°',
  tb_h4p2o7: '200 °C',
  cu2o: '1100 °C',
  tb_mn3o4: '> 900 °C',
  tb_mn2o3: '~550 °C',
}

// ───────── 6. Ионные уравнения
// Где реакция идёт в растворе (нужны ionicFull / ionicNet): архетип → варианты (true — все варианты).
export const IN_SOLUTION = {
  exchangeSolution: { except: ['volatile-acid', 'acid-anhydride', 'acid-anhydride-chain'] },
  neutralization: true,
  redox: { only: ['metal-acid', 'metal-water', 'metal-water-2e', 'metal-hno3-conc', 'metal-hno3-dilute', 'ion-oxidation', 'disproportionation-hot', 'disproportionation-cold', 'disproportionation-water', 'peroxide-reducer'] },
  oxideToSalt: { only: ['oxide-acid', 'hydroxide-1-to-center', 'hydroxide-2-to-center', 'carbonate-co2-water'] },
  protonTransfer: { only: ['solution-1', 'solution-2', 'solution-2of3', 'via-carbonic', 'via-chromic'] },
}
// Сильные электролиты в растворе: формула → ионы на одну формульную единицу.
const d = (...ions) => ions.map((x) => (Array.isArray(x) ? x : [x, 1]))
export const DISS = {
  // щёлочи (Ca(OH)₂ как реагент — известковая вода)
  'NaOH': d('Na⁺', 'OH⁻'), 'KOH': d('K⁺', 'OH⁻'), 'LiOH': d('Li⁺', 'OH⁻'), 'Ba(OH)₂': d('Ba²⁺', ['OH⁻', 2]), 'Ca(OH)₂': d('Ca²⁺', ['OH⁻', 2]),
  // сильные кислоты
  'HCl': d('H⁺', 'Cl⁻'), 'HBr': d('H⁺', 'Br⁻'), 'HNO₃': d('H⁺', 'NO₃⁻'), 'H₂SO₄': d(['H⁺', 2], 'SO₄²⁻'), 'HMnO₄': d('H⁺', 'MnO₄⁻'), 'HClO₃': d('H⁺', 'ClO₃⁻'),
  // соли натрия, калия, аммония
  'NaCl': d('Na⁺', 'Cl⁻'), 'KCl': d('K⁺', 'Cl⁻'), 'NaBr': d('Na⁺', 'Br⁻'), 'KBr': d('K⁺', 'Br⁻'), 'KI': d('K⁺', 'I⁻'),
  'NaNO₃': d('Na⁺', 'NO₃⁻'), 'KNO₃': d('K⁺', 'NO₃⁻'), 'NaNO₂': d('Na⁺', 'NO₂⁻'), 'Na₂SO₄': d(['Na⁺', 2], 'SO₄²⁻'), 'K₂SO₄': d(['K⁺', 2], 'SO₄²⁻'),
  'Na₂SO₃': d(['Na⁺', 2], 'SO₃²⁻'), 'K₂SO₃': d(['K⁺', 2], 'SO₃²⁻'), 'Na₂CO₃': d(['Na⁺', 2], 'CO₃²⁻'), 'K₂CO₃': d(['K⁺', 2], 'CO₃²⁻'), 'NaHCO₃': d('Na⁺', 'HCO₃⁻'),
  'Na₃PO₄': d(['Na⁺', 3], 'PO₄³⁻'), 'Na₂SiO₃': d(['Na⁺', 2], 'SiO₃²⁻'), 'K₂CrO₄': d(['K⁺', 2], 'CrO₄²⁻'), 'K₂Cr₂O₇': d(['K⁺', 2], 'Cr₂O₇²⁻'),
  'KMnO₄': d('K⁺', 'MnO₄⁻'), 'K₂MnO₄': d(['K⁺', 2], 'MnO₄²⁻'), 'KClO₃': d('K⁺', 'ClO₃⁻'), 'KClO': d('K⁺', 'ClO⁻'), 'NaClO₂': d('Na⁺', 'ClO₂⁻'),
  'Na₂[Zn(OH)₄]': d(['Na⁺', 2], '[Zn(OH)₄]²⁻'),
  'NH₄NO₃': d('NH₄⁺', 'NO₃⁻'), '(NH₄)₂SO₄': d(['NH₄⁺', 2], 'SO₄²⁻'), '(NH₄)₂CO₃': d(['NH₄⁺', 2], 'CO₃²⁻'), '(NH₄)₂HPO₄': d(['NH₄⁺', 2], 'HPO₄²⁻'), '(NH₄)₂Cr₂O₇': d(['NH₄⁺', 2], 'Cr₂O₇²⁻'),
  // остальные растворимые соли
  'CuSO₄': d('Cu²⁺', 'SO₄²⁻'), 'ZnSO₄': d('Zn²⁺', 'SO₄²⁻'), 'FeSO₄': d('Fe²⁺', 'SO₄²⁻'), 'MgSO₄': d('Mg²⁺', 'SO₄²⁻'), 'MnSO₄': d('Mn²⁺', 'SO₄²⁻'),
  'Al₂(SO₄)₃': d(['Al³⁺', 2], ['SO₄²⁻', 3]), 'Fe₂(SO₄)₃': d(['Fe³⁺', 2], ['SO₄²⁻', 3]), 'Cr₂(SO₄)₃': d(['Cr³⁺', 2], ['SO₄²⁻', 3]),
  'AlCl₃': d('Al³⁺', ['Cl⁻', 3]), 'FeCl₃': d('Fe³⁺', ['Cl⁻', 3]), 'CrCl₃': d('Cr³⁺', ['Cl⁻', 3]), 'FeCl₂': d('Fe²⁺', ['Cl⁻', 2]), 'CrCl₂': d('Cr²⁺', ['Cl⁻', 2]), 'MgCl₂': d('Mg²⁺', ['Cl⁻', 2]),
  'AgNO₃': d('Ag⁺', 'NO₃⁻'), 'Ca(NO₃)₂': d('Ca²⁺', ['NO₃⁻', 2]), 'Ba(NO₃)₂': d('Ba²⁺', ['NO₃⁻', 2]), 'Pb(NO₃)₂': d('Pb²⁺', ['NO₃⁻', 2]), 'Cu(NO₃)₂': d('Cu²⁺', ['NO₃⁻', 2]),
  'Zn(NO₃)₂': d('Zn²⁺', ['NO₃⁻', 2]), 'Fe(NO₃)₂': d('Fe²⁺', ['NO₃⁻', 2]), 'Al(NO₃)₃': d('Al³⁺', ['NO₃⁻', 3]), 'Fe(NO₃)₃': d('Fe³⁺', ['NO₃⁻', 3]),
  'Ba(MnO₄)₂': d('Ba²⁺', ['MnO₄⁻', 2]), 'Ba(ClO₃)₂': d('Ba²⁺', ['ClO₃⁻', 2]), 'Ca(HCO₃)₂': d('Ca²⁺', ['HCO₃⁻', 2]), 'Ca(H₂PO₄)₂': d('Ca²⁺', ['H₂PO₄⁻', 2]),
}
// Что в ионном уравнении остаётся формулой (не распадается на ионы): слабые электролиты, газы, осадки, твёрдые вещества, вода.
export const MOLECULAR = ('H₂O H₂O₂ H₃PO₄ HNO₂ H₂SiO₃ HClO CO₂ SO₂ NH₃ CrO₃ ClO₂ Cl₂ O₂ H₂ NO NO₂ SiH₄ ' +
  'Fe Mg Cr Zn Ag K Li Ba Na₂O₂ Mg₂Si CuO ZnO MnO PbO CaCO₃ BaCO₃ ' +
  'Cu(OH)₂ Al(OH)₃ Fe(OH)₃ Fe(OH)₂ Zn(OH)₂ Mg(OH)₂ Cr(OH)₂ Cr(OH)₃ AgCl AgBr AgI Ag₂O BaSO₄ CaSO₄ Ca₃(PO₄)₂ CaHPO₄ MgCO₃ (CuOH)₂CO₃ Ag₃PO₄ Mg₃(PO₄)₂ PbI₂ PbCl₂').split(/\s+/)
// Осадки (↓ у продукта реакции в растворе) и газы (↑ у продукта, если реагенты — раствор или твёрдое вещество).
export const PRECIPITATES = 'Cu(OH)₂ Al(OH)₃ Fe(OH)₃ Fe(OH)₂ Zn(OH)₂ Mg(OH)₂ Cr(OH)₂ Cr(OH)₃ AgCl AgBr AgI Ag₂O BaSO₄ CaSO₄ Ca₃(PO₄)₂ CaHPO₄ MgCO₃ (CuOH)₂CO₃ Ag₃PO₄ Mg₃(PO₄)₂ PbI₂ PbCl₂ H₂SiO₃'.split(/\s+/)
export const GASES = 'H₂ CO₂ NO NO₂ SiH₄ O₂ PH₃ N₂O CO'.split(/\s+/)
// ↑ вне растворов: разложение твёрдых веществ и реакции с твёрдыми реагентами.
export const GAS_MARK_IDS = 'mno2 cu2o bao tb_mn3o4 tb_mn2o3 tb_k2mno4 n2o salt_na_no2 salt_k_no2 tb_cac2 tb_ph3'.split(/\s+/)
// Ручные ионные уравнения (где школьная запись отличается от автоматической).
export const IONIC_MANUAL = {
  // первая ступень: ион HSO₄⁻ остаётся целым — в этом и смысл кислой соли
  tb_nahso4: { ionicFull: 'Na⁺ + OH⁻ + H⁺ + HSO₄⁻ → Na⁺ + HSO₄⁻ + H₂O', ionicNet: 'H⁺ + OH⁻ → H₂O' },
}

// ───────── 7. Скелеты архетипов (director.md § 3) → skeletons.json
// durBy: «variant:<имя>» — точный вариант из plan.json; «e:2», «e>=3», «e>4» — число электронов (focus.electrons);
// «pairs>=4» — число общих пар в молекуле; «protons>=3» — число переходящих H⁺ (focus.protons).
const st = (id, dur, extra = {}) => ({ id, dur, optional: false, ...extra })
export const SKELETONS = {
  simpleFromAtoms: {
    steps: [st('atom', 5.8), st('meet', 5.5), st('pair', 6.0, { durBy: { 'variant:diatomic-double': 7.0, 'variant:diatomic-triple': 7.0, 'variant:tetrahedron': 7.5, 'variant:crown-ring': 7.5 }, note: 'пары образуются по одной: чем больше пар/связей, тем длиннее шаг; здесь загораются стрелка и продукт уравнения' }), st('nonpolar', 5.0, { note: 'у P₄, S₈, O₃ — тот же id, по смыслу «Форма»' }), st('molecule', 5.5), st('final', 6.0)],
    focusRequired: ['atom', 'unpaired', 'lonePairs', 'bonds', 'shape'], focusOptional: ['angle', 'donor', 'from'],
    finalKinds: ['gas', 'liquid', 'molecularCrystal'],
  },
  covalentFromElements: {
    steps: [st('reactants', 5.8), st('shells', 6.0), st('pairs', 6.5, { durBy: { 'pairs>=4': 7.5 }, note: 'pairs>=4 — в молекуле четыре общие пары и больше; здесь загораются стрелка и продукт' }), st('polar', 5.0), st('shape', 6.5, { note: 'допустимо 6,0–7,0' }), st('final', 6.0)],
    focusRequired: ['center', 'ligands', 'sources', 'pairs', 'shift', 'lonePairs', 'shape', 'dipole'], focusOptional: ['excitation', 'angle', 'oddElectron'],
    finalKinds: ['gas', 'liquid', 'molecularCrystal'],
  },
  ionicFromElements: {
    steps: [st('reactants', 5.8), st('shells', 6.0), st('transfer', 6.0, { durBy: { 'e:2': 7.0, 'e>=3': 8.0 }, note: 'e — focus.electrons на формульную единицу; 8,0 также при трёх и более атомах в формульной единице' }), st('ions', 5.5, { note: 'здесь загораются стрелка и продукт' }), st('lattice', 7.0), st('final', 5.5)],
    focusRequired: ['metal', 'nonmetal', 'electrons', 'halfReactions', 'dEN'], focusOptional: ['extraCations', 'covalentNote', 'metalSource'],
    finalKinds: ['ionicLattice'],
  },
  exchangeSolution: {
    steps: [st('solutions', 5.5), st('ions', 6.0), st('meet', 6.5), st('sign', 5.5, { note: 'здесь загораются стрелка и продукт' }), { id: 'net', dur: 5.0, optional: true, note: 'пропускается, если в plan.json ionicNet = null (твёрдая соль + конц. кислота); тогда structure длиннее' }, st('structure', 6.0), st('final', 5.5)],
    focusRequired: ['solutions', 'meet', 'spectators', 'sign', 'product'], focusOptional: ['byproducts', 'ionicFull', 'ionicNet', 'mechanism', 'after', 'pre', 'intermediate', 'product.polarity'],
    finalKinds: ['ionicLattice', 'solution', 'liquid', 'gas', 'chain'],
  },
  neutralization: {
    steps: [st('reactants', 5.5), st('ions', 6.0), st('proton', 6.5, { durBy: { 'protons>=3': 7.5 }, note: 'protons — focus.protons; здесь загораются стрелка и продукт' }), st('salt', 5.0), st('crystal', 6.5), st('final', 5.5)],
    focusRequired: ['acid', 'base', 'protons', 'salt', 'isolate', 'ionicNet'], focusOptional: ['stepwise', 'remainsH', 'indicator', 'solutionTint', 'salt.bulb', 'salt.habit', 'base.suspension'],
    finalKinds: ['ionicLattice'],
  },
  redox: {
    steps: [st('reactants', 5.5), st('states', 5.5), st('balance', 6.5), st('transfer', 6.5, { durBy: { 'e>4': 8.0 }, note: 'e — focus.electrons по балансу уравнения сцены' }), st('products', 6.0, { note: 'здесь загораются стрелка и продукт' }), st('final', 5.5)],
    focusRequired: ['pattern', 'reducer', 'oxidizer', 'halfReactions', 'electrons', 'covalent', 'products'], focusOptional: ['spectators', 'gas', 'colorChange', 'isolate', 'condition', 'reducer.ion', 'oxidizer.ion', 'oxidizer.bond', 'gas.ignites', 'gas.flame', 'products[].shape', 'products[].bond'],
    finalKinds: ['ionicLattice', 'gas', 'liquid', 'solution'],
  },
  oxideToSalt: {
    steps: [st('reactants', 5.5), st('particles', 6.0), st('attack', 6.5, { note: 'здесь загораются стрелка и продукт' }), st('anion', 6.0), st('lattice', 6.5), st('final', 5.5)],
    focusRequired: ['mechanism', 'donor', 'acceptor', 'anion', 'medium'], focusOptional: ['water', 'colorChange', 'note', 'donor.tint', 'acceptor.bridge', 'acceptor.withWater', 'anion.via', 'anion.keepsH', 'anion.unchanged', 'anion.polymer.shared'],
    finalKinds: ['ionicLattice', 'solution'],
  },
  oxideWater: {
    steps: [st('reactants', 5.8), st('charges', 6.0), st('attach', 7.0, { note: 'здесь загораются стрелка и продукт' }), st('structure', 6.0), st('inWater', 6.0), st('final', 5.5)],
    focusRequired: ['oxide', 'water', 'mechanism', 'product'], focusOptional: ['ionsInWater', 'reversible', 'heat', 'indicator'],
    finalKinds: ['liquid', 'molecularCrystal', 'solution', 'ionicLattice', 'chain'],
  },
  dehydration: {
    steps: [st('reactant', 5.5), st('heat', 5.0, { note: 'при водоотнимающем веществе (focus.agent) нагрева нет: тот же id, по смыслу «P₂O₅ — ловушка воды»' }), st('approach', 6.0), st('waterOut', 6.0, { note: 'здесь загораются стрелка и продукт' }), st('result', 6.5), st('final', 5.5)],
    focusRequired: ['source', 'groups', 'waterOut', 'result'], focusOptional: ['agent', 'heat', 'noAir', 'source.shape', 'source.ions', 'source.tint', 'result.flat', 'result.groupsOH'],
    finalKinds: ['ionicLattice', 'liquid', 'molecularCrystal'],
  },
  decomposition: {
    steps: [st('reactant', 5.5), st('heat', 5.0, { note: 'у N₂O₄ (direction: cool) — охлаждение, тот же id' }), st('break', 6.5), st('gas', 6.0, { note: 'здесь загораются стрелка и продукт' }), st('residue', 6.5), st('final', 5.5)],
    focusRequired: ['source', 'direction', 'breaks', 'residue'], focusOptional: ['condition', 'redox', 'gas', 'anionChange', 'source.forms', 'breaks[].when', 'residue[].ions', 'residue[].as', 'gas.shape'],
    finalKinds: ['ionicLattice', 'gas'],
  },
  protonTransfer: {
    steps: [st('reactants', 5.5), st('lonePair', 6.0), st('proton', 6.5, { note: 'здесь загораются стрелка и продукт' }), st('cation', 6.0), st('lattice', 6.5), st('final', 5.5)],
    focusRequired: ['acceptor', 'donor', 'transfers', 'anion', 'sign'], focusOptional: ['cation', 'pre', 'acceptor.becomes', 'cation.os', 'anion.os'],
    finalKinds: ['ionicLattice', 'gas'],
  },
  hydration: {
    steps: [st('salt', 5.5), st('water', 5.5), st('orient', 6.5), st('embed', 6.5, { note: 'здесь загораются стрелка и продукт' }), st('color', 5.5), st('final', 5.5)],
    focusRequired: ['salt', 'water', 'kind'], focusOptional: ['tintAfter', 'showInScene', 'heatBack'],
    finalKinds: ['hydrate', 'solution', 'mixture'],
  },
  network: {
    steps: [st('atoms', 5.5), st('bonds', 6.5), st('unit', 6.0), st('link', 6.0), st('grow', 7.0, { note: 'здесь загораются стрелка и продукт' }), st('final', 5.5)],
    focusRequired: ['center', 'ligand', 'unit', 'bridge', 'growth', 'ratio'], focusOptional: ['dEN'],
    finalKinds: ['network', 'layer'],
  },
}
export const FINAL_KINDS = ['gas', 'liquid', 'molecularCrystal', 'ionicLattice', 'hydrate', 'mixture', 'network', 'chain', 'layer', 'solution']
export const LATTICES = ['rocksalt', 'cscl', 'sphalerite', 'wurtzite', 'corundum', 'troilite', 'zncl2', 'litharge', 'calcite', 'barite', 'antifluorite', 'rutile', 'cuprite', 'tenorite', 'layeredCdCl2', 'layeredCdI2', 'layeredMX3', 'spinel', 'chainCuCl2', 'chainHgO', 'dimerM2X6', 'schema']
export const HABITS = ['crystal', 'precipitate', 'crystalFromSolution', 'smoke', 'gel', 'glass'] // gel, glass — только у final.kind = "chain" (director § 3.4, § 3.8)
export const TINTS = ['white', 'black', 'grey', 'dark-grey', 'lead-grey', 'blue', 'pale-blue', 'green', 'pale-green', 'dark-green', 'grey-green', 'yellow', 'pale-yellow', 'golden-yellow', 'brass-yellow', 'yellow-green', 'pale-yellow-green', 'orange', 'red', 'dark-red', 'red-brown', 'yellow-red', 'brown', 'pale-brown', 'dark-brown', 'yellow-brown', 'brown-black', 'violet', 'dark-violet', 'pale-violet', 'violet-black', 'pale-pink', 'waxy-white']
// Сценарии-эталоны фундамента со своими id шагов (написаны до director.md; генератор архетипа их не читает).
export const STEP_EXCEPTIONS = {
  tb_cl2: 'эталон фундамента: шаги atom, two, pair, nonpolar, molecule, final — второй шаг называется two, а не meet; сцена своя (scenes/), остальные простые вещества — по скелету',
  h2so4: 'эталон фундамента: шаги reactants, charges, join, structure, acid, final — join = attach, acid = inWater; сцена своя',
  ca_oh_2: 'эталон фундамента: шаги reactants, meet, proton, bond, crystal, final — ход «O²⁻ отрывает H⁺ у воды»; сцена своя',
}

// ───────── 8. Запреты для валидатора (director.md § 1–2) → terms.json; re — исходник RegExp с флагами "iu"
const AP = '[ʻʼ\'’‘`]' // любые апострофы после o/g
export const FORBIDDEN = [
  // узбекские термины: одно написание
  { lang: 'uz', re: 'kovalent\\s+qutbli', good: 'qutbli kovalent bogʻ', why: 'порядок слов как в Kimyo 8: сначала «qutbli», потом «kovalent bogʻ»' },
  { lang: 'uz', re: 'kovalent\\s+qutbsiz', good: 'qutbsiz kovalent bogʻ', why: 'порядок слов как в Kimyo 8' },
  { lang: 'uz', re: 'oddiy\\s+bog' + AP, good: 'yakka bogʻ', why: 'одинарная связь — «yakka bogʻ» (пара к «qoʻsh bogʻ», «uch bogʻ»); «oddiy» занято «простым веществом»' },
  { lang: 'uz', re: 'gidroksid[\\s-]+ion(?!i|lar)', good: 'gidroksid ioni', why: 'изафет: gidroksid ioni, gidroksid ionlari; без дефиса' },
  { lang: 'uz', re: 'gidroksid-ion', good: 'gidroksid ioni', why: 'без дефиса' },
  { lang: 'uz', re: '(suyuqlanish|erish)\\s+harorati|erish\\s+temperaturasi', good: 'suyuqlanish temperaturasi', why: 'температура плавления — одно написание' },
  { lang: 'uz', re: 'qaynash\\s+harorati', good: 'qaynash temperaturasi', why: 'температура кипения — одно написание' },
  { lang: 'uz', re: '(ikki|uch|bir)\\s+negizli', good: 'ikki asosli kislota', why: 'основность кислоты — «bir / ikki / uch asosli»' },
  { lang: 'uz', re: 'malina\\s*rang|toʻq\\s+qizil\\s+rang', good: 'pushti rang', why: 'цвет фенолфталеина в щёлочи — «pushti rang»' },
  { lang: 'uz', re: 'ionli\\s+bog' + AP, good: 'ion bogʻ', why: 'ионная связь — «ion bogʻ»; «ionli» — только про решётку и уравнение' },
  { lang: 'uz', re: '[og][\'’‘`ʼ]', good: 'oʻ, gʻ (U+02BB)', why: 'после o и g — только знак ʻ (U+02BB)' },
  { lang: 'uz', re: '[а-яё]', good: 'lotin yozuvi', why: 'узбекский текст — без кириллицы' },
  { lang: 'uz', re: '(NaCl|tuz|ishqor)\\s+molekula', good: 'formula birligi, ionlar, kristall', why: 'у ионных веществ молекул нет' },
  { lang: 'uz', re: 'orbital|gibridlan|pogʻonacha', good: 'elektron qavat, umumiy elektron juft', why: 'только слои Бора (CONTRACT § 2)' },
  // русский стиль (director § 1)
  { lang: 'ru', re: 'молекул\\S*\\s+(NaCl|соли|щ[её]лочи|оксида\\s+металла)', good: 'формульная единица, ионы, кристалл', why: 'у ионных веществ молекул нет' },
  { lang: 'ru', re: 'орбитал|гибридизац|подуров', good: 'электронный слой, общая электронная пара', why: 'только слои Бора (CONTRACT § 2)' },
  { lang: 'ru', re: 'вращается\\s+по\\s+орбит|по\\s+орбите', good: 'находится на слое, переходит, смещён', why: 'электрон не «вращается по орбите»' },
  { lang: 'ru', re: '(атом|ион|металл|неметалл)\\S*\\s+(хочет|стремится|любит)', good: 'не хватает одного электрона; притягивает сильнее', why: 'у атомов нет желаний' },
  { lang: 'ru', re: 'очень\\s+важно|интересно,\\s+что', good: '—', why: 'без оценочных слов' },
  { lang: 'ru', re: '^так\\s+как', good: 'поэтому / потому что', why: 'причина — через «поэтому», не «так как» в начале' },
  { lang: 'ru', re: 'происходит\\s+(отдача|образование|смещение|переход)', good: 'натрий отдаёт, пара смещается', why: 'действительный залог, без «происходит …»' },
  // английский
  { lang: 'en', re: 'orbital|hybridi[sz]ation|sub-?level|sub-?shell', good: 'electron shell, shared pair', why: 'только слои Бора (CONTRACT § 2)' },
  { lang: 'en', re: '(NaCl|salt)\\s+molecule|molecules?\\s+of\\s+(NaCl|salt)', good: 'formula unit, ions, crystal', why: 'у ионных веществ молекул нет' },
  { lang: 'en', re: 'color(?!ado)|neutraliz|sulphur|ioniz|oxidiz', good: 'colour, neutralise, sulfur, ionise, oxidise', why: 'British school spelling; sulfur — как в IUPAC' },
  { lang: 'en', re: 'wants?\\s+to|likes?\\s+to|orbits?\\s+(the|around)', good: 'needs one more electron; pulls more strongly', why: 'без желаний и орбит' },
  // любой язык
  { lang: 'any', re: '[1-7][spdf][¹²³⁴⁵⁶⁷⁸⁹]|[1-7][spdf]\\d\\b', good: 'слои «2, 8, 1»', why: 'электронные формулы 3s¹ на экране запрещены (CONTRACT § 2)' },
  { lang: 'any', re: '[σπ]', good: 'двойная связь, две общие пары', why: 'кратность — словами, без σ и π' },
  { lang: 'any', re: '!', good: '.', why: 'без восклицательных знаков' },
  { lang: 'any', re: '\\?', good: '.', why: 'без вопросов к зрителю' },
]
