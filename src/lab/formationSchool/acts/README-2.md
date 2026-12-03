# acts, часть 2: растворы, энергия, ионные уравнения

Общие блоки сцен «Как образуется» по-школьному для архетипов `exchangeSolution`, `neutralization`, `redox`,
`oxideToSalt`, `oxideWater`, `decomposition`, `protonTransfer`, `hydration` (director.md § 3.4–3.12, § 6).
Потом войдёт в `acts/README.md`. Витрина всех блоков — `scenes/__acts2.ts`:

```
node scripts/formation-school/render.mjs sheet __acts2              # светлая
node scripts/formation-school/render.mjs sheet __acts2 --theme dark
node scripts/formation-school/render.mjs sheet __acts2 --locale uz
node scripts/formation-school/render.mjs selftest __acts2
```

## Общие правила

- Каждый блок — «актёр»: **создаётся один раз** в генераторе сцены, в `frame(t)` — только `pose({...})`.
  Кадр — чистая функция времени: все доли считает сцена (`T.seg`, `T.win` …), движение частиц — по `t`.
  Перемотка в любую сторону, тема и язык на лету (цвета берутся из `S.theme` на каждом кадре, подписи — через
  `S.txt`), всё освобождается вместе со `Stage`.
- Не вызвали `pose` в кадре — блок не виден (движок прячет атомы, блоки — свои меши в `S.onReset`).
- Импорт — напрямую из файлов: `import { solution, precipitate } from '../acts/solution'` (в `acts/index.ts` их
  добавит владелец индекса).
- Камерой (`S.view`) блоки не управляют — это делает сцена (пример: «доска» уравнений слева внизу → сцена
  отъезжает вправо, `S.view.zoom = 0.78; S.view.x = -3.6`).
- Цвета растворов, осадков, кристаллов — только слова `tint` из director.md § 3.0 (`TINTS` в `engine/palette.ts`).
  «Бесцветный» — `tint` не задан / `null` / `white`: «стакан» рисуется цветом воды.
- Подписи — `acts/_phrases2.ts` (`P2.solution()`, `P2.eqNet()` …), термины по словарю director.md § 2.

## `acts/solution.ts`

### Коробка и цвета
| Экспорт | Что это |
|---|---|
| `Box = { x, y, w, h }` | область «стакана» в единицах сцены (центр, размеры) |
| `SOL_BOX` | «стакан» по умолчанию `{ x: 0, y: 0.15, w: 10.4, h: 6.4 }` — не заходит под подпись шага, шапку и ярлыки |
| `splitBox(box)` | два «стакана» рядом (до слияния) |
| `boxBottom(b)`, `boxTop(b)` | дно и верх |
| `solutionColor(tint, theme)`, `isColourless(tint)`, `mixHex(a, b, k)`, `cssColor(theme, '--pos')` | цвета |
| `idByFormula('HNO₂')` | id карточки по формуле (`hno2`) — для молекул в растворе |

### `solution(S, opts) → Solution` — «стакан»(ы), вода-фон, ионы и молекулы
```ts
const sol = solution(S, {
  sources: [   // один или два «стакана»
    { f: 'CuSO₄', tint: 'blue', ions: [{ f: 'Cu²⁺', n: 1, tint: 'blue' }, { f: 'SO₄²⁻', n: 1 }] },
    { f: 'NaOH', tint: null, ions: [{ f: 'Na⁺', n: 2 }, { f: 'OH⁻', n: 2 }] },
    // твёрдое вещество на дне: { f: 'CaCO₃', solid: true, ions: [...] } — без облака, частицы кучкой у дна
  ],
  water: 12,        // бледные молекулы воды-фон (10–14), без подписей
  seed: 3,          // раскладка детерминированная
  // box, boxes, mixTint (цвет после слияния), reserve (места, которые частицы обходят)
})
frame(t) {
  sol.pose({
    t,                                   // движение частиц
    merge: T.seg(t, 'solutions', 1.5, 4), // два «стакана» → один
    particles: T.seg(t, 'ions', 0, 1),    // ионы и молекулы
    water: T.seg(t, 'ions', 0, 1),        // вода-фон
    labels: 1,                            // подписи формул многоатомных частиц (по одной на вид)
    meet: { ions: [{ f: 'Cu²⁺' }, { f: 'OH⁻', n: 2 }], at: [0.6, 0.45], k: T.seg(t, 'meet', 0.3, 2.5), form: 0 },
    part: { x: 0.6, y: 0.45, r: 2.3, k },  // вода расступается
    dim: { 'Na⁺': k1, 'SO₄²⁻': k1 },       // «зрители» тускнеют до 35 %
    strike: { 'Na⁺': k2, 'SO₄²⁻': k2 },    // косая черта через каждого «зрителя»
    hl: { 'Ba²⁺': 1 },                     // оранжевое свечение «внимание» у вида
    hide: { 'H⁺': k },                     // вид исчезает (ушёл в воду / осадок)
    tintTo: null, tintK: k,                // смена цвета раствора (blue → бесцветный)
    level: 1, evap: 0, sink: 0,            // выпаривание: уровень, вода уходит вверх, ионы к дну
  })
}
```
- Одноатомные ионы — шарик с символом и зарядом (`Na⁺`); OH⁻, NH₄⁺, H₃O⁺ — шар иона с атомами H у края (как в
  решётках structures); многоатомные — шаростержневая модель по `ionTpl` (кратности по школьной формуле) с
  подписью формулы; молекулы — по карточке (`molModel`, углы справочные); комплекс — `complex: { center: 'Zn²⁺',
  ligand: 'OH', n: 4, shape: 'tetrahedron' }` (формула со скобками `[Zn(OH)₄]²⁻`).
- `tint` у иона — цветной ореол (Cu²⁺ голубой, Fe³⁺ жёлтый): видно, откуда цвет раствора.
- Частица после `pose` доступна: `sol.particle('H⁺', 0)`, `sol.all('OH⁻')`; можно поправить `p.x / p.y / p.a / p.hot
  / p.s` и вызвать `p.apply()` (свой ход: H⁺ по одному к OH⁻ и т. п.). Отдельная частица того же вида —
  `new SolParticle(S, 'H₂O')` (продукт, молекула газа), поза — поля + `apply()`.
- `sol.meetAt` — где центр встречи (туда `precipitate({ from })`), `sol.legend(theme)` — легенда (HTML).
- Проверки: заряд частиц каждого «стакана» = 0; состав частицы = формула; для встречи хватает частиц.

### `precipitate(S, opts) → Precipitate` — осадок ↓
```ts
const pre = precipitate(S, {
  box: sol.box, tint: 'blue', texture: 'jelly',   // jelly | curdy | flakes | powder | crystals | needles | gel | oil
  from: MEET,                                      // первый хлопок — на месте встречи ионов
  label: 'Cu(OH)₂↓',
  lattice: { kind: 'schema', ions: [{ f: 'Cu²⁺', n: 1 }, { f: 'OH⁻', n: 2 }], cn: [null, null] },  // final
})
pre.pose({ t, form: k1, fall: k2, zoom: k3, out: 0, label: 1, latticePose: { hl } })
```
`form` — хлопья появляются и раствор мутнеет, `fall` — падают и оседают слоем на дно, `zoom` — крупно фрагмент
решётки (ionicLattice из structures, вписан в коробку, медленный поворот; `pre.legend()`), `out` — фильтрование:
осадок уезжает вниз за кадр (побочный BaSO₄). Белый осадок в светлой теме чуть темнее — виден на белом.

### `bubbles(S, opts) → Bubbles` — газ ↑
```ts
const gas = bubbles(S, { box: sol.box, f: 'CO₂', molecule: 'co2', n: 10 })   // tint: 'brown' — NO₂
gas.pose({ t: T.local(t, 'sign'), rate: T.seg(t, 'sign', 0, 1.2), carrier: 1, label: 1 })
```
Пузырьки поднимаются и лопаются над раствором, подпись «CO₂ ↑»; `molecule` — большой пузырёк с молекулой газа.

### Выпаривание: `steam`, `crystals`, `sol.pose({ evap, level, sink })`
```ts
const st = steam(S, { box: sol.box })
const cr = crystals(S, { box: sol.box, tint: 'white', shape: 'cube',   // cube | needle (KNO₃) | plate
  lattice: { kind: 'rocksalt', ions: [{ f: 'Na⁺', n: 1 }, { f: 'Cl⁻', n: 1 }], cn: [6, 6] } })
sol.pose({ t, evap: k, level: 1 - 0.78 * k, sink: k2 })
st.pose({ t: tl, k: kSteam, level, label: 1 })
cr.pose({ t, grow: k3, zoom: k4 })
```

### `conductivityBulb(S, opts?) → Bulb` — лампочка прибора электропроводности
`bulb.pose({ on: 1 - T.seg(t, 'salt', 1.8, 2.6) })` — горит, пока есть ионы, гаснет (BaSO₄). Справа внизу над
подписью шага (`x, y` — px кадра 1280 × 720), подпись «лампочка горит: в растворе есть ионы» / «…гаснет».

### `smoke(S, opts) → Smoke` — «белый дым» (habit smoke)
```ts
const sm = smoke(S, { lattice: { kind: 'cscl', ions: [{ f: 'NH₄⁺', n: 1 }, { f: 'Cl⁻', n: 1 }], cn: [8, 8] } })
sm.pose({ t, k: kAppear, zoom: kZoom, label: 1, latticePose: { hl } })   // sm.lattice — та же решётка крупно
```
Крошечные кристаллики того же типа решётки (по шару на частицу) висят в дымке; один подлетает и вырастает во
фрагмент решётки.

## `acts/energy.ts`
| Блок | Пример |
|---|---|
| `heatGlow(S, { mode: 'heat' \| 'cool' \| 'release', box, badge })` | `h.pose({ t, k: T.seg(t, 'heat', 0, 1) })` — тёплое свечение у дна / голубое (охлаждение N₂O₄) / «выделяется тепло» вокруг продукта; значок «t°» с подписью |
| `sparkFlash(S, { kind: 'discharge' \| 'uv', at, badge })` | `f.pose({ flash: blink(tl, 1.3, 0.45), k: 1 })` — мягкая вспышка разряда (значок-молния) или УФ («УФ / UB / UV») |
| `catalystChip(S, { f: 'V₂O₅', at })` | `c.pose({ a, active })` — формула на «чипе» с сеткой-поверхностью, подпись «катализатор» |
| `blink(t, period, width)` | повторяющаяся вспышка 0 → 1 → 0 |

Без «спецэффектов»: только мягкие свечения `S.glow` и спокойные значки.

## `acts/ionicEquation.ts`
```ts
const eq = ionicEquation(S, {
  molecular: sc.equation.text,          // CuSO₄ + 2NaOH → Cu(OH)₂↓ + Na₂SO₄
  full: focus.ionicFull, net: focus.ionicNet, spectators: focus.spectators,
  place: 'board',                       // board (слева внизу) | bottom (строка по центру внизу) | right (под уравнением, y) | {x, y, ax, ay}
})
eq.pose({ molecular: k0, full: k1, strike: k2, net: k3, hl: k4 })
```
Строки появляются на своих местах (высота блока не прыгает); «зрители» в полном ионном зачёркиваются (черта цвета
`--pos` растёт слева направо), сокращённое — крупнее и цветом акцента. Проверки в конструкторе: атомы и заряд
каждой строки, «зрители» поровну слева и справа, сокращённое = полное без «зрителей». Помощники: `atomsOf(f)`
(скобки, `·5H₂O`), `eqSides(eq)`, `ionicBalanced(eq)`.

## `acts/finalSolution.ts` — финал `final.kind = "solution"`
```ts
const fin = finalSolution(S, { species: final.species, tint: final.tint, weak: final.weak, reversible: final.reversible,
  complex: final.complex })            // box, water, seed, ions (≈ число ионов), label, legend
fin.pose({ t, labels: 1 })
```
Сильный электролит — только ионы (HNO₃: H⁺ и NO₃⁻), слабый — в основном молекулы и один набор ионов; `reversible`
— одна молекула то распадается на ионы того же состава, то собирается обратно, рядом «⇄ обратимо» (пара ионов
подбирается по составу; можно явно `{ from: ['NH₃', 'H₂O'], to: ['NH₄⁺', 'OH⁻'] }`). Счёт ионов — наименьший
нейтральный набор (Fe²⁺ + 2NO₃⁻), заряд проверяется. Легенда видов — слева внизу, как у решёток.

## Что пока не сделано / заявки
- Скобки комплекса: в движке появился `S.bracket(atoms, q)` — сцена может обвести `p.atoms` комплекса сама.
- Индикатор (лакмус, фенолфталеин) — это смена цвета: `sol.pose({ tint, tintTo, tintK })` со словами TINTS;
  своего значка индикатора нет (слов «crimson» и т. п. в TINTS нет — нужна запись режиссёра).
