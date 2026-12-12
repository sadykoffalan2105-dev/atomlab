# «Как образуется» — план режиссёра на 200 сцен

Составлено 02.12.2026, обновлено 03.12.2026 после ревью фундамента (Fable, режиссёр). Главнее этого файла только
`CONTRACT.md`. Машинная часть плана — три файла в `src/lab/formationSchool/plan/`:
- `plan.json` — 200 объектов: архетип, вариант, группа, **уравнение** (`equation: { text, cond }`, у реакций в
  растворе ещё `ionicFull` и `ionicNet`), уникальный момент, итог, подсказки, ссылка на учебник, честные сноски
  (`notes`), пометки (`flags`);
- `skeletons.json` — скелеты § 3 для валидатора и генераторов (шаги, длительности, поля `focus`, варианты, списки
  `final.kind`, решёток, цветов);
- `terms.json` — словарь § 2 (`preferred`) и запреты § 1 (`forbidden`, регулярные выражения) для валидатора.

Все три файла пишет **только сборщик**: `npx tsx scripts/formation-school/plan/build.mts` (самопроверка без записи —
`--check`, список всех уравнений — `--eq`). Исходные данные сборщика: `scripts/formation-school/plan/data.mjs` (строка на
вещество), `rules.mjs` (замены путей, решётки, сноски, условия, таблица диссоциации, скелеты, запреты) и таблица § 2
этого файла. Руками `plan.json` не править.

Этот файл объясняет, **как** читать план: голос подписей, словарь, скелеты архетипов, схему `focus`, варианты
`final`, аудит путей, группы и особые случаи.

Как собран `plan.json`: архетип выводится из `type` + `routeKind` записи `FORMATION_SCRIPTS` (правило — в § 3.0) с
учётом четырёх принятых замен пути (CONTRACT § 4.1), частицы и решётка — из той же записи, уравнение — из её пути
(↓ у осадков, ↑ у газов; ионные уравнения выводятся из таблицы диссоциации и проверяются на баланс атомов и зарядов), ссылка на учебник — поиском уравнения пути в `equations-g7…g11.json`
(`match: "route"` — уравнение пути есть в учебнике дословно; `"product"` — в учебнике есть другое уравнение с этим
продуктом; `"mention"` — вещество только упоминается; `null` — в уравнениях учебников нет). Уникальные моменты,
варианты, итоги молекулярных веществ, группы и пометки написаны вручную.

---

## 1. Голос и стиль подписей

**Тон.** Спокойный учитель у доски, 8 класс. Одна мысль — одна фраза. Сначала что видно, потом почему. Настоящее
время, действительный залог: «натрий отдаёт», «пара смещается», а не «происходит отдача». Числа — цифрами, когда
это счёт на экране («8 электронов», «6 соседей»), словами — когда это рассказ («два атома», «три пары»).

**Размер.** Заголовок шага ≤ 32 знаков, без точки. Текст шага — 1–2 фразы, ≤ 150 знаков в RU (UZ и EN могут быть
на 10–15 % длиннее, но не больше 170). В тексте не больше одной формулы с индексами и одного выделения `<b>…</b>` —
им выделяется **термин шага** (вид связи, тип решётки, название реакции) при первом появлении.

**Порядок фразы.** Кто → что делает → что получилось. Причина — через «поэтому» / «потому что», не через «так как»
в начале. Числа, которые ученик может проверить на экране, должны быть на экране в тот же момент.

**Шаблоны фраз для типовых шагов** (в `{}` — подстановки; это образцы, а не обязательный текст: два вещества
одного архетипа не должны иметь одинаковых фраз целиком — меняется «жизненная» половина фразы).

| Шаг | RU | UZ | EN |
|---|---|---|---|
| Исходные вещества | «{Металл} — {цвет, свойство}. {Неметалл} — {газ/твёрдое}, его молекула {X₂} состоит из двух атомов.» | «{Metall} — {…}. {Metallmas} — {…}, uning molekulasi {X₂} ikki atomdan iborat.» | "{Metal} is {…}. {Non-metal} is {…}; its molecule {X₂} is made of two atoms." |
| Строение атомов | «В атоме {A} на внешнем слое {n} электрон(ов). В атоме {B} — {m}: до завершённого слоя не хватает {8−m}.» | «{A} atomining tashqi qavatida {n} ta elektron bor. {B} atomida — {m} ta: qavat tugallanishi uchun {8−m} ta yetishmaydi.» | "An atom of {A} has {n} outer electron(s). An atom of {B} has {m}: it needs {8−m} more to complete the shell." |
| Переход электрона | «{A} отдаёт внешний электрон {B}. Теперь у обоих внешний слой завершён — на нём 8 электронов.» | «{A} tashqi elektronini {B} ga beradi. Endi ikkalasining tashqi qavati tugallangan — unda 8 ta elektron.» | "{A} gives its outer electron to {B}. Now both have a complete outer shell of 8 electrons." |
| Ионы | «Атомы стали ионами: {A⁺} и {B⁻}. Разноимённые ионы притягиваются — это <b>ионная связь</b>.» | «Atomlar ionlarga aylandi: {A⁺} va {B⁻}. Qarama-qarshi zaryadli ionlar tortishadi — bu <b>ion bogʻ</b>.» | "The atoms became ions: {A⁺} and {B⁻}. Opposite charges attract — this is an <b>ionic bond</b>." |
| Общая пара | «Атомы объединяют неспаренные электроны в общую пару. Она принадлежит обоим — у каждого теперь {8} внешних электронов.» | «Atomlar juftlashmagan elektronlarini umumiy juftga birlashtiradi. U ikkalasiga tegishli — endi har birida {8} ta tashqi elektron.» | "The atoms join their unpaired electrons into a shared pair. It belongs to both — each now has {8} outer electrons." |
| Кратная связь | «{A} образует с {B} {две/три} общие пары — {двойную/тройную} связь.» | «{A} {B} bilan {ikkita/uchta} umumiy juft — {qoʻsh/uch} bogʻ hosil qiladi.» | "{A} forms {two/three} shared pairs with {B} — a {double/triple} bond." |
| Полярность | «{B} притягивает электроны сильнее, чем {A}, поэтому общие пары смещены к нему. Связь — <b>ковалентная полярная</b>.» | «{B} elektronlarni {A} ga qaraganda kuchliroq tortadi, shuning uchun umumiy juftlar unga siljigan. Bogʻ — <b>qutbli kovalent</b>.» | "{B} pulls electrons more strongly than {A}, so the shared pairs shift towards it. The bond is <b>polar covalent</b>." |
| Неполярная | «Атомы одинаковые и притягивают общую пару с одинаковой силой. Связь — <b>ковалентная неполярная</b>.» | «Atomlar bir xil va umumiy juftni bir xil kuch bilan tortadi. Bogʻ — <b>qutbsiz kovalent</b>.» | "The atoms are identical and pull the shared pair equally. The bond is <b>non-polar covalent</b>." |
| Форма | «Молекула {F} — {уголок/пирамида/…}: угол {α}. {Неподелённая пара отталкивает общие пары.}» | «{F} molekulasi — {burchakli/piramida/…}: burchak {α}. {Taqsimlanmagan juft umumiy juftlarni itaradi.}» | "The {F} molecule is {bent/a pyramid/…}: the angle is {α}. {The lone pair pushes the shared pairs away.}" |
| Решётка | «Ионы выстраиваются в строгом порядке: каждый ион {A⁺} окружён {k} ионами {B⁻}.» | «Ionlar qatʼiy tartibda joylashadi: har bir {A⁺} ioni {k} ta {B⁻} ioni bilan oʻralgan.» | "The ions line up in strict order: each {A⁺} ion is surrounded by {k} {B⁻} ions." |
| Раствор | «В воде {соль} распадается на ионы {A⁺} и {B⁻}. Их окружают молекулы воды.» | «Suvda {tuz} {A⁺} va {B⁻} ionlariga ajraladi. Ularni suv molekulalari oʻrab oladi.» | "In water {salt} splits into {A⁺} and {B⁻} ions. Water molecules surround them." |
| Осадок | «Ионы {A} и {B} встречаются и уже не расходятся: выпадает {цвет} <b>осадок</b> {F}.» | «{A} va {B} ionlari uchrashadi va endi ajralmaydi: {rang} <b>choʻkma</b> {F} tushadi.» | "{A} and {B} ions meet and stay together: a {colour} <b>precipitate</b> of {F} forms." |
| Зрители | «Ионы {C} и {D} остаются в растворе без изменений — в сокращённом уравнении их нет.» | «{C} va {D} ionlari eritmada oʻzgarishsiz qoladi — qisqa ionli tenglamada ular yoʻq.» | "The {C} and {D} ions stay in solution unchanged — they are not in the net ionic equation." |
| Нейтрализация | «Ион H⁺ кислоты и ион OH⁻ щёлочи соединяются в молекулу воды. Это <b>реакция нейтрализации</b>.» | «Kislotaning H⁺ ioni va ishqorning OH⁻ ioni suv molekulasiga birikadi. Bu <b>neytrallanish reaksiyasi</b>.» | "The acid's H⁺ ion and the alkali's OH⁻ ion join into a water molecule. This is <b>neutralisation</b>." |
| Степени окисления | «У {A} степень окисления {0}, у {B} — {+1}. В реакции они изменятся.» | «{A} ning oksidlanish darajasi {0}, {B} niki — {+1}. Reaksiyada ular oʻzgaradi.» | "{A} has oxidation state {0}, {B} has {+1}. They will change in the reaction." |
| Баланс электронов | «{A} отдаёт {n} электрона — он <b>восстановитель</b>. {B} принимает их — он <b>окислитель</b>. Отдано столько же, сколько принято.» | «{A} {n} ta elektron beradi — u <b>qaytaruvchi</b>. {B} ularni qabul qiladi — u <b>oksidlovchi</b>. Berilgan va qabul qilingan elektronlar soni teng.» | "{A} gives away {n} electrons — it is the <b>reducing agent</b>. {B} takes them — it is the <b>oxidising agent</b>. Electrons lost equal electrons gained." |
| Перенос протона | «Ион H⁺ — ядро атома водорода без электрона — переходит от {донора} к {акцептору}.» | «H⁺ ioni — elektronsiz vodorod atomi yadrosi — {donor} dan {akseptor} ga oʻtadi.» | "An H⁺ ion — a hydrogen nucleus with no electron — moves from {donor} to {acceptor}." |
| Донорно-акцепторная | «{N} отдаёт в общее пользование готовую пару, а {H⁺} — свободное место. Такая связь — <b>донорно-акцепторная</b>.» | «{N} tayyor elektron juftini, {H⁺} esa boʻsh joyini beradi. Bunday bogʻ — <b>donor-akseptor bogʻ</b>.» | "{N} provides a ready pair and {H⁺} an empty place. This bond is <b>donor–acceptor</b> (dative)." |
| Гидратация | «Молекулы воды поворачиваются кислородом к иону {A⁺} и встраиваются в кристалл.» | «Suv molekulalari kislorod tomoni bilan {A⁺} ioniga buriladi va kristallga joylashadi.» | "Water molecules turn their oxygen towards the {A⁺} ion and settle into the crystal." |
| Разложение | «При нагревании связи в {F} рвутся: {газ} улетает, остаётся {остаток}.» | «Qizdirilganda {F} dagi bogʻlar uziladi: {gaz} uchib ketadi, {qoldiq} qoladi.» | "On heating, bonds in {F} break: {gas} escapes and {residue} remains." |
| Итог | «{Название} — {цвет, состояние при 25 °C}. {Одна деталь из жизни.}» | «{Nomi} — {rangi, 25 °C dagi holati}. {Hayotdan bitta misol.}» | "{Name} is {colour, state at 25 °C}. {One real-life detail.}" |

**Запреты (текст).**
- Нет «молекулы NaCl», «молекулы соли/щёлочи/оксида металла»; у ионных — «формульная единица», «ионы», «кристалл».
- Нет слов «орбиталь», «гибридизация», «подуровень», записей 3s¹/3p⁵, «σ/π» в подписях шагов. Кратность — словами
  («двойная связь», «две общие пары»). «Возбуждение» — одной фразой: «атом серы распаривает электроны: неспаренных
  становится шесть».
- Нет «электрон вращается по орбите». Электрон «находится на слое», «переходит», «смещён».
- Нет «атом хочет / стремится / любит». Допустимо: «не хватает одного электрона», «притягивает сильнее».
- Нет оценочных «очень важно», «интересно, что». Нет восклицательных знаков. Нет вопросов к зрителю.
- Не называть структурный тип решётки, если в `final.lattice` стоит `"schema"`. Не называть цвет, угол, температуру,
  которых нет в `plan.json` / таблице правил / карточке вещества.
- У ковалентных веществ — никогда «отдаёт/принимает электрон»: только «общая пара», «смещена».
- H⁺ в растворе: при первом появлении — сноска «в растворе H⁺ связан с молекулой воды (H₃O⁺)».
- Латинские названия индикаторов и приборов не нужны. Единицы: °C, «с.» (страница), пробел перед °C.
- UZ: узбекская латиница с `oʻ`, `gʻ` (знак ʻ U+02BB), без кириллицы; термины — из § 2. EN: British school spelling
  (colour, neutralisation, sulfur — как в IUPAC), короткие фразы.
- **UZ — одно написание везде** (решение ревью 03.12; машинный список — `terms.json` → `forbidden`):

  | Пишем | Не пишем |
  |---|---|
  | qutbli kovalent bogʻ · qutbsiz kovalent bogʻ | kovalent qutbli (bogʻ) · kovalent qutbsiz (bogʻ) |
  | yakka bogʻ (одинарная; пара к qoʻsh bogʻ, uch bogʻ) | oddiy bogʻ |
  | gidroksid ioni, gidroksid ionlari | gidroksid-ion, gidroksid ion |
  | suyuqlanish temperaturasi · qaynash temperaturasi | suyuqlanish harorati, erish temperaturasi · qaynash harorati |
  | bir / ikki / uch asosli kislota | … negizli kislota |
  | pushti rang (фенолфталеин в щёлочи; RU — «малиновый») | malinarang, toʻq qizil rang |
  | ion bogʻ | ionli bogʻ («ionli» — только «ionli kristall panjara», «ionli tenglama») |
  | Probel (boʻsh joy) — клавиша пробела в подсказках плеера | probel со строчной, без пояснения |

  Узбекских изданий Kimyo в репозитории нет (в папках «книга N класс» — только русские PDF), поэтому порядок слов
  «qutbli kovalent bogʻ» принят по предложению ревью и по школьной традиции, а не сверен с книгой. В текстах
  приложения пока встречаются оба порядка («kovalent qutbli» — 26 раз, «qutbli kovalent» — 7; «oddiy bogʻ» — 36 раз,
  «yakka bogʻ» — ни разу): сцены «Как образуется» пишем по таблице выше, остальное приложение выравнивается на W3.
  Шесть сценариев-эталонов фундамента написаны до этого решения — их узбекские строки надо поправить
  («kovalent qutbli bogʻ», «gidroksid-ion», «malinarang», «suyuqlanish harorati»).
- Валидатор сценариев обязан прогонять все тексты через `terms.json`: `forbidden[i].re` — исходник RegExp с флагами
  `"iu"`, `lang` — к какому языку применять (`any` — ко всем). Запреты стиля этого раздела там же: «молекула NaCl»,
  «орбиталь», «гибридизация», записи 3s¹, σ/π, «стремится», «происходит отдача», восклицательные и вопросительные знаки.

**Запреты (кадр).** Одна главная вещь в кадре. Оранжевое свечение — только на том, о чём текст шага. Подписи атомов —
под атомом (слои «2, 8, <b>1</b>» + мелкая строка), заряды — справа сверху от шарика, чипы степени окисления — над
атомом, δ+/δ− — рядом с атомом со стороны, противоположной связи. Ничего не ставить в правую верхнюю зону
(уравнение и ярлыки) и в нижние 150 px (подпись шага).

---

## 2. Словарь терминов RU / UZ / EN

Узбекский — как в `brain/persona/uzGlossary.ts` и текстах приложения; спорные написания решены в § 1 («одно
написание»). Эта таблица — источник `terms.json` → `preferred` (сборщик читает её строки `| № | RU | UZ | EN |`).

| № | RU | UZ | EN |
|---|---|---|---|
| 1 | атом | atom | atom |
| 2 | молекула | molekula | molecule |
| 3 | ион | ion | ion |
| 4 | катион | kation | cation |
| 5 | анион | anion | anion |
| 6 | ядро атома | atom yadrosi | nucleus |
| 7 | заряд ядра | yadro zaryadi | nuclear charge |
| 8 | протон | proton | proton |
| 9 | нейтрон | neytron | neutron |
| 10 | электрон | elektron | electron |
| 11 | электронный слой | elektron qavat | electron shell |
| 12 | внешний слой | tashqi qavat | outer shell |
| 13 | предпоследний слой | tashqaridan ikkinchi qavat | next-to-outer shell |
| 14 | завершённый слой | tugallangan qavat | complete (full) shell |
| 15 | внешние электроны | tashqi qavat elektronlari | outer electrons |
| 16 | валентные электроны | valent elektronlar | valence electrons |
| 17 | неспаренный электрон | juftlashmagan elektron | unpaired electron |
| 18 | электронная пара | elektron juft | electron pair |
| 19 | общая электронная пара | umumiy elektron juft | shared electron pair |
| 20 | неподелённая пара | taqsimlanmagan elektron juft | lone pair |
| 21 | возбуждённое состояние | qoʻzgʻalgan holat | excited state |
| 22 | химическая связь | kimyoviy bogʻ | chemical bond |
| 23 | ковалентная связь | kovalent bogʻ | covalent bond |
| 24 | ковалентная полярная связь | qutbli kovalent bogʻ | polar covalent bond |
| 25 | ковалентная неполярная связь | qutbsiz kovalent bogʻ | non-polar covalent bond |
| 26 | ионная связь | ion bogʻ | ionic bond |
| 27 | металлическая связь | metall bogʻ | metallic bond |
| 28 | водородная связь | vodorod bogʻ | hydrogen bond |
| 29 | донорно-акцепторная связь | donor-akseptor bogʻ | donor–acceptor (dative) bond |
| 30 | донор | donor | donor |
| 31 | акцептор | akseptor | acceptor |
| 32 | одинарная связь | yakka bogʻ | single bond |
| 33 | двойная связь | qoʻsh bogʻ | double bond |
| 34 | тройная связь | uch bogʻ | triple bond |
| 35 | электроотрицательность | elektromanfiylik | electronegativity |
| 36 | частичный заряд | qisman zaryad | partial charge |
| 37 | диполь | dipol | dipole |
| 38 | полярная молекула | qutbli molekula | polar molecule |
| 39 | неполярная молекула | qutbsiz molekula | non-polar molecule |
| 40 | валентность | valentlik | valency |
| 41 | степень окисления | oksidlanish darajasi | oxidation state |
| 42 | окислитель | oksidlovchi | oxidising agent |
| 43 | восстановитель | qaytaruvchi | reducing agent |
| 44 | окисление | oksidlanish | oxidation |
| 45 | восстановление | qaytarilish | reduction |
| 46 | окислительно-восстановительная реакция | oksidlanish-qaytarilish reaksiyasi | redox reaction |
| 47 | электронный баланс | elektron balans | electron balance |
| 48 | отдаёт электрон | elektron beradi | gives away (loses) an electron |
| 49 | принимает электрон | elektron qabul qiladi | takes (gains) an electron |
| 50 | переход электрона | elektronning oʻtishi | electron transfer |
| 51 | кристаллическая решётка | kristall panjara | crystal lattice |
| 52 | ионная кристаллическая решётка | ionli kristall panjara | ionic lattice |
| 53 | атомная кристаллическая решётка | atomli kristall panjara | giant covalent (atomic) lattice |
| 54 | молекулярная кристаллическая решётка | molekulyar kristall panjara | molecular lattice |
| 55 | металлическая кристаллическая решётка | metall kristall panjara | metallic lattice |
| 56 | узел решётки | panjara tuguni | lattice site |
| 57 | координационное число | koordinatsion son | coordination number |
| 58 | формульная единица | formula birligi | formula unit |
| 59 | простейшая формула | eng oddiy formula | simplest (empirical) formula |
| 60 | структурная формула | tuzilish formulasi | structural formula |
| 61 | электронная формула | elektron formula | electron (dot) formula |
| 62 | простое вещество | oddiy modda | element (simple substance) |
| 63 | сложное вещество | murakkab modda | compound |
| 64 | оксид | oksid | oxide |
| 65 | основный оксид | asosli oksid | basic oxide |
| 66 | кислотный оксид | kislotali oksid | acidic oxide |
| 67 | амфотерный оксид | amfoter oksid | amphoteric oxide |
| 68 | основание | asos | base |
| 69 | щёлочь | ishqor | alkali |
| 70 | кислота | kislota | acid |
| 71 | соль | tuz | salt |
| 72 | кислая соль | nordon tuz | acid salt |
| 73 | основная соль | asosli tuz | basic salt |
| 74 | двойная соль | qoʻsh tuz | double salt |
| 75 | смешанная соль | aralash tuz | mixed salt |
| 76 | комплексная соль | kompleks tuz | complex salt |
| 77 | гидроксид | gidroksid | hydroxide |
| 78 | гидроксид-ион | gidroksid ioni | hydroxide ion |
| 79 | кислотный остаток | kislota qoldigʻi | acid residue (anion of the acid) |
| 80 | ион водорода | vodorod ioni | hydrogen ion |
| 81 | ион аммония | ammoniy ioni | ammonium ion |
| 82 | кристаллогидрат | kristallogidrat | crystal hydrate |
| 83 | кристаллизационная вода | kristallizatsiya suvi | water of crystallisation |
| 84 | раствор | eritma | solution |
| 85 | растворитель | erituvchi | solvent |
| 86 | растворимость | eruvchanlik | solubility |
| 87 | осадок | choʻkma | precipitate |
| 88 | выпадает в осадок | choʻkmaga tushadi | precipitates |
| 89 | выделение газа | gaz ajralishi | gas evolution |
| 90 | электролит | elektrolit | electrolyte |
| 91 | слабый электролит | kuchsiz elektrolit | weak electrolyte |
| 92 | диссоциация | dissotsilanish | dissociation |
| 93 | ионное уравнение | ionli tenglama | ionic equation |
| 94 | полное ионное уравнение | toʻliq ionli tenglama | full ionic equation |
| 95 | сокращённое ионное уравнение | qisqa ionli tenglama | net ionic equation |
| 96 | уравнение реакции | reaksiya tenglamasi | chemical equation |
| 97 | коэффициент | koeffitsiyent | coefficient |
| 98 | исходные вещества | dastlabki moddalar | reactants |
| 99 | продукты реакции | reaksiya mahsulotlari | products |
| 100 | реакция соединения | birikish reaksiyasi | combination reaction |
| 101 | реакция разложения | parchalanish reaksiyasi | decomposition reaction |
| 102 | реакция замещения | oʻrin olish reaksiyasi | displacement reaction |
| 103 | реакция обмена | almashinish reaksiyasi | exchange (double displacement) reaction |
| 104 | реакция нейтрализации | neytrallanish reaksiyasi | neutralisation |
| 105 | гидратация | gidratlanish | hydration |
| 106 | отщепление воды (дегидратация) | degidratlanish | dehydration |
| 107 | гидролиз | gidroliz | hydrolysis |
| 108 | диспропорционирование | disproporsiyalanish | disproportionation |
| 109 | катализатор | katalizator | catalyst |
| 110 | обратимая реакция | qaytar reaksiya | reversible reaction |
| 111 | химическое равновесие | kimyoviy muvozanat | chemical equilibrium |
| 112 | экзотермическая реакция | ekzotermik reaksiya | exothermic reaction |
| 113 | нагревание | qizdirish | heating |
| 114 | охлаждение | sovitish | cooling |
| 115 | выпаривание | bugʻlatish | evaporation |
| 116 | кристаллизация | kristallanish | crystallisation |
| 117 | сплавление | birga suyuqlantirish | fusion (melting together) |
| 118 | горение | yonish | burning |
| 119 | пламя | alanga | flame |
| 120 | индикатор | indikator | indicator |
| 121 | лакмус | lakmus | litmus |
| 122 | фенолфталеин | fenolftalein | phenolphthalein |
| 123 | газ | gaz | gas |
| 124 | жидкость | suyuqlik | liquid |
| 125 | твёрдое вещество | qattiq modda | solid |
| 126 | агрегатное состояние | agregat holat | state of matter |
| 127 | форма молекулы | molekula shakli | shape of the molecule |
| 128 | валентный угол | valent burchak | bond angle |
| 129 | линейная | chiziqli | linear |
| 130 | угловая («уголок») | burchakli | bent |
| 131 | пирамида | piramida | pyramid |
| 132 | тетраэдр | tetraedr | tetrahedron |
| 133 | плоский треугольник | yassi uchburchak | flat triangle (trigonal planar) |
| 134 | октаэдр | oktaedr | octahedron |
| 135 | каркас | karkas | framework |
| 136 | цепь | zanjir | chain |
| 137 | слой (в кристалле) | qatlam | layer |
| 138 | кислородный мостик | kislorod koʻprigi | oxygen bridge |
| 139 | полимер | polimer | polymer |
| 140 | димер | dimer | dimer |
| 141 | пероксид | peroksid | peroxide |
| 142 | гидрид | gidrid | hydride |
| 143 | карбид | karbid | carbide |
| 144 | амфотерность | amfoterlik | amphoteric behaviour |
| 145 | аллотропия | allotropiya | allotropy |
| 146 | температура плавления | suyuqlanish temperaturasi | melting point |
| 147 | температура кипения | qaynash temperaturasi | boiling point |
| 148 | модель | model | model |
| 149 | схема | sxema | diagram |
| 150 | итог | xulosa | summary |
| 151 | двухосновная кислота | ikki asosli kislota | dibasic acid |
| 152 | одноосновная кислота | bir asosli kislota | monobasic acid |
| 153 | трёхосновная кислота | uch asosli kislota | tribasic acid |
| 154 | малиновая окраска (фенолфталеин в щёлочи) | pushti rang | pink colour |
| 155 | клавиша «Пробел» | Probel (boʻsh joy) | Space |

Названия веществ и семейств на UZ/EN — из `catalogFamilies.ts` и резолверов имён (`src/i18n/compoundNameResolver.ts`),
не переводить заново. Постоянные заголовки шагов: «Что вступает в реакцию» — «Reaksiyaga nima kirishadi» —
"What reacts"; «Строение атомов» — «Atomlarning tuzilishi» — "Structure of the atoms"; «Итог» — «Xulosa» — "Summary".
Заставка: «Как образуется» — «Qanday hosil boʻladi» — "How it forms".

---

## 3. Архетипы: скелеты, раскадровка, `focus`, `final`

### 3.0. Общие правила для всех архетипов

**Архетип по данным** (так собран `plan.json`, так же должен выбирать реестр):

| `type` / `routeKind` | архетип |
|---|---|
| S / любой | `simpleFromAtoms` |
| N / elements, PM / elements | `network` |
| MP / elements | `covalentFromElements` |
| IB, IC / elements | `ionicFromElements` |
| любой / exchange | `exchangeSolution` |
| любой / neutralization | `neutralization` |
| любой / redox | `redox` |
| baseAcidOxide, oxideAcid | `oxideToSalt` |
| oxideWater | `oxideWater` |
| dehydration | `dehydration` |
| decomposition | `decomposition` |
| protonTransfer | `protonTransfer` |
| hydration, mixture | `hydration` |

Итог счёта: 10 / 15 / 45 / 34 / 17 / 24 / 15 / 7 / 6 / 10 / 7 / 8 / 2 = 200 — совпадает со строкой «Счёт» CONTRACT § 4
(сборщик сверяет). У четырёх веществ `routeKind` берётся не из `formationScripts.ts`, а из принятой замены пути
(CONTRACT § 4.1): `n2o5` → dehydration, `salt_nh4_cr2o7` → protonTransfer, `salt_pb_i` и `salt_pb_cl` → exchange.
Реестр и генераторы берут архетип из `plan.json`, а не выводят заново.

**Машинная запись скелетов** — `plan/skeletons.json`: `archetypes.<имя>.steps[]` (`id`, `dur`, `optional`, `durBy`),
`focusRequired` / `focusOptional` (ключи верхнего уровня `focus`), `finalKinds`, `variants` (все варианты архетипа из
плана); общие `durTolerance: 1.5`, `totalRange: [30, 45]`, `intro: 2.2`, `chips: 3`, списки `finalKinds`, `lattices`,
`habits`, `tints`. Ключи `durBy`: `variant:<имя>` — точный вариант; `e:2`, `e>=3`, `e>4` — число электронов
(`focus.electrons`); `pairs>=4` — число общих пар; `protons>=3` — `focus.protons`. `stepExceptions` — три эталона
фундамента (`tb_cl2`, `h2so4`, `ca_oh_2`), у которых id шагов свои: валидатор их по скелету не проверяет.

**Уравнение сценария** (`equation.text`, `equation.cond`) берётся из `plan.json` дословно, с ↓ и ↑. Условие над
стрелкой — только нейтральное к языку (`t°`, `Fe, t°, p`, `V₂O₅, t°`, `200 °C`); условие словами («разряд», «конц.»,
«на холоду», «без воздуха») — сноской из `notes` плана или фразой шага. `ionicFull` / `ionicNet` плана переносятся в
`focus` без изменений.

**Время.** Заставка 2,2 с, затем шаги. `id` шагов у архетипа **фиксированы** (ниже) — генератор обращается к ним
через `T.seg(t, stepId, a, b)`. Сценарий может менять `dur` в пределах ±1,5 с от скелета и **пропустить шаг,
помеченный «необязательный»**, но не менять порядок и не добавлять новых id. Сумма — 30–45 с.

**Сетка кадра** (мир 20 × 11,25, центр сцены y ≈ +0,3): левая главная частица x ≈ −3,2, правая x ≈ +3,2; после
сближения — x ≈ ±1,8; подпись под атомом — на 1,25 ниже края внешнего кольца; ярлыки исходных веществ — y ≈ −1,25;
знак «+» между реагентами — x ≈ −0,3. Радиусы колец — `RING = [1.0, 1.55, 2.1, 2.62]`, для 5–6 слоёв — свёрнутая
сердцевина. Масштаб: 1,3 (шарики) → 1,16 (схема атома) → 0,8 (решётка / газ).

**Три уровня** в каждой сцене идут строго по очереди: шарики → электроны → вещество. Переход «шарик → схема атома»
и обратно — 1,2 с, остальные движения — не короче 0,8 с. Каждый электрон и каждая пара — отдельным движением
с паузой ≥ 0,4 с.

**Уравнение** (`equation.text`): реагенты загораются в шаге 1 (по одному, 0,4 с между ними), стрелка с условием и
продукты — в шаге, где продукт впервые назван (указан в скелете знаком ⟶). В «Итоге» — целиком.

**Чипы (ярлыки справа)** — ровно три, в порядке: ① вид связи (или два чипа, если связей два вида — тогда ③
объединяет строение и состояние), ② строение / тип решётки, ③ состояние при 25 °C или ключевое свойство.

**Сноски** (`notes`): на шагах уровня «электроны» — «Схема: размеры атомов и слоёв условны»; на шагах уровня
«вещество» — «Модель: молекулы увеличены в миллионы раз» / «Модель: фрагмент кристалла; ионы уменьшены, чтобы был
виден порядок» / «Модель: показан маленький фрагмент …». Честные оговорки заменяют типовую сноску на своём шаге.

**Общие типы в `focus`:**

```jsonc
// AtomSpec — как показывать атом на уровне «электроны»
{ "el": "Fe",                // символ
  "mode": "full" | "core" | "valence",   // full: Z ≤ 20; core: Z > 20 (свёрнутая сердцевина); valence: одно кольцо
  "shells": [2, 8, 14, 2],   // распределение по слоям (CONTRACT § 2); обязательно всегда
  "n": 1 }                   // сколько таких атомов в кадре (по уравнению для одной формульной единицы)
// IonSpec
{ "f": "Fe³⁺", "n": 2, "shells": [2, 8, 13], "tint": "yellow" }   // shells — только у одноатомных; tint — цвет в растворе
// Species — частица/вещество одной строкой
{ "f": "H₂O", "n": 2 }
```

Все формулы — Unicode-индексы. Все `n` — для **наименьшего целого набора по уравнению**, если не сказано иное.
Цвета (`tint`) — словом из списка: white, black, grey, dark-grey, lead-grey, blue, pale-blue, green, pale-green,
dark-green, grey-green, yellow, pale-yellow, golden-yellow, brass-yellow, yellow-green, pale-yellow-green, orange,
red, dark-red, red-brown, yellow-red, brown, pale-brown, dark-brown, yellow-brown, brown-black, violet, dark-violet,
pale-violet, violet-black, pale-pink, waxy-white (палитру задаёт движок; новых слов не вводить без записи в отчёт).

### 3.1. `simpleFromAtoms` (10) — эталон `cl2`

| # | id | dur | Заголовок-образец | Что в кадре |
|---|---|---|---|---|
| 1 | `atom` | 5,8 | «Атом хлора» | один атом: шарик → схема (ядро +Z, слои, внешние e⁻ парами и по одному); подпись «2, 8, **7**» |
| 2 | `meet` | 5,5 | «Встречаются два атома» | второй атом въезжает справа; подсветка неспаренных e⁻ у обоих |
| 3 | `pair` | 6,0 (7,0 для O₂, N₂; 7,5 для P₄, S₈) | «Общая электронная пара» | внешние слои перекрываются («линза»), неспаренные e⁻ съезжаются в «капсулу» общей пары — **по одной паре** ⟶ |
| 4 | `nonpolar` | 5,0 | «Неполярная связь» | пара ровно посередине; две равные стрелки притяжения; чип ① |
| 5 | `molecule` | 5,5 | «Молекула» | схема → шаростержневая модель (палочки по кратности), поворот; чип ② |
| 6 | `final` | 6,0 | «Итог» | вещество: газ / жидкость / молекулярный кристалл; чип ③ |

Подписи атомов: слои + «внешний слой: n электронов»; после пары — «внешних электронов: 8» (у H — «2»).
Варианты: `diatomic-single` (H₂, F₂, Cl₂, Br₂, I₂), `diatomic-double` (O₂ — две капсулы одна над другой),
`diatomic-triple` (N₂ — три), `tetrahedron` (P₄: шаг `meet` — четыре атома в валентном режиме, `pair` — шесть связей
по одной, `nonpolar` заменяется по смыслу на «Форма: тетраэдр, углы 60°» с тем же id), `crown-ring` (S₈: восемь
атомов в валентном режиме замыкаются в кольцо), `bent-donor` (O₃ — см. § 6).

```jsonc
"focus": {
  "atom": { "el": "Cl", "mode": "full", "shells": [2, 8, 7], "n": 2 },
  "unpaired": 1,                 // неспаренных e⁻ у одного атома до связи
  "lonePairs": 3,                // неподелённых пар у одного атома в молекуле
  "bonds": [[0, 1, 1]],          // [i, j, кратность] по индексам атомов молекулы
  "shape": "diatomic",           // diatomic | bent | tetrahedron | crown
  "angle": null,                 // 117 (O₃), 60 (P₄), 108 (S₈), иначе null
  "donor": null,                 // [[i, j]] — донорно-акцепторные связи i → j (только O₃)
  "from": "atoms"                // atoms | "O₂" (O₃: исходное — молекулы)
}
```

`final`: `{"kind":"gas","molecule":F,"count":6,"tint"?}` · `{"kind":"liquid","molecule":F,"tint","vapor":true}` (Br₂) ·
`{"kind":"molecularCrystal","molecule":F,"packing":"herringbone"|"spheres"|"stackedRings","tint"}` (I₂, P₄, S₈).

### 3.2. `covalentFromElements` (15) — эталоны `co2`, `nh3`

| # | id | dur | Заголовок-образец | Что в кадре |
|---|---|---|---|---|
| 1 | `reactants` | 5,8 | «Что вступает в реакцию» | шаростержневые молекулы/атомы реагентов по уравнению, ярлыки под ними; в конце шага палочки гаснут (разрыв связей), лишние атомы уезжают |
| 2 | `shells` | 6,0 | «Строение атомов» | центральный атом и один атом каждого лиганда — схема слоёв; подписи «2, **4**»; при `excitation` — пары распариваются (0,8 с) с чипом над атомом «4 неспаренных» |
| 3 | `pairs` | 6,5 (до 7,5 при ≥ 4 парах) | «Общие электронные пары» | лиганды подъезжают, пары образуются по одной; донорно-акцепторная — пара целиком уезжает от донора, стрелка «→» ⟶ |
| 4 | `polar` | 5,0 | «Полярная связь» | капсулы пар сдвигаются к более ЭО-атому; δ+ / δ−; чип ① |
| 5 | `shape` | 6,0–7,0 | «Форма молекулы» | схема → модель с настоящим углом; дуга угла с числом; неподелённые пары — «лепестки»; поворот на 60–90°; чип ② |
| 6 | `final` | 6,0 | «Итог» | газ / жидкость / молекулярный кристалл по `final`; подсчёт «из … получается …»; чип ③ |

Подписи: у центра «до восьми не хватает k»; после `pairs` — «у всех по 8 внешних электронов» (у H — 2). Значение ΔЭО —
мелкой строкой в шаге `polar` («ЭО: O 3,44 > C 2,55» — числа из `atomicData.ts`).

```jsonc
"focus": {
  "center": { "el": "C", "mode": "full", "shells": [2, 4], "n": 1 },
  "ligands": [ { "el": "O", "mode": "full", "shells": [2, 6], "n": 2 } ],
  "sources": [ { "f": "C", "kind": "solid" }, { "f": "O₂", "kind": "molecule", "bondOrder": 2 } ],  // что рвётся в шаге 1
  "excitation": { "el": "C", "unpaired": 4 },      // или null
  "pairs": [ { "a": "C", "b": "O", "order": 2, "count": 2, "donor": null } ],   // donor: "O" — если одна из пар донорно-акцепторная
  "shift": { "to": "O", "dEN": 0.89 },             // куда смещены пары; dEN — из formationScripts
  "lonePairs": { "center": 0, "ligand": 2 },
  "shape": "linear",                               // diatomic | linear | bent | pyramid | triangle | tetrahedron | cage
  "angle": 180,                                    // справочный угол, градусы; null для diatomic и cage
  "dipole": "none",                                // none — диполи компенсируются | molecule — молекула-диполь
  "oddElectron": null                              // "N" для NO
}
```

`final`: `gas` / `liquid` (`"hbonds": true` для H₂O) / `molecularCrystal` (`"packing":"cages"` для P₄O₁₀) /
`{"kind":"gas","associates":"zigzag"}` для HF (цепочки из 3–4 молекул с пунктиром водородных связей).

### 3.3. `ionicFromElements` (45) — эталон `nacl`

| # | id | dur | Заголовок-образец | Что в кадре |
|---|---|---|---|---|
| 1 | `reactants` | 5,8 | «Что вступает в реакцию» | слева кусочек металла (6–8 шариков, плотная укладка), справа молекулы неметалла (или кольцо S₈ / кусочек C, P); ярлыки; в конце остаётся по одному атому, связь неметалла гаснет |
| 2 | `shells` | 6,0 | «Строение атомов» | полная схема одного атома металла и одного неметалла (Z > 20 — сердцевина); подписи слоёв; подсветка внешних e⁻ |
| 3 | `transfer` | 6,0 (1 e⁻) · 7,0 (2 e⁻) · 8,0 (≥ 3 e⁻ или ≥ 3 атомов) | «Переход электрона(ов)» | для 1:1 — на полных схемах; иначе все атомы формульной единицы в **валентном режиме**, электроны летят **по одному** дугой; счётчик «отдано n = принято n»; строки `halfReactions` появляются по мере полётов; опустевшее кольцо гаснет |
| 4 | `ions` | 5,5 | «Ионы и ионная связь» | заряды, катион сжимается, анион растёт; стрелки «→ ←»; подписи «11 протонов, 10 электронов» ⟶; чип ① |
| 5 | `lattice` | 7,0 | «Кристаллическая решётка» | ионы → шарики; фрагмент растёт от главной пары слоями; медленный поворот; подсветка соседей одного иона по `cn`; чип ②; легенда ионов слева внизу |
| 6 | `final` | 5,5 | «Итог» | решётка целиком; коэффициенты уравнения объяснены одной фразой; чип ③ |

Если электрон уходит с предпоследнего слоя (`fromInner > 0`) — сердцевина разворачивается на 1 кольцо, электрон
летит с него **после** внешних, подпись «2, 8, **13**». При `covalentNote: true` — сноска «связь ионная с заметной
долей ковалентности» на шагах `ions`–`final`.

```jsonc
"focus": {
  "metal":    { "el": "Fe", "mode": "core", "shells": [2, 8, 14, 2], "n": 1,
                "ion": { "f": "Fe³⁺", "shells": [2, 8, 13] }, "gives": 3, "fromInner": 1 },
  "nonmetal": { "el": "Cl", "mode": "full", "shells": [2, 8, 7], "n": 3,
                "ion": { "f": "Cl⁻", "shells": [2, 8, 8] }, "takes": 1,
                "source": { "f": "Cl₂", "kind": "molecule", "bondOrder": 1 },   // kind: molecule | ring (S₈) | solid (C, P, S) | liquid (Br₂, Hg — у металла)
                "bondKept": null },                 // { "order": 1 } — пероксид/надпероксид: связь O–O остаётся
  "extraCations": [],                               // [{ "f": "Fe²⁺", "n": 1, "shells": [2,8,14], "gives": 2 }] — Fe₃O₄
  "electrons": 3,                                   // всего на формульную единицу; = Σ gives·n = Σ takes·n
  "halfReactions": [ "Fe⁰ − 3e⁻ → Fe³⁺", "Cl⁰ + 1e⁻ → Cl⁻" ],
  "dEN": 1.33,
  "covalentNote": true,                             // ΔЭО < 1,5 или пометка «модель» в plan.json
  "metalSource": { "kind": "solid" }                // solid | liquid (Hg)
}
```

Варианты (`variant`): `ab-…` (1:1), `ab2-…`, `a2b-…`, `ab3-…`, `a2b3-…`, `a3b2-…`, `a4b3-…` — стехиометрия;
суффикс — вид итога (`rocksalt`, `layered`, `chain`, `dimer`, `schema`, `hydride`, `covalent`); `peroxide`,
`superoxide`, `spinel-mixed` — особые (§ 6).

`final` (общий для всех ионных веществ, в `plan.json` заполнен):
```jsonc
{ "kind": "ionicLattice",
  "lattice": "rocksalt",       // rocksalt | cscl | sphalerite | wurtzite | corundum | troilite | zncl2 | litharge | calcite | barite |
                               // antifluorite | rutile | cuprite | tenorite | layeredCdCl2 | layeredCdI2 | layeredMX3 | spinel |
                               // chainCuCl2 | chainHgO | dimerM2X6 | schema
  "gen": "nacl",               // ключ генератора crystalData.ts, если есть
  "cn": [6, 6],                // [соседей у катиона, соседей у аниона]; null — не подсвечивать число, не называть
  "ions": [ { "f": "Na⁺", "n": 1 }, { "f": "Cl⁻", "n": 1 } ],   // на формульную единицу
  "habit": "crystal",          // crystal | precipitate (хлопья/муть, затем фрагмент решётки) | crystalFromSolution (после выпаривания) | smoke
  "tint": "white",
  "source": "…" }              // строка «Итог» из таблицы правил — читать обязательно, там детали
```
`lattice: "schema"` — обобщённый фрагмент с верным соотношением ионов, тип не называть; **у `schema` всегда
`cn: [null, null]`** — число соседей не подсвечивать и не называть (справочное число, например «9 соседей» у BaCl₂ и
PbCl₂, есть только в `final.source`). `rutile` у CaCl₂ и CrCl₂ — упрощение (настоящая решётка — искажённый рутил):
сноска из `notes`. `layeredCdI2` у Ca(OH)₂, Mg(OH)₂, Fe(OH)₂ — слой катионов между двумя слоями OH⁻, у катиона 6
соседей; в текстах тип не называть, только «слои». `spinel` — показать как
FeO·Fe₂O₃ / MnO·Mn₂O₃ с подписями +2/+3.

### 3.4. `exchangeSolution` (34)

| # | id | dur | Заголовок-образец | Что в кадре |
|---|---|---|---|---|
| 1 | `solutions` | 5,5 | «Два раствора» | два «стакана»-облака с цветом раствора, ярлыки формул; сливаются |
| 2 | `ions` | 6,0 | «Ионы в растворе» | ионы обоих веществ среди молекул воды (вода — бледные уголки, 10–14 шт.); у каждого вида иона подпись; полное ионное уравнение строкой внизу сцены |
| 3 | `meet` | 6,5 | «Встреча ионов» | нужные ионы подсвечены и сближаются; молекулы воды расступаются; «зрители» тускнеют до 35 % |
| 4 | `sign` | 5,5 | «Осадок» / «Газ» / «Слабая кислота» | признак реакции: хлопья цвета `product.tint` оседают ↓ / пузырьки ↑ / молекула слабого электролита ⟶; чип ① |
| 5 | `net` | 5,0 | «Сокращённое уравнение» | «зрители» вычёркиваются из полного ионного, остаётся сокращённое (крупно) |
| 6 | `structure` | 6,0 | «Строение» | крупно продукт: фрагмент решётки осадка / модель молекулы / цепь; чип ② |
| 7 | `final` | 5,5 | «Итог» | осадок на дне под раствором со «зрителями» или молекулы продукта; чип ③ |

Шаг `net` пропускается только у вариантов без ионного уравнения — `volatile-acid`, `acid-anhydride`,
`acid-anhydride-chain` (твёрдая соль + концентрированная кислота; в плане у них нет `ionicNet`) — тогда `structure`
длиннее. У `complex-dissolve` ионное уравнение есть: Zn(OH)₂ + 2OH⁻ → [Zn(OH)₄]²⁻. Электронные схемы атомов в этом архетипе не разворачиваются, кроме
одного места: в шаге `structure` у многоатомного иона допускается валентный режим (точки Льюиса) на 2–3 с.

```jsonc
"focus": {
  "solutions": [ { "f": "CuSO₄", "tint": "blue",  "ions": [ { "f": "Cu²⁺", "n": 1, "tint": "blue" }, { "f": "SO₄²⁻", "n": 1 } ] },
                 { "f": "NaOH",  "tint": null,   "ions": [ { "f": "Na⁺", "n": 2 }, { "f": "OH⁻", "n": 2 } ] } ],
                 // нерастворимый/твёрдый реагент: { "f": "CaCO₃", "solid": true, "tint": "white", "ions": [...] }
  "meet": [ { "f": "Cu²⁺", "n": 1 }, { "f": "OH⁻", "n": 2 } ],
  "spectators": [ "Na⁺", "SO₄²⁻" ],
  "sign": "precipitate",        // precipitate | gas | weak | dissolve | color | distill
  "product": { "f": "Cu(OH)₂", "tint": "blue", "texture": "jelly" },   // texture: jelly | curdy | flakes | powder | crystals | needles | gel | oil
  "byproducts": [],             // [{ "f": "CO₂", "sign": "gas" }, { "f": "BaSO₄", "sign": "precipitate", "tint": "white" }]
  "ionicFull": "Cu²⁺ + SO₄²⁻ + 2Na⁺ + 2OH⁻ → Cu(OH)₂↓ + 2Na⁺ + SO₄²⁻",
  "ionicNet":  "Cu²⁺ + 2OH⁻ → Cu(OH)₂↓",      // null для вариантов без шага net
  "mechanism": null,            // "protonToAnion" | "condense" | "split" | "complex" | "dehydrate" — что именно происходит при встрече
  "after": null                 // { "text": "amphoteric" | "oxidizesInAir" | "darkensInLight", ... } — деталь для «Итога»
}
```

Варианты: `precip-hydroxide`, `precip-amphoteric` (в «Итоге» осадок частично растворяется от лишней капли щёлочи —
1,5 с, без нового уравнения), `precip-oxide` (Ag₂O: промежуточный AgOH на 1 с), `precip-basic-salt`, `precip-salt`, `precip-salt-recrystallize`
(PbI₂: в «Итоге» осадок растворяется в горячей воде и выпадает блёстками — 1,5–2 с, `after.text: "recrystallize"`),
`gas-out` (CO₂↑ или SiH₄↑), `byproduct-precip` / `precip-byproduct` (осадок — побочный BaSO₄, продукт остаётся в
растворе), `proton-to-anion`, `condense-anion`, `split-anion`, `weak-molecule`, `volatile-acid`,
`acid-anhydride`, `acid-anhydride-chain`, `gel-polymer`, `complex-dissolve` — см. § 6.

`final`: `ionicLattice` c `"habit":"precipitate"` · `solution` · `liquid` · `gas` · `chain`.
```jsonc
{ "kind": "solution", "species": ["H⁺", "MnO₄⁻"], "tint": "violet",
  "weak": true,            // показать и молекулы, и немного ионов (слабый электролит)
  "reversible": true,      // стрелка ⇄ и обратный распад на экране
  "onlySolution": true,    // вещество существует только в растворе — сказать в «Итоге»
  "thenCrystal": true,     // после раствора — кристаллы при выпаривании (Fe(NO₃)₂)
  "complex": { "center": "Zn²⁺", "ligand": "OH⁻", "n": 4, "shape": "tetrahedron" } }
{ "kind": "chain", "unit": "SiO₄", "links": 3, "side": "O–H", "habit": "gel" | "glass", "tint"? }
```

### 3.5. `neutralization` (17)

| # | id | dur | Заголовок-образец | Что в кадре |
|---|---|---|---|---|
| 1 | `reactants` | 5,5 | «Кислота и щёлочь» | два раствора (или раствор кислоты + кусочек нерастворимого основания); индикатор, если есть: цвет раствора щёлочи/кислоты |
| 2 | `ions` | 6,0 | «Ионы в растворах» | H⁺ и анионы кислоты, катионы и OH⁻ (у нерастворимого основания — фрагмент решётки, OH⁻ на поверхности) |
| 3 | `proton` | 6,5 (7,5 при ≥ 3 H⁺) | «H⁺ + OH⁻ → H₂O» | каждый H⁺ летит к своему OH⁻ **по одному**; у O появляется вторая связь O–H (общая пара из неподелённой пары O); счётчик молекул воды; чип ① «реакция нейтрализации» ⟶ |
| 4 | `salt` | 5,0 | «Ионы соли остаются» | вода бледнеет, катионы и анионы соли подсвечены; индикатор меняет цвет; чип ② |
| 5 | `crystal` | 6,5 | «Выпаривание» / «Осадок» | вода уходит вверх (пар), ионы сближаются в решётку — или осадок выпадает сразу (`isolate: "precipitate"`) |
| 6 | `final` | 5,5 | «Итог» | кристалл / осадок; чип ③ |

```jsonc
"focus": {
  "acid": { "f": "H₂SO₄", "n": 1, "ions": [ { "f": "H⁺", "n": 2 }, { "f": "SO₄²⁻", "n": 1 } ] },
  "base": { "f": "NaOH", "n": 2, "soluble": true, "tint": null,
            "ions": [ { "f": "Na⁺", "n": 2 }, { "f": "OH⁻", "n": 2 } ] },
  "protons": 2,                  // сколько H⁺ переходит (= молекул воды)
  "stepwise": null,              // ["H₂PO₄⁻", "HPO₄²⁻", "PO₄³⁻"] — показать промежуточные анионы подписью
  "remainsH": 0,                 // сколько H осталось в анионе (кислые соли): 1 — HSO₄⁻, HPO₄²⁻
  "salt": { "cation": { "f": "Na⁺", "n": 2 }, "anion": { "f": "SO₄²⁻", "n": 1 } },
  "indicator": { "name": "litmus", "from": "red", "to": "violet" },   // или null; phenolphthalein: crimson → colourless
  "isolate": "evaporate",        // evaporate | precipitate | both (BaSO₄: вода и осадок сразу)
  "ionicNet": "H⁺ + OH⁻ → H₂O",
  "solutionTint": { "before": null, "after": null }   // цвет раствора до/после (Fe³⁺ — yellow, Cr³⁺ — violet, Cu²⁺ — blue)
}
```
Варианты: `strong-1`, `strong-2`, `stepwise-3`, `acid-salt-1of2`, `acid-salt-2of3`, `neutral-precip`,
`neutral-precip-partial`, `precip-3-2`, `insoluble-base-2 / -3 / -6` (число — сколько H⁺; основание — твёрдый
осадок, который «тает» с поверхности). `final`: `ionicLattice`, `habit` = `crystalFromSolution` | `precipitate`.

### 3.6. `redox` (24)

| # | id | dur | Заголовок-образец | Что в кадре |
|---|---|---|---|---|
| 1 | `reactants` | 5,5 | «Что вступает в реакцию» | реагенты на уровне частиц (металл — кусочек решётки; раствор — ионы среди воды; газ — молекулы) |
| 2 | `states` | 5,5 | «Степени окисления» | над атомами, которые её меняют, — чипы «0», «+1», «+5»; остальные атомы тусклые |
| 3 | `balance` | 6,5 | «Электронный баланс» | «доска» слева внизу: две строки `halfReactions` появляются по очереди, множители, подписи «восстановитель» / «окислитель»; чип ① |
| 4 | `transfer` | 6,5 (до 8,0 при > 4 e⁻) | «Электроны переходят» | электроны летят от восстановителя к окислителю по одному (при > 6 e⁻ — группами по 2 с числом «×2»); чипы степеней меняются в момент прихода |
| 5 | `products` | 6,0 | «Что получилось» | новые связи/ионы: газ ↑ (H₂, NO, NO₂ бурый, O₂), ионы в растворе, осадок, смена цвета ⟶; чип ② |
| 6 | `final` | 5,5 | «Итог» | строение продукта по `final`; чип ③ |

У ковалентных продуктов (MP: HNO₃, NO₂, SO₃, HClO, N₂O₃) в шаге `transfer` электроны **не летят точками** —
показывается смещение общих пар к окислителю и смена чипов степени окисления (сноска: «степень окисления —
условный заряд»). `transfer` для них называется «Электроны смещаются».

```jsonc
"focus": {
  "pattern": "metalAcid",        // metalAcid | metalWater | metalHNO3 | peroxideReduce | ionOxidation | disproportionation |
                                 // comproportionation | oxidationO2 | carbothermic | radicalPair
  "reducer":  { "f": "Fe",  "el": "Fe", "from": 0,  "to": 2, "e": 2, "n": 1, "atom": { "el": "Fe", "mode": "core", "shells": [2,8,14,2] } },
  "oxidizer": { "f": "H⁺",  "el": "H",  "from": 1,  "to": 0, "e": 1, "n": 2 },
  "halfReactions": [ "Fe⁰ − 2e⁻ → Fe²⁺", "2H⁺ + 2e⁻ → H₂⁰" ],
  "electrons": 2,                // всего по балансу для уравнения сцены
  "covalent": false,             // true — электроны не летят, пары смещаются
  "spectators": [ "SO₄²⁻" ],
  "gas": { "f": "H₂", "tint": null, "n": 1 },        // или null
  "colorChange": { "from": null, "to": "pale-green" }, // цвет раствора/вещества
  "products": [ { "f": "Fe²⁺", "n": 1 }, { "f": "SO₄²⁻", "n": 1 } ],
  "isolate": "evaporate"         // evaporate | none | solid (продукт сразу твёрдый)
}
```
`final`: `ionicLattice` (соли и оксиды), `gas` (NO₂ — `tint: "brown"`), `liquid` (HNO₃, SO₃, N₂O₃ — `onlyCold`),
`solution` (HClO).

### 3.7. `oxideToSalt` (15)

| # | id | dur | Заголовок-образец | Что в кадре |
|---|---|---|---|---|
| 1 | `reactants` | 5,5 | «Что вступает в реакцию» | основный оксид / щёлочь (ионы) и кислотный оксид (молекула или каркас) либо кислота (H⁺ и анионы) |
| 2 | `particles` | 6,0 | «Частицы и заряды» | крупно: O²⁻ (или OH⁻) с неподелёнными парами в валентном режиме и молекула-акцептор с δ+ на центральном атоме — либо O²⁻ и два H⁺ |
| 3 | `attack` | 6,5 | «Пара кислорода — к атому …» / «O²⁻ забирает два H⁺» | пара O едет к центральному атому (стрелка-дуга), одна из двойных связей акцептора раскрывается в одинарную; либо два H⁺ по одному садятся на O²⁻ ⟶ |
| 4 | `anion` | 6,0 | «Кислотный остаток» | многоатомный ион целиком: форма, угол, кратности, заряд за скобками; чипы ① (ионная) и ② (в ионе — ковалентная полярная) |
| 5 | `lattice` | 6,5 | «Кристалл» / «Раствор» | катионы + многоатомные ионы → фрагмент решётки (ион повёрнут кислородом к катиону) или выпаривание |
| 6 | `final` | 5,5 | «Итог» | чип ③ |

```jsonc
"focus": {
  "mechanism": "pairToCenter",   // pairToCenter (O²⁻/OH⁻ → C, S, Si…) | protonToOxide (O²⁻ + 2H⁺ → H₂O) | breakBridges (расплав: O²⁻/OH⁻ рвёт Si–O–Si, Al–O–Al)
  "donor":    { "f": "CaO", "particle": "O²⁻", "n": 1, "cation": { "f": "Ca²⁺", "n": 1 } },   // particle: "O²⁻" | "OH⁻" | "CO₃²⁻"
  "acceptor": { "f": "CO₂", "center": "C", "n": 1, "kind": "molecule" },   // kind: molecule | framework (SiO₂) | lattice (Al₂O₃, ZnO) ; для protonToOxide — { "f": "H₂SO₄", "protons": 2, "anion": "SO₄²⁻" }
  "anion": { "f": "CO₃²⁻", "shape": "triangle", "angle": 120, "bonds": [ ["C","O",2,1], ["C","O",1,2] ], "lonePairOnCenter": false, "polymer": null },
             // bonds: [центр, лиганд, кратность, сколько таких]; polymer: { "unit": "SiO₄", "links": 3 } — цепочечный анион
  "water": 0,                    // сколько H₂O выделяется
  "medium": "solid",             // solid | solution | melt
  "colorChange": null,           // { "from": "black", "to": "blue" } — CuO → Cu²⁺
  "note": null                   // "inSolutionComplex" — NaAlO₂, Na₂ZnO₂: в растворе [Al(OH)₄]⁻ / [Zn(OH)₄]²⁻
}
```
Варианты: `oxide-ion-to-center`, `hydroxide-1-to-center`, `hydroxide-2-to-center` (второй OH⁻ отнимает H⁺ у HCO₃⁻ /
HSO₃⁻ → вода), `carbonate-co2-water`, `melt-break-bridges`, `melt-oxide-bridges`, `melt-amphoteric`, `oxide-acid`.
`final`: `ionicLattice` (силикаты — с `source` о цепях) или `solution` c `onlySolution` (Ca(HCO₃)₂).

### 3.8. `oxideWater` (7) — эталоны `h2so4`, `ca_oh_2`

| # | id | dur | Заголовок-образец | Что в кадре |
|---|---|---|---|---|
| 1 | `reactants` | 5,8 | «Что вступает в реакцию» | оксид (молекула / ионы / клетка P₄O₁₀) и молекула воды |
| 2 | `charges` | 6,0 | «Заряды в молекулах» / «Ион кислорода и вода» | δ+ на центральном атоме оксида, δ− на O воды — или O²⁻ (валентный режим, 8 e⁻) и H воды |
| 3 | `attach` | 7,0 | «Присоединение воды» / «Переход иона водорода» | O воды образует связь с центром, один H перескакивает на соседний O — либо H⁺ уходит от воды к O²⁻ → 2 OH⁻ ⟶ |
| 4 | `structure` | 6,0 | «Строение молекулы» / «Гидроксид …» | продукт: группы O–H подсвечены, кратности; у оснований — катион притягивает OH⁻; чипы ①② |
| 5 | `inWater` | 6,0 | «Почему это кислота» / «Кристалл» | кислота: в воде отщепляет H⁺ (сноска про H₃O⁺), лакмус; основание: решётка или OH⁻ в растворе и фенолфталеин |
| 6 | `final` | 5,5 | «Итог» | чип ③ |

```jsonc
"focus": {
  "oxide": { "f": "SO₃", "kind": "acidic", "n": 1, "center": "S", "structure": "molecule" },   // kind: acidic | basic; structure: molecule | ions | cage
  "water": 1,
  "mechanism": "addWater",       // addWater | protonToOxide | openCage (P₄O₁₀ → H₃PO₄ / (HPO₃)ₙ)
  "product": { "f": "H₂SO₄", "n": 1, "center": "S", "groupsOH": 2, "doubleO": 2, "shape": "tetrahedron" },
               // для основания: { "f": "Ca(OH)₂", "cation": "Ca²⁺", "hydroxides": 2 }
  "ionsInWater": [ "H⁺", "HSO₄⁻", "SO₄²⁻" ],
  "reversible": false,           // true — H₂CO₃, H₂SO₃ (⇄, продукт распадается обратно)
  "heat": true,                  // «пар»/разогрев
  "indicator": { "name": "litmus", "to": "red" }
}
```
`final`: `liquid` (H₂SO₄) · `molecularCrystal` (H₃PO₄) · `solution` c `weak`, `reversible` (H₂CO₃, H₂SO₃) ·
`ionicLattice` (NaOH, Ca(OH)₂) · `chain` c `"habit":"glass"` (HPO₃).

### 3.9. `dehydration` (6)

| # | id | dur | Заголовок-образец | Что в кадре |
|---|---|---|---|---|
| 1 | `reactant` | 5,5 | «Исходное вещество» | гидроксид (катион + 2 OH⁻) или две молекулы кислоты; группы O–H подсвечены |
| 2 | `heat` | 5,0 | «Нагревание» | тёплый фон-свечение снизу, частицы дрожат (амплитуда ≤ 0,06, медленно); условие над стрелкой |
| 3 | `approach` | 6,0 | «Две группы O–H» | две группы сближаются; H одной подсвечен, O другой — с неподелённой парой |
| 4 | `waterOut` | 6,0 | «Вода уходит» | H⁺ перескакивает, молекула H₂O отделяется и улетает вверх ⟶ |
| 5 | `result` | 6,5 | «Оксид» / «Мостик P–O–P» | остаток: O²⁻ рядом с катионом → решётка; либо мостик O между двумя тетраэдрами; чипы ①② |
| 6 | `final` | 5,5 | «Итог» | чип ③ |

```jsonc
"focus": {
  "source": { "f": "Fe(OH)₂", "n": 1, "kind": "hydroxide" },   // hydroxide | acid
  "groups": 2,                   // сколько групп O–H участвует
  "waterOut": 1,
  "agent": null,                 // "P₂O₅" — водоотнимающее вещество (Cl₂O₇, N₂O₅); показать как «ловушку» воды справа, без его механизма
  "heat": "t°",                  // условие над стрелкой: "t°", "200 °C", "t°, без воздуха"
  "result": { "kind": "oxideIon", "cation": "Fe²⁺", "anion": "O²⁻" },   // или { "kind": "bridge", "bridge": "P–O–P", "units": ["PO₄", "PO₄"] }
  "noAir": true                  // сноска «без доступа воздуха»
}
```
`final`: `ionicLattice` (`rocksalt`: FeO, CrO, MnO) · `liquid` (Cl₂O₇) · `molecularCrystal` (H₄P₂O₇, N₂O₅).
У варианта `anhydride-by-p2o5` (Cl₂O₇, N₂O₅) нагрева нет: шаг `heat` с тем же id называется «P₂O₅ — ловушка воды».

### 3.10. `decomposition` (10)

| # | id | dur | Заголовок-образец | Что в кадре |
|---|---|---|---|---|
| 1 | `reactant` | 5,5 | «Исходное вещество» | фрагмент решётки исходной соли/оксида, один многоатомный ион крупно |
| 2 | `heat` | 5,0 | «Нагревание» | свечение снизу, дрожание; температура — в условии над стрелкой |
| 3 | `break` | 6,5 | «Связи рвутся» | в крупном ионе гаснет одна связь; при ОВР — чипы степеней окисления и одна строка баланса |
| 4 | `gas` | 6,0 | «Газ улетает» | молекулы O₂ / CO₂ / H₂O собираются и уходят вверх ↑; проба: тлеющая лучинка вспыхивает (`test: "splint"`) ⟶ |
| 5 | `residue` | 6,5 | «Что осталось» | остаток перестраивается в новую решётку/ион; смена цвета; чипы ①② |
| 6 | `final` | 5,5 | «Итог» | чип ③ |

```jsonc
"focus": {
  "source": { "f": "KMnO₄", "n": 2, "ions": [ { "f": "K⁺", "n": 2 }, { "f": "MnO₄⁻", "n": 2 } ], "tint": "dark-violet" },
  "direction": "heat",           // heat | cool (N₂O₄ — см. § 6)
  "condition": "t°",             // "t°", "1100 °C", "> 900 °C", "~550 °C"
  "breaks": [ { "in": "MnO₄⁻", "bond": "Mn–O", "n": 2 } ],
  "redox": { "halfReactions": [ "Mn⁺⁷ + 3e⁻ → Mn⁺⁴", "2O⁻² − 4e⁻ → O₂⁰" ], "focusEl": "Mn", "from": 7, "to": 4 },   // или null (BaCO₃)
  "gas": { "f": "O₂", "n": 1, "test": "splint" },       // test: splint | limewater | none
  "residue": [ { "f": "MnO₂", "tint": "black", "focus": true }, { "f": "K₂MnO₄", "tint": "dark-green", "focus": false } ],
  "anionChange": null            // { "from": "NO₃⁻", "to": "NO₂⁻", "shapeFrom": "triangle", "shapeTo": "bent" }
}
```
`final`: `ionicLattice` · `gas` (N₂O; N₂O₄ — `mix`).

### 3.11. `protonTransfer` (7)

| # | id | dur | Заголовок-образец | Что в кадре |
|---|---|---|---|---|
| 1 | `reactants` | 5,5 | «Что вступает в реакцию» | молекула-акцептор (NH₃ — пирамида) и донор протона (HCl-газ / кислота в растворе / вода) |
| 2 | `lonePair` | 6,0 | «Неподелённая пара азота» | N в валентном режиме: три общие пары и одна неподелённая (подсвечена); у донора — H с δ+ |
| 3 | `proton` | 6,5 | «Переход иона H⁺» | H⁺ (маленький шарик без электрона) отрывается, его пара остаётся у аниона; H⁺ садится на неподелённую пару ⟶; чип ① «донорно-акцепторная связь» |
| 4 | `cation` | 6,0 | «Ион аммония» | NH₄⁺: тетраэдр 109,5°, все четыре связи одинаковые (поворот), заряд + за скобками |
| 5 | `lattice` | 6,5 | «Кристалл» / «Белый дым» | катионы и анионы → решётка (NH₄Cl — тип CsCl 8:8) или кристаллизация из раствора; чип ② |
| 6 | `final` | 5,5 | «Итог» | чип ③ |

```jsonc
"focus": {
  "acceptor": { "f": "NH₃", "atom": "N", "lonePairs": 1, "n": 1, "kind": "molecule" },   // PH₃-сцена: { "f": "P³⁻", "atom": "P", "kind": "ion", "from": "Ca₃P₂", "n": 2 }
  "donor":    { "f": "HCl", "protons": 1, "n": 1, "anion": "Cl⁻", "medium": "gas" },      // medium: gas | solution | water
  "transfers": 1,                // всего переносов H⁺ в кадре (2 для (NH₄)₂SO₄; 6 для 2PH₃ — показать 3 на одном P, второй — повтором ×2)
  "cation": { "f": "NH₄⁺", "shape": "tetrahedron", "angle": 109.5, "n": 1 },              // для PH₃: null, продукт — молекула
  "anion":  { "f": "Cl⁻", "n": 1, "remainsH": 0 },
  "pre": null,                   // { "eq": "CO₂ + H₂O ⇄ H₂CO₃" } — (NH₄)₂CO₃: откуда берутся H⁺
  "sign": "whiteSmoke"           // whiteSmoke | crystals | gasSmell
}
```
Варианты: `gas-smoke`, `solution-1`, `solution-2`, `solution-2of3`, `via-carbonic` (`pre`: CO₂ + H₂O ⇄ H₂CO₃),
`via-chromic` ((NH₄)₂Cr₂O₇; `pre`: 2CrO₃ + H₂O → H₂Cr₂O₇), `hydrolysis` (PH₃).
`final`: `ionicLattice` (`habit`: `smoke` | `crystalFromSolution`) · `gas` (PH₃).

### 3.12. `hydration` (8)

| # | id | dur | Заголовок-образец | Что в кадре |
|---|---|---|---|---|
| 1 | `salt` | 5,5 | «Безводная соль» | фрагмент решётки безводной соли, цвет `tintBefore` |
| 2 | `water` | 5,5 | «Молекула воды — диполь» | одна молекула H₂O крупно: уголок 104,5°, δ− на O, δ+ на H, неподелённые пары |
| 3 | `orient` | 6,5 | «Вода поворачивается к катиону» | молекулы воды подлетают по одной и поворачиваются кислородом к катиону; счётчик «1…n» |
| 4 | `embed` | 6,5 | «Вода встраивается в кристалл» | решётка раздвигается, молекулы занимают места; «лишняя» вода — пунктир водородной связи к аниону ⟶ |
| 5 | `color` | 5,5 | «Цвет меняется» / «Кристаллогидрат» | цвет кристалла плавно меняется; чипы ①② |
| 6 | `final` | 5,5 | «Итог» | при нагревании вода уходит обратно — одной фразой; чип ③ |

```jsonc
"focus": {
  "salt": { "f": "CuSO₄", "ions": [ { "f": "Cu²⁺", "n": 1 }, { "f": "SO₄²⁻", "n": 1 } ], "tint": "white" },
  "water": { "n": 5, "around": "Cu²⁺", "nearCation": 4, "shape": null, "extra": { "n": 1, "to": "SO₄²⁻", "bond": "hydrogen" }, "shared": false, "layers": false },
  "tintAfter": "blue",
  "showInScene": 5,              // сколько молекул воды реально летит в кадре (≤ 7; для ·10H₂O — 6 + подпись «всего 10»)
  "heatBack": true,
  "kind": "hydrate"              // hydrate | doubleHydrate | hbondEquilibrium (NH₃·H₂O) | mixture (KCl·NaCl)
}
```
`final`: `{"kind":"hydrate","lattice":"schema","ions":[…],"water":{…},"tint"}` · `solution` (NH₃·H₂O) ·
`{"kind":"mixture","parts":[{f,lattice,cn},{…}]}` (сильвинит).

### 3.13. `network` (2)

| # | id | dur | Заголовок-образец | Что в кадре |
|---|---|---|---|---|
| 1 | `atoms` | 5,5 | «Что вступает в реакцию» | кремний (кусочек атомной решётки) / ванадий (металл) и молекулы O₂; разрыв O=O |
| 2 | `bonds` | 6,5 | «Четыре связи кремния» | центр — полная схема (Si 2, 8, **4**) / сердцевина (V); общие пары с O по одной, смещены к O; чип ① |
| 3 | `unit` | 6,0 | «Тетраэдр SiO₄» / «Пирамида VO₅» | схема → модель звена с углом 109,5°; у каждого O — ещё одна свободная связь |
| 4 | `link` | 6,0 | «Кислород — мостик» | второе звено присоединяется вершиной; подсветка O-мостика «Si–O–Si» |
| 5 | `grow` | 7,0 | «Каркас растёт» | 1 → 3 → 7 звеньев (слой для V₂O₅), медленный поворот; подсчёт «на один Si — два O» ⟶; чип ② |
| 6 | `final` | 5,5 | «Итог» | «молекул нет: формула — простейшее соотношение»; чип ③ |

```jsonc
"focus": {
  "center": { "el": "Si", "mode": "full", "shells": [2, 8, 4], "valence": 4 },
  "ligand": { "el": "O", "mode": "full", "shells": [2, 6] },
  "unit": { "f": "SiO₄", "shape": "tetrahedron", "cn": 4, "angle": 109.5 },   // V₂O₅: { "f": "VO₅", "shape": "squarePyramid", "cn": 5 }
  "bridge": { "el": "O", "cn": 2 },
  "growth": [1, 3, 7],
  "ratio": "1 : 2",
  "dEN": 1.54
}
```
`final`: `{"kind":"network","gen":"quartz","unit":"SiO₄","cn":[4,2],"growth":[1,3,7]}` ·
`{"kind":"layer","unit":"VO₅","links":4,"tint":"orange"}`.

### 3.14. Все значения `final.kind`

`gas` · `liquid` · `molecularCrystal` · `ionicLattice` · `hydrate` · `mixture` · `network` · `chain` · `layer` ·
`solution` — десять. Счёт по `plan.json`: ionicLattice 137, gas 22, liquid 11, solution 10, molecularCrystal 8,
hydrate 6, chain 3, network 1, layer 1, mixture 1. Геометрия молекулы для `gas` / `liquid` / `molecularCrystal` —
всегда `compoundById(id)`; поле `molecule` — только подпись.

### 3.15. Дополнения по итогам групп G11–G13, G15 и правки плана (13.12)

**Вложенные поля `focus`.** Валидатор проверяет только верхние ключи `focus` (`focusRequired` / `focusOptional`). Вложенные необязательные поля записаны в `skeletons.json` в `focusOptional` через точку (`salt.bulb`) — это справочник для моделировщика, а не проверка. Все они — подсказки сцене; если поля нет, блок работает по умолчанию.

| Архетип | Поле | Смысл |
|---|---|---|
| neutralization | `salt.bulb` `{before, after}` | лампочка прибора электропроводности: `bright` → `off`, когда ионы ушли в осадок (BaSO₄) |
| neutralization | `salt.habit` `"needles"` | форма кристаллов при выпаривании (иглы: CaSO₄, KNO₃) |
| neutralization | `base.suspension` `true` | основание взято взвесью (известковое молоко): часть ионов в растворе, часть — крупинки |
| protonTransfer | `acceptor.becomes` `{f, shape, angle, lonePairs}` | частица, в которую превращается акцептор после переноса H⁺ (PH₃ из P³⁻) |
| protonTransfer | `cation.os`, `anion.os` `{N: −3}` | степень окисления одного элемента в разных ионах одной соли (NH₄NO₃) — для подписи, электроны не переходят |
| exchangeSolution | `product.polarity` `{H: 'δ−', Si: 'δ+'}` | необычная полярность связи в продукте (SiH₄) |
| redox | `reducer.ion`, `oxidizer.ion`, `oxidizer.bond` | какой ион (или связь, O–O в пероксиде) на самом деле отдаёт / принимает электроны |
| redox | `gas.ignites`, `gas.flame` | газ загорается сам (K + H₂O), цвет пламени |
| redox | `products[].shape`, `products[].bond` | форма частицы продукта и тип связи для ярлыка на шаге `products` |
| oxideToSalt | `donor.tint`, `acceptor.bridge`, `acceptor.withWater` | цвет донора; какой мостик рвётся (Si–O–Si); оксид сначала гидратируется |
| oxideToSalt | `anion.via`, `anion.keepsH`, `anion.unchanged`, `anion.polymer.shared` | промежуточная частица; водород остаётся в анионе (HCO₃⁻); анион приходит готовым (кислота + основный оксид); сколько вершин тетраэдра общие |
| dehydration | `source.shape`, `source.ions`, `source.tint`, `result.flat`, `result.groupsOH` | форма молекулы кислоты, ионы и цвет гидроксида; плоские группы у мостика (N₂O₅); сколько групп O–H осталось (H₄P₂O₇) |
| decomposition | `source.forms`, `breaks[].when`, `gas.shape`, `residue[].ions`, `residue[].as` | связь, которая возникает (N₂O₄), а рвётся только при обратном нагреве (`heatBack`); форма молекулы газа; ионы смешанного оксида и запись MnO·Mn₂O₃ |

**§ 3.6 `redox` — уточнения.**

- `focus.condition` (новый необязательный ключ, объект): `{ temp: 'cold' | 'hot', catalyst, reversible, furnace: 'arc', crystallizeOnCooling }`. Всё, что относится к условиям опыта, пишем сюда, а не отдельными верхними ключами.
- Шаблон `peroxideReduce` покрывает оба варианта плана: `peroxide-reduce` (ион O₂²⁻ принимает электроны: Na₂O, K₂O) и `peroxide-reducer` (H₂O₂ отдаёт электроны: NaClO₂). Кто именно отдаёт, видно по `halfReactions` и `oxidizer.bond` / `reducer.ion`.
- Полуреакцию воды с металлом записываем через ион: `2H⁺ + 2e⁻ → H₂⁰` (ион H⁺ уходит от молекулы воды, остаётся OH⁻). Запись `2H₂O + 2e⁻ → H₂ + 2OH⁻` валидатор не разбирает; в тексте шага говорим «молекула воды отдаёт ион H⁺».
- `isolate`: если соль выделяют охлаждением горячего раствора (KClO₃), ставим `isolate: 'none'` и `condition.crystallizeOnCooling: true`.
- Плашки: ① шаг `balance` — «отдано N e⁻ = принято N e⁻»; ② шаг `products` — тип связи в продукте; ③ шаг `final` — состояние и главное свойство.
- Безводные FeSO₄, FeCl₂, CrCl₂, MnSO₄ в итоге по плану белые или бледные; цвет раствора (зелёный, голубой) называем в тексте шага `products`, а не в `final`.

**§ 3.7 `oxideToSalt` — уточнения.** Плашки: ① шаг `anion` — связь внутри иона (ковалентная полярная; у NaAlO₂ и Na₂ZnO₂ — «схема»); ② шаг `lattice` — ионная связь между ионами (у силикатов — цепи тетраэдров); ③ `final`. Для `mechanism: 'protonToOxide'` поле `acceptor.kind` можно опустить: анион приходит готовым (`anion.unchanged`).

**§ 3.9 `dehydration` — уточнения.** Вариант `anhydride-by-p2o5`: шаг `heat` — это не нагрев, а «P₂O₅ — ловушка воды» (`focus.heat = null`, `agent = 'P₂O₅'`); воду показываем молекулой, которая уходит в порошок, HPO₃ — подписью без строения (сноска). Вариант `hydroxide-no-air`: `noAir = true`, на шаге `heat` — колпак или значок «без воздуха». Плашки: ① `waterOut` — тип связи продукта; ② `result` — строение (решётка типа NaCl или мостик); ③ `final`.

**§ 3.10 `decomposition` — уточнения.** Один опыт 2KMnO₄ → K₂MnO₄ + MnO₂ + O₂ даёт два ролика: в `mno2` камера следит за разрушенным ионом (Mn⁺⁷ → Mn⁺⁴, `residue[0].focus`), в `tb_k2mno4` — за уцелевшим (Mn⁺⁷ → Mn⁺⁶, тетраэдр цел, меняются заряд и цвет). В `redox.halfReactions` записаны все три полуреакции, `focusEl / from / to` — про героя ролика. `direction: 'cool'` (N₂O₄): шаг `heat` — охлаждение, шаг `break` — связь не рвётся, а возникает (`source.forms`), шаг `residue` — обратный ход при нагреве. Плашки: ① `break` — полуреакция героя или «без перехода электронов»; ② `residue` — тип связи; ③ `final`.

**Правки плана 13.12** (`scripts/formation-school/plan/build.mts`):

- `tb_cahpo4`: `final.habit = precipitate` — CaHPO₄ малорастворим (преципитат), выпадает осадком; таблица `HABIT` переопределяет облик, выведенный из варианта.
- `tb_caocl2`: `final.habit = crystal` — хлорную известь получают из твёрдой гашёной извести и газа, раствора нет.
- `salt_fe3_so4`: `final.tint = pale-yellow`. Безводный Fe₂(SO₄)₃ — светло-жёлтые (почти белые) кристаллы; «жёлто-коричневая» в карточке — цвет раствора и влажной соли из-за гидролиза. В ролике: кристаллы желтоватые, раствор жёлто-бурый.

---

## 4. Аудит путей образования

**Решения приняты главным агентом 03.12.2026** и внесены в план (сводка — CONTRACT § 4.1): 4.1 и замены для PbI₂ и
PbCl₂ из 4.3 — путь заменён; `salt_ba_so4` — остаётся нейтрализация; 4.2 — путь учебника + сноска (`notes`); 4.5 —
без изменений. `formationScripts.ts` и `formation200-rules.md` не трогались — синхронизация на этапе W3. Пометка
`путь:` во `flags` у решённых веществ заменена на `решение 03.12: …`; `путь:` осталась только у мягких замечаний 4.5.

Ниже — исходный аудит с отметкой решения; те же пометки стоят в `plan.json` → `flags`
(префиксы: `путь:` — сомнителен сам путь; `архетип:` — routeKind не отражает сути, ход шагов особый; `дубль:` —
одно вещество / одно уравнение на две карточки; `модель:` — честная оговорка; `название:` — формула и название
карточки расходятся по смыслу).

### 4.1. Путь противоречит химии и в Kimyo его нет — **заменён** (первая из предложенных замен)

| id | Что не так | Предлагаемая замена |
|---|---|---|
| `n2o5` | `4NO₂ + O₂ → 2N₂O₅`: кислород не окисляет NO₂ до N₂O₅. В учебниках такого уравнения нет. | `2HNO₃ + P₂O₅ → N₂O₅ + 2HPO₃` — отщепление воды (архетип `dehydration`, вариант как у `tb_cl2o7`); запасной — `2NO₂ + O₃ → N₂O₅ + O₂` (остаётся `redox`). |
| `salt_nh4_cr2o7` | `K₂Cr₂O₇ + 2NH₄Cl → (NH₄)₂Cr₂O₇ + 2KCl`: все четыре соли растворимы — нет ни осадка, ни газа, ни воды; обмен не идёт до конца, а из такой смеси первым кристаллизуется сам K₂Cr₂O₇. | `2NH₃ + 2CrO₃ + H₂O → (NH₄)₂Cr₂O₇` (архетип `protonTransfer`, два переноса H⁺ на NH₃, анион — два тетраэдра с мостиком). Если оставить обмен — вариант `crystallize` и честная сноска «реакция обратима; соль выделяют кристаллизацией». |

### 4.2. В Kimyo путь записан именно так, но химически он спорный — **оставлен путь учебника + сноска в `notes`**

| id | Kimyo | Что не так | Что делаем | Вариант замены |
|---|---|---|---|---|
| `fe2o3` | 7 кл., § 4.6, с. 97 | железо в кислороде сгорает до Fe₃O₄ (это же есть в `fe3o4`) | условие над стрелкой «t°, на воздухе», в «Итоге» — ржавчина и прокаливание; не показывать горение с искрами (оно у `fe3o4`) | `2Fe(OH)₃ → Fe₂O₃ + 3H₂O` (`dehydration`; Kimyo 8, § 2) |
| `salt_cu_s` | 7 кл., § 2.13, с. 71 | при нагревании Cu + S даёт в основном Cu₂S (карточка `tb_cu2s` с тем же набором реагентов) | сноска из таблицы правил: «при сильном нагреве получается в основном Cu₂S; CuS чаще осаждают из раствора» | `CuSO₄ + H₂S → CuS↓ + H₂SO₄` (`exchangeSolution`) |
| `tb_ag3po4` | 8 кл., § 41, с. 178 | Ag₃PO₄ растворим в HNO₃, с самой кислотой осадок практически не выпадает | оставить уравнение учебника; сноска «осадок растворяется в сильных кислотах; в лаборатории берут раствор фосфата» | `3AgNO₃ + Na₃PO₄ → Ag₃PO₄↓ + 3NaNO₃` |
| `tb_cro` | 9 кл., § 32, с. 146 | при нагревании Cr(OH)₂ без воздуха идёт в основном до Cr₂O₃ + H₂ | сноска «в инертной атмосфере; упрощённая запись» | нет школьной замены |
| `tb_k2o2` | 7 кл., § 4.4, с. 94; 8 кл., § 4 | калий в избытке O₂ сгорает до KO₂ (карточка `tb_ko2`: `K + O₂ → KO₂`) | условие «при недостатке O₂» над стрелкой; у `tb_ko2` — «в избытке O₂» | — |

### 4.3. Столбцы «Путь» и «Что показать особо» расходятся

| id | Путь в таблице | «Особо» описывает | Решение режиссёра |
|---|---|---|---|
| `salt_ba_so4` | `Ba(OH)₂ + H₂SO₄` (нейтрализация) | обмен Ba²⁺ + SO₄²⁻ → BaSO₄↓ | оба процесса сразу: вариант `neutral-precip`, `isolate: "both"`, уникальный момент — «лампочка гаснет». **Решение: оставить нейтрализацию.** |
| `salt_pb_i` | `Pb + I₂` | обмен Pb²⁺ + 2I⁻ («золотой дождь») | **Решение: путь заменён** на `Pb(NO₃)₂ + 2KI → PbI₂↓ + 2KNO₃` (Kimyo 11, § 10, с. 55 — уравнение есть в учебнике); `exchangeSolution`, G07, уникальный момент — «золотой дождь». |
| `salt_pb_cl` | `Pb + Cl₂` | обмен Pb²⁺ + 2Cl⁻ | **Решение: путь заменён** на `Pb(NO₃)₂ + 2NaCl → PbCl₂↓ + 2NaNO₃`; `exchangeSolution`, G07, сноска «малорастворим, в горячей воде растворяется». |
| `cao` | `2Ca + O₂` | обжиг CaCO₃ | сцена — из простых веществ; обжиг известняка — одной фразой в «Итоге» (сам обжиг показан у `bao`). Пометки в plan.json нет: путь верен. |

Счёт архетипов после замен: `ionicFromElements` 47 → 45, `exchangeSolution` 33 → 34 (+PbI₂, +PbCl₂, −(NH₄)₂Cr₂O₇),
`redox` 25 → 24, `dehydration` 5 → 6, `protonTransfer` 6 → 7 — записано в CONTRACT § 4 и § 4.1.

### 4.4. `routeKind` не отражает сути — архетип по контракту, ход шагов особый (подробно в § 6)

`tb_n2o4` (в коде «разложение», на деле соединение 2NO₂ ⇄ N₂O₄) · `tb_n2o3` («ОВР», на деле два радикала спаривают
электроны) · `tb_na2znoh4` («обмен», на деле комплексообразование — осадок растворяется) · `hclo4`, `tb_mn2o7`,
`cro3` («обмен», на деле твёрдая соль + конц. H₂SO₄: перенос H⁺ и отщепление воды, ионного уравнения с осадком нет)
· `nh3_h2o` («гидратация», на деле водородная связь и равновесие) · `tb_kcl_nacl` (смесь, воды нет) · `tb_ph3`
(акцептор H⁺ — ион P³⁻, донор — вода) · `tb_o3` (исходное — молекулы O₂, а не атомы).

### 4.5. Мягкие замечания (менять не обязательно)

- `salt_mg_co3` — из раствора соды на деле выпадает основный карбонат магния; школьная запись MgCO₃↓ допустима
  (сноска). В Kimyo 9 есть другие пути к MgCO₃ (§ 10, § 24), точно такого уравнения нет.
- `k2o` — `K₂O₂ + 2K → 2K₂O` допустимо; чаще пишут `KO₂ + 3K → 2K₂O`.
- `fes2` — `FeS + S → FeS₂` в Kimyo нет (там только обжиг пирита); реакция реальна при нагревании. Fe остаётся +2.
- `salt_na_clo2` — промышленный путь, в Kimyo нет; ClO₂ — молекула с нечётным электроном: показываем только баланс.
- 68 веществ не имеют в уравнениях учебников **точно такого** пути (`textbook.match` ≠ `"route"`): это нормально для
  простых веществ «из атомов» (2Cl → Cl₂ и т. п.), кристаллогидратов и части солей — пути там типовые
  (нейтрализация, обмен), и сомнений не вызывают. У 22 веществ `textbook: null` — в сценарии поле `textbook`
  оставить `null`, ссылку не выдумывать.

### 4.6. Дубли

- `p2o5` и `tb_p4o10` — одно вещество. Сцены разведены: `p2o5` — горение, белый дым, «простейшая формула», клетка
  появляется готовой в шаге `shape`; `tb_p4o10` — сборка клетки из тетраэдра P₄ (6 мостиков + 4 концевых P=O).
- `mno2` и `tb_k2mno4` — одно уравнение (2KMnO₄ → K₂MnO₄ + MnO₂ + O₂). Баланс общий (Mn⁺⁷ + 3e⁻ → Mn⁺⁴;
  Mn⁺⁷ + 1e⁻ → Mn⁺⁶; 2O⁻² − 4e⁻ → O₂), фокус разный: у `mno2` крупно остаётся чёрный MnO₂ и решётка рутила 6:3, у
  `tb_k2mno4` — зелёный ион MnO₄²⁻ (тетраэдр цел, заряд 2−).
- `tb_mn3o4` и `tb_mn2o3` — один реагент MnO₂, разные температуры (> 900 °C и ~550 °C): условие над стрелкой
  обязательно, цвета остатка разные.
- `salt_na_co3` / `salt_k_co3`, `salt_na_so3` / `salt_k_so3`, `salt_na_no2` / `salt_k_no2`, `tb_nah` / `tb_kh`,
  `na2o2` / `tb_k2o2`, `na2o` / `k2o` — «близнецы» по механизму: уникальные моменты разведены в `plan.json`
  (у одного — механизм, у другого — счёт, степень окисления, применение); сценарист обязан развести и тексты шагов.

### 4.7. Названия

`hcl`, `hbr`, `hi`, `hf`, `h2s` — карточки названы кислотами, а формула и путь (H₂ + X₂) дают молекулу **газа**.
Сцена строит молекулу; в «Итоге» одна фраза: «раствор этого газа в воде — … кислота»; заставка — название
карточки как есть. Ионы H⁺ и X⁻ в этих сценах не показывать (это уже диссоциация, другая тема).

---

## 5. Группы для следующего этапа

15 групп (не больше 16 веществ; состав — поле `group` в `plan.json`). Порядок — от эталонов к сложному: сначала
группы, где архетип уже проверен эскизом, чтобы на них отладить генератор и валидатор.

| Порядок | Группа | Архетип(ы) | Веществ | Эталон | Что отлаживаем |
|---|---|---|---|---|---|
| 1 | G03 · ионные: галогениды и гидриды | ionicFromElements | 15 | `nacl` | переход e⁻, валентный режим AB₂, сердцевина Z > 20, H⁻ |
| 2 | G02 · молекулы из простых веществ | covalentFromElements | 15 | `co2`, `nh3` | пары по одной, δ±, углы, клетка P₄O₁₀ |
| 3 | G01 · простые вещества и каркасы | simpleFromAtoms + network | 12 | `cl2` | кратные связи, кольцо/тетраэдр, каркас кварца |
| 4 | G14 · оксид + вода, гидратация | oxideWater + hydration | 15 | `h2so4`, `ca_oh_2` | перенос H, раствор, вода в решётке |
| 5 | G04 · ионные: оксиды и сульфиды | ionicFromElements | 16 | — | 2 e⁻, A₂B, решётки 4:4 и 4:8 |
| 6 | G05 · ионные: много e⁻, особые анионы | ionicFromElements | 14 | — | 6–12 e⁻, e⁻ с предпоследнего слоя, O₂²⁻, димер |
| 7 | G09 · нейтрализация: щёлочь + кислота | neutralization | 9 | — | ионы в воде, H⁺ + OH⁻, выпаривание |
| 8 | G10 · нейтрализация: нерастворимое основание | neutralization | 8 | — | твёрдое основание «тает», 6 H⁺ |
| 9 | G06 · обмен: гидроксиды | exchangeSolution | 11 | — | осадки, цвета, зрители, сокращённое уравнение |
| 10 | G07 · обмен: соли | exchangeSolution | 14 | — | газ ↑, побочный осадок, хромат ⇄ дихромат, PbI₂ и PbCl₂ |
| 11 | G13 · оксид → соль | oxideToSalt | 15 | — | пара O → центр, многоатомные ионы, силикатные цепи |
| 12 | G11 · ОВР: металл + кислота / вода | redox | 11 | — | доска баланса, полёт e⁻, газ |
| 13 | G15 · разложение и отщепление воды | decomposition + dehydration | 16 | — | нагрев, уход газа, перестройка |
| 14 | G08 · обмен: кислоты + перенос протона | exchangeSolution + protonTransfer | 16 | — | H⁺ к аниону, NH₄⁺, дым, цепи |
| 15 | G12 · ОВР: неметаллы | redox | 13 | — | диспропорционирование, ковалентные ОВР |

Группы 1–4 можно вести параллельно (разные архетипы), 5–6 — после 1, 8 — после 7, 10 и 14 — после 9, 15 — после 12.
Внутри группы первыми делать вещества с пустым `flags`. Сумма по группам: 15 + 15 + 12 + 15 + 16 + 14 + 9 + 8 + 11 +
14 + 15 + 11 + 16 + 16 + 13 = 200.

Что изменилось 03.12 (id): G03 − `salt_pb_cl`; G05 − `salt_pb_i`; G07 + `salt_pb_i`, + `salt_pb_cl`,
− `salt_nh4_cr2o7`; G08 + `salt_nh4_cr2o7`; G12 − `n2o5`; G15 + `n2o5`. Остальные группы без изменений.

---

## 6. Особые случаи — как именно показать

**O₃ (`tb_o3`, simpleFromAtoms / `bent-donor`).** Шаги с теми же id: `atom` — молекула O₂ (O=O) и условие «разряд /
УФ»; одна молекула распадается на два атома (палочка гаснет). `meet` — атом O подходит к целой молекуле O₂. `pair` —
концевой атом O молекулы отдаёт **готовую пару** подошедшему атому: связь O→O, стрелка, чип «донорно-акцепторная».
`nonpolar` — заголовок «Уголок 117°»: одна двойная и одна одинарная связь, центральный O с неподелённой парой.
Уравнение `3O₂ → 2O₃`; в «Итоге» — счёт 3 → 2 (шесть атомов). Сноска: «Школьная запись: O=O→O».

**N₂O₅ (`n2o5`, dehydration / `anhydride-by-p2o5`).** Как `tb_cl2o7`, но группы плоские. `reactant` — две молекулы
HNO₃ (плоский треугольник у N, одна группа O–H). `heat` (тот же id) — «P₂O₅ — ловушка воды»: справа белый порошок,
нагрева нет. `approach` — группы O–H двух молекул сближаются. `waterOut` — H⁺ перескакивает, H₂O уходит к P₂O₅
(в уравнении — HPO₃). `result` — мостик N–O–N между двумя плоскими группами NO₂. «Итог»: бесцветные летучие
кристаллы; сноска из `notes` — в кристалле ионы NO₂⁺ и NO₃⁻. Отличие от Cl₂O₇: там тетраэдры и жидкость, здесь
треугольники и кристалл.

**(NH₄)₂Cr₂O₇ (`salt_nh4_cr2o7`, protonTransfer / `via-chromic`).** `reactants` — две молекулы NH₃ и красные
кристаллы CrO₃ в воде: строкой `pre` «2CrO₃ + H₂O → H₂Cr₂O₇», раствор оранжевый. `lonePair` — пара азота.
`proton` — два переноса H⁺ (по одному на каждый NH₃). `cation` — NH₄⁺, тетраэдр. `lattice` — два NH₄⁺ на один
Cr₂O₇²⁻ (два тетраэдра CrO₄ с общим O), оранжевые кристаллы. «Итог»: «химический вулкан» — одной фразой, без
уравнения разложения. Степень окисления хрома +6 не меняется — электронный баланс не показывать.

**PbI₂ (`salt_pb_i`, exchangeSolution / `precip-salt-recrystallize`).** Два бесцветных раствора, ярко-жёлтый
осадок, «зрители» K⁺ и NO₃⁻. `structure` — слой Pb²⁺ между двумя слоями I⁻ (6 : 3), сноска о доле ковалентности.
«Итог»: осадок растворяется в горячей воде и при остывании падает золотыми блёстками — «золотой дождь» (1,5–2 с).

**PbCl₂ (`salt_pb_cl`, exchangeSolution / `precip-salt`).** Белый осадок-иглы из холодного раствора; сноска из
`notes` «малорастворим: в горячей воде растворяется». `final.lattice: "schema"` — число соседей не называть.
Отличие от PbI₂: цвет (белый против жёлтого), форма (иглы против чешуек), нет «дождя».

**P₄ (`tb_p4`).** Четыре атома в валентном режиме (5 e⁻: одна пара + три неспаренных). Связи — шесть, по одной;
после третьей фигура «складывается» в тетраэдр (переход 2D → 3D с поворотом). Подсветка одного угла «60°» и фраза о
напряжении. Итог — `molecularCrystal` из тетраэдров; чип ③ «светится на воздухе».

**S₈ (`tb_s8`).** Восемь атомов в валентном режиме (6 e⁻: две пары + два неспаренных) выстроены зигзагом; пары
образуются по цепочке, последняя замыкает кольцо. Затем вид сбоку: «корона» (атомы поочерёдно выше и ниже плоскости).
Итог — стопки корон, жёлтый.

**CO (`co`).** `pairs`: две обычные пары (по электрону от C и O) — по одной; третья — неподелённая пара O целиком
сдвигается в «линзу», стрелка O→C, чип «донорно-акцепторная». Подпись: у C стало 8 электронов. В `polar`: пары
смещены к O, но сноска «молекула почти неполярна» не нужна — не усложнять. Уравнение `2C + O₂ → 2CO`, условие
«t°, недостаток O₂».

**NO (`no`).** `shells`: N 2, 5 и O 2, 6 — вместе 11 внешних электронов (счётчик). `pairs`: две общие пары (двойная
связь N=O); у N остаётся **один неспаренный электрон** — подсветить, чип «нечётный электрон». Сноска: «Школьная
запись N=O; у молекулы нечётное число электронов». В «Итоге» — бесцветный газ мгновенно буреет на воздухе (NO₂) —
рядом одна бурая молекула NO₂ появляется на 1,5 с. Условие над ⇄: «разряд, ~3000 °C».

**Гидриды (`tb_nah`, `tb_kh`, `tb_cah2`).** Электрон летит **к водороду**. У H после прихода — кольцо с двумя
электронами, подпись «слой завершён: 2 электрона, как у гелия», заряд «−», радиус аниона H⁻ **больше** атома H и
больше катиона Li⁺/Na⁺ (в решётке H⁻ — крупный шарик). Чип степени окисления «−1» над H в шаге `ions`. Цвет H⁻ —
светлый, как у H, но с синеватой каймой аниона. В тексте прямо: «здесь водород ведёт себя как галоген».

**Пероксиды (`na2o2`, `tb_k2o2`) и надпероксид (`tb_ko2`).** Молекула O₂ в шаге `reactants` — с двойной связью.
В `transfer` связь O=O **не рвётся**: приходит e⁻ от первого атома металла — одна из двух общих пар раскрывается,
кратность 2 → 1,5 (KO₂: на этом остановка, чип «O₂⁻», один нечётный электрон подсвечен) → второй e⁻ — кратность 1
(пероксид: «O₂²⁻», палочка одинарная). Гантель O–O остаётся единым анионом и в решётке стоит как одна частица
(гантель в узле). Сравнение одной строкой в `ions`: «в оксиде — O²⁻, здесь — O₂²⁻». Чипы степени окисления: −1
(пероксид), −½ не показывать (у KO₂ — только заряд иона 1− и сноска про нечётный электрон).
`focus.nonmetal.bondKept = { "order": 1 }` (пероксид) / `{ "order": 1.5 }` (надпероксид).

**Na₂O, K₂O (`na2o`, `k2o`, redox / `peroxide-reduce`).** Обратная картина: готовый ион O₂²⁻ (гантель) в решётке
пероксида; два атома металла отдают по электрону — связь O–O гаснет, получаются два иона O²⁻. Баланс:
`Na⁰ − 1e⁻ → Na⁺ (×2)`; `O₂²⁻ + 2e⁻ → 2O²⁻`. Итог — антифлюорит 4:8.

**Fe₃O₄ (`fe3o4`) и Mn₃O₄ (`tb_mn3o4`).** Три атома металла в валентном режиме + четыре O. Электроны уходят в два
приёма: сначала **по два** от каждого из трёх (все стали «2+», счётчик 6), затем **ещё по одному с предпоследнего
слоя** — только от двух из них (чипы «3+», счётчик 8 = 4 × 2). В `ions` — подпись «FeO·Fe₂O₃». Решётка — схема
шпинели: O²⁻ серым каркасом, Fe²⁺ и Fe³⁺ двух оттенков с подписями; координацию не называть (`cn: [null, null]`).
У Mn₃O₄ то же появляется в шаге `residue` разложения.

**Al₄C₃ (`tb_al4c3`), Ca₃P₂ (`tb_ca3p2`), Al₂S₃, Al₂O₃ (много электронов).** Вся формульная единица в валентном
режиме: металлы слева столбиком, неметаллы справа. Электроны летят **группами по атому-приёмнику**: к первому C —
четыре электрона подряд (от разных Al), короткая пауза, ко второму и т. д. Счётчик «отдано 12 = принято 12».
Строки баланса с множителями: `Al⁰ − 3e⁻ → Al³⁺ | ×4`, `C⁰ + 4e⁻ → C⁴⁻ | ×3`. Полные схемы — только в `shells`
(один Al, один C). Для Al₄C₃ — сноска «C⁴⁻ — условная запись; связь во многом ковалентная».

**FeS₂ (`fes2`, redox / `comproportionation`).** Исходное: решётка FeS (Fe²⁺, S²⁻) и атом S (из кольца S₈).
`states`: чипы «−2» у S²⁻ и «0» у атома S, «+2» у Fe (не меняется — тусклый). `transfer`: один электрон S²⁻
становится общей парой с атомом S — связь S–S, оба чипа → «−1». Гантель [S–S]²⁻. Итог — решётка типа NaCl с
гантелями в узлах анионов, латунно-жёлтый. Текст: «железо остаётся Fe²⁺».

**CaC₂ (`tb_cac2`, redox / `carbothermic`).** CaO (ионы) + 3C. Чипы: C⁰; после — C⁺² в CO и C⁻¹ в C₂²⁻. Один атом C
забирает O²⁻ → CO↑ (тройная связь, как в `co`, но без разбора механизма); два атома C соединяются тройной связью и
принимают 2 e⁻ → [C≡C]²⁻. Баланс: `C⁰ − 2e⁻ → C⁺²`; `2C⁰ + 2e⁻ → C₂²⁻`. Решётка типа NaCl с гантелями C₂.
Условие над стрелкой: «t°, дуговая печь».

**AlCl₃, FeCl₃ (`salt_al_cl`, `salt_fe3_cl`), AuCl₃ (`tb_aucl3`).** Основной ход — обычный ионный (3 e⁻, валентный
режим). AlCl₃/FeCl₃: итог — слоистая решётка `layeredMX3` 6:2; в шаге `final` на 2 с рядом появляется димер
M₂Cl₆ (два мостиковых Cl) с чипом «в паре» и сноска «в паре — молекулы Al₂Cl₆; связь с заметной долей
ковалентности». AuCl₃: итог сразу — плоские димеры Au₂Cl₆ (`dimerM2X6`), уложенные стопкой, сноска «связь с большой
долей ковалентности»; шаг `lattice` называется «Димеры Au₂Cl₆».

**HgO (`tb_hgo`).** Ртуть — жидкий металл (шарики подвижной каплей, `metalSource.kind = "liquid"`). Итог — зигзаг-цепи
–Hg–O–Hg–O– (`chainHgO`, 2:2), красный. Сноска обязательна. В «Итоге» — обратимость: при более сильном нагреве
снова ртуть и кислород.

**CrO₃ (`cro3`), HPO₃ (`tb_hpo3`), H₂SiO₃ (`h2sio3`), силикаты (`salt_na_sio3`, `salt_ca_sio3`), NaAlO₂.** Везде
итог — **цепь тетраэдров с общими вершинами**: звено (центр + 4 O) → второе звено присоединяется вершиной → цепь из
3–4 звеньев → «…» по концам. Подсчёт на экране: «у каждого центра 4 кислорода, два из них общие → на один Si
приходится 3 O» (для CrO₃, SiO₃²⁻, PO₃⁻ — одинаково). Чип ② «полимерное строение; формула простейшая».
- `cro3`: Cr₂O₇²⁻ (два тетраэдра с мостиком) + 2H⁺ → вода уходит, димеры сшиваются в цепь; тёмно-красные иглы.
- `tb_hpo3`: клетка P₄O₁₀ раскрывается одной молекулой воды на звенья, каждое с одной группой O–H.
- `h2sio3`: цепочечный анион силиката получает H⁺ на концевые O⁻ → цепи с O–H сшиваются, раствор застывает в гель.
- `salt_na_sio3` / `salt_ca_sio3`: каркас кварца (3–5 тетраэдров) → OH⁻ / O²⁻ рвёт мостики Si–O–Si → цепь, катионы
  между цепями. У `salt_na_sio3` выделяется вода, у `salt_ca_sio3` — нет.
- `tb_naalo2`, `tb_na2zno2`: в расплаве — анион в тетраэдрах AlO₄ / схема ZnO₂²⁻; сноска «в растворе —
  [Al(OH)₄]⁻ / [Zn(OH)₄]²⁻».

**N₂O₄ ⇄ 2NO₂ (`tb_n2o4`, decomposition / `dimerization-cool`).** id шагов архетипа сохраняются, смысл такой:
`reactant` — бурый газ NO₂ (молекулы-уголки 134°, у каждого N — неспаренный электрон, подсвечен); `heat` —
**охлаждение** (холодное голубоватое свечение, заголовок «Охлаждение», `direction: "cool"`); `break` — заголовок
«Два электрона — одна пара»: две молекулы сближаются атомами N, неспаренные электроны образуют общую пару N–N;
`gas` — заголовок «Газ бледнеет»: бурый фон светлеет, молекулы N₂O₄ бесцветные; `residue` — «При нагревании —
обратно»: связь N–N рвётся, цвет возвращается, знак ⇄; `final` — при 25 °C смесь обоих. Уравнение `2NO₂ ⇄ N₂O₄`.

**N₂O₃ (`tb_n2o3`).** Как N₂O₄, но радикалы разные: NO (нечётный e⁻ на N) + NO₂ → O=N–NO₂. Шаги redox: `states` —
чипы «+2» и «+4»; `balance` — вместо доски полуреакций одна строка «+2 и +4 → в среднем +3»; `transfer`
(«Электроны спариваются») — образование связи N–N; `products` — синяя жидкость на холоду. Сноска «устойчив только
ниже 0 °C».

**KCl·NaCl (`tb_kcl_nacl`, hydration / `mixture`).** Воды нет. Шаги: `salt` — общий раствор/расплав с тремя видами
ионов (K⁺, Na⁺, Cl⁻); `water` — заголовок «Два вида катионов»: K⁺ заметно крупнее Na⁺ (подписи слоёв 2, 8, 8 и 2, 8);
`orient` — «Каждый катион строит свою решётку»: растут два отдельных зерна; `embed` — «Кристаллы срастаются»: граница
зёрен подсвечена; `color` — «Смесь, а не соединение»: красноватое зерно KCl (примеси) рядом с белым NaCl;
`final`. Чипы: «ионная связь», «две решётки типа NaCl», «минерал сильвинит». Уравнение — `KCl + NaCl → KCl·NaCl`
с пометкой в тексте «точка в формуле здесь означает смесь».

**NH₃·H₂O (`nh3_h2o`).** `salt` → «Аммиак и вода» (две молекулы); `water` — диполь воды; `orient` — H воды
поворачивается к неподелённой паре N; `embed` → «Водородная связь» (пунктир O–H···N, чип ①); `color` →
«Равновесие»: у одной пары из многих H⁺ переходит к N → NH₄⁺ + OH⁻ и обратно (⇄), фенолфталеин малиновый; `final`.

**NH₄Cl (`salt_nh4_cl`).** Газовая фаза: молекулы NH₃ и HCl летят навстречу; после переноса H⁺ ионы NH₄⁺ и Cl⁻
слипаются в крошечные кристаллики — «белый дым» (`habit: "smoke"`: 5–6 мелких фрагментов решётки CsCl в воздухе,
затем один крупно, 8 соседей).

**(NH₄)₂CO₃ (`salt_nh4_co3`).** Перед переносом — 1,5 с: CO₂ + H₂O ⇄ H₂CO₃ (ссылка на сцену `h2co3`), затем два H⁺
по одному к двум NH₃. Итог — кристалл, сноска «уже при 25 °C понемногу распадается на NH₃, CO₂ и H₂O».

**PH₃ (`tb_ph3`).** Решётка Ca₃P₂ (ионы Ca²⁺ и P³⁻) + вода. Ион P³⁻ (8 внешних e⁻, валентный режим) забирает три H⁺
у трёх молекул воды по одному → пирамида PH₃ с неподелённой парой (угол 93,5° — по карточке); остаются OH⁻ и Ca²⁺.
Чип «связи P–H почти неполярны (ΔЭО ≈ 0)». Газ ↑.

**Обмен без осадка-продукта.**
- `tb_na2znoh4` (`complex-dissolve`): `solutions` — белый осадок Zn(OH)₂ под раствором щёлочи; `meet` — два иона OH⁻
  подходят к Zn²⁺ на поверхности осадка, каждый отдаёт пару (стрелки →Zn); `sign` — «Осадок растворяется»;
  `structure` — тетраэдр [Zn(OH)₄]²⁻ в квадратных скобках, четыре одинаковые связи; `net` — `Zn(OH)₂ + 2OH⁻ →
  [Zn(OH)₄]²⁻`. Итог — `solution`.
- `hclo4`, `tb_mn2o7`, `cro3`: шаг `solutions` — «Соль и концентрированная кислота» (не два раствора); `ions` — ионы
  соли и H⁺ кислоты; `meet` — H⁺ садится на O аниона; `sign` — `distill` (HClO₄: молекулы улетают в приёмник) или
  `dehydrate` (две частицы HMnO₄ / HCrO₄⁻ теряют воду → Mn₂O₇ / цепь CrO₃); шаг `net` пропускается.
- `salt_k2cr2o7` / `salt_k_cro4`: обратимая пара. Дихромат: два жёлтых тетраэдра CrO₄²⁻ + 2H⁺ → общая вершина O +
  H₂O, цвет раствора жёлтый → оранжевый. Хромат: OH⁻ атакует мостик → два тетраэдра, оранжевый → жёлтый. В обеих
  сценах одна фраза «реакция обратима — см. …».
- `salt_fe2_no3`, `hmno4`, `hclo3`: осадок BaSO₄ — побочный: он оседает и «отфильтровывается» (уезжает вниз за кадр),
  в кадре остаётся раствор с продуктом.
- `ago`: Ag⁺ + OH⁻ → на 1 с частица AgOH (подпись «неустойчив») → две такие частицы теряют H₂O → Ag₂O↓, бурый.
- `tb_sih4`: твёрдый Mg₂Si (ионы Mg²⁺ и Si⁴⁻ — условно) + H⁺ кислоты; Si получает четыре H по одному → тетраэдр
  109,5°; чип «H δ−, Si δ+ — наоборот, чем в CH₄»; пузырьки вспыхивают у поверхности.

**Нейтрализация с осадком и ступени.**
- `salt_ba_so4`: в шаге `proton` H⁺ + OH⁻ → H₂O, и одновременно в `salt` Ba²⁺ + SO₄²⁻ сходятся в осадок; заголовок
  шага `salt` — «Ионов не остаётся»; маленькая лампочка-индикатор проводимости справа внизу гаснет.
- `tb_na3po4`: три переноса H⁺ по очереди, под анионом меняется подпись H₃PO₄ → H₂PO₄⁻ → HPO₄²⁻ → PO₄³⁻.
- `tb_nahso4`, `tb_cahpo4`: «лишний» H остаётся на кислороде аниона — подсвечен в шаге `salt`, чип «кислая соль».
- Нерастворимые основания (`salt_cu_so4`, `salt_al_so4`, `salt_fe3_so4`, `salt_cr_so4`, `salt_al_no3`,
  `salt_fe3_no3`): основание — фрагмент решётки-осадка; H⁺ подлетают к OH⁻ на поверхности, вода уходит, катионы
  «освобождаются» в раствор и раствор окрашивается (`solutionTint.after`).

**Смешанные и основные соли.** `tb_caocl2`: Cl₂ над Ca(OH)₂; чипы «0» у обоих Cl; один электрон переходит от
одного атома Cl к другому (`Cl⁰ − 1e⁻ → Cl⁺¹`, `Cl⁰ + 1e⁻ → Cl⁻¹`); Cl⁺¹ соединяется с O → ClO⁻; в итоге у одного
Ca²⁺ два разных аниона — подписи «Cl⁻» и «ClO⁻». `tb_cuoh2co3`: в осадке три вида частиц — Cu²⁺, OH⁻, CO₃²⁻
(легенда из трёх строк), CO₂↑ побочно.

**Кристаллогидраты.** `tb_cuso4_5h2o`: 4 H₂O квадратом вокруг Cu²⁺ (кислородом к иону), пятая — пунктиром к SO₄²⁻;
цвет белый → синий в шаге `color`. `tb_feso4_7h2o`: октаэдр из 6 H₂O + 1. `tb_na2so4_10h2o`: в кадре летят 6
молекул, подпись «всего 10 на формулу»; в «Итоге» — 32 °C. `tb_caso4_2h2o`: слои воды между слоями Ca²⁺/SO₄²⁻.
`tb_kcl_mgcl2_6h2o`: все 6 H₂O — к Mg²⁺ (маленький, заряд 2+), K⁺ и Cl⁻ без воды. `tb_kcl_mgso4_3h2o`: легенда из
четырёх ионов.

**Что моделировщикам нужно от движка сверх эскизов** (заявка владельцу движка, не правка): «капсула» пары с
кратностью 1,5 (надпероксид); многоатомный ион как единый объект в узле решётки (гантель, треугольник, тетраэдр)
с зарядом за скобками; «доска» баланса (2–3 строки моноширинно, слева внизу, над подписью шага); счётчик
«отдано = принято»; молекулы воды-фон (бледные, без подписей) и «зрители» с приглушением; полоса цвета раствора
(фон сцены слегка тонируется `tint`); свечение нагрева/охлаждения снизу; значки ↓ ↑ ⇄ у продукта; пунктир
водородной связи; дуга угла с числом; квадратные скобки комплекса/иона.
