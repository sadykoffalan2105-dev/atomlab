# acts — общие блоки сцен «Как образуется»

Из этих блоков собираются генераторы 13 архетипов (`archetypes/<имя>.ts`) и особые сцены (`scenes/<id>.ts`), чтобы
200 сцен выглядели одинаково: те же атомы, пары, полёты электронов, доска, пометки — как в эталонах `nacl`, `co2`,
`nh3`, `tb_cl2`, `h2so4`, `ca_oh_2`. Витрины: `scenes/__acts.ts` (часть 1 — этот файл), `scenes/__acts2.ts` (часть 2).

```
node scripts/formation-school/render.mjs sheet __acts [--theme dark] [--locale uz]
node scripts/formation-school/render.mjs selftest __acts
```

Импорт: `import { schemeAtom, sharedPairs, electronTransfer, … } from '../acts'` (или из файла блока).

## 1. Правила

- **Кадр — чистая функция времени.** Актёров (атомы, электроны, капсулы, подписи) блок создаёт один раз — в
  генераторе. `frame(t)` только выставляет их по `t`; перемотка в любую сторону даёт тот же кадр. Движок перед каждым
  кадром сбрасывает всех актёров (`Stage.reset()`), поэтому блок вызывают **на каждом кадре**, когда его актёры
  видны: состояние «до начала» и «после конца» блок рисует сам.
- **Порядок в `frame(t)`** (каждый следующий может поправить предыдущий):
  1. сцена ставит атомы: `sa.at(x, y)`; камера `S.view.zoom`;
  2. вид атома: `sa.view(k, a)` — электроны встают «домой» на кольцо;
  3. общие пары `pairs.frame(t, a)` / донорно-акцепторная `dative.frame(t, a)`;
  4. перенос электронов `tx.frame(t, a)` (внутри — особые приёмники KeptBond / PeroxideSplit) или перенос H⁺
     `pt.frame(t, a)`;
  5. модель `tm.frame(k, pose)` → (если пары ещё видны) снова `pairs.frame` → лепестки `petals.frame(k, pose)`;
  6. пометки, доска, чипы.
- **Тема и язык на лету** — ничего делать не надо: цвета берутся из темы движка, тексты — `L10n` / фразы `P.*`
  (`S.tr(...)` на каждом кадре). Числа — `num(S, '104,5')` (запятая в ru/uz, точка в en).
- **dispose** — всё, что блоки создают, создано через `S.*` и освобождается вместе со сценой.
- **Моменты** — тип `Cue`: число (абсолютные секунды) или `{ step: 'transfer', at: 1.4 }` (секунды внутри шага,
  как `T.seg`). Абсолютные секунды руками не ставить — только `T.at(...)` и методы блоков (`tx.firstLand(j)` …).
- **Тайминг (director § 3.0):** шарик ↔ схема — 1,2 с (`view` при `k = T.seg(t, id, a, a + 1.2)`); любое движение
  электрона или пары — не короче 0,8 с (`fly`, `move` по умолчанию 0,9–1,2); между электронами — пауза ≥ 0,4 с
  (`stagger` от начала до начала не меньше 0,4; по умолчанию `fly + 0,45` — без наложения полётов); одна главная
  вещь в кадре, оранжевое свечение — только на том, о чём подпись шага.
- **Наука:** слои — `shellsOf(el, charge)` движка (CONTRACT § 2), ионы переходных металлов теряют сначала внешние,
  потом предпоследний слой (`fromInner`). Блоки проверяют счёт `console.assert` (в harness провал = ошибка рендера):
  «отдано = принято», хватает ли электронов, раскладка = числу внешних e⁻.

## 2. atoms — атом и формульная единица

```ts
const cl = schemeAtom(S, 'Cl', { mode: 'full', facing: 180 })   // full | core | valence | auto (full при Z ≤ 20)
const fe = schemeAtom(S, 'Fe', { mode: 'core', penult: true })   // сердцевина «2, 8» + кольцо 14 + внешнее
// кадр:
cl.at(3.2, 0.3).view(T.seg(t, 'shells', 0, 1.2), appear)         // 0 — шарик, 1 — схема (1,2 с)
cl.hot(T.pulse(t, 'shells', 2, 3.4))                             // подсветка внешних e⁻
cl.sub(0, labelOuter(S, cl.shells), a)                           // «2, 8, <b>7</b>» + «внешний слой: 7 электронов»
fe.atom.fold = 1                                                  // предпоследний слой свёрнут в сердцевину «2, 8, 14»
```

- `SchemeAtomOpts`: `mode`, `charge` (готовый ион: O²⁻ → −2), `penult`, `facing` (куда смотрят неспаренные, °) или
  `spec` (своя раскладка `[{a, n}]`), `rBall` (шарик), `rNuc` (ядро на схеме: 0,5; в валентном 0,42; у H 0,36 / 0,32).
- Поля: `atom` (Atom движка), `es` (внешние электроны), `singles` (неспаренные сверху вниз), `pairs`, `R` (внешнее
  кольцо), `shells`, `nOuter`, `charge`, `eA` (прозрачность электронов на кадре). Методы: `at`, `view(k, a)`,
  `hot(h, idx?)`, `sub(slot, html, a, up?)`, `towards(deg, n)` (электроны к соседу), `ringPt(deg)`, `angleOf(i)`.
- `facingSpec(n, facing)` — раскладка как в эталонах: Cl 1 + 3 пары, O 2 + 2 пары, N 3 + пара, C 4, 8 — крестом.
- Подписи: `shellsHtml`, `labelShells(S, sh, note?)`, `labelOuter`, `labelLack` («до восьми не хватает 2», у H —
  «до двух»), `labelComplete` («внешних электронов: 8», у H⁻ — «как у гелия»), `labelIon(S, 'Na', 1)` («2, 8» +
  «11 протонов, 10 электронов»), `labelBig(S, 8, note?)`.
- `ionRadius(el, z, r?)` — условный радиус иона (катион меньше, анион больше, H⁻ крупный).
- `unitLayout(nLeft, nRight, {dx, gap, cy})` → `{ left, right, zoom }`: формульная единица в валентном режиме —
  металлы столбиком слева, неметаллы справа «ёлочкой»; `zoom` — чтобы влезло между шапкой и подписью шага.
- Движок: `Atom.fold` (0…1, только при `penult`: core — кольцо 14 сворачивается в сердцевину, valence — внутреннее
  кольцо скрыто), режим `valence` + `penult` (кольцо предпоследнего слоя внутри валентного — Fe₃O₄).

## 3. covalent — общие пары, донорно-акцепторная, полярность, форма

```ts
const pairs = sharedPairs(S, T, { a: c, b: o, order: 2, start: { step: 'pairs', at: 0.6 },
  shift: { to: 'b', at: { step: 'polar', at: 1 } } })            // по одной паре; δ+ / δ− по умолчанию
const dat = dativePair(S, T, { donor: o, acceptor: c, dir: 180, start: { step: 'pairs', at: 3.4 }, offset: -0.37 })
const tm = toModel(S, [o.atom, h1.atom, h2.atom], molModel('h2o'))   // MolModel из structures подходит как есть
const petals = lonePetals(S, { atom: o.atom, dirs: [[0, 0.58, 0.82], [0, 0.58, -0.82]], es: o.pairs.map(([i, j]) => [o.es[i], o.es[j]]) })
// кадр:
pairs.frame(t, 1 - kModel); dat.frame(t)
tm.frame(kModel, { c: [0, 0.2, 0], yaw, pitch, angle: T.win(t, 'shape', 2.8, 3.3) })
petals.frame(kModel, { yaw, pitch })
```

- `sharedPairs`: `order` 1 / 2 / 3 — столько пар по одной (`move` ≥ 0,8, `gap` ≥ 0,4); `ea`/`eb` — свои электроны
  (по умолчанию неспаренные, смотрящие на партнёра по `dir`); `offset` — сдвиг пар по оси (если в «линзе» будет ещё
  пара); `half: true` — последняя пара «половинная» (пунктирная капсула, кратность 1,5); `shift` — смещение к более ЭО
  атому + δ± (подпись δ ставится со стороны, противоположной связи; у центрального атома можно заранее задать
  `atom.dqDir`). Методы: `geom()`, `center(i, t)`, `slots[i]` (`ea`, `eb`, `cap`, `t0`, `t1`), `t1`.
- `dativePair`: готовая неподелённая пара донора целиком уезжает в «линзу», стрелка вдоль пути, ярлык «донорно-
  акцепторная связь» (`chip`, `chipAt` — сторона и расстояние, `chipUntil`). У CO: две обычные пары `offset: -0.19`,
  донорно-акцепторная `offset: -0.37` (три пары в ряд).
- `oddElectron(S, T, e, { at })` — нечётный электрон (NO, NO₂): мягкая пульсация + ярлык «нечётный электрон».
- `toModel` — атомы съезжают из схемы в позу модели (`c`, `yaw`, `pitch`, `roll`, `scale`), шарики растут, палочки
  по кратностям, дуга главного угла с числом по языку. `lonePetals` — неподелённые пары «лепестками» по 3D-направлениям
  модели (лепесток за шариком прячется), электроны переезжают с кольца в лепесток.
- Движок: `S.cap('half' | 'petal')`, `S.stick(a, b, 1.5)` (сплошная + пунктир — O₂⁻), `Atom.dqDir`.

## 4. transfer — переход электронов

```ts
// Al₄C₃: к первому C — четыре e⁻ подряд от разных Al, пауза, ко второму …
const U = unitLayout(4, 3)
const al = U.left.map(() => schemeAtom(S, 'Al', { mode: 'valence', facing: 0 }))
const cc = U.right.map(() => schemeAtom(S, 'C', { mode: 'valence', facing: 180 }))
const tx = electronTransfer(S, T, { donors: al, acceptors: cc, start: { step: 'transfer', at: 0.8 }, within: 6.5 })
const board = balanceBoard(S, T, { rows: [
  { text: 'Al⁰ − 3e⁻ → Al³⁺', mult: 4, role: 'reducer', on: tx.firstDepart(0) },
  { text: 'C⁰ + 4e⁻ → C⁴⁻', mult: 3, role: 'oxidizer', on: tx.firstLand(0) } ], counter: { transfer: tx } })
// кадр: … sa.view(…) → tx.frame(t) → board.frame(t)
```

- Порядок полётов по умолчанию: каждому приёмнику — его электроны, доноры по кругу; сначала **все** внешние
  электроны, потом — с предпоследнего слоя. Поэтому Fe₃O₄ получается сам: `donors: [fe2, {sa: fe3a, gives: 3,
  fromInner: 1}, {sa: fe3b, gives: 3, fromInner: 1}]` (у Fe — `penult: true`) — сначала по 2 e⁻ от трёх, потом по
  одному с предпоследнего от двух. Свой порядок — `order: [{ from, to, inner? }]`.
- Время: `fly` (0,9), `stagger` (от начала до начала, по умолчанию fly + 0,45), `within` (уложить в N секунд —
  stagger подбирается, ≥ 0,4), `groupGap` (пауза при смене приёмника), `unfold` (разворот сердцевины перед первым
  e⁻ предпоследнего слоя), `lift` (изгиб дуги).
- По ходу сам: опустевшее внешнее кольцо гаснет; сердцевина разворачивается (`fold`), e⁻ улетает с кольца 14;
  заряды растут с каждым электроном (`stepwise`; донор — когда электрон на полпути, приёмник — при посадке; у
  приёмника-иона (H⁺) счёт идёт от его заряда); в валентном режиме катион сжимается, анион растёт (`scaleIons`),
  подпись +Z на маленьком шарике уходит. `counter: true` — счётчик «отдано n = принято n» слева внизу (если нет доски).
- Данные: `flights[]` (`from`, `to`, `inner`, `e`, `t0`, `t1`), `t0`, `t1`, `count(t)`, `given(i, t)`,
  `taken(j, t)`, `firstDepart(i)`, `lastDepart(i)`, `firstLand(j)`, `lastLand(j)`, `firstInner(i)` — для подписей,
  чипов и доски.
- 1 : 1 (NaCl, NaH) — те же блоки на полных схемах (`mode: 'full'`). **H⁻**: приёмник — `schemeAtom(S, 'H', {mode:
  'full'})`, электрон встаёт в пару к своему; подпись `labelComplete(S, [2])` — «как у гелия».
- Приёмники: `AtomAcceptor(sa, takes?, angles?)` (по умолчанию для SchemeAtom; `angles` — места посадки, если
  неспаренных нет: H⁺, катион металла); `keptBond(S, { pairs, takes: 1 | 2 })` — **связь O–O остаётся**: первый e⁻
  превращает вторую пару в «половину пары» (3 e⁻, пунктирная капсула, кратность 1,5, у KO₂ нечётный подсвечен),
  второй — четыре e⁻ расходятся неподелёнными парами, кратность 1; скобки `[O–O]⁻ / [O–O]²⁻`; `kb.order(t)` →
  2 / 1,5 / 1 для палочки модели (`S.stick(a, b, 1.5)`). `peroxideSplit(S, pairs)` — **O₂²⁻ + 2e⁻ → 2O²⁻**: оба
  e⁻ садятся у «своих» O, общая пара расходится, скобки гаснут, у каждого O заряд 2−; `split(t)` — доля разрыва
  (сцена разводит атомы). Атомы O₂ — валентный режим, расстояние ≈ 1,6; у O₂²⁻ — `charge: -1` (7 внешних).

## 5. proton — перенос иона H⁺

```ts
const pt = protonTransfer(S, T, {
  h: ha.atom,
  from: { atom: ow.atom, angle: 180, dist: 2.05, pair: [ow.es[0], ha.es[0]], q: ['', '−'] },   // вода → OH⁻
  to:   { atom: n.atom,  angle: 0,   dist: 2.05, pair: [n.es[3], n.es[4]] },                   // пара N станет общей
  start: { step: 'proton', at: 1.2 }, fly: 1.4 })
```

- H⁺ летит дугой; на время полёта кольцо H гаснет и горит «+» (голое ядро); общая пара донор–H остаётся у донора
  неподелённой парой (на его кольце), неподелённая пара акцептора съезжает в «линзу» и становится общей (капсула);
  стрелка-подсказка перед полётом. `from` — атом или точка `{x, y}` (свободный H⁺ раствора: H⁺ + OH⁻ → H₂O).
- Заряды `q: [до, после]` (вода → OH⁻ `['', '−']`, O²⁻ → OH⁻ `['2−', '−']`, OH⁻ → H₂O `['−', '']`); палочки модели
  `stick` (у донора гаснет, у акцептора появляется) — так же, как в эталоне h2so4 без электронов.
- Пару донор–H до вылета ставит сам блок (не запускать для неё SharedPairs). Несколько H⁺ — несколько блоков подряд.

## 6. redox — степени окисления и баланс

```ts
const chips = oxChips(T, [
  { atom: zn.atom, from: 0, to: 2, change: tx.lastDepart(0) + 0.5 },
  { atom: h.atom, from: 1, to: 0, change: tx.firstLand(0) } ], { show: { step: 'states', at: 0.5 }, dy: 0.6 })
const board = balanceBoard(S, T, { rows: [ … ], counter: { transfer: tx } })     // или counter: { n: 2, on: … }
```

- Чип над атомом (`Atom.ox`), в момент смены — мигание и оранжевая вспышка (`Atom.oxHot`); `dy` — поднять над
  кольцом схемы (`Atom.oxDy`). У ковалентных продуктов электроны не летят — смена чипов + `shift` пар.
- Доска: слева внизу над подписью шага, столбцы «левая часть → правая | ×n роль», строки появляются по `on`,
  последняя строка — счётчик «отдано n = принято n» (общий с переносом). `hide` — когда гаснет.

## 7. marks — пометки

- `stateMark(S, 'down' | 'up' | 'eq')` → `frame(x, y, k, a)` — ↓ осадок, ↑ газ, ⇄ обратимо (SVG-стрелки в цвет темы).
- `ionBrackets(S, atoms, '2−', { pad, rings })` — квадратные скобки с зарядом (движок `S.bracket`): `b.a`, `b.q`.
- `hBond(S, h, o, { label: true })` → `frame(k, a, dy)` — пунктир водородной связи + подпись.
- `angleMark(S, c, p, q, '104,5')` → `frame(a)` — дуга угла с числом по языку.
- `attraction(S, A, B)` → `frame(a)` — «→ ←» между ионами (как в эталоне NaCl).
- Движок: `S.arrow({ tone, w, head, dash })` — стрелка SVG (прямая/дугой `bend`, дорисовка `k`, отступы `gap0/1`).

## 8. Генератор архетипа на блоках

```ts
// archetypes/ionicFromElements.ts (набросок)
import type { SceneGenerator } from '../engine'
import { schemeAtom, unitLayout, electronTransfer, balanceBoard, labelOuter, labelIon, attraction } from '../acts'

const gen: SceneGenerator = (S, sc, T) => {
  const f = sc.focus as FocusIonic                       // поля — director.md § 3.3
  const U = unitLayout(f.metal.n, f.nonmetal.n)
  const metals = U.left.map(() => schemeAtom(S, f.metal.el, { mode: 'valence', penult: !!f.metal.fromInner }))
  const nonm = U.right.map(() => schemeAtom(S, f.nonmetal.el, { mode: 'valence', facing: 180 }))
  const tx = electronTransfer(S, T, { donors: metals.map((sa) => ({ sa, gives: f.metal.gives, fromInner: f.metal.fromInner })),
    acceptors: nonm, start: { step: 'transfer', at: 0.6 }, within: T.dur('transfer') - 1.6 })
  const board = balanceBoard(S, T, { rows: f.halfReactions.map((text, i) => ({ text, on: i ? tx.firstLand(0) : tx.firstDepart(0) })), counter: { transfer: tx } })
  return {
    duration: T.total, steps: T.steps,
    frame(t) {
      const kS = T.seg(t, 'shells', 0, 1.2)
      S.view.zoom = U.zoom
      metals.forEach((m, i) => m.at(...U.left[i]).view(kS, T.seg(t, 'reactants', 0.1, 0.9)))
      nonm.forEach((n, i) => n.at(...U.right[i]).view(kS, T.seg(t, 'reactants', 0.7, 1.5)))
      tx.frame(t); board.frame(t)
      // ions → lattice: structures/ionicLattice(...) по sc.final
    },
  }
}
export default gen
```

Сценарий и тексты — в `scenarios/<id>.json`; генератор берёт из него только `focus`, `final`, `labels` и шаги.
Проверка: `node scripts/formation-school/render.mjs sheet <id>` (+ `--theme dark`, `--locale uz`), `selftest <id>`.

## 9. Часть 2 (блоки-2)

`solution.ts` — раствор (вода-фон, ионы, «зрители», встреча ионов), осадок, пузырьки газа, пар, кристаллы,
лампочка проводимости, дым; `energy.ts` — нагрев/охлаждение (`heatGlow`), вспышка (`sparkFlash`), катализатор;
`ionicEquation.ts` — полное и сокращённое ионные уравнения на доске; `finalSolution.ts` — итог «раствор».
Подробности — в комментариях этих файлов и в витрине `scenes/__acts2.ts`.
