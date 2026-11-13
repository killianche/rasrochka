# Карта окон — один источник (D-115)

Просьба владельца (13.11.2026): он часто будет переставлять окна — какие блоки,
в каком порядке, что на главной, навигация, какие сведения показаны. Связанные
места должны меняться вместе из **одного места**, а карта сайта со связями между
окнами — всегда быть правдой.

**Цель:** реестр окон в `packages/rules` — единственный источник адресов,
вкладок, меню и переходов трёх приложений; карта окон собирается из него и
проверяется в `pnpm check`.

**Как устроено:** у каждого окна — ключ, адрес-шаблон (`/contract/$id`, как у
TanStack), путь к названию в каталоге текстов, родитель, место во вкладках или
меню с порядком, право (`OrgAction`) и `links` — куда из окна можно перейти.
Ссылки строятся функцией `clientHref("contract", { id })` / `businessHref(…)`,
а не строкой. Вкладки приложений, меню кабинета (`SECTIONS`) и маршруты веба —
производные. Проверка (`packages/site-map`, Vitest) сверяет реестр с файлами
маршрутов Expo, со ссылками в коде и со сгенерированной картой; в вебе тест
роутера сверяет маршруты TanStack с реестром.

## Фазы

| Фаза | Что | Статус |
|---|---|---|
| 1 | Реестр окон + ссылки приложений через `*Href` + карта `docs/site-map.md` и страница `/karta/` + проверка | этот план |
| 1b | Веб: ~50 ссылок `to="/…"` в `apps/web/src/features` — через `webPath("contract")` (тип пути сохраняется); тогда проверка `links` веба станет такой же, как у приложений (по файлам экрана) | готово |
| 2 | Главные окна — упорядоченные списки блоков в реестре: главная покупателя (`(tabs)/index.tsx`), «Сегодня» кабинета (`today-page.tsx`), «Сегодня» приложения магазина (`(tabs)/index.tsx`); порядок блоков меняется одной строкой, карта показывает блоки | готово |
| 3 | Убрать повторы блоков: строка платежа покупателя и магазина (`apps/client/src/ui/payment-row.tsx` и строки `apps/business`), шапка договора, лента платежей — общие компоненты `packages/ui-native` | TODO |
| 4 | `docs/08` §1.1/2.1/3 — вместо списков экранов ссылка на `docs/site-map.md` (списки там устарели) | TODO |

## Фаза 1 — шаги

| Шаг | Что | Где |
|---|---|---|
| Ш1 | Тест первым: реестр (ключи, `links` существуют, `href` строит адрес, порядок вкладок) | `packages/rules/src/screens/screens.test.ts` |
| Ш2 | Реестр трёх приложений, `defineScreens`, `screenHref`, `menuOf` | `packages/rules/src/screens/{types,client,business,web,index}.ts` |
| Ш3 | Названия окон — пути в каталог (`buyer.tabs.home`); новые названия — `t.screens`; `screenTitle()` проверяет, что путь ведёт к строке | `packages/texts/src/ru/screens.ts`, `packages/texts/src/screens.ts` |
| Ш4 | Вкладки покупателя: `_layout.tsx` и `_layout.web.tsx` — один список `CLIENT_TABS`; `BUSINESS_TABS` — из реестра; иконки остаются в `icons.ts` | `apps/client/app/(tabs)`, `packages/rules/src/business-app.ts` |
| Ш5 | Ссылки приложений — `clientHref` / `businessHref` вместо строк | `apps/client`, `apps/business` |
| Ш6 | Веб: `SECTIONS` и подмаршруты `router.tsx` — из реестра (литеральные типы путей сохранены); тест «маршруты роутера = реестр» | `apps/web/src/access/sections.ts`, `apps/web/src/router.tsx` |
| Ш7 | Пакет `packages/site-map`: проверка (файлы маршрутов ↔ реестр, ссылки в коде = `links` окна, строки-адреса запрещены) и генератор `docs/site-map.md` + `docs/prototype/karta/index.html` | `packages/site-map` |
| Ш8 | Документы: D-115, карта функций, CLAUDE.md, публикация `/karta/` | `docs/`, `CLAUDE.md` |

Пересобрать карту после правки реестра: `pnpm --filter @rasrochka/site-map generate`.

## Правки ревью фазы 1 (076926d)

- Переходы строкой ищутся не по строкам, а деревом TypeScript
  (`navigationLiterals` в `packages/site-map/src/expo.ts`): вызов на несколько
  строк, тернарный оператор, `dismissTo("/")`, `href=`/`<Link href>`, `to=`,
  `navigate({ to })`, шаблон `` `/x/${id}` ``, склейка `"/x/" + id`. Нашлись два
  пропуска: `dismissTo("/")` в подтверждении договора → `clientHref("home")`,
  `` `/demo/${who}` `` на входе веба → `webDevHref("demo-login", { who })`.
  Проверка адресов веба переехала из `apps/web/src/access/screen-map.test.ts`
  в `packages/site-map` (тот же разбор).
- Круг импортов `texts/src/screens.ts ↔ index.ts` (Metro «Require cycle»):
  каталог собран в `texts/src/ru/index.ts`, оба берут его оттуда; тест
  `texts/src/imports.test.ts` не пустит новый круг.

## Фаза 1b — что сделано

- Все переходы веба — `webPath("ключ")` (66 строк-адресов, константы
  `*_PATH`, `sectionById(…).path` в ссылках). Адрес раздела меню остаётся
  `as string`, как и раньше: маршруты разделов строятся одним `createRoute` по
  `SECTIONS`, TanStack их литералов не знает. Подмаршруты — литералы.
- `links` веба сверяются с кодом (`packages/site-map/src/web.ts`): страница
  окна — по `createRoute` в `router.tsx` (импорт или `lazyPage(() => import())`,
  у разделов — `SECTION_PAGES[ключ]`), дальше все её импорты и `webPath(…)` в
  них. Общее «Нет доступа» не считается (как боковое меню), «/» → первый
  доступный раздел — `WEB_COMPUTED_LINKS`.
- Чтобы импорты не тянули чужие ссылки: `useCanEditProducts`/`STOCK_OPTIONS` —
  `features/products/shared.ts`; адреса админки (`ORGS_PATH` …) — прямо
  `webPath`; вкладки «Рассрочки/Клиенты» — `webPath`.
- Сверка поправила реестр: «Новый договор» не ведёт в «Рассрочки», «Изменение
  договора» (неизвестная операция — карточка) ведёт туда же, куда карточка,
  регистрация без входа → «Вход».

## Фаза 2 — что сделано

- У окна в реестре — `blocks`: блоки сверху вниз; элемент — id или группа
  `{ id, blocks }` (общая рамка: сетка плиток, колонка сводки). Типы и
  функции — `packages/rules/src/screens/types.ts`: `BlockIdOf`, `BlockImpls`
  (код блоков ровно по id реестра — лишний или пропущенный не собирается),
  `renderBlocks` (рисует по списку; ступенька появления — место среди
  поднимающихся блоков своего списка, по реестру, а не по видимым).
- «Главная» покупателя: `[{ summary: [hero, overdue-stores, awaiting] }, payments]`,
  код — `apps/client/src/home/blocks.tsx` (часть `part="home"` ушла из
  `installments/views.tsx`, пустое состояние — `NoInstallments`).
- «Сегодня» магазина: `[hero, empty, overdue, due-today]` — `TODAY_BLOCKS` в
  `apps/business/app/(tabs)/index.tsx`. Плашка часов и «Очередь отправки» —
  над ответом сервера, пока вне списка.
- «Сегодня» кабинета: `[first-steps, { glance: [received, debt, wait] }, empty,
  checks, disputes, { board: [queue, due-today, forecast, cash] }]` —
  `TODAY_BLOCKS` в `today-page.tsx`.
- Условия показа (есть просрочка, есть право) — в коде блока рядом с ним.
  Названия блоков — `t.screens.blocks.<приложение>.<окно>.<id>`, карта
  (`docs/site-map.md`, `/karta/`) показывает блоки окна по порядку.
- Тесты: реестр (`screens.test.ts`), названия и показ на карте
  (`site-map.test.ts`), «код блоков = реестр» и порядок на экране — в тестах
  экранов трёх приложений (порядок снят до переделки и не изменился).

## Что проверяет ревьюер

- Поведение не изменилось: те же адреса (тесты экранов сверяют `push("/contract/c1")`).
- Веб: типы TanStack не ослабли — подмаршруты получают литеральный путь из
  реестра (`as const`), `pnpm --filter @rasrochka/web typecheck` зелёный.
- Фаза 2: порядок и отступы блоков те же (группы повторяют прежние обёртки
  `View`/`div`), ступеньки появления (`Appear index`, `--rise-step`) прежние.
- Ссылки веба сверяются с кодом (фаза 1b); исключения — `WEB_SHARED_STATES`
  и `WEB_COMPUTED_LINKS` в `packages/site-map/src/web.ts`.
