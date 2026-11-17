# Карта функций

> Где живёт каждая функция: ядро, API, база с RLS, экраны, тесты, тексты и
> права. Обновляется **при каждом изменении** функции (CLAUDE.md). Пути — от
> корня репозитория. Общие источники для всех функций:
>
> - тексты — `packages/texts/src/ru/*.ts` (`t.<раздел>`), D-073;
> - права, статусы магазина, лимиты — `packages/rules/src` (`ORG_ACTIONS`,
>   `ORG_STATUS_RULES`, `limits.ts`); в базе — `app_rules()` (миграция 0013);
> - проверка прав в API — `apps/api/src/http/permissions.ts` (`config.action`
>   маршрута), в вебе — `apps/web/src/access/can.ts` (`useCan`);
> - окна, вкладки, меню, адреса и переходы всех трёх приложений — карта окон
>   `packages/rules/src/screens/{client,business,web}.ts` (D-115): вкладки
>   (`CLIENT_TABS`, `BUSINESS_TABS`), разделы веба (`SECTIONS` в
>   `apps/web/src/access/sections.ts` строится из неё), адреса подмаршрутов
>   `apps/web/src/router.tsx` (`webPath`), ссылки приложений (`clientHref`,
>   `businessHref`) и веба (`webPath`); названия окон — `t.screens` и подписи меню; карта для
>   людей — `docs/site-map.md` и `/karta/` (`packages/site-map`, проверка в
>   `pnpm check`: адрес строкой в переходе ищется деревом TypeScript —
>   `navigationLiterals`, и на несколько строк, и в тернарном операторе;
>   `links` веба — по страницам `router.tsx` и `webPath` в их импортах,
>   `packages/site-map/src/web.ts`);
>   блоки главных окон — `blocks` в той же карте (фаза 2): «Главная»
>   покупателя (`client.ts` → `apps/client/src/home/blocks.tsx`, `HOME_BLOCKS`),
>   «Сегодня» магазина (`business.ts` → `apps/business/app/(tabs)/index.tsx`,
>   `TODAY_BLOCKS`), «Сегодня» кабинета (`web.ts` →
>   `apps/web/src/features/today/today-page.tsx`, `TODAY_BLOCKS`); порядок и
>   наличие — строкой в реестре, когда блок виден — код блока; названия блоков
>   для карты — `t.screens.blocks`; тесты экранов сверяют порядок;
>   тексты разделов — `t.sections`;
> - общие блоки приложений покупателя и магазина (фаза 3 D-115) —
>   `packages/ui-native/src/rasrochka`: «Связаться» (`ContactButtons`: договор
>   покупателя, товар, заявки, шапка клиента у магазина), подвал героя
>   «Следующий платёж» (`HeroNextDue`: договор покупателя и магазина);
> - что показывает общий блок во всех трёх приложениях (поля, порядок, подписи,
>   суммы, тон) — `packages/views/src` (D-115, фаза 3b), тесты рядом:
>   герой договора `contractHero` (покупатель `apps/client/app/contract/[id]/index.tsx`,
>   магазин `apps/business/src/contract-card.tsx`, кабинет
>   `apps/web/src/features/contracts/contract-card-page.tsx`), принятый платёж
>   `paymentView` (`apps/client/src/ui/payment-row.tsx`, `PaymentRow` в
>   `contract-card.tsx`, `PaymentsList` кабинета), статус договора
>   `contractStatusView`, строка рассрочки кабинета `storeContractRow`
>   (`apps/web/src/features/contracts/contract-row.tsx`) и карточка рассрочки
>   покупателя `buyerContractRow` (`apps/client/src/ui/installment.tsx`);
> - проверка «нет текста вне каталога, нет значений мимо токенов» —
>   `scripts/check-texts.mjs` (в `pnpm check`).
>
> «Где ещё используется» — смотрите строку функции: если меняете её
> маршрут, текст или право, пройдите все перечисленные места.

## Убрано решением владельца 10.11.2026 (D-097)

- **Отсрочка / новый график (E1.9, `restructure`):** маршрут, экран, пункт
  «Ещё» и очереди, правила `CONTRACT_OPS.restructure`, `contracts.restructure`,
  тексты экрана. Осталось: история старых записей, `contract_restructure` в
  базе, `packages/core/src/installments/restructure.ts` и эталон.
- **«Мне сейчас трудно платить» (E1.10):** экран и кнопки покупателя,
  «Просят отсрочку», карточка заявления, `routes/hardship.ts`,
  `rules/hardship.ts`, `contracts/hardship.ts`, `texts/ru/hardship.ts`, право
  `hardship.decide`. Осталось: отметка просрочки (раздел «Отметка просрочки»),
  таблица `hardship_requests` и функции 0031.
- **Оплата в приложении покупателя:** «Как оплатить» (`contract/[id]/pay.tsx`),
  «Я оплатил» и проверка магазином (`/me/contracts/:id/payment-claims`,
  `/org/payments/:paymentId/claim`, `…/evidence`, очередь «Сообщили об
  оплате»), реквизиты (`routes/payment-details.ts`,
  `apps/web/src/features/payment-details`, шаг «Первых шагов»,
  `org.paymentDetails.*`, `PAYMENT_DETAILS`, `t.paymentDetails`). Осталось:
  таблица `org_payment_details`, платежи `client_report` и функции 0017/0019.

## Вход по коду и сессии

- **API:** `apps/api/src/routes/auth.ts` (`/v1/auth/otp/start`, `otp/verify`,
  `refresh`, `logout`, `switch-org`), `apps/api/src/auth/service.ts`,
  `tokens.ts`, `authenticate.ts` (статус магазина в каждом запросе),
  `rate-limit.ts`, `smsru-callcheck.ts`, `captcha.ts`.
- **База:** `otp_codes`, `sessions`, `users` (0000); вход роли API — 0001.
- **Веб:** `/login` — `apps/web/src/features/auth/login-page.tsx`,
  `phone-field.tsx`, `form-alert.tsx`; сессия — `apps/web/src/api/session.ts`.
- **Тесты:** `apps/api/test/auth.test.ts`, `apps/web/src/features/auth/login-flow.test.tsx`,
  `apps/web/src/api/session.test.ts`.
- **Тексты:** `t.auth`, ошибки — `t.api.auth`. **Правила:** `OTP` (цифр,
  срок кода, попытки, повтор).

## Второй шаг входа админа (TOTP)

- **API:** `apps/api/src/auth/admin-step.ts`, `totp.ts`, `/v1/auth/second-step`,
  `/v1/auth/second-step/demo-code` (только демо); команда `pnpm --filter @rasrochka/api admin:totp`.
- **База:** `users.totp_*`, `sessions.totp_verified_at`, `admin_totp_attempts` (0010).
- **Веб:** `apps/web/src/features/auth/totp-screen.tsx`.
- **Тесты:** `apps/api/test/auth.test.ts`, `admin.test.ts`; `login-flow.test.tsx`.
- **Тексты:** `t.auth` (экран), `t.api.auth.secondStep*`. **Правила:** `ADMIN_STEP`.

## Вход в демо по ссылке (только демо, D-077)

- **Кто есть кто:** `apps/api/src/demo/people.ts` (`DEMO_PEOPLE`, `DEMO_STORES`,
  `DEMO_LOGIN_TARGETS`) — его же берёт сид `apps/api/scripts/demo-seed.ts`;
  список ролей — `DEMO_LOGINS` в `packages/contracts/src/auth.ts`.
- **API:** `/v1/auth/demo-login` (`routes/auth.ts`, `AuthService.demoLogin`) —
  только при `DEMO_LOGIN=1`; запрет в production и с настоящими SMS — `config.ts`.
- **Веб:** `/demo/$who` — `apps/web/src/features/auth/demo-login-page.tsx`,
  маршрут в `router.tsx` только при `VITE_DEMO_LOGIN=1` (ставит
  `deploy/demo/build.sh`); `demoSignIn` в `api/adapter.ts`.
- **Главная демо:** кнопки «Войти как …» — `deploy/demo/landing/index.html`.
- **Тесты:** `apps/api/test/demo-login.test.ts` (вход, аудит админа, 404 без
  флага, запуск в production, кнопки главной = список ролей),
  `apps/web/src/features/auth/demo-login.test.tsx`; рабочая сборка без следов
  входа — `apps/web/scripts/check-prod-build.mjs` (в `pnpm check`).
- **Тексты:** `t.auth.demoLink`.

## Магазины: регистрация, выбор, статус

- **API:** `/v1/orgs` — `apps/api/src/routes/orgs.ts`; `/v1/me` — `routes/me.ts`;
  выбор — `/v1/auth/switch-org`.
- **База:** `register_org` (0002, правила — 0013: лимит заявок, вопросы
  владельцу `REGISTRATION`), `orgs`, `org_members`; ограничения по статусу —
  `app_org_open`, `app_org_writable` (0010 → 0013) на всех таблицах под RLS.
- **Веб:** `/register` — `features/org/register-page.tsx`, `register-form.ts`;
  выбор и переключение — `features/shell/org-picker.tsx`, `org-switcher.tsx`;
  пометка статуса — `features/shell/org-status-badge.tsx`; плашка «на проверке»
  и причина — `features/shell/pending-org-notice.tsx`.
- **Тесты:** `apps/api/test/orgs.test.ts`, `rules-sync.test.ts`, `rls.test.ts`;
  `apps/web/src/features/org/register-flow.test.tsx`, `register-form.test.ts`,
  `features/shell/shell.test.tsx`.
- **Тексты:** `t.org`, `t.shell`, `t.domain.orgStatus`, `t.domain.orgKind`,
  `t.api.org`. **Правила:** `ORG_STATUS_RULES`, `REGISTRATION`.

## Админка: обзор, магазины, решения, аудит

- **API:** `apps/api/src/routes/admin.ts` — `/v1/admin/overview`, `orgs`,
  `orgs/:id`, `orgs/:id/review`, `audit`.
- **База:** `review_org` (0010 → 0013), `audit_log` (только добавление).
- **Веб:** `/admin`, `/admin/orgs`, `/admin/orgs/$orgId`, `/admin/audit` —
  `apps/web/src/features/admin/*`.
- **Тесты:** `apps/api/test/admin.test.ts`, `permissions.test.ts`;
  `apps/web/src/features/admin/admin-flow.test.tsx`.
- **Тексты:** `t.admin`, `t.domain.auditAction`, `t.domain.orgStatusPlural`,
  `t.api.admin`. **Права:** `admin.view`, `orgs.review`.
- **Журнал (цикл 11, Б-3, Б-4):** у каждого кода, который пишут миграции и API,
  есть слова — тест `apps/api/test/audit-words.test.ts`; подряд одинаковые
  события одного человека — одной строкой «· N раз» (`groupAudit` в
  `apps/web/src/features/admin/words.ts`, `AuditGroup` в `audit-page.tsx`).

## Обзор админки (цикл 11, угол Б)

«Всё ли в порядке за 5 минут»: очередь решений, главные цифры по неделям,
что сломалось. Разбор — `docs/reviews/2026-11-06-adminka.md`.

- **Правила:** `ADMIN_OVERVIEW` (`packages/rules/src/limits.ts`): `weeks` — плиток
  по неделям, `brokenDays` — окно «что сломалось»; порог блокировки кода —
  `OTP.maxAttempts`.
- **База:** `admin_overview_stats(weeks, days, otp_max)` (`db/migrations/0042_…`):
  security invoker под RLS поверхности admin (вне админки — отказ 42501);
  недели (новые магазины, действующие договоры на конец недели, пришло = принято −
  сторно по бизнес-дню как `cashDay`, наступившие и вовремя — день оплаты как у
  буквы клиента), «Это не я» на договорах, ждущих подтверждения, сломалось
  (неверный второй шаг, неотправленные уведомления, заблокированные коды).
  Только счётчики и суммы; `org_client_stops` не читает.
- **API:** `GET /v1/admin/overview` (`apps/api/src/routes/admin.ts`) — к прежним
  `orgs`, `oldestPendingAt` добавлены `weeks`, `disputes`, `broken`; схема —
  `adminOverviewSchema` (`packages/contracts/src/admin.ts`).
- **Веб:** `apps/web/src/features/admin/overview-page.tsx` — «Ждёт решения»
  (заявки → `/admin/orgs?filter=pending`, «Это не я» с «Показать все»), «Главные
  цифры» плитками `StatTile`, «Что сломалось» (→ журнал), магазины по статусам.
- **Тексты:** `t.admin.overview`, `t.visual.tile`, `t.visual.change`.
- **Тесты:** API — `apps/api/test/admin-overview.test.ts` (недели и сегодня,
  сторно как «Касса», споры, второй шаг, отказ вне админки; «Не оформлять» не видна
  ни в обзоре, ни в карточках, ни в журнале); веб — `admin-flow.test.tsx`
  («обзор админки», «журнал: · N раз»).
- **Где ещё:** нет канала поддержки (1.21) — строки «просьбы о помощи» нет;
  журнал уведомлений и SMS — следующим куском (push о заявке и напоминания
  покупателю пишутся в `notifications` с 0074/0075, D-131, D-133).

## Товары: список, карточка, цены пачкой, архив

- **API:** `apps/api/src/routes/products.ts` — `/v1/org/products`, `:id`,
  `:id/archive|restore`, `bulk`.
- **База:** `products`, `product_photos` (0004), RLS по магазину.
- **Веб:** `/products`, `/products/new`, `/products/$productId` —
  `features/products/products-page.tsx`, `product-editor.tsx`,
  `bulk-price-dialog.tsx`, `product-form.ts`.
- **Тесты:** `apps/api/test/products.test.ts`, `catalog-db.test.ts`;
  `apps/web/src/features/products/products-flow.test.tsx`.
- **Тексты:** `t.products`, `t.domain.product`, `t.api.products`.
  **Права:** `products.view`, `products.edit`. **Правила:** `PRODUCTS`, `MONEY`.
- **Строка списка (редизайн 10.11.2026):** на телефоне — только «от X ₽ в месяц ·
  N мес.»; взнос и наценка — в колонке на ПК и в карточке товара.
- **Характеристики (11.11.2026):** блок «Характеристики» в `product-editor.tsx`
  (`Attributes`; строки «название — значение», подсказки названий по разделу —
  `marketplaceSectionOf`, `t.products.attributes`), проверка и тело —
  `product-form.ts` (`attributes` уходят всегда, пустые строки выбрасываются);
  лимиты — `PRODUCTS.attributes*`; тесты — `products-flow.test.tsx`.

## Фото товаров: с компьютера, архивом, по ссылкам, с телефона (QR)

- **API:** фото — `routes/products.ts` (`:id/photos`, порядок, удаление);
  QR — `routes/photo-links.ts` (`/v1/org/products/:id/photo-link`, `/v1/photo-link`,
  `/v1/photo-link/photos`); по ссылкам из Excel — `catalog-import/photo-fetch.ts`,
  `photo-worker.ts`; файлы — `routes/files.ts`, `files/*`.
- **База:** `product_photos_limit` (0004 → 0013), `photo_links`,
  `photo_link_resolve` (0008 → 0013), `import_photos`.
- **Веб:** `/products/photos` — `features/products/photos-page.tsx`, `zip.ts`,
  `photo-names.ts`, `photos.ts`; QR — `phone-qr.tsx`; телефон — `/photo`,
  `features/phone-photo/phone-photo-page.tsx`.
- **Тесты:** `apps/api/test/photo-links-and-selected.test.ts`, `products.test.ts`,
  `imports.test.ts`; `apps/web/src/features/phone-photo/phone-photo.test.tsx`,
  `features/products/photo-names.test.ts`.
- **Тексты:** `t.photos`, `t.phonePhoto`, `t.api.photos`, `t.api.photoFetch`.
  **Права:** `products.edit`, `products.photoByPhone`. **Правила:**
  `PRODUCTS.photosPerProduct`, `photoLinkLifetimeMin`, `photoLinkUploads`.

## Загрузка товаров из Excel и выгрузка

- **API:** `apps/api/src/routes/imports.ts` (`/v1/org/products/template`,
  `export`, `lookup`, `/v1/org/imports…`), `catalog-import/*` (разбор, план,
  запись, файлы Excel — `workbook.ts`; словарь колонок — `columns.ts`).
- **База:** `imports`, `import_rows`, `import_photos` (0006–0007).
- **Веб:** `/products/import`, `/products/import/$importId` —
  `features/products/import-page.tsx`.
- **Тесты:** `apps/api/test/imports.test.ts`, `src/catalog-import/catalog-import.test.ts`;
  `apps/web/src/features/products/import-flow.test.tsx`.
- **Тексты:** `t.imports` (экран), `t.api.excel` (файлы), `t.api.importRows`,
  `t.api.sheet`, `t.api.imports`. **Права:** `products.import`,
  `products.export`, `products.view` (образец). **Правила:** `PRODUCTS.importUndoHours`.

## Условия рассрочки и особые условия

- **Ядро:** `packages/core/src/installments/tariff.ts` (проверка условий),
  `markup.ts`, `quote.ts`, `schedule.ts`, `split.ts`; эталон —
  `docs/spec/installments.reference.mjs`.
- **API:** `apps/api/src/routes/tariffs.ts` (`/v1/org/tariffs…`, `:id/products`, `:id/quote`).
- **База:** `tariffs`, `tariff_products` (0003, 0008).
- **Веб:** `/tariffs`, `/tariffs/new`, `/tariffs/$tariffId` — `features/tariffs/*`.
- **Тесты:** `packages/core/test/*`, `apps/api/test/tariffs.test.ts`;
  `apps/web/src/features/tariffs/tariffs-flow.test.tsx`, `tariff-form.test.ts`.
- **Тексты:** `t.tariffs`, `t.core.tariff`, `t.domain.installment`,
  `t.common.validation.notForClient`. **Права:** `tariffs.view` (смотреть и
  считать), `tariffs.manage` (менять). **Правила:** `TARIFFS.maxPerOrg`,
  `FORBIDDEN_WORDS`.

## Калькулятор

- **Ядро:** `quote.ts`, `tariff.ts` (`quoteAllTerms`, `lowestMonthly`).
- **API:** `/v1/org/tariffs`, `/v1/org/tariffs/:id/quote`, поиск товара — `/v1/org/products`.
- **Веб:** `/calculator` — `features/calculator/calculator-page.tsx`; срок и
  взнос — ползунки прямо под платежом (`features/calculator/sliders.tsx`,
  общий `components/ui/range.tsx`, стиль `.range` в `styles/app.css`), платёж
  перетекает к новой сумме (`MoneyHero`). Шаги срока — сроки условий магазина
  (в редакторе условий — любой месяц 3–12, 18, 24: `TERM_CHOICES`).
- **Тесты:** `apps/web/src/features/calculator/calculator-flow.test.tsx`.
- **Тексты:** `t.calculator`, `t.domain.installment`, `t.common.productSearch`.
  **Права:** `tariffs.view`; «Настроить» у заголовка и «Настроить условия» —
  `tariffs.manage`.

## Поиск человека по телефону (Б-3)

- **API:** `apps/api/src/routes/persons.ts` — `/v1/org/persons/lookup`.
- **База:** `find_person_by_phone` (0012 → 0013), RLS на `persons`,
  `person_phones`, `org_clients` без INSERT (0012).
- **Тесты:** `apps/api/test/persons.test.ts`.
- **Тексты:** `t.api.persons`. **Права:** `persons.lookup`. **Правила:**
  `PERSON_LOOKUP`, статус — `ORG_STATUS_RULES.*.lookup`.

## История клиента с согласия (E2.1, D-116; D-119)

Магазин ввёл паспорт клиента (`create_client` с паспортом или `link_client`)
→ покупателю на «Главной» вопрос «Магазин X ввёл ваш паспорт — это вы дали?»
→ «Да, я дал» — бессрочный доступ этого магазина к сводке по всем магазинам без
их названий, пока покупатель не нажмёт «Закрыть доступ» в «Кто смотрел»
(открыть снова — только он сам, «Открыть доступ снова», правка D-119 13.11.2026);
«Нет, не давал» — отказ и алерт админки. Звонка и кода нет: нет приложения —
нет истории. Каждый просмотр — в журнал и в «Кто смотрел».
- **API:** `apps/api/src/routes/history.ts` — `GET/POST /v1/org/clients/:personId/history`
  (состояние; «Спросить снова» — только если вопрос истёк),
  `GET …/history/summary`, `GET /v1/me/lookups` (вопросы, у кого доступ, журнал),
  `POST /v1/me/lookups/:id/approve|deny|revoke|reopen`; алерт — поле `historyAlerts` в
  `/v1/admin/overview` (`routes/admin.ts`, в т. ч. «не давал паспорт»).
- **База:** 0061 — `lookup_grants` (+ срок ответа, версия согласия; роль API
  не пишет), `history_views` (открытые сводки, роль API не читает);
  0063 — `org_passport_entries` (пишет триггер на `org_clients`), способ
  `passport`, статус `revoked`; функции `org_history_state`, `org_history_request`,
  `org_history_summary`, `client_lookups`, `client_lookup_answer`,
  `client_lookup_revoke`, `admin_history_alerts`; 0066 — `client_lookup_reopen`,
  `lookup_grants.reopened`, в `client_lookups` — `closed`.
- **Что в сводке:** `packages/views/src/history.ts` (`historySummaryView`,
  `HISTORY_FACT_LABELS` — «Магазин увидит» у покупателя).
- **Кабинет:** `apps/web/src/features/clients/client-history.tsx` (блок в
  карточке клиента), алерт — `features/admin/overview-page.tsx`.
- **Приложение покупателя:** блок `lookups` «Главной» (`apps/client/src/home/blocks.tsx`),
  окна `lookup` (`apps/client/app/lookup/[id].tsx`, «Да, я дал» / «Нет, не давал»)
  и `history-log` (`apps/client/app/history.tsx`, «Видят вашу историю» с
  «Закрыть доступ», «Вы закрыли доступ» с «Открыть доступ снова» и журнал),
  строка в «Профиле».
- **Тесты:** `apps/api/test/history.test.ts`, `packages/views/src/history.test.ts`,
  `apps/web/src/features/clients/client-history.test.tsx`, админка —
  `admin-flow.test.tsx`, приложение — `apps/client/test/screens.test.tsx`.
- **Тексты:** `t.history`, `t.api.history`, согласие `t.legal.historyConsent`
  (черновик; юриста не ждём — поведение от него не зависит, D-119). **Права:** `clients.history`. **Правила:** `HISTORY`,
  статус — `ORG_STATUS_RULES.*.history` (только `active`).
- **Демо:** `seedHistoryConsent` в `apps/api/scripts/demo-seed.ts`.

## Поручители (E2.4, D-120)

Продавец добавляет в черновик поручителя — своего клиента **с приложением**
(без приложения — `contract.guarantor_no_app`, кабинет просит установить) →
после «Зафиксировать условия» поручителю на «Главной» плашка «…просит вас
стать поручителем» → окно «Вы поручитель»: магазин, покупатель (имя и буква
фамилии), покупка, суммы, график, что будет при просрочке → «Я поручитель»
(подпись под хэшем PDF) или «Не согласен» (можно передумать, пока договор на
подписи). Начать договор — только после согласия всех поручителей;
зафиксировать условия — только с числом поручителей по тарифу. Сотрудник
магазина за поручителя не отвечает. Просрочка от 7 дней — плашка поручителю.
- **API:** `apps/api/src/routes/guarantees.ts` — `GET /v1/me/guarantees`,
  `GET /v1/me/guarantees/:contractId`, `POST …/confirm` (`documentSha256`),
  `POST …/decline`; магазин — `PUT/DELETE /v1/org/contracts/:id/guarantors/:personId`
  (`routes/contracts.ts`, коды `guarantor_no_app`, `guarantors_required`,
  `guarantor_not_confirmed`).
- **База:** 0064 — поля `contract_guarantors` (`invited_at`, `decided_at`,
  `consent_version`, `answer_ip`, `document_sha256`), `contract_set_guarantor`
  (`invited`), триггер `contracts_guarantor_gate`, функции `client_guarantees`,
  `client_guarantee`, `client_guarantee_answer`; `contracts_client` — только
  покупатель (поручитель читает только функциями).
- **Кабинет:** шаг «Поручитель» и ожидание поручителя в шаге «Взнос»
  (`apps/web/src/features/contracts/contract-new-page.tsx`, `GuarantorsWait`),
  статус в карточке договора (`contract-card-page.tsx`); статус — пилюля
  `guarantor` (`packages/rules/src/status-look.ts`, `t.status.guarantor`).
- **Приложение покупателя:** блок `guarantees` «Главной» (`apps/client/src/home/blocks.tsx`,
  виден и без своих рассрочек — `NoContractsPlates`), окна `guarantees`
  (`apps/client/app/guarantees.tsx`, из «Профиля») и `guarantee`
  (`apps/client/app/guarantee/[id].tsx`).
- **Тесты:** `apps/api/test/guarantees.test.ts`, RLS — `rls.test.ts`,
  кабинет — `contracts-flow.test.tsx`, приложение — `apps/client/test/screens.test.tsx`.
- **Тексты:** `t.guarantees`, `t.api.guarantees`, согласие
  `t.legal.guarantorConsent` (0.1, черновик, ждёт юриста). **Права:**
  `contracts.create`. **Правила:** `CONTRACTS.guarantorConfirm` (`app` / `paper`),
  `CONTRACTS.guarantorNotifyDays`.
- **Демо:** `seedGuarantors` в `apps/api/scripts/demo-seed.ts` — Котиев
  (`/demo/buyer-two-stores`) согласился за Яндиева, договор Аушевой ждёт его ответа.

## QR клиента (E2.8, D-123)

Покупатель открывает «Профиль → Мой QR» — код на 90 секунд, меняется сам,
без имени и телефона (`rq1.` + 256 бит; в базе — sha256). Касса магазина на
«Клиентах» жмёт «Сканировать QR» — камера (jsQR) или ручной сканер в поле —
и попадает в карточку своего клиента. Не клиент — «нет среди ваших клиентов»
и «Новый клиент» без сведений: добавить можно только по паспорту (D-119).
Код одноразовый, новый гасит прежний; покупатель видит, какой магазин
отсканировал, на экране QR и в «Кто смотрел» (событие `qr`).
- **API:** `apps/api/src/routes/client-qr.ts` — `POST /v1/me/qr`,
  `GET /v1/me/qr/:id`, `POST /v1/org/clients/qr` (коды `client_qr.expired`,
  `client_qr.not_allowed`, 429 `request.rate_limited`).
- **База:** 0067 — `client_qr_tokens`, `client_qr_scans` (роль API не читает),
  `client_qr_issue`, `client_qr_status`, `org_client_qr_scan`, `client_lookups`
  + событие `qr`; аудит `person.qr_scanned`.
- **Кабинет:** `apps/web/src/features/clients/qr-scan.tsx` (`QrScanButton` в
  шапке `clients-page.tsx`).
- **Приложение покупателя:** окно `qr` (`apps/client/app/qr.tsx`, строка в
  «Профиле»), картинка — `apps/client/src/qr/qr-image.tsx` (uqr + svg).
- **Тесты:** `apps/api/test/client-qr.test.ts`, кабинет — `qr-scan.test.tsx`,
  приложение — `apps/client/test/screens.test.tsx` («Мой QR»).
- **Тексты:** `t.clientQr`, `t.api.clientQr`. **Права:** `clients.qrScan`
  (владелец, продавец, кассир; «чтение»). **Правила:** `CLIENT_QR`
  (`packages/rules/src/client-qr.ts`).
- **Демо:** `seedClientQr` в `apps/api/scripts/demo-seed.ts` — «Электроника»
  отсканировала QR Котиева (`/demo/buyer-two-stores` → «Кто смотрел»).

## Рейтинг на платформе (E2.2, D-117)

Рейтинг человека по всем магазинам: считает база, пересчёт по событиям и
ночью, история изменений. Самому покупателю рейтинг не показываем (D-119);
магазин — только уровень строкой «Надёжность» в сводке истории (при согласии).
- **Формула:** ядро `packages/core/src/rating/score.ts` (`rate` — причины
  кодами, `score`, `ratingReasonText`), эталон `docs/spec/rating.reference.mjs`
  (версия 3); правила `RATING` и `RATING_TIERS` — `packages/rules/src/rating.ts`.
- **База:** 0062 — `app_rating_facts`, `app_rating_score` (= ядро),
  `app_rating_recompute`, триггер `contracts_rating`, `app_rating_nightly`
  (из `app_overdue_nightly`), `org_history_summary` с `ratingTier`; таблицы
  `person_scores` (причины jsonb), `person_score_history`; у роли API прав
  нет; `client_trust` и чтение покупателем сняты в 0063 (D-119).
- **API:** своего маршрута нет — уровень только в сводке (`routes/history.ts`).
- **Что показывает:** `packages/views/src/rating.ts` (`ratingTierView`: слово
  и тон), строка `rating` в `historySummaryView`.
- **Кабинет:** строка «Надёжность» в блоке «История платежей» карточки
  клиента (`client-history.tsx`, из `historySummaryView`).
- **Тесты:** `apps/api/test/rating.test.ts` (база = ядро, факты, триггер,
  ночь, доступ), `packages/core/test/rating.test.ts`,
  `packages/views/src/rating.test.ts`, `apps/client/test/screens.test.tsx`.
- **Тексты:** `t.rating`, причины — `t.core.rating`.
- **Демо:** `seedRatings` в `apps/api/scripts/demo-seed.ts`.

## Перенос из тетради (E2.5, D-121)

- **API:** `apps/api/src/routes/client-imports.ts` — `/v1/org/client-imports`
  (`/template`, `/check`, загрузка, список); разбор ячеек — `client-import/values.ts`,
  колонки — `columns.ts`, план строк (график и разнесение — ядро, дубли, ключ
  повтора) — `plan.ts`, образец — `template.ts`, пример тетради — `sample.ts`;
  файл читает `catalog-import/sheet.ts` (как у товаров).
- **База:** 0065 — `imports` без файла (`kind = 'contracts'`), `contracts.import_id/
  import_ref` (уникален в магазине), `import_begin/finish`, `import_known`,
  `import_client` (→ `link_client` для паспорта с платформы; вопрос D-119 —
  триггер `org_clients`), `import_contract`. Касса, выгрузка кассы и «собрано»
  отчётов без `payments.source = 'import'` (`routes/payments.ts`, `reports.ts`).
- **Веб:** `/clients/import` — `features/clients/import-page.tsx` (кнопка
  «Загрузить из Excel» в «Клиентах»), CSV ошибок — `import-csv.ts`; метка «Из
  тетради» — `storeContractRow().tag` (`packages/views`), строка рассрочки
  `features/contracts/contract-row.tsx`, плашка в карточке договора.
- **Правила и тексты:** `CLIENT_IMPORT`, право `clients.import` (владелец),
  окно `client-import`; `t.clientImport`.
- **Демо:** `seedClientImport` в `apps/api/scripts/demo-seed.ts` («Мебель Магас»);
  файл `deploy/demo/samples/import-sample.xlsx` (`scripts/client-import-sample.ts`).
- **Тесты:** `apps/api/src/client-import/client-import.test.ts` (property),
  `apps/api/test/client-imports.test.ts`, `apps/web/src/features/clients/import-flow.test.tsx`,
  `import-csv.test.ts`, `packages/views/src/contract-row.test.ts`.

## Клиенты магазина (E1.3, D-074)

- **API:** `apps/api/src/routes/clients.ts` — `/v1/org/clients` (список, создание),
  `/link`, `/:personId` (карточка, заметка), `/:personId/passport`; паспорт —
  `apps/api/src/crypto/passport.ts` (`PassportVault`), ключи — `config.ts`
  (`DATA_ENCRYPTION_KEY`, `PASSPORT_HMAC_KEY`); поиск по телефону —
  `routes/persons.ts`.
- **База:** миграция 0014 — `create_client`, `link_client`, `org_client_list`,
  `org_client_card`, `org_client_passport`, `org_client_set_note`,
  `app_client_guard`; права на колонки `persons`; `org_clients.phone`;
  `find_person_by_phone` (0012 → 0013 → 0014).
- **Веб:** `/clients` — `features/clients/clients-page.tsx`; `/clients/new` —
  `client-new-page.tsx`; `/clients/$personId` — `client-card-page.tsx`;
  проверка формы — `client-form.ts`; из мастера договора
  (`/clients/new?for=contract&q=…`, 11.11) — набранное в поиске вписано в
  телефон и ФИО (`prefillFromQuery`), после сохранения — обратно в
  `/contracts/new` с клиентом и прежним выбором (маршрут — `router.tsx`); поля — `components/form-field.tsx`
  (общие с регистрацией магазина).
- **Карточка покупателя в «Сейфе» (этап 6, D-146, 16.11.2026; макет `ux2/smes/3-person`):**
  `/clients/:id` — имя, телефон, «покупает с …», «Позвонить» и WhatsApp широкими
  кнопками; ответ «Давать ли ещё товар» с причиной и плитками «Посл. оплата · Вовремя ·
  Платит в месяц» (+ «Всего должен» при 2+ договорах); «Получить сейчас» с составом
  (просрочено · льготные дни · сегодня) и «Принять X ₽», варианты «часть» и «с <месяцем>»
  (окно приёма `AcceptDialog`); «Сколько можно дать» (подсказка); «Договоры» стопкой —
  закрытые сверху свёрнуты, открытый внизу раскрыт (осталось из, полоска «оплачено N из M»,
  «График и платежи»). Буква, паспорт, документы, WhatsApp, заметка — в «Подробнее».
  Вид — `apps/web/src/features/clients/buyer-panels.tsx`, загрузка — `use-buyer.ts`, логика —
  `packages/views/src/buyer.ts` (`buyerView`), правило подсказки — `BUYER_LIMIT`
  (`packages/rules/src/buyer-limit.ts`). API: краткое описание договора
  (`apps/api/src/contracts/brief.ts`) — `monthlyKop`, `dueNowKop`, `todayKop`, `after`.
  Договор: заголовок — товар (`shortGoodsName`), номер — в «Товар и условия», «Принято X ₽
  со взносом» над графиком, вкладки «Покупатель» нет. Тесты — `buyer-card.test.tsx`,
  `packages/views/src/buyer.test.ts`, `apps/api/test/today-fast.test.ts`.
- **Короткое название товара:** `shortGoodsName` (`packages/views/src/goods.ts`) — в стопках
  «Сегодня», «Покупателей» и карточки (режет по запятой, скобке, косой; длинное — по слову).
- **«Покупатели» стопками (этап 5 «Сейфа», D-144, 15.11.2026):** без поиска и
  фильтра по букве `/clients` показывает людей стопками — «Просрочено» · «Ждут
  подписи» · «В графике», чипы «Все · Просрочка · Сегодня · Ждут подписи»,
  «Должны магазину», внизу «Скоро закроют» (≤ `LISTS.soonCloseLeft` платежей,
  «Предложить» → новый договор этому человеку) и «Закрыли все договоры».
  Данные — все договоры `active`/`awaiting_signature`/`completed` страницами
  (`peopleBoardQueryOptions`, не больше `LISTS.peopleBoardPages`), группы —
  `features/clients/people-groups.ts` (каждый человек ровно в одной стопке),
  вид — `people-board.tsx`, подписанные суммы — `components/stack-money.tsx`.
  Поиск и буква — список людей (и люди без договоров). *Порядок (D-156, 16.11.2026):*
  меню «⇅ По делам» в ряду чипов — «По делам» (стопки), «По сроку» (должники по сумме ×
  дни, потом ближайший платёж), «Дольше просрочка», «Больше остаток», «Скоро закроют»,
  «По имени»; не «По делам» — те же договоры лентой строк рассрочки (`ContractFeed` в
  `people-board.tsx`, порядок — `features/clients/contract-sort.ts`), чип сужает ленту.
  Страница `/contracts` («Рассрочки») и «Все покупатели / рассрочки списком» убраны:
  адрес ведёт в «Покупатели», «назад» из договора — тоже туда.
  В кратком описании договора (`contracts/brief.ts`, `contractBriefFields`) —
  `paymentsTotal`, `paymentsLeft`, `onTime {kept, due}` («вовремя N из M» по
  правилам точек истории `historyOf`). Тесты — `people-groups.test.ts`,
  `people-board.test.tsx`, API — `today-fast.test.ts`. Тексты — `t.clients.board`.
  *Разбор 5б (16.11.2026):* у стопок нет вкладок «Рассрочки | Все клиенты»; QR, Excel и «Добавить клиента» —
  меню «+» в шапке (`AddMenu` в `clients-page.tsx`); чипы одной строкой с прокруткой
  (`PillFilter row`); «Скоро закроют» выше «В графике», «В графике» все свёрнуты
  (`CardStack open="none"`); в «Просрочке» сумма в шапке; у раскрытой карточки имя —
  ссылка в карточку покупателя (`StackCard.nameLink`); последняя оплата с суммой
  (`lastPaidKop` в `contractBriefFields`, `lib/last-paid.ts` — одна функция для
  «Сегодня» и «Покупателей»). `?find=pay` — поиск в фокусе с подсказкой «Кто платит?»
  (`clients-search.ts`).
- **Демо:** `apps/api/scripts/demo-seed.ts` (8 клиентов, Котиев — у двух
  магазинов), сценарий — `deploy/demo/landing/index.html`.
- **Тесты:** `apps/api/test/clients.test.ts`, `persons.test.ts`,
  `permissions.test.ts`; `apps/web/src/features/clients/clients-flow.test.tsx`.
- **Тексты:** `t.clients`, `t.api.clients`, `t.sections.clients`.
  **Права:** `clients.view`, `clients.create`, `clients.edit`,
  `clients.passportReveal`. **Правила:** `CLIENTS` (лимиты, длины),
  `PERSON_LOOKUP`, статус — `ORG_STATUS_RULES.*.lookup`, `.passportReveal`.

## Фото документов (E1.3б, D-049)

- **API:** `apps/api/src/routes/client-documents.ts` —
  `GET/POST /v1/org/clients/:personId/documents` (размытые превью data-адресом;
  добавить снимок), `POST …/documents/:documentId/view` (снимок целиком с водяным
  знаком, `no-store`, `inline`, `sandbox`), `DELETE …/documents/:documentId`
  (байты стираются). Обработка и шифрование — `apps/api/src/clients/documents.ts`
  (`prepareDocument`: sharp, без EXIF, WebP; `watermark`: шрифт Inter из пакета;
  `DocumentSealer`: `SecretBox`, контекст `client-doc:<человек>:<файл>`, ключ —
  `DATA_ENCRYPTION_KEY`). Хранилище — `files/storage.ts` (`delete`), бакет
  `client-docs`.
- **База:** миграция 0045 — `client_documents` (RLS, роль API без прав),
  `org_client_document_add`, `org_client_documents`, `org_client_document_view`
  (аудит `client.document_view`, дневные лимиты), `org_client_document_delete`.
- **Веб:** `apps/web/src/features/clients/client-documents.tsx` — блок
  «Документы» в «Подробнее» карточки (`client-card-page.tsx`); запросы —
  `api/adapter.ts` (`clientDocumentsQueryOptions`, `addClientDocumentPhoto`,
  `viewClientDocumentUrl` — blob только на время окна, `removeClientDocument`);
  уменьшение снимка — `features/products/photos.ts` (`resizeDocument`); размер
  превью — `--spacing-document-thumb` (`styles/app.css`).
- **Демо:** `demo-seed.ts` (`seedDocumentPhoto`) — «ОБРАЗЕЦ» у Котиева в
  «Электронике Назрань».
- **Тесты:** `apps/api/test/client-documents.test.ts`; матрица —
  `test/support/route-matrix.ts`, `seed-every-table.ts`; веб —
  `features/clients/client-documents.test.tsx`.
- **Тексты:** `t.clients.documents`, `t.api.clients.document…`,
  `t.domain.auditAction["client.document_*"]`, `t.account.kept.identity`.
  **Права:** `clients.documents` (превью), `clients.edit` (добавить, убрать),
  `clients.passportReveal` (целиком; статус магазина — `passportReveal`).
  **Правила:** `CLIENTS.documentPhotosPerClient`, `documentViewsPerOrgDay`,
  `documentViewsPerUserDay`, `documentUploadMaxMb`, `documentMaxSide`.

## Скан паспорта камерой (фаза 4 п. 2, D-136)

- **Где:** кабинет — «Новый клиент» (и в мастере договора) и «Добавить по
  паспорту» (`features/clients/client-new-page.tsx`, кнопка «Сканировать
  паспорт»). Приложение магазина — нет (в нём нет ввода клиента, D-051).
- **Разбор:** `packages/rules/src/passport-scan.ts` — `parsePassportText`,
  `mergePassportScans`, `PASSPORT_SCAN` (строгие проверки; спорное — пусто).
- **Веб:** `features/clients/passport-scan/` — `passport-scan-button.tsx`
  (грузит окно по нажатию), `passport-scan-dialog.tsx` (камера / фото, состояния),
  `ocr.ts` (tesseract.js в воркере, проходы с поворотом холстом, таймауты,
  обнуление кадров). Файлы движка — плагин `ocrAssets` в `apps/web/vite.config.ts`
  → `/ocr/<tesseract>-<ядро>-<модель>/`; CSP кабинета — `'wasm-unsafe-eval'`
  (`deploy/demo/Caddyfile.demo`). На сервер — только поля, тем же
  `POST /v1/org/clients`; фото не сохраняется и не уходит.
- **Тексты:** `t.clients.passport.scan`. **Права:** `clients.create` (как форма).
- **Тесты:** `packages/rules/src/passport-scan.test.ts` (примеры и свойства),
  `apps/web/src/features/clients/passport-scan/passport-scan.test.tsx` (ленивая
  загрузка, подстановка и подсветка, фото не в запросах, закрытие посреди
  разбора), `apps/web/scripts/check-prod-build.mjs` (движок не в начальных
  кусках, файлы `/ocr` на месте). Синтетический образец и проверка качества —
  `apps/web/scripts/passport-sample/`.

## Виджет iOS «Ближайший платёж» и Live Activity (фаза 4 п. 3, D-138)

- **Где:** приложение покупателя, iOS 17+ — «Домой» (малый, средний), экран
  блокировки (прямоугольник, кружок, строка), Live Activity «Платёж сегодня»
  (экран блокировки, Dynamic Island). Android и веб-демо — нет (мост `null`).
- **Снимок:** `apps/client/src/widget/snapshot.ts` (`buildWidgetSnapshot` по
  `GET /v1/me/contracts`, `amountsShown` — «Показывать суммы» `notifications.amounts`,
  `widgetUrl`, `paymentDayPlan`); синхронизация — `sync.ts`, `widget-sync.tsx`
  (`WidgetSync` в `app/_layout.tsx`: данные, настройка, смена дня, выход, кеш
  прошлого человека); имена — `ids.ts`; мост — `bridge.ts` / `bridge.ios.ts`.
- **Нативное:** локальный модуль `apps/client/modules/rasrochka-widget`
  (`write` → App Group + перерисовка, `activitySync` → ActivityKit); цель
  WidgetKit `apps/client/targets/widget` (плагин `@bacons/apple-targets` в
  `app.config.ts`, App Group и `NSSupportsLiveActivities` там же);
  `Generated.swift` (цвета токенов, `t.buyer.widget`, имена, пояс) —
  `pnpm --filter @rasrochka/client widget:swift`.
- **Тексты:** `t.buyer.widget`. **Права:** нет (данные самого покупателя).
- **Тесты:** `apps/client/test/widget.test.tsx` (снимок, суммы скрыты, выход,
  несколько магазинов, ссылка, Live Activity, `WidgetSync`, проход prebuild,
  сверка `Generated.swift` и `PaymentDayAttributes`).

## Договоры (E1.4, D-075)

- **Ядро:** `packages/core` — `quoteTariff`, `schedule`, `split` (цена и график),
  `formatShareBp` («= X % от цены», только ДУМ ЧР). На сервере —
  `apps/api/src/contracts/pricing.ts` (`priceContract`, `draftPayload`):
  договор = котировка калькулятора.
- **API:** `apps/api/src/routes/contracts.ts` — `/v1/org/contracts` (список,
  черновик), `/:id` (карточка, правка черновика), `/:id/guarantors/:personId`,
  `/:id/goods-inspected`, `/:id/sign/start` (фиксация условий + PDF),
  `/:id/confirm/start` и `/confirm/verify` (звонок клиента, у dev — код),
  `/:id/confirm/request` (push покупателю «Подтвердите договор»; сам уходит
  после `sign/start`, D-142),
  `/:id/sign/paper` (фото подписи), `/:id/activate` (взнос, `Idempotency-Key`),
  `/:id/cancel`, `/:id/documents/:docId` (ссылка на 5 минут) и
  `/v1/contract-documents/:docId` (байты по подписи). Провайдер звонка — тот же,
  что у входа (`auth/otp-provider.ts`, `smsru-callcheck.ts`; общий в `app.ts`).
  PDF — `apps/api/src/contracts/pdf.ts` (pdfkit, Inter TTF).
- **База:** миграция 0015 — `create_contract_draft`, `update_contract_draft`,
  `contract_set_guarantor`, `contract_goods_inspected`, `contract_sign_start`,
  `contract_confirm_start`, `contract_sign_confirm`, `contract_sign_paper`,
  `contract_activate`, `cancel_contract`, `org_contract_list`,
  `org_contract_card`, `org_contract_pdf_data`, `org_contract_document`,
  `contract_file_for_download`; 0080 — `contract_confirm_request` и код
  `contract.confirm` в очереди push (`app_notice_claim`, D-142); стражи — `contracts_frozen_guard`,
  `contract_children_frozen_guard` (график, товары, поручители),
  `contracts_schedule_guard`, `contract_items_goods_guard`,
  `payments_frozen_guard`; общие — `app_contract_guard`, `app_contract_check`,
  `app_person_overdue`, `app_goods_forbidden`. Из 0000 —
  `contracts_sharia_guard`, `contracts_murabaha_guard`, `contracts_price_guard`,
  цепочка `contract_events`. Роль API в таблицы договора и платежей не пишет.
- **Веб:** `/contracts` — `features/contracts/contracts-page.tsx`; `/contracts/new`
  — `contract-new-page.tsx` (мастер; состояние до черновика — адрес страницы,
  `contract-form.ts`); `/contracts/$contractId` — `contract-card-page.tsx`; общие
  части (статус, итог, график, открыть PDF) — `parts.tsx`; поля условий — общие с
  калькулятором `features/calculator/fields.tsx`; «Оформить договор» — в
  `calculator-page.tsx`; договоры клиента и «Новый договор» — в
  `features/clients/client-card-page.tsx`; клиент не подтвердил — тихая метка
  «Клиент не подтвердил» в карточке, «Отправить запрос ещё раз» и «Ввести код
  клиента» в «⋯» (D-142), переход по push в приложении покупателя —
  `apps/client/src/push-href.ts`; запросы — `api/adapter.ts` (раздел
  «договоры»); ленивая загрузка — `components/lazy-page.tsx`.
- **Демо:** `apps/api/scripts/demo-seed.ts` (`seedContracts`: действует, ждёт
  подтверждения, черновик, отменён; Цечоев — просрочка), сценарий —
  `deploy/demo/landing/index.html`, проход — `apps/web/scripts/shots-e1-4.mjs`.
- **Демо, «всё уже случалось»:** `demo-seed.ts` (`seedHistory`) — в «Электронике»
  досрочно со скидкой и справка «Долга нет» (Аушева), отметка «трудности»
  (Белхароев), просрочка 10 дней (Плиева), полный возврат
  (Оздоева), бумага + частичный возврат (Яндиев), сторно и
  «простить часть» (Котиев), отметка и напоминание (Цечоев); справка Барахоеву
  в «Мебели»; в «Большом магазине» — три вида отметок и два сторно; в админке —
  отклонённый «Техно Сунжа» и заблокированный «Ковры Малгобек».
- **Тесты:** `apps/api/test/contracts.test.ts` (сценарии, права, изоляция,
  гонка номеров, повтор взноса, PDF → текст и PNG первой страницы в
  `docs/shots/phase-1/e1-4/`), `apps/api/src/contracts/pricing.test.ts`
  (свойства, 3 000 условий), `schema-invariants.test.ts` (заморозка),
  `rls.test.ts`, `permissions.test.ts`;
  `apps/web/src/features/contracts/contracts-flow.test.tsx`;
  `packages/api-client/src/configure.test.ts` (заголовок `Idempotency-Key`).
- **Тексты:** `t.contracts` (мастер, список, карточка, журнал, пункты
  договора, шаблон PDF `t.contracts.pdf`), `t.api.contracts`,
  `t.domain.actionPhrase`. **Права:** `contracts.view`, `contracts.create`,
  `contracts.sign`, `contracts.cancel`, `contracts.overrideOverdue`,
  `contracts.documents` (PDF с паспортом),
  `payments.accept`. **Правила:** `CONTRACTS` (`packages/rules/src/contracts.ts`:
  подтверждение, паспорт, поручитель, лимиты, номер, запрещённые товары, срок
  ссылки), `ORG_STATUS_RULES.*.paymentsRecord`.

## Остаток упрощения экранов (цикл 13, этап 2)

- **Договоры:** `apps/web/src/features/contracts/contracts-page.tsx` — пилюли «Все · N /
  Просрочка · N» (общий `components/ui/pill-filter.tsx`, им же — буквы «Клиентов»),
  первые `LISTS.contractsPreview` и «Показать все» (`components/show-more.tsx`), пилюля
  статуса только у требующего внимания, дата — `formatDateNear` (`packages/texts/src/format.ts`,
  им же — график договора), кто оформил — только в фильтре.
- **Раздел «Рассрочки» (10.11.2026, просьба владельца):** название раздела, кнопка «Новая
  рассрочка» и счётчик — `t.sections.contracts`, `t.contracts.list` (договор остаётся
  документом внутри карточки). Строка списка — `ContractRow` в `contracts-page.tsx`: метка
  словами, номер, остаток крупно справа, полоса «Оплачено N %» (`role=progressbar`,
  красная при просрочке, `fill-grow` со ступенькой `--duration-step`, при уменьшении
  движения — сразу), под ней — «Просрочка N дней · сумма» или «Платёж 10 декабря».
  Доля — как в карточке (`paymentProgress`): график без первого взноса и без списанного
  магазином (`waivedKop` в `GET /v1/org/contracts`, миграция 0046).
- **Касса:** `features/today/cash-page.tsx` — сумма дня один раз, «13 платежей»,
  способы и сотрудники — полосками (`components/charts/staff-bars.tsx`, подпись для
  диктора — параметр `label`), «Сторно · N» в `Details` списком (API `reversals` в
  `GET /v1/org/cash`, `cashReversals` в `routes/payments.ts`); выгрузка — тихой ссылкой.
- **«Сегодня»:** просрочка — пилюлей («Сообщили об оплате» и «Просят отсрочку»
  убраны, D-097).
- **Сотрудники:** форма приглашения за кнопкой «Пригласить сотрудника», в первый день —
  открыта (`features/staff/staff-page.tsx`).
- **Обзор админки:** знаки плиток — `ADMIN_TILE_ICON` (`packages/rules/src/icons.ts`),
  `StatTile` с `icon`.
- **Кит, крупный шрифт:** `TileGrid` (плитки по одной в ряд), `Bars` без сумм над
  столбиками и со строкой суммы выбранного (`useLargeTextLayout`).
- **Связь, хвосты:** раздел не загрузился — `components/states/route-error.tsx`
  (`defaultErrorComponent` роутера), `lazyPage` грузит заново после неудачи; «Медленная
  связь» в `PageSkeleton`; после предела ожидания — без мгновенных повторов
  (`isQuickRetryable`, `packages/api-client/src/errors.ts`).

## Лёгкость веба, цикл 15

- **«Сегодня»** (`features/today/today-page.tsx`): «Принять» и «Позвонить» в строке на
  телефоне — только значок (`max-sm:sr-only`), имя и сумма — в `aria-label`; в «Клиент не
  подтвердил» причина — `Tag tone="danger"`, номер договора — тихо.
- **«Сегодня» в «Сейфе»** (этап 4 переноса «Ночного сейфа», D-144, 15.11.2026; макет
  `docs/prototype/redesign-20261115/ux2/smes/1-today`, заменило «Табло» ниже):
  `features/today/today-page.tsx` — «Пришло сегодня X из Y по графику на сегодня» (`MoneyHero`;
  Y — `scheduledTodayKop` из `GET /org/today`: Σ платежей графика со сроком сегодня, оплаченных
  и нет, разбор 5а 16.11.2026; просрочка и взносы план не увеличивают), плитки «Ждём сегодня» и «Просрочено» (сумма · N человек, ссылки к стопкам),
  стопки «Ждём сегодня» и «Просрочено» (`components/card-stack.tsx`), свёрнутая строка
  «Уже заплатили» (раскрывает список со ссылками на покупателей). Люди по группам —
  `features/today/today-people.ts` (каждый ровно в одной: просрочка → ждём → заплатили;
  второй договор «на сегодня» у просрочившего — в его карточке). Данные — `GET /v1/org/today`
  с новым `paidToday[]` (функция базы `org_today_paid`, миграция 0081: по людям, без сторно
  и тетради, кассиру — своё) и `goods.section` (раздел товара для цвета карточки). Прогноз,
  касса и «С кого начинать» с главной убраны: прогноз — ссылкой в шапке «Отчётов», касса —
  разделом в «Ещё». «Проверьте» и «Клиент не подтвердил» — только когда не пусты.
  Тесты — `today-blocks.test.tsx` (подписи у сумм, запретные слова в «Просрочено», человек
  в одной группе), API — `apps/api/test/today-fast.test.ts`. Снимки —
  `docs/shots/2026-11-15-seyf/stage4/`.
- **Стопка карточек** (этап 3, `components/card-stack.tsx`): карточки наезжают, как в Apple
  Wallet, шапка в 2 строки, последняя раскрыта, шапка — кнопка `aria-expanded`; цвет по
  состоянию — токены `stack-*` (`packages/tokens`, все три темы), глубина `depth.stack`,
  utility `stack-card` в `app.css`; «в графике» — синий / зелёный / фиолетовый по разделу
  товара (`hueOf`), без раздела — по номеру договора.
- **«Сегодня» — «Табло»** (12.11.2026, вариант 2 из трёх, макет
  `docs/prototype/today/2-tablo.html`; плитки — `features/today/board.tsx`, удалены на этапе
  4 «Сейфа»): «Пришло
  сегодня» с кольцом «из плана» (`dayMoney`), «Просрочено» с возрастом долга — ссылка на
  просрочки, «Ждём» — один клиент с залитой «Принять» (несколько — список «Ждём сегодня»
  ниже), «С кого начинать» — полоса дней просрочки (`size.daysBar`, цвет `heat` → `danger`),
  сумма и круглый звонок, «⋯» на ПК; «Придёт» — график недель, ссылка на прогноз;
  «Касса» — число платежей, сторно и кто сколько принял. Мини-график 14 дней и
  WhatsApp в строке очереди с «Сегодня» ушли (WhatsApp — в карточке договора).
- **«Рассрочки»** (`features/contracts/contracts-page.tsx`): просрочка в строке —
  `StatusPill kind="installment" status="overdue"` (тон из `STATUS_LOOK`).
- **«Условия»**: метки «Выключены», «Для выбранных» — `Tag tone="mute"`
  (`tariffs-page.tsx`); «Другой способ расчёта…» — общий `Details` с `openWhen`
  (раскрывается при ошибке внутри, `components/ui/details.tsx`, `tariff-editor.tsx`).
- **«Сотрудники»** (`features/staff/staff-page.tsx`): без вводного абзаца; в строке —
  имя, роль тихо и `RowMenu` «⋯»: «Сменить роль» (лист `BottomSheet`, роли — `RoleChoice`,
  одна кнопка «Сохранить») и «Отключить доступ» (подтверждение); у приглашения —
  «Отозвать» в «⋯». Тексты — `t.staff.changeRoleAction`, `t.staff.roleSheetTitle`.
- **Значки разделов** (11.11.2026): свой набор — `components/section-glyph.tsx`
  (линия + подложка `--glyph-tint` + одна деталь-акцент `--glyph-accent`), в меню ПК,
  нижней панели и листе «Все разделы» (`features/shell/sidebar.tsx`).
  При открытии листа фокус — на заголовке, без кольца у «Закрыть».
- **Телефон без шапки** (голос владельца 15.11.2026): сверху ничего не закреплено.
  Магазин и смена магазина — первым блоком листа «Все разделы» (`OrgSwitcher inline`:
  магазины кнопками, без выпадающего меню), настройки магазина владельцу (WhatsApp,
  логотип, SMS, онлайн-оплата) — блок «Магазин» в том же листе (`SheetStoreSettings`,
  общий список `useStoreSettings` с меню у аватара на ПК; нажатие закрывает лист и
  открывает настройку), ниже тема и выход. Файлы — `features/shell/sidebar.tsx`,
  `org-switcher.tsx`, тест — `shell.test.tsx`.
- **Лист «Все разделы» — «Пульт»** (11.11.2026, макет `docs/prototype/menu/b-bank.html`):
  сверху `QuickActions` — кнопки, а не плитки (голос владельца 14.11.2026; `Button`
  со ссылкой): «Новая рассрочка» (`contracts.create`), «Принять платёж»
  (`payments.accept`, с 16.11.2026 ведёт в поиск покупателя `/clients?find=pay`), «Новый клиент»
  (`clients.create`), по правам и статусу магазина (`can`); первая — главная синяя во
  всю ширину, остальные — контурные со значком, две в ряд (колонка не уже
  `--spacing-quick-cell`, на крупном шрифте — столбиком). Те же кнопки на ПК — в боковом
  меню под названием магазина, над «Главное» (вторичные — `size="sm"`). Карточки дня
  в листе нет (голос владельца 15.11.2026: деньги дня — на «Сегодня»). Разбор 5б
  (16.11.2026): в листе одна быстрая кнопка (главная по правам) и нет разделов нижней
  панели (`sheetGroups` в `sidebar.tsx`); ниже разделы
  круглыми значками `glyph-tile` по 4 в ряд, у текущего — brand-soft (`styles/app.css`).
  Лист выезжает снизу (`more-sheet`), затемнение под ним и всеми окнами — тон чернил с
  размытием `--blur-scrim` (`dialog::backdrop`): тёмные карточки страницы не чернеют в
  скруглённых углах листа.
  Тексты — `t.shell.nav.quick`.
- **Зум 200 % / узкое и низкое окно** (`styles/app.css`): `--breakpoint-narrow` →
  у вкладок нижней панели только значки (`max-narrow:sr-only`, `features/shell/sidebar.tsx`);
  `--height-short` → вариант `short:` — вкладки карточек не закреплены; все `<dialog>` —
  не выше экрана, прокрутка внутри; меню `DropdownMenuContent` не шире свободного места;
  заголовок страницы (`components/page.tsx`) и строки `StaffBars` переносятся.
- **Метки и пилюли:** кегль `text-caption` (09 §3 «бейджи»); несуществующий
  `text-caption-strong` убран из `Tag` и `StatusPill`. `Tag tone="mute"` — на
  `bg-surface-pressed` (подложка видна и на строке-карточке).
- **Фокус после окна из «⋯»:** `lib/focus-return.ts` — `RowMenu` запоминает свою кнопку,
  `BottomSheet` и `ModalDialog` возвращают на неё фокус при закрытии (роль, «Отключить»,
  «Принять» и «Напомнить» на «Сегодня»).

## Приложение магазина у прилавка (цикл 13: E0.7, E2.1, E2.2)

- **Вход и сессия:** общий с приложением покупателя `packages/app-shell` —
  `createAppSession(app)` (`session.ts`: вход по коду, токены `rasrochka.<app>.refresh`,
  выбранный магазин переживает обновление входа), `LoginScreen` (`login-screen.tsx`),
  хранилище токенов `secure-store.ts` / `.web.ts`, хранилище данных `device-storage.ts` /
  `.web.ts` (файлы приложения / localStorage демо). Покупатель — `apps/client/src/api/session.ts`
  и `app/login.tsx` берут то же.
- **Вкладки по ролям:** `BUSINESS_TABS` (`packages/rules/src/business-app.ts`: вкладка →
  действие матрицы прав) → `apps/business/app/(tabs)/_layout.tsx` (родные) и
  `_layout.web.tsx` (демо). Выбор магазина — `app/store.tsx` (смена стирает кэш);
  проверка входа и «кто я» на телефоне — `src/gate.tsx`.
- **«Сегодня» и поиск без сети:** `app/(tabs)/index.tsx`, `find.tsx`; данные —
  `src/queries.ts` (те же `/v1/org/today`, `/v1/org/contracts`), кэш —
  `packages/offline/src/cache.ts` (`todayForDevice`, `contractsForDevice` — без паспорта,
  телефон в поиске — 4 цифры; ключ человек + магазин; `OFFLINE.cacheMaxAgeHours`;
  `clearDeviceCache` при выходе и смене магазина; `searchContracts`), подстановка
  сохранённого — `src/saved.ts`. Строки — одной карточкой через линию, в две линии; просрочка —
  короткой пилюлей справа под суммой `StatusPill` `installment` `overdue` с
  `t.today.overdueShort` («40 дн.»), читалке — `t.today.overduePill` (`accessibilityLabel`);
  метка клиента на обычном шрифте — в одну строку (`ClientMark` `numberOfLines`).
- **Договор у прилавка (11.11.2026):** шапка клиента и части договора — `src/contract-card.tsx`
  (`ClientHead`, `ContractHero`, `ContractGoods`, `ContractHistory`, вместе — `ContractBody`).
  У кассира всё сразу на экране «Принять», без переключателя: шапка клиента, товар с датой
  покупки (`ContractGoods bought`, `t.business.accept.bought` — «Куплено 3 октября»: `signedOn`,
  иначе дата активации), герой «Осталось», форма приёма, ниже график и платежи; пока договор
  не загружен (или без сети) — над формой два числа из кэша; без `payments.accept` —
  отдельный экран `app/contract/[id].tsx` (`ContractBody`) из строк
  «Сегодня» и «Найти». Клиент (буква, слово метки, звонок), герой «Осталось» с просрочкой и фактами
  «Следующий / Последний платёж», «Принять» (только с `payments.accept`), товары, график
  (`scheduleItemsFrom(…, { late: true })` в `packages/ui-native/src/rasrochka/ScheduleList.tsx`:
  «с опозданием N дн.», «Просрочка N дн.» — `t.native.schedule.paidLate` / `overdueDays`;
  тот же построитель у покупателя без `late`), платежи со сторно. Только `contracts.view`:
  паспорта, документов, поручителей и журнала нет. Данные — `contractQuery`
  (`GET /v1/org/contracts/{id}`, на телефон не сохраняется). Тексты — `t.business.contract`.
- **«Принять» и очередь отправки:** `app/accept/[id].tsx` (сумма — `acceptDefaultKop`,
  необычная — `unusualPaymentTimes`, без сети — только наличные и лимиты `OFFLINE`;
  защита на одном телефоне E2.4, вариант А: по договору на телефоне ждёт отправки или
  недавно отправлен платёж — строка `t.business.accept.pendingHere` / `sentHere`, остаток —
  за вычетом того, чего кэш не видел, `contractOnPhone` (`packages/offline/src/pending.ts`,
  правило и компромисс — в шапке; property-тест `pending.test.ts`), «Принять» — одно
  подтверждение `pendingRepeat` / `pendingConfirm` вместе с «Проверьте сумму»; сервер не
  менялся). Тесты экранов —
  `apps/business/test/screens.test.tsx` (react-native-web в jsdom);
  очередь — `packages/offline/src/outbox.ts` (`createOutbox`, тесты и property-тест
  `outbox.test.ts`), подключение — `apps/business/src/outbox.tsx` (отправка тем же
  `acceptPayment`, `deviceAt` / `deviceId`, когда отправлять), «ждёт отправки / не
  отправлено» — `src/outbox-summary.tsx`, пилюли у строк — `StatusPill` `payment`
  `pending` / `rejected` с `t.network`. Телефон и часы — `src/device.ts` (`getDeviceId`,
  `syncClock` по заголовку Date, `clockSkewTooBig`).
- **«Касса», «Ещё»:** `app/(tabs)/cash.tsx` (тот же `/v1/org/cash`), `more.tsx` (выход и
  смена магазина — только с пустой очередью).
- **Демо:** вход по ссылке — `deploy/demo/business-demo/` (cashier, seller,
  owner-electronics, owner-big), Caddy — `deploy/demo/Caddyfile.demo`; «Представить, что
  нет сети» — `src/demo-offline.tsx`, в рабочей сборке пустышка (`metro.config.js`,
  проверка `scripts/check-prod-build.mjs` в `pnpm check`), переключение запросов —
  `src/session.ts` (`demoOffline`).
- **Тексты:** `t.business`, общие — `t.today`, `t.payments.accept`, `t.network`, `t.cash`.

## Связь: нет сети, плохая связь, сервер молчит (цикл 13)

- **Логика:** `packages/offline/src/network.ts` — `screenNetwork` (что сказать: нет
  сети / сервер не отвечает / всё хорошо, время самых старых данных); тесты рядом.
- **Предел ожидания:** `packages/api-client/src/configure.ts` — `withTimeout`
  (`NETWORK.readTimeoutMs`, `writeTimeoutMs` в `packages/rules/src/offline.ts`);
  тест — `configure.test.ts`.
- **Кабинет:** плашка `apps/web/src/components/states/network-banner.tsx` (одна, в
  `features/shell/app-layout.tsx` и `features/auth/auth-layout.tsx`); карточка
  ошибки сама повторяет — `components/states/error-state.tsx`; запросы
  `networkMode: "always"` — `apps/web/src/query-client.ts`.
- **Приложения:** `QueryView`, `useQueryNetwork`, `useOnline` —
  `packages/app-shell/src/query-view.tsx` (покупатель и магазин); плашка
  `NetworkBanner` — `packages/ui-native/src/components/States.tsx`; проверка входа
  покупателя рисует скелетон — `apps/client/src/gate.tsx`.
- **Сайт:** удаление аккаунта без сети — `apps/site/src/delete.ts` (`busy`, тексты
  `offline` / `unknown`).
- **Тексты:** `t.network` (одно понятие — один ключ; `t.states.error.offline`,
  `t.errors.offline` ссылаются на те же слова).
- **Живая проверка:** `apps/web/scripts/net-cycle-13.py` (set_offline, 3G через CDP,
  500/429/молчание через page.route, деньги: без сети, потерянный ответ, двойное
  нажатие). Разбор — `docs/reviews/2026-11-08-set-i-svyaz.md`.

## Необычная сумма и похожий приём (цикл 13, D-092)

- **Правила:** `PAYMENTS.unusualDueMultiple`, `unusualPaymentTimes`
  (`packages/rules/src/payments.ts`); право `payments.reviewSimilar` (владелец).
- **Ядро:** `dueNowOf` — «к оплате сейчас» (`packages/core/src/installments/allocate.ts`).
- **База:** `db/migrations/0044_offline_payments_similar.sql` — `payment_accept`
  (время приёма `p_device_at`, телефон `p_device`, пометка `similar_to` /
  `similar_status`), `payment_similar_resolve`, `payment_rejections` +
  `payment_rejection_record` / `_resolve`, `org_today_checks()`.
- **API:** `POST /v1/org/contracts/:id/payments` (`confirmUnusual`, `deviceAt`,
  `deviceId`; 409 `payment.unusual_amount`; 422 `payment.device_time_*`),
  `POST /v1/org/payments/:paymentId/similar`, `POST /v1/org/payment-rejections/:id/resolve`,
  `GET /v1/org/today` → `checks` (`apps/api/src/routes/payments.ts`, `loadChecks`).
- **Кабинет:** шаг «Проверьте сумму» — `features/payments/accept-dialog.tsx`; блок
  «Проверьте» и окно решения — `features/today/checks.tsx`.
- **Тесты:** `apps/api/test/offline-payments.test.ts`,
  `apps/web/src/features/today/payments-flow.test.tsx` (необычная сумма).
- **Тексты:** `t.payments.accept.unusual*`, `t.today.checks`, `t.api.payments.unusualAmount`,
  `deviceTime*`. Разбор — `docs/reviews/2026-11-08-oshibki-i-zloupotrebleniya.md`.

## Живое «Сегодня» (спринт 1.2, D-100)

- **Что:** сотрудник принял платёж, сделал сторно или операцию, покупатель
  подтвердил договор — у остальных открытых кабинетов магазина «Сегодня»,
  касса, списки и карточки обновляются сами (сервер склеивает сигналы за
  0,3 с, кабинет — за 1,5 с).
  На экране ничего не добавлено.
- **База:** `db/migrations/0048_org_events.sql` — `app_org_event_notify()`,
  триггеры на оператор `payments_org_event_ins/_upd`, `contracts_org_event_ins/_upd`
  → `pg_notify('org_events', <id магазина>)`, без данных.
- **API:** `apps/api/src/events/org-events.ts` (`OrgEventHub`: один LISTEN на
  процесс, проверка `select 1` раз в 30 с, переподключение, `gap` подписчикам),
  `apps/api/src/routes/events.ts` (`GET /v1/org/events`, право `today.view`,
  лимиты на сессию и магазин с начала запроса, срок с разбросом, медленный
  клиент — закрыть, остановка сервера — 503 и закрытие открытых потоков). Тест — `apps/api/test/org-events.test.ts`.
- **Поток (общий):** `packages/api-client/src/live-stream.ts` (`startLiveStream`:
  fetch-поток, кадры, повторы, сторож тишины 2,5 пульса, 401 → одно обновление
  токена, 403 → стоп). Тест — `live-stream.test.ts` там же.
- **Веб:** `apps/web/src/features/live/live-events.tsx` (`<LiveEvents>` в
  `app-layout.tsx`, `invalidateLive`, `useLivePollMs` — шаг опроса «Сегодня» и
  прогноза).
- **Приложение магазина (11.11.2026):** `apps/business/src/live.tsx`
  (`<LiveEvents>` в `gate.tsx`, когда магазин выбран; сигнал → «Сегодня», касса
  и договоры для поиска; в фоне и в демо «нет сети» поток закрыт, вернулись —
  перечитать; `useLivePollMs` — опрос «Сегодня» и кассы: 60 с без потока,
  5 мин с потоком), `src/live-fetch.ts` (`expo/fetch` — тело по кускам; веб —
  `live-fetch.web.ts`). Тест — `apps/business/test/live.test.tsx`.
- **Правила:** `LIVE` в `packages/rules/src/live.ts` (срок потока, пульс,
  лимиты, склейка, шаги опроса кабинета и приложения, повторы).
- **Не проверено на устройстве:** поток в сборке iOS/Android (`expo/fetch`) —
  ждёт сборки на телефон; веб-версия демо проверена.

## Платежи и касса (E1.5, D-076)

- **Ядро:** `packages/core/src/installments/allocate.ts` — `allocate` (приём, FIFO /
  «с конца»), `replayPayments` (сторно: остальные платежи заново); тесты —
  `packages/core/test/installments.invariants.test.ts` (property: сумма до = сумма
  после, сторно возвращает ровно сумму платежа).
- **Порядок разнесения:** `allocationOrder` в условиях
  (`packages/contracts/src/tariffs.ts`, `apps/api/src/tariffs/mapping.ts`, редактор
  `features/tariffs/tariff-editor.tsx`) → снимок договора `tariff_snapshot`.
- **База:** миграция `db/migrations/0017_payments.sql` — `payment_accept`,
  `payment_reverse`, `payment_claim` и `payment_claim_decide` (без маршрутов, D-097),
  `app_payment_allocate`, `app_contract_recalc` (выводимые поля и статусы строк),
  `app_overdue_nightly` (00:05 по Москве), `payment_receipt_sent`, `org_today`,
  `org_contract_list` (фильтры); триггеры сверки разнесения
  `payments_allocation_balance`; `contract_activate` (право `payments.accept`).
- **API:** `apps/api/src/routes/payments.ts` — `GET/POST /v1/org/contracts/:id/payments`,
  `POST /v1/org/payments/:paymentId/reverse`, `GET /v1/org/today`,
  `GET /v1/org/cash?date=` («я оплатил»: `…/claim`, `…/evidence`,
  `/v1/me/contracts/:id/payment-claims` убраны — D-097);
  касса за день и итог «Сегодня» — одна функция `cashDay` в `payments.ts` (принято
  за день, даже если потом сторно; сторно — в день сторно; `netKop` = принято −
  сторно; вчерашний день задним числом не меняется — разбор цикла 9); граница
  бизнес-дня в запросах — моментами `inDays` (`app_business_start`, 0047), а не
  `app_business_day(col)` на каждой строке.
  «Сегодня» быстрее (Н-6, `db/migrations/0047_today_fast.sql`): `org_today()` без
  старых claims, `org_reminded_today()` по диапазону `created_at`, индекс
  `payments_org_reversed`; в маршруте — один запрос на договоры, напоминания,
  disputes и «Первые шаги», мини-график — один `group by`; тест-снимок ответа —
  `apps/api/test/today-fast.test.ts`.
  фильтры списка — `GET /v1/org/contracts?overdue=1&seller=&from=&to=`
  (`routes/contracts.ts`); SMS-чек — `apps/api/src/notify/sms.ts`; коды ошибок базы —
  `apps/api/src/db/sql-state.ts`.
- **Веб:** «Сегодня» — `apps/web/src/features/today/today-page.tsx` (главная,
  данные заранее — `main.tsx`); «Касса» — `features/today/cash-page.tsx`
  (`?date=`); окна — `features/payments/accept-dialog.tsx` (приём, ключ повтора на
  окно), `reverse-dialog.tsx` (сторно, «не нашёл»), обновление данных —
  `invalidate.ts`, сумма — `money.ts`; платежи в карточке —
  `features/contracts/contract-card-page.tsx` (`PaymentsList`, вкладка «Платежи»); фильтры
  списка — `features/contracts/contract-filters.ts` + `contracts-page.tsx`;
  разделы — `access/sections.ts` (`today`, `cash`); окно — `components/modal-dialog.tsx`;
  запросы — `api/adapter.ts` (раздел «платежи и касса»).
- **Демо:** `apps/api/scripts/demo-seed.ts` (платёж сегодня, частичная просрочка,
  касса двух сотрудников); снимки —
  `apps/web/scripts/shots-e1-5.mjs` → `docs/shots/phase-1/e1-5/`.
- **Ночной пересчёт:** функция `app_overdue_nightly()`; команда —
  `pnpm --filter @rasrochka/api overdue:nightly`; таймер демо —
  `deploy/demo/systemd/rasrochka-demo-overdue.*`.
- **Правила:** `packages/rules/src/payments.ts` (`PAYMENTS`: способы, сторно — кто,
  срок, причины; `CASH.allStaffRoles`), действия `payments.accept`,
  `payments.reverse`, `payments.confirmClaim`, `cash.view`, `today.view`
  (`permissions.ts`), `ORG_STATUS_RULES.*.paymentsRecord`.
- **Тексты:** `t.payments` (приём, сторно, причины, чек SMS), `t.today`, `t.cash`
  (`packages/texts/src/ru/payments.ts`), ошибки — `t.api.payments`.
- **Тесты:** `apps/api/test/payments.test.ts` (приём, двойное нажатие, ключ с другой
  суммой, остаток, «с конца», сторно и пересчёт, роли, статусы магазина, чужой
  магазин, «Сегодня», касса, инварианты базы, ночной пересчёт, блок
  «ревью E1.5а»); веб — `apps/web/src/features/today/payments-flow.test.tsx`.

## Деньги сходятся везде (разбор цикла 9, угол 1)

- **Одна функция показа денег:** `packages/core/src/format.ts` — `formatRub`
  (экран, PDF, текст «Напомнить», сообщения импорта), `rubInputText` (значение
  поля суммы), `groupDigits` (числа с разрядами). Тексты (`packages/texts`)
  принимают уже отформатированные суммы и сами «₽» не дописывают.
  `scripts/check-sources.mjs` (правило 4) ловит `Intl.NumberFormat`,
  `toLocaleString`, `toFixed(2)` в коде продукта.
- **Что видит каждый:** остаток, просрочка, ближайший платёж — выводимые поля
  договора (`app_contract_recalc`, 0017); «Оплачено» у покупателя — только
  деньги (`paidKop`), списанное магазином — `waivedKop` (0035,
  `app_client_contract_row`; экран договора — строка «Магазин списал …»).
  Отменённый договор: остаток, просрочка и ближайший платёж — нули
  (`cancel_contract`, 0035; проверка `contracts_remaining_check`); «Напомнить»
  по закрытому и отменённому — 412.
- **Тесты:** `apps/api/test/reconcile.test.ts` — через API: карточка, список,
  «Сегодня», приложение покупателя (список, договор, «Платежи»), админка «Люди»,
  база и ядро (`remainingOf`, `openOf`); льготные дни, отмена, закрытый договор,
  касса задним числом, платёж в 00:30 по Москве, Р-15 (сверка графика раз на
  договор); property — случайные цепочки платежей, сторно, прощения, возврата
  и досрочки.
- **Сценарий на демо:** `apps/api/scripts/reconcile-demo.ts` (99 999,99 ₽ на 7
  месяцев, все места, PDF, браузер) → `docs/shots/phase-1/review-9/reconcile.json`
  и снимки `review9-recon-*`; разбор —
  `docs/reviews/2026-11-05-money-reconciliation-and-personal-data.md`.

## Удаление аккаунта (1.22, D-089)

- **Правила:** `packages/rules/src/account.ts` — `ACCOUNT_DELETION`
  (`erased`, `keptByStore`, `allowedWithDebt`, `blockIfStaff`, `codesPerDay`,
  `storeKeepYears`, `sameNumberAgain`); в базе — `app_rule('accountDeletion.…')`.
- **База:** `db/migrations/0036_account_deletion.sql` — `client_account_deletion_info`,
  `client_account_delete_start` (код `account_delete`), `client_account_delete`
  (стирание, отвязка человека, аудит `account.deleted`), `account_deletion_replay`,
  журнал `account_deletions`; `users.phone` может быть пустым у удалённого.
  `0039_account_deletion_review.sql` (ревью цикла 9): долги — только при
  подтверждённом паспорте (`debtsKnown`, D-079), коды удаления стираются вместе
  с кодами входа, одновременные удаления с одним ключом — под замком.
- **API:** `apps/api/src/routes/account.ts` — `GET /v1/me/deletion`,
  `POST /v1/me/deletion/code`, `DELETE /v1/me` (повтор по `Idempotency-Key` без сессии
  и после гонки двух запросов — `replayed()`);
  схемы — `packages/contracts/src/account.ts`; docs/12.
- **Приложение покупателя:** Профиль (`app/(tabs)/profile.tsx`, строка «Удалить
  аккаунт», ссылки на сайт — `siteUrl()` из `EXPO_PUBLIC_SITE_URL`) →
  `app/account/delete.tsx` (что будет, «Долг не исчезнет», код, «Аккаунт удалён»);
  запросы — `src/api/queries.ts` (`deletionQuery`, `startDeletion`, `deleteAccount`).
- **Демо:** `/demo/buyer-delete` — Ахмед Дзейтов (`DEMO_BUYERS.dzeitov`,
  `apps/api/src/demo/people.ts`), договор с долгом в «Электронике» (`demo-seed.ts`);
  ночной сброс возвращает; кнопка — главная демо.
- **Тексты:** `t.account` (экран, сайт), ошибки — `t.api.account`.
- **Сайт:** `apps/site/src/delete.ts` — вход кодом или звонком (`t.auth.call.notYet`
  при 202), «что будет», код удаления.
- **Тесты:** `apps/api/test/account.test.ts`; матрица — `test/support/route-matrix.ts`;
  экран — `apps/client/test/screens.test.tsx` («Удалить аккаунт»); сайт —
  `apps/site/test/delete.test.ts` (вход по звонку, «долги не известны»).

## Сайт (1.21)

- **Код:** `apps/site` — `src/render.ts` (страницы: главная с двумя входами,
  «Как это работает», «Поддержка», «Правила», «Обработка данных», «Согласие»,
  «Удаление аккаунта»), `src/site.css` (только `var(--…)` токенов),
  `src/delete.ts` (удаление без приложения: вход по номеру и те же маршруты, что
  приложение; суммы — `formatRub` ядра; сборка — esbuild), `src/build.ts` →
  `dist/` (HTML со встроенными стилями, `robots.txt`; на демо — noindex).
- **Тексты:** `t.site` (`packages/texts/src/ru/site.ts`), правовые — `t.legal`,
  удаление — `t.account`. **Токены:** `buildTokensCss()` (`packages/tokens`).
- **Проверки:** `scripts/check-texts.mjs` (раздел 2а: текст, цвет и размер на
  сайте; угрозы — и в `ru/site.ts`, `ru/account.ts`, `ru/legal.ts`),
  `scripts/check-sources.mjs` (деньги — только ядро); тест — `apps/site/test/site.test.ts`.
- **Демо:** `deploy/demo/build.sh` (шаг 4б), `deploy/demo/Caddyfile.demo`
  (`rasrochka-sait…`, `/v1` → API демо); ссылки — главная демо и профиль
  приложения (`EXPO_PUBLIC_SITE_URL`).

## Согласие и правовые тексты (цикл 9)

- **Тексты и версии:** `packages/texts/src/ru/legal.ts` (`terms`, `privacy`,
  `consent`: версия, дата, `draft`), отпечатки версий —
  `packages/texts/src/ru/legal.lock.json`; поменяли текст без новой версии —
  падает `packages/texts/src/legal.test.ts` (в `pnpm check`).
- **Где показаны:** сайт (`/terms/`, `/privacy/`, `/consent/`), профиль
  приложения (ссылки на сайт), PDF договора — отдельная страница согласия
  (`apps/api/src/contracts/pdf.ts`, `consent`).
- **Принятие:** база 0037 — `legal_acceptances`, `me_legal_state`,
  `me_legal_accept`, `contracts.pd_consent_version` (`contract_consent_set` при
  фиксации условий, `routes/contracts.ts` sign/start); API —
  `apps/api/src/routes/legal.ts` (`GET/POST /v1/me/legal`, только текущие версии);
  приложение — `apps/client/app/legal.tsx` и ворота `src/gate.tsx`; демо-покупатели
  приняли заранее (`AuthService.demoBuyerLogin`), новый — видит экран.
- **Тесты:** `apps/api/test/legal.test.ts`, `apps/client/test/screens.test.tsx`
  («Правила и обработка данных»).
- **1.26 и другие магазины:** D-088 — сведения о долге в чужой магазин не уходят.

## Операции над договором (E1.9, D-083)

Досрочное погашение со скидкой, прощение, уменьшение цены, возврат товара;
отмена — из «Договоры» (E1.4), срок — с сервера. Главное правило: подписанная
сумма графика не меняется, долг только уменьшается списанием. **Отсрочка
(новый график, `restructure`) убрана — D-097**: ни маршрута, ни экрана, ни
пункта меню, ни правил; старые записи этого вида видны в истории («Новый
график»), функция базы `contract_restructure` и ядро `restructure.ts` остались.

- **Правила:** `packages/rules/src/operations.ts` — `CONTRACT_OPERATIONS`,
  `OPERATION_REASONS` (причины по виду), `OPERATION_ACTION` (вид → действие),
  `CONTRACT_OPS` (скидка — `contracts.discount`, лист для печати, безнадёжный
  долг), `cancelDeadline`; действия `contracts.earlyPayoff`, `contracts.discount`,
  `contracts.return`, `contracts.forgive`
  (`permissions.ts`); в базе — `app_rule('operations.…')` (`sql.ts`).
- **Ядро:** `packages/core/src/installments/operations.ts` — `earlyPayoff`,
  `waiveFromEnd`, `returnFull`, `openSummary`; `installments/restructure.ts`
  (эталон, маршрута к нему больше нет, D-097); `openOf`/`remainingOf` (`allocate.ts`). Эталон — примеры 11–14
  `docs/spec/installments.reference.mjs`, docs/04 §7.1.
- **База:** `db/migrations/0027_contract_operations.sql` — стражи
  `contract_children_frozen_guard` (новая версия графика, списание не
  уменьшается), `contracts_waived_guard`, отложенная сверка
  `app_contract_balance_check` (триггеры `installments_balance_guard`,
  `contracts_balance_guard`, `contract_adjustments_balance_guard`),
  `contract_adjustments_append_only`; функции `contract_early_payoff`,
  `contract_restructure` (без маршрута, D-097), `contract_waive` (прощение, уменьшение цены),
  `contract_return_full`, чтение `org_contract_operations`,
  `client_contract_operations`; общие `app_operation_*`. Политика записи
  `contract_adjustments_business` снята.
- **Проверка в `pnpm check`:** `scripts/check-sources.mjs` — `insert`/`update`
  в `installments` и `contract_adjustments` вне миграций — ошибка (тесты можно;
  демо-сид — только строкой с пометкой `direct-write: демо`).
- **API:** `apps/api/src/routes/operations.ts` —
  `POST /v1/org/contracts/:id/operations/preview`, `…/early-payoff`,
  `…/forgive`, `…/return` (`Idempotency-Key`,
  `expectedRemainingKop`); лист PDF — `renderOperationSheet`
  (`apps/api/src/contracts/pdf.ts`, общий шаблон с договором); карточка —
  `cancelUntil`, `operations` (`routes/contracts.ts`); покупатель —
  `operations` в `GET /v1/me/contracts/:id` (`routes/buyer.ts`); схемы —
  `packages/contracts/src/operations.ts`.
- **Кабинет:** «Ещё» в карточке — `MoreMenu` и `CancelDialog`
  (`apps/web/src/features/contracts/contract-card-page.tsx`; пункты — по
  `SCREEN_ACTION`, `features/contracts/operations/screens.ts`); экран
  `/contracts/$contractId/change/$screen` —
  `features/contracts/operations/operation-page.tsx` (маршрут в `router.tsx`);
  компоненты кита — `components/before-after.tsx` (`BeforeAfter`, `Verdict`),
  `components/choice-chips.tsx`; запросы — `api/adapter.ts` («операции над
  договором»: `previewOperation`, `applyOperation`); тест —
  `features/contracts/operations/operations-flow.test.tsx`.
- **Приложение покупателя:** «История» — `History` в
  `apps/client/app/contract/[id]/index.tsx` (`t.operations.history`, те же слова,
  что SMS); у отменённого нет «Осталось»; закрытые — `CLIENT.closedStatuses`
  (с «отменён»); отменённый виден, только если был отправлен на подтверждение —
  `app_client_contract_ids` (`db/migrations/0028_buyer_cancelled.sql`); тест —
  `apps/client/test/screens.test.tsx`.
- **Тексты:** `t.operations` (`packages/texts/src/ru/operations.ts`: названия,
  меню «Ещё», причины, «было / станет», итог, история, SMS, лист PDF, ошибки);
  журнал — `t.contracts.events` (старые `contract.restructure` — «Новый график»); статусы
  «Товар возвращён», «Прощён» — `t.contracts.status`.
- **Ревью цикла 7 (0030, разбор — таблица Р-1…Р-17):** новый график только
  отодвигает срок — `onlyLater` (`packages/core/src/installments/restructure.ts`,
  эталон `docs/spec/installments.reference.mjs`, база `contract_restructure`; без маршрута, D-097);
  сторно — только у договоров `PAYMENTS.reverse.contractStatuses`
  (`packages/rules/src/payments.ts`, база `payment_reverse`, кнопка — `canReverse` в
  `routes/payments.ts`); старое «я оплатил» на проверке (до D-097) блокирует
  операцию — «напишите в поддержку» (`ready` в `routes/operations.ts`, база `app_operation_start`); отпечаток тела — `requestHash`
  и `app.op_hash` (`app_operation_record`, `app_operation_replay`); лист — фраза
  `operationNote` и колонка «Списано» (`apps/api/src/contracts/pdf.ts`); строка графика
  карточки — `waivedKop`, `openKop` (`routes/contracts.ts`, схема
  `packages/contracts/src/contracts.ts`).
- **Тесты:** `packages/core/test/operations.test.ts` (примеры и свойства «долг
  не растёт»), `installments.differential.test.ts` (ядро = эталон);
  `apps/api/test/operations.test.ts` (повтор, «договор изменился», нового
  графика нет, досрочка со скидкой и сторно после, роли,
  возврат после двух платежей, отмена в 23:59 и 24:01, покупатель видит;
  база: прощённое не вернуть, сумма новой версии, прямая запись);
  матрица изоляции — 5 строк; `packages/rules/src/rules.test.ts`; ревью цикла 7 — `apps/api/test/operations.test.ts` («ревью цикла 7»:
  сторно после возврата и прощения, старое «я оплатил», ключ с другим
  телом), `apps/api/src/contracts/operation-sheet.test.ts`, кабинет —
  `operations-flow.test.tsx` («Готово» после досрочки, списанное), свойство `onlyLater` —
  `packages/core/test/installments.invariants.test.ts`.

## Кому звонить и прогноз поступлений (E1.9б, D-084)

«Сегодня» у магазина со 150 договорами: с кого начинать звонки, сколько денег
придёт по графикам, как давно просрочено, кто сколько принял сегодня.

- **Правила:** `packages/rules/src/collections.ts` — `COLLECTIONS` (`priority`:
  сумма × дни / дни / сумма; `queueSize` — строк на «Сегодня»; `agingBuckets` —
  границы групп 7 / 30 / 90; `forecastWeeks`, `forecastMonths`), `collectionOrder`,
  `collectionScore`; в базе — `app_rule('collections.…')` (`sql.ts`). Право —
  `today.forecast` (`permissions.ts`: владелец, продавец, наблюдатель; кассиру нет).
  Цикл 11: `queueSize` 5 — строк сразу, остальное «Показать все · N» на месте;
  `forecastWeeks` 6, `forecastGlanceWeeks` 4 (столбики на «Сегодня»),
  `forecastRowsMaxDays`; прочие очереди — `LISTS.previewRows` (`limits.ts`).
- **База:** `db/migrations/0029_collections.sql` — `org_collections()`: недели от
  сегодня, календарные месяцы (текущий — с сегодня), открытое по будущим
  платежам действующих договоров; возраст долга по `overdue_days`. Цикл 11
  (`0042_…`): `org_forecast_rows(from, to)` — платежи периода; недели и месяцы
  `org_collections` — сумма по ней же (столбик = список), у месяцев `from`/`to`.
- **API:** `apps/api/src/routes/payments.ts` — `GET /v1/org/collections`,
  `GET /v1/org/collections/rows?from=&to=` (платежи под столбиком, метка клиента);
  `GET /v1/org/today`: `overdue` упорядочен `collectionOrder`, `total.byStaff` — кто
  сколько принял (тем, кто в `CASH.allStaffRoles`). Схемы —
  `packages/contracts/src/payments.ts` (`collectionsResponseSchema`, `todayResponseSchema`).
- **Веб:** `apps/web/src/features/today/today-page.tsx` (очередь «С кого начинать»:
  в строке одно действие — «Позвонить», без телефона — «Принять»; «Принять»,
  «Напомнить» — меню строки `components/row-menu.tsx`; «Показать все»
  — `components/show-more.tsx` через `Block limit`; «Итог дня» — полоски «кто сколько
  принял» `StaffBars`, «Касса за день ›»),
  `features/today/collections.tsx` (столбики ближайших недель → экран прогноза,
  полоса «Возраст долга»), `features/today/forecast-page.tsx` (`/today/forecast`:
  «по неделям / по месяцам», касание столбика — платежи периода),
  `features/today/block.tsx` (блок «Сегодня»); запрос — `api/adapter.ts`
  (`collectionsQueryOptions`, ключ под `["today"]` — обновляется после платежей
  и операций).
- **Напоминание:** `useReminder` (`features/contracts/remind.tsx`) — одно действие
  для кнопки «Напомнить» и пункта меню строки.
- **Тексты:** `t.today.queue`, `t.today.forecast`, `t.today.aging`, `t.today.byStaff`
  (`packages/texts/src/ru/payments.ts`); месяц — `formatMonth` (`format.ts`).
- **Демо:** «Большой магазин» — `apps/api/scripts/demo-big-store.ts` (150 договоров,
  20 просрочек разной давности, 3 сотрудника), вход
  `/demo/owner-big`.
- **Тесты:** правила — `packages/rules/src/rules.test.ts` («С кого начинать»); API —
  `apps/api/test/payments.test.ts` («Кому звонить»: прогноз = график, группа
  возраста, кассиру 403, «кто сколько принял»), матрица —
  `apps/api/test/support/route-matrix.ts`; веб —
  `apps/web/src/features/today/payments-flow.test.tsx` (порядок, прогноз,
  кассир без прогноза; цикл 11 — одно действие в строке, «Показать все», меню строки); API цикла 11 — «столбики прогноза: список = сумма столбика».

## Отметка просрочки (E1.10, D-085; заявление убрано — D-097)

Отметка просрочки «трудности / форс-мажор / злостная» — вручную, с причиной.
Сумму долга она не меняет. Заявление покупателя «Мне сейчас трудно платить»,
«Просят отсрочку» и сама отсрочка убраны (D-097, 10.11.2026); условия
«злостная — не при открытом заявлении» больше нет.

- **Правила:** `packages/rules/src/delinquency.ts` — `DELINQUENCY_STATUSES`,
  `DELINQUENCY_MARKS`, `DELINQUENCY` (действие по виду, пороги дней, причина
  5–500), `delinquencyAllowed`; действия `contracts.markHardship`,
  `contracts.markProcrastinator` (`permissions.ts`); в базе —
  `app_rule('delinquency.…')`. Для старых записей базы (`sql.ts`):
  `hardship.contractStatuses = []` — выключатель заявления
  (`app_hardship_block` → «not_active»), `hardship.messageKeepDays` — ночное
  стирание объяснений, `delinquency.blockedByOpenHardship = []`.
- **Тексты:** `packages/texts/src/ru/delinquency.ts` — `t.delinquency`
  (виды, смысл, окно, ошибки, `buyerNotice` — сообщение «злостная» у
  покупателя); журнал — `t.contracts.events` `contract.delinquency_*` и старые
  `contract.hardship_*`; названия действий — `t.domain.action`.
- **База (без изменений):** `db/migrations/0031_hardship.sql`, `0033` — права
  роли API на `hardship_requests` сняты (и чтение), страж-триггеры
  `hardship_requests_guard`, `contracts_delinquency_guard` (RSD05); живые
  функции — `contract_delinquency_set`, `org_contract_hardship` (отметка в
  карточке; заявления из неё не читаем), `client_contract_hardship` (отметка
  покупателю), `app_hardship_erase` (из `app_overdue_nightly`). Функции
  заявления (`client_hardship_request`, `org_hardship_requests`,
  `org_hardship_decline`, `org_hardship_open_contracts`) остались без маршрутов.
- **Проверка в `pnpm check`:** `scripts/check-sources.mjs` — `insert`/`update`/
  `delete` в `hardship_requests` и присваивание `delinquency_status`,
  `delinquency_reason`, `delinquency_set_at` вне миграций — ошибка;
  `scripts/check-texts.mjs` п. 4 — угрозы в `ru/delinquency.ts`.
- **API:** `apps/api/src/routes/delinquency.ts` —
  `POST /v1/org/contracts/:id/delinquency`; поле `delinquency` в карточках
  (`routes/contracts.ts` → `toOrgDelinquency`, `routes/buyer.ts` →
  `toClientDelinquency`). Схемы — `packages/contracts/src/delinquency.ts`
  (там же схемы «Напомнить»).
- **Приложение покупателя:** сообщение при «злостной» в договоре
  (`apps/client/app/contract/[id]/index.tsx`, `DelinquencyNotice`).
- **Кабинет:** «Отметка просрочки» в карточке договора и пункт «Отметить
  просрочку» в «Ещё» — `apps/web/src/features/contracts/delinquency.tsx`.
- **Тесты:** `apps/api/test/delinquency.test.ts` (права, дни, снятие на
  закрытом, «только функцией», старое заявление не мешает «злостной», база не
  примет новое, маршрутов заявления нет, ночное стирание, property «долг не
  растёт»), `apps/web/src/features/today/delinquency-flow.test.tsx`, строки
  матрицы `test/support/route-matrix.ts`, `rls-coverage.test.ts`
  (`API_CANNOT_READ`).
- **Демо:** отметки «трудности» и все три вида в «Большом магазине» —
  `apps/api/scripts/demo-seed.ts`.

## Напоминания покупателю (E1.7, D-133)

Приложение само напоминает о платеже: за 3 дня, в день платежа (10:00 по
Москве), после срока (+1, +3, +7, +14, +30). Push в приложение покупателя; нет
приложения, push не дошёл или не открыт 4 часа — SMS (день платежа и
просрочка, если у магазина SMS включены).

- **Правила:** `packages/rules/src/notifications.ts` — `BUYER_REMINDERS`
  (расписание, час, джума, `perPersonDay`, `smsAfterHours`,
  `silentDeviceHours`, `smsByDefault`, `smsMaxChars`), `BUYER_REMINDER_CODES`,
  `NOTIFICATION_PREFS_BY_APP` (настройки по приложениям).
- **База:** `db/migrations/0075_buyer_reminders.sql` — `notifications.plan_day`,
  индекс `notifications_reminder_once`; `app_reminders_plan` (зовёт
  `app_overdue_nightly`), `app_reminder_at` (тихие часы + джума),
  `app_reminder_why_not` (оплачен, закрыт, отметка, смерть, выключил, день
  прошёл, SMS выключены), `app_reminder_claim` / `app_reminder_done` /
  `app_reminder_expire` / `app_reminder_fallback` / `app_reminder_sms`;
  `client_reminders_opened`; `org_auto_reminded_today`. Праздников нет
  (D-141, 0079: таблица удалена, просрочка напоминается в любой день).
- **API:** `apps/api/src/notify/reminders.ts` (`ReminderSender`: тексты,
  группы, push/SMS), очередь — `notify/push/dispatcher.ts`; SMS.ru —
  `notify/sms.ts` (`SmsRuSender`, `SMS_PROVIDER=smsru`); `POST
  /v1/me/notifications/opened`; `GET/PUT /v1/me/notification-prefs` — коды
  своего приложения; «Сегодня» — `autoReminded` в строках (`routes/payments.ts`).
- **Тексты:** `t.notifications.reminders` (push и SMS в один сегмент; без
  имени, номера договора и товаров; «Показывать суммы» выкл — без суммы),
  `t.notifications.prefs`, `t.reminders.autoShort/autoToday`, журнал —
  `contract.auto_reminded`.
- **Приложение покупателя:** токен push после подтверждения личности
  (`src/push.ts`, `registerPush` в `gate.tsx`), касание → договор или
  «Рассрочки» (`src/push-href.ts`, `PushOpen` в `_layout.tsx`), «открыто» —
  `src/opened.ts`; «Профиль» → «Уведомления» (`src/notification-prefs.tsx`).
- **Кабинет:** «Сегодня» — «напомнили в приложении / SMS» в строке очереди
  (`features/today/board.tsx`); журнал договора — «Приложение напомнило
  покупателю о платеже».
- **Тесты:** `apps/api/test/buyer-reminders.test.ts` (даты, лимит, повтор
  плана, оплаченное/закрытое/форс-мажор/трудности, праздников нет, выключенное,
  тихие часы и джума, одно сообщение на два магазина, без сумм, каскад, «открыто»,
  права, тексты без запрещённых слов), `src/notify/sms.test.ts`,
  `apps/client/test/screens.test.tsx` («Уведомления», касание push),
  `apps/web/src/features/today/delinquency-flow.test.tsx`.
- **Доделки (D-134, 0076):**
  - **SMS магазина** — владелец в меню у имени → «SMS-напоминания»
    (`apps/web/src/features/shell/store-reminder-sms.tsx`, право
    `org.reminderSms`), `GET/PUT /v1/org/reminder-sms` (`routes/orgs.ts`,
    аудит `org.reminder_sms_on/off`), счётчик SMS с 1-го числа. План и очередь
    слушают `orgs.settings.reminderSms` (уже поставленное SMS снимается
    `sms_off`).
  - **Утренняя сводка магазину** (`digest.daily`) — push в 9:00
    (`NOTIFICATIONS.digestHour`) владельцу и продавцу (`today.digest`):
    «Ждём N платежей на … Просрочено: M рассрочек на …», без имён; нечего
    сказать — не шлём; «Ещё» → «Утренняя сводка» (`apps/business/src/notification-prefs.tsx`);
    касание — «Сегодня».
  - **Push поручителю** (`guarantor.overdue`) — просрочка от
    `CONTRACTS.guarantorNotifyDays`, поручитель подтвердил в приложении: один
    push на самый старый неоплаченный платёж; только магазин и дни (без имени
    покупателя и сумм); не при «трудностях» и «форс-мажоре»;
    касание — «Вы поручитель». SMS поручителю нет.
  - **База:** `app_notices_plan` (ночной пересчёт и догон), `app_notice_claim`
    / `app_notice_expire` / `app_notice_why_not`, `app_digest_staff`,
    `app_digest_data`; итог — `app_push_done`. Отправка — `PushDispatcher`
    (`noticeMessage`).
  - **Админка → «Журнал уведомлений»** (`features/admin/notifications-page.tsx`):
    «Отправки» (код, канал, итог, магазин, время — без текстов, номеров и
    получателя; ответ провайдера — «provider»; фильтры канала, итога,
    `?orgId=`), «SMS по магазинам» за месяц. Вкладки «Праздники» нет (D-141).
    API — `GET /v1/admin/notifications`, `/notifications/sms-usage`.
  - **Тесты:** `apps/api/test/reminders-more.test.ts`,
    `apps/web/src/features/admin/notifications-flow.test.tsx`, касание push —
    `apps/business/test/request.test.tsx`, `apps/client/test/screens.test.tsx`.
- **Нет пока:** RuStore Push, SMS поручителю, стоимость SMS в рублях
  (`cost_kop` от провайдера, пакеты в тарифе — фаза 4).

## Напомнить со своего телефона (E1.11, D-048)

Продавец отправляет готовый текст сам: на телефоне — меню «Поделиться», на
компьютере — «Скопировать», WhatsApp, SMS. Платформа ничего не шлёт; в журнал
договора — только факт «напомнили».

- **Правила:** `packages/rules/src/reminders.ts` — `REMINDER_CHANNELS`,
  `REMINDERS.perContractDay` (без давления), `waPhone`; действие
  `contracts.remind` (`permissions.ts`); в базе — `app_rule('reminders.…')`.
- **Тексты:** `packages/texts/src/ru/reminders.ts` — шаблон
  `t.reminders.text.due` / `.overdue` с подстановками `ReminderParts` (имя
  покупателя, магазин, продавец, сумма, дата, ссылка), кнопки и метка
  «напоминали сегодня»; журнал — `t.contracts.events["contract.reminded"]`.
- **Проверка угроз:** `THREAT_WORDS_RE`, `findThreats` (`packages/rules/src/words.ts`);
  `scripts/check-texts.mjs` п. 4 — `ru/buyer.ts`, `ru/delinquency.ts`,
  `ru/reminders.ts`; тест API на собранном тексте.
- **База:** `db/migrations/0032_reminders.sql` — `contract_reminder_log`
  (журнал с хэшем, предел в день, ключ повтора), `org_reminded_today`.
- **API:** `apps/api/src/routes/reminders.ts` — `GET` и `POST
  /v1/org/contracts/:id/reminder`; ссылка — `CLIENT_APP_URL` (`config.ts`):
  вход в приложение покупателя, без личных данных в адресе; `remindedToday` в
  строках «Сегодня» (`routes/payments.ts`).
- **Кабинет:** `apps/web/src/features/contracts/remind.tsx` — `RemindButton`
  в очереди «С кого начинать» (`today-page.tsx`) и в карточке договора.
- **Тесты:** `apps/api/test/reminders.test.ts`,
  `apps/web/src/features/today/delinquency-flow.test.tsx` (ПК и телефон).

## WhatsApp рядом со «Позвонить» (11.11.2026, D-101)

Везде, где есть кнопка «Позвонить» клиенту, поручителю или магазину, рядом —
кнопка WhatsApp (ссылка `https://wa.me/<цифры>`), если номер WhatsApp указан.
Платформа в WhatsApp ничего не шлёт (D-032).

- **Правила:** `whatsappUrl` (`packages/rules/src/reminders.ts`, рядом с `waPhone`),
  иконка `ACTION_ICON.whatsapp` (`icons.ts`), действие `org.contacts` — владелец
  (`permissions.ts`, слово — `t.domain`).
- **Тексты:** `t.today.whatsappLabel` (подпись для читалки, `ru/payments.ts`),
  `t.clients.form.whatsapp` / `samePhone`, `t.clients.card.whatsapp*`,
  `t.org.whatsapp`, `t.buyer.contract.whatsapp*` и `t.buyer.catalog.product.whatsapp*`,
  `t.api.persons.whatsappInvalid`.
- **База:** `db/migrations/0052_whatsapp.sql` — `org_clients.whatsapp` (номер
  клиента у записи магазина, как `org_clients.phone`; RLS — только свой
  магазин), пишет только `org_client_set_whatsapp` (`clients.edit`, аудит
  `client.update`); проверка формы у `org_clients` и `orgs.whatsapp`;
  `store.whatsapp` в `client_contract` и `client_catalog_product`.
- **API:** `apps/api/src/clients/whatsapp.ts` (`whatsappOf` — та же нормализация,
  что у телефона; `loadWhatsapps`, `loadContractWhatsapps` — одним запросом на
  экран). `POST /v1/org/clients` (`whatsapp`), `PUT
  /v1/org/clients/:personId/whatsapp`, `whatsapp` в карточке клиента, карточке
  договора (клиент и поручители), строках «Сегодня» и «Клиент не подтвердил»;
  `GET /v1/org/contacts`, `PUT /v1/org/contacts/whatsapp` (`routes/orgs.ts`);
  покупателю — `store.whatsapp` (`/v1/me/contracts/:id`, `/v1/buyer/catalog/:id`).
- **Кабинет:** `apps/web/src/components/whatsapp-button.tsx` — в шапке клиента
  (`client-card-page.tsx`, там же поле в «Подробнее»), в карточке договора
  (клиент и поручители), на «Сегодня» (очередь и «Клиент не подтвердил»); поле
  в форме нового клиента (`client-new-page.tsx`, «Тот же номер»); WhatsApp
  магазина — пункт меню у имени, владельцу (`features/shell/store-whatsapp.tsx`).
- **Приложения:** магазин — `ClientHead` (`apps/business/src/contract-card.tsx`);
  покупатель — карточка договора и товара (`apps/client/app/contract/[id]/index.tsx`,
  `apps/client/app/product/[id].tsx`).
- **Демо:** `apps/api/scripts/demo-seed.ts` — WhatsApp у магазинов и части клиентов.
- **Тесты:** `apps/api/test/whatsapp.test.ts` (форма, изоляция, права, договор,
  «Сегодня», покупатель); строки в `apps/api/test/support/route-matrix.ts`;
  `apps/web/src/features/clients/whatsapp.test.tsx`;
  `apps/business/test/screens.test.tsx` (шапка клиента).

## Админка: люди и поиск (03 1.20, цикл 8)

Звонки поддержки: «сотрудник не видит договоры», «мне пришёл договор, это не я»,
«не пришло SMS». Каждый поиск и просмотр — в аудит; админка деньги не меняет.

- **База:** `db/migrations/0034_admin_people.sql` — `app_admin_guard` (роль из
  `PLATFORM_ACTIONS["admin.view"]`, второй шаг не старше `ADMIN_STEP.ttlHours`),
  `admin_people_search` (номер или ФИО через `norm_name`: Ӏ = I = 1 = l; в аудит —
  вид поиска и сколько нашёл, без самого запроса), `admin_person_card`
  (магазины, договоры с отметкой просрочки, входы, коды
  подтверждения без кодов; просмотр — в аудит).
- **API:** `apps/api/src/routes/admin.ts` — `GET /v1/admin/people?q=`,
  `GET /v1/admin/people/:id`; карточка магазина — сотрудники (роль, статус,
  последний вход) и непринятые приглашения; просмотр карточки — `admin.org_view`
  в аудит; аудит — фильтр `action` (начало кода). Схемы — `packages/contracts/src/admin.ts`.
- **Тексты:** `t.admin.people`, `t.admin.audit.kinds`, `t.admin.org.staff*`;
  названия кодов аудита — `t.domain.auditAction`.
- **Веб:** `apps/web/src/features/admin/people-page.tsx` (`AdminPeoplePage`,
  `AdminPersonPage`), маршрут `/admin/people/$personId` (`router.tsx`), фильтр
  в `audit-page.tsx`, сотрудники в `org-page.tsx`.
- **Тесты:** `apps/api/test/admin.test.ts` («Люди», аудит просмотров),
  `apps/web/src/features/admin/admin-flow.test.tsx`, строки матрицы изоляции.

## Бизнес-дата и часовой пояс (цикл 6)

- **Один источник:** `packages/rules/src/business-time.ts` — `BUSINESS_TIME`
  (пояс, время ночного пересчёта и сброса демо, шаг догона), `businessToday()`,
  `businessDay(at)`, `addDays`, `daysBetween`. Первый платёж —
  `CONTRACTS.firstDue`, `defaultFirstDue`, `firstDueValid` (`contracts.ts`).
- **База:** `db/migrations/0022_business_time.sql` — `app_business_tz()` (тело
  пишет `writeRules` в `apps/api/src/db/migrate.ts` из `BUSINESS_TIME`),
  `app_business_today()`, `app_business_day(ts)`, `app_business_day_start()`;
  `app_first_due_ok`; догон пересчёта — `app_clock`, `app_overdue_catch_up()`.
- **API:** «сегодня» — `businessToday()` в `routes/contracts.ts`, `routes/payments.ts`;
  догон просрочки раз в минуту — `apps/api/src/db/overdue-clock.ts` (запуск в `server.ts`).
- **Показ:** даты и время событий — `packages/texts/src/format.ts`
  (`formatDateTime`, `formatTime` — бизнес-пояс; `formatDate`, `formatDayMonth`,
  `formatWeekdayDay` — календарный день без перевода поясов); кабинет —
  `features/sections/section-page.tsx` (подпись дня), мастер договора —
  `features/contracts/contract-form.ts` (`firstDueByDefault`, `dueValid`),
  приложение — `apps/client/src/format.ts` (`businessToday`).
- **Таймеры:** шаблоны `deploy/demo/systemd/*.timer` (`@BUSINESS_TZ@`,
  `@OVERDUE_AT@`, `@DEMO_RESET_AT@`) → `pnpm --filter @rasrochka/api exec tsx
  scripts/render-timers.ts deploy/demo/systemd <куда>`.
- **Проверка:** `scripts/check-sources.mjs` (в `pnpm check`) — пояс IANA в коде
  вне `business-time.ts` — ошибка (миграции 0000–0021 — история).
- **Тесты:** `packages/rules/src/rules.test.ts` (полночь, 29 февраля, первый
  платёж на каждый день 2024–2028), `packages/texts/src/format.test.ts`,
  `packages/core/test/installments.invariants.test.ts` (график по календарю),
  `apps/api/test/business-time.test.ts` (пояс в базе, касса около полуночи,
  догон, ближайший платёж в льготные дни, 60 дней).

## Изоляция: кто какой маршрут зовёт (цикл 5)

- **Матрица:** `apps/api/test/support/route-matrix.ts` — строка на каждый маршрут
  OpenAPI (guard и чужие объекты); ожидание — из `config.action` и
  `packages/rules`. **Новый маршрут → новая строка**, иначе падает
  `apps/api/test/isolation-matrix.test.ts`.
- **База:** `db/migrations/0018_isolation.sql` (Б-4, Б-5, поручитель, журнал,
  файлы покупателя); страж RLS — `apps/api/test/rls-coverage.test.ts`, политики —
  `rls.test.ts`.
- **Разбор:** `docs/reviews/2026-11-04-client-app-and-isolation.md`.

## Приложение покупателя (E1.6, D-079)

**Оплат в приложении нет — только данные (D-097, 10.11.2026):** договоры,
товары, график, история платежей, которые принял магазин (подтверждённые и
сторно), PDF, профиль. «Как оплатить» с реквизитами, «Я оплатил» и проверка
его магазином, раздел кабинета «Как вам платят» убраны. Реквизиты больше нигде
не использовались (ни PDF договора, ни SMS-чек, ни печать) — убраны и они;
таблица `org_payment_details` и функции базы остались со старыми записями.

- **Правила:** `packages/rules/src/client.ts` — `CLIENT_ACTIONS`
  (`client.contracts.view`, `client.contracts.confirm`), `CLIENT.identity`
  (на каждом входе, 5 попыток), `CLIENT.contractStatuses`, `upcomingDays`.
- **База:** `db/migrations/0019_client_app.sql` — привязка —
  `client_identity_state`, `client_identity_verify`,
  `sessions.identity_verified_at`; чтение — `client_contracts`,
  `client_contract`, `client_payments`, `client_document`. Без маршрутов
  (D-097): `org_payment_details_set`, `payment_claim`, `payment_claim_decide`;
  `client_contract` ещё отдаёт `store.payment`, а `client_contract`/
  `client_payments` — старые «на проверке»/«не нашли»: API их отбрасывает.
- **API:** `apps/api/src/routes/buyer.ts` (`/v1/me/identity`, `/v1/me/contracts`,
  `/v1/me/contracts/:id`, `…/documents/:docId`, `/v1/me/payments`); платежи —
  только `confirmed` и `reversed` (`accepted` в `buyer.ts`); хуки
  `requireClient`, `requireIdentity` — `apps/api/src/http/client.ts`; ссылки на
  PDF — `src/files/document-url.ts`.
- **Схемы:** `packages/contracts/src/client.ts`.
- **Тексты:** `t.buyer` (`packages/texts/src/ru/buyer.ts`) — экраны приложения;
  общие понятия — `t.payments.method`, `t.contracts.status`,
  `t.payments.reverse.reasons`, `t.native`; ошибки — `t.api.client`.
- **Тесты:** `apps/api/test/buyer.test.ts` (D-079, только своё, только
  принятые платежи и без реквизитов, маршрутов оплаты нет, сторно, PDF, блок
  «ревью E1.6а»),
  матрица изоляции; оформление договора и вход покупателя для тестов —
  `test/support/contract-flow.ts`; база — `0020_client_app_review.sql`
  (подтверждение знает база: `app.session_id`, `app_client_verified`),
  `0021_client_next.sql` (ближайший платёж — только будущий).
- **Приложение** (`apps/client`, Expo Router): экраны — `app/`:
  вход `login.tsx`, D-079 `identity.tsx`, вкладки `(tabs)/_layout.tsx`
  (NativeTabs; веб-демо — `_layout.web.tsx`; меню D-107 — Главная · Рассрочки ·
  Товары · Профиль, значки — `APP_TAB_ICON`), «Главная» `(tabs)/index.tsx`
  (герой и платежи — `src/ui/payments-feed.tsx`), «Рассрочки»
  `(tabs)/installments.tsx` (переключатель «Рассрочки / Заявки»; список —
  `src/installments/views.tsx`), «Профиль» `(tabs)/profile.tsx`, договор
  `contract/[id]/index.tsx`, график `…/schedule.tsx`. Код — `src/`: сессия и вход
  `api/session.ts` (хранилище — `api/persist.ts` SecureStore / `persist.web.ts`
  localStorage, `api/memory-store.ts`), запросы — `api/queries.ts`,
  пропуск в вкладки — `gate.tsx`, «никого по номеру» — `use-mine.ts`,
  состояния экрана — `ui/query-view.tsx`, строка платежа — `ui/payment-row.tsx`,
  график — `ui/schedule.ts`, суммы и даты — `format.ts`.
- **Общая логика сессии** (D-078, веб и приложение): `packages/api-client/src/session.ts`
  (`createSessionController`: замок, выход только по отказу сервера, «нет сети» —
  не выход), ошибки API — `packages/api-client/src/errors.ts` (`ApiFailure`,
  `unwrap`); веб — `apps/web/src/api/adapter.ts`, приложение — `apps/client/src/api/session.ts`.
- **Компоненты** (`packages/ui-native`, галерея `/dev/ui`): `SummaryCard`
  (карточка-итог; при просрочке — «К оплате сейчас» `t.buyer.home.dueNow`, а не
  следующий срок, Х-8), `OverduePlate` (плашка просрочки), `CopyField`
  («Скопировать»; в приложении покупателя больше не используется); `ListRow` (строка справа — текстом кита), `ScreenHeader`
  (крупный шрифт — заголовок отдельной строкой), `LinkButton.expanded`.
- **Сумма в поле:** `packages/core/src/format.ts` — `parseRubInput`, `rubInputText`
  (кабинет `features/payments/money.ts`).
- **Веб-версия демо — облегчение:** `apps/client/metro.config.js` (переводы zod —
  `metro/zod-locales.js`; Reanimated на вебе — `metro/reanimated-web.js`),
  шрифты — `public/fonts` (`scripts/build-web-fonts.py`), шаблон — `public/index.html`;
  сборка — `pnpm --filter @rasrochka/client export:web` (tree shaking).
- **Демо-вход покупателя:** сервер — `AuthService.demoBuyerLogin`
  (`apps/api/src/auth/service.ts`), кто есть кто — `DEMO_BUYERS`,
  `DEMO_BUYER_TARGETS` (`apps/api/src/demo/people.ts`), список —
  `DEMO_BUYER_LOGINS` (`packages/contracts/src/auth.ts`); страница —
  `deploy/demo/client-demo/` (вне приложения); проверка «в рабочей сборке нет» —
  `apps/client/scripts/check-prod-build.mjs` (в `pnpm check`).
- **Проверки:** `scripts/check-texts.mjs` — `apps/client/app` и `src`: текст
  вне каталога, цвет мимо токенов, запрещённые слова.
- **Тесты приложения:** `apps/client/test/screens.test.tsx` (главная, пусто,
  нет сети, договор со сторно, оплат в приложении нет),
  `units.test.tsx` (хранилище, график, D-079), `screen-top-inset.test.ts`;
  пакет — `packages/api-client/src/session.test.ts`, компоненты —
  `packages/ui-native/src/rasrochka/buyer-components.test.tsx`.
- **Снимки и замеры:** `apps/client/scripts/shots-e1-6.mjs` (сквозной сценарий
  цикла E1.6 — исторический, шаги «Как оплатить» и «я оплатил» в нём устарели, D-097), стенд — `apps/client/scripts/stand-serve.mjs`;
  снимки — `docs/shots/phase-1/e1-6/`.

## Фото товара в рассрочках покупателя (11.11.2026)

- **База:** `db/migrations/0050_buyer_catalog.sql` — `app_client_contract_row`
  отдаёт `photoFileId`: малое фото главного товара договора (позиция с самой
  большой суммой → `contract_items.product_id` → `product_photos`, первое по
  порядку). Только своего договора — как вся строка.
- **API:** `apps/api/src/routes/buyer.ts` (`withPhoto`): `/v1/me/contracts` и
  `/v1/me/contracts/:id` — `photoUrl`, подписанная ссылка `SignedFileUrls`
  (`/v1/files/:id`, до конца следующего часа); id файла в ответ не идёт.
  Схема — `clientContractRowSchema.photoUrl` (`packages/contracts/src/client.ts`).
- **Приложение:** полный адрес — `apps/client/src/photo.ts` (`photoSource`);
  карточка рассрочки — `src/ui/installment.tsx` (`InstallmentCard.photo`);
  «Ждёт подтверждения», подтверждение и шапка договора —
  `src/ui/goods-picture.tsx` (`GoodsPicture`: фото или, как раньше,
  `ProductArt`); `ProductPhoto` кита — размер `hero` (88). В «Платежах» у
  строки — плитка даты (календарь), фото там нет.
- **Тесты:** `apps/api/test/catalog.test.ts` (блок «фото товара в договоре»),
  `apps/client/test/catalog.test.tsx` (карточка рассрочки с фото).

## Витрина площадки — «Товары» в приложении покупателя (фаза 3, первая итерация, 11.11.2026)

Товары всех работающих магазинов: поиск, разделы, сетка, товар с фото,
«от X ₽/мес» и «Позвонить». Переписки и модерации нет (docs/07 §8); заявки —
D-105…D-112, избранное — D-113 (ниже).

- **Правила:** `packages/rules/src/marketplace.ts` — `MARKETPLACE` (страница
  20, предел 50, длина поиска, пауза поиска, порядки, `categoriesCacheMs`);
  тест — `marketplace.test.ts`. Разделы — дерево в базе (D-110, см. «Каталог-дерево»
  ниже); регулярки `sections` и `marketplaceSectionOf` убраны 12.11.2026.
- **База:** `db/migrations/0050_buyer_catalog.sql` — `client_catalog` (лента,
  курсор «ключ порядка + id», до limit + 1 строк, условия магазинов страницы),
  `client_catalog_product` (товар; не на витрине — null → 404),
  `app_catalog_tariff` (условия в виде `TariffKop`; `app_catalog_section` убрана в 0055).
  Функции `security definer` с явными полями: RLS покупателю чужие товары не
  показывает (`products_client_read` — только модерированная витрина, её нет).
  Видно: магазин `active`, товар `active`, не в архиве, не «нет в наличии», не
  отклонён площадкой (`listing <> 'rejected'`), категория (если есть) включена.
  Рассрочка у товара — `installment_enabled`, `categories.installments_allowed`
  и не `app_goods_forbidden` (золото и т. п.).
- **API:** `apps/api/src/routes/catalog.ts` — `GET /v1/buyer/catalog` (`q`,
  `section`, `sort` new / price_asc / price_desc, `cursor`, `limit`),
  `GET /v1/buyer/catalog/:id`; только приложение покупателя (`requireClient`),
  подтверждать личность не нужно. «от X ₽/мес» — `apps/api/src/tariffs/from-payment.ts`
  (`fromMonthly`: ядро `lowestMonthly` + правило D-068 особых условий, как
  `apps/web/src/features/products/from-payment.ts`); сами условия, артикул,
  штрихкод, id магазина в ответ не идут. Фото — подписанные ссылки.
  Схемы — `packages/contracts/src/catalog.ts`. Матрица изоляции — строки
  `GET /v1/buyer/catalog…` (`shows` — витрина показывает чужие товары по решению).
- **Тексты:** `t.buyer.tabs.catalog`, `t.buyer.catalog` (`packages/texts/src/ru/buyer.ts`).
- **Приложение:** вкладка «Товары» второй — `app/(tabs)/_layout.tsx`
  (NativeTabs) и `_layout.web.tsx`; лента — `app/(tabs)/catalog.tsx` (поиск
  `SearchField`, разделы `Chip`, сетка в две колонки — крупный шрифт в одну,
  догрузка `Screen.onEndReached`); товар — `app/product/[id].tsx` (галерея,
  цена, «от X ₽/мес» со сроком и взносом, наличие, описание, магазин: адрес,
  часы, «Позвонить» — `tel:`); запросы — `catalogQuery` (бесконечный),
  `catalogProductQuery` в `src/api/queries.ts`.
- **Компоненты** (`packages/ui-native`): `ProductCard`, `ProductSquare`,
  `MonthlyPill` (`rasrochka/ProductCard.tsx`), `PhotoGallery`,
  `Screen.onEndReached`, иконка `ShoppingBag`.
- **Демо:** товары с фото трёх проверенных магазинов (`apps/api/scripts/demo-seed.ts`,
  фото — `deploy/demo/photos`); часы работы магазинов — SQL в сиде.
- **Тесты:** `apps/api/test/catalog.test.ts` (что видно, служебных полей нет,
  «от» ядром, фото, поиск, разделы, порядок, курсор, 404, блокировка магазина,
  сотрудник — 403), `apps/client/test/catalog.test.tsx` (сетка, поиск и раздел
  в запросе, догрузка, пусто / ничего не нашли / нет сети, товар).

### Итерация 2 — «как Ozon / Wildberries» (11.11.2026, D-102)

План — `docs/superpowers/plans/2026-11-11-marketplace-v2.md`.

- **База:** `db/migrations/0053_catalog_v2.sql` — `app_catalog_shown` (одно
  место «что видно + фильтры»: поиск, раздел, магазин, цена от/до, «в наличии»,
  «без взноса», только с рассрочкой или все), `app_catalog_zero_down` (правило
  D-068 + `allow_zero_down` / `down_min_bp = 0`), `client_catalog` (+ фильтры,
  магазин, наличие, до 4 малых фото), `client_catalog_facets` («найдено»,
  цены, магазины, разделы — каждый без своего фильтра), `client_catalog_product`
  (+ раздел, характеристики, число товаров магазина), `client_catalog_store`
  (витрина магазина). `products.attributes` — массив `[{name, value}]`, не
  больше 30; правка характеристик проверенного товара — снова на проверку
  (`products_guard`); повтор названий — 400. Витрина магазина — только `kind = 'store'`;
  выбранный магазин в счётчиках всегда в списке (с нулём); `cashToo` — только со `store`.
- **API:** `GET /v1/buyer/catalog` (+ `store`, `priceFrom`, `priceTo`,
  `inStock`, `zeroDown`, `cashToo`; курсор привязан к фильтрам — чужой 400),
  `GET /v1/buyer/catalog/facets`, `GET /v1/buyer/catalog/stores/:id`; товар —
  `plans` (калькулятор: `catalogPlans` в `tariffs/from-payment.ts`, ядро
  `quoteAllTerms`; «от X» = самый маленький платёж калькулятора; `zeroDownPlans` —
  то же по условиям без первого взноса, переключатель в калькуляторе), `section`,
  `attributes`, `store.id`, `store.productsCount`. Кабинет: `attributes` в
  создании и замене товара (`packages/contracts/src/products.ts`).
- **Правила и тексты:** `MARKETPLACE.cardPhotos`, `attributesPreview`,
  `descriptionLines`, `similarCount`; `PRODUCTS.attributesMax / attributeNameMax /
  attributeValueMax`; `mapUrl` (Яндекс Карты по адресу); тексты —
  `t.buyer.catalog.filters / card / store / product.*`, подсказки названий
  характеристик — `t.products.attributes.hints`.
- **Приложение:** `src/catalog/browser.tsx` (`useCatalogBrowser`: поиск,
  разделы — кнопка «Каталог» с 12.11.2026 (D-110), ряд «Фильтры · N», «Сортировка», «В наличии», «Без
  взноса», чипы магазина и цены, «Найдено N», сетка), `src/catalog/filter-sheet.tsx`
  (шторки фильтров и сортировки; «Показать N» — счётчики по черновику),
  `src/catalog/grid.tsx` (сетка, заглушка-сетка, подвал ленты);
  `app/product/[id].tsx` (галерея со счётчиком и миниатюрами, калькулятор,
  характеристики, описание «Читать полностью», магазин с картой, «Похожие»,
  панель снизу «Позвонить» / WhatsApp); `app/store/[id].tsx` (витрина магазина:
  шапка + лента с фильтрами, и товары «Только оплата сразу»).
- **Компоненты** (`packages/ui-native`): `ProductCard` (фото 3:4 листаются,
  «Под заказ», `PerMonthPill` «X ₽ × N мес», «Только оплата сразу», магазин с
  галочкой), `PhotoGallery` (счётчик, миниатюры), `InstallmentCalculator`,
  `AttributeList` (`SectionTiles` убраны 12.11.2026, D-110); `QueryView.skeleton`; иконки `ArrowDownUp`,
  `LayoutGrid`, `Refrigerator`, `SlidersHorizontal`, `Sofa`, `Tv`.
- **Демо:** характеристики у демо-товаров (`ATTRS` в `apps/api/scripts/demo-seed.ts`).
- **Тесты:** `apps/api/test/catalog.test.ts` (блок «итерация 2»: фильтры,
  витрина магазина и D-055, «без взноса», курсор, счётчики, калькулятор,
  характеристики и повторная проверка), матрица изоляции (`facets`,
  `stores/{id}`), `apps/client/test/catalog.test.tsx` (фильтры и шторки,
  сортировка, товар целиком, витрина магазина).

### Каталог-дерево и поиск (12.11.2026, D-110; витрина «итог», этап 1)

План — `docs/superpowers/plans/2026-11-12-vitrina-x.md`, макеты
`docs/prototype/studio/screens/cat-x-home.html`, `cat-x-open.html`.

- **База:** `db/migrations/0055_catalog_tree.sql` — дерево `categories` на 2
  уровня (сид по `slug`, `on conflict do update`): корни `phones`, `tv-audio`,
  `computers`, `appliances`, `furniture`, `auto`, `other` и листья;
  `categories.match` — слова автоподбора (регулярка по названию в нижнем
  регистре, только у листьев; порядок `sort` листьев — порядок подбора, мебель
  первой). `products.category_auto` + триггер `products_category_auto`
  (`app_catalog_pick`): явный выбор магазина держится, «подобрать сам» —
  заново при смене названия; смена раздела больше не возвращает товар на
  проверку (`products_guard`). `app_catalog_subtree` (раздел + потомки),
  `app_catalog_shown(p_category)` (+ `category_id`), `client_catalog`,
  `client_catalog_facets` (`categories` с учётом потомков, без фильтра
  раздела), `client_catalog_categories` (дерево покупателя без HAL-06),
  `client_catalog_product` (`category`), `client_catalog_store`. Догрузка
  раздела всем товарам без раздела. Запрещённые HAL-06 — корни без детей,
  `installments_allowed = false`, в дерево покупателя не попадают; из такой
  категории магазин товар не выводит (`products_guard`, 42501). Подбор берёт
  только раздел дерева покупателя (работает, разрешён, родитель тоже).
  `categories_guard` — `match` проверяется как регулярное выражение, цикл в
  `parent_id` — отказ (22023). На витрине магазина (`p_org`) facets разделы не
  считают.
- **API:** `GET /v1/buyer/catalog` и `/facets` — `category` (id, с потомками)
  вместо `section`, в facets — `categories: [{id, count}]`;
  `GET /v1/buyer/catalog/categories` (дерево, `listCatalogCategories`);
  `GET /v1/buyer/catalog/:id` — `category {id, name, parentId, parentName}`.
  Кабинет (`apps/api/src/routes/products.ts`): `categoryId` в создании и замене
  (число — выбор магазина, только лист дерева, иначе 400
  `product.category_invalid`; тот же, что стоит, — «как было», даже закрытый;
  из HAL-06 — 400 `product.category_locked`; `null` — «Подобрать сам»; нет —
  прежний), в ответе `categoryId`, `categoryAuto`, `categoryName`,
  `categoryLocked`; `GET /v1/categories`
  (`listProductCategories`, `products.view`). Схемы —
  `packages/contracts/src/catalog.ts`, `products.ts`.
- **Правила и тексты:** `MARKETPLACE.categoriesCacheMs` (дерево на клиенте
  держится долго); `t.buyer.catalog.search` («Найти товар»),
  `t.buyer.catalog.tree.*` («Каталог», «Все товары раздела · N»);
  `t.products.editor.category*`; подсказки характеристик
  `t.products.attributes.hints` — по `slug` корня, запасной `other`;
  `t.api.products.categoryInvalid`. Названия разделов — данные базы.
- **Приложение:** `src/catalog/browser.tsx` — кнопка «Каталог» слева от поиска
  открывает гармошку вместо ленты (один корень открыт, «Все товары раздела»,
  листья плитками; разделы без товаров скрыты; под поиск разделов нет — «пусто»
  и «Сбросить поиск»; выбранный раздел отмечен, его корень раскрыт), выбор — фильтр `category` и
  чип первым в ряду (нажал — снял); иконки — `categoryIcon` (имя Lucide из
  базы, незнакомое — сетка); `catalogCategoriesQuery` в `src/api/queries.ts`;
  «Похожие» в `app/product/[id].tsx` — по `category.id`. Витрина магазина —
  без каталога.
- **Веб-кабинет:** `apps/web/src/features/products/product-editor.tsx` —
  поле «Раздел на витрине» (`CategoryField`: «Подобрать сам» и листья группами
  по корням, под «сам» — «Сейчас: …»; закрытый раздел товара — выключенным
  пунктом; HAL-06 — поле выключено; список грузится — поле выключено, не
  загрузился — «Повторить»), подсказки характеристик по корню;
  `product-form.ts` (`categoryId` в черновике), `productCategoriesQueryOptions`
  в `src/api/adapter.ts`. В списке товаров раздела нет (лёгкий интерфейс).
- **Компоненты** (`packages/ui-native`): `CatalogButton`, `CategoryAccordion`
  (`rasrochka/`; `selected` — фирменный фон и `aria-selected`), иконки разделов (`AirVent`, `Archive`, `Armchair`,
  `BedDouble`, `Car`, `ChefHat`, `CookingPot`, `Disc3`, `Fan`, `Gamepad2`,
  `Headphones`, `Heater`, `Laptop`, `Microwave`, `Monitor`, `PcCase`,
  `Speaker`, `Tablet`, `WashingMachine`, `Watch`). `SectionTiles` удалён.
- **Тесты:** `apps/api/test/catalog-tree.test.ts` (автоподбор: диван и «тумба
  под телевизор» — мебель, iPhone — смартфоны; явный выбор держится,
  «Подобрать сам»; только лист — 400; правка в базе — выбор; раздел не
  возвращает на проверку; HAL-06 — правка «как было» проходит, уход — 400 и
  42501; закрытый раздел остаётся и не подбирается; неверное `match` и цикл —
  отказ; дерево кабинета и покупателя без HAL-06; фильтр корня и счётчики по
  дереву, у витрины магазина разделов нет), `apps/api/test/catalog.test.ts` (раздел-дерево,
  facets, `category` товара), `apps/client/test/catalog.test.tsx` (гармошка,
  «Все товары раздела», чип, плиток нет), `apps/web/src/features/products/products-flow.test.tsx`
  (выбор раздела в редакторе, «Сейчас: …», подсказки по корню).

### Карточка товара и заявка в магазин (12.11.2026, D-105, D-107, D-111; витрина «итог», этап 2)

Карточка товара — «от X ₽/мес», «можно без взноса», сроки магазина чипами и
«Точный платёж магазин назовёт…», без калькулятора и «Оформить»; внизу
WhatsApp, «Позвонить», «Подать заявку». Заявка — сигнал магазину: удобный
срок, взнос «Без взноса / Внесу часть», телефон, комментарий. С 14.11.2026
(D-124, 0068) — статус у магазина «новая → связались → оформили / отказ»
вместо отметки «обработана», покупатель видит статус, заявка и с витрины
магазина — подробно ниже, «Статус заявки и заявка с витрины».

- **Правила:** `packages/rules/src/requests.ts` — `PRODUCT_REQUESTS`
  (`perBuyerDay` за скользящие сутки, `commentMax`, `autoArchiveDays` — архив
  и окно «одна живая заявка на товар», `buyerListMax`, `orgPageSize`, `pageMax`,
  `downKinds`); в базе — `app_rule('productRequests.…')` (`sql.ts`). Права —
  `requests.view` (все роли, «read»), `requests.handle` (владелец, продавец,
  кассир; «write») в `permissions.ts`; фразы — `t.domain.actionPhrase`.
- **База:** `db/migrations/0056_product_requests.sql` — таблица
  `product_requests` (вход `user_id`, человек `person_id` если привязан, снимок
  товара, телефон, срок, взнос, комментарий, ключ повтора, `handled_at/by`,
  поля этапа 3: `archived_at`, `cancelled_at`, `cancel_reason`,
  `buyer_deleted_at`). RLS: покупатель — свои, магазин — свои по org, Б-1;
  роль API таблицу не читает — только функции `client_product_request_create`,
  `client_product_requests`, `org_product_requests`,
  `org_product_requests_unhandled`, `org_product_request_handle`; страж
  «только функцией», заявка не удаляется. Сигнал в живой поток магазина
  (0048). Удалён аккаунт — номер и комментарий стираются, заявка отменяется
  (`users_product_requests_erase`). Повтор по ключу ищется первым и сверяет
  всё тело (номер, срок, взнос, комментарий); срок сверяется с массивом сроков
  магазина в базе после поиска по ключу. Кабинет — своя проверка
  `app_product_request_guard` (статус магазина своим кодом, потом роль).
  Входящие — страницами, курсор (created_at, id). Коды: RS404, RSQ01 (уже у
  магазина), RSQ02 (много за сутки), RSQ03 (ключ другой заявки), RSQ04 (срок),
  RSQ05 (мимо функций), RSQ06 (взнос), RSQ07/08/09 (отклонён / заблокирован /
  приостановлен), RSQ10 (отменённую не отмечают).
- **API:** `apps/api/src/routes/requests.ts` — `POST /v1/buyer/requests`
  (Idempotency-Key; сроки магазина `catalogPlans` уходят в базу, номер —
  `normalizePhone`; ошибки срока и взноса — у поля), `GET /v1/buyer/requests`,
  `GET /v1/org/requests?filter=new|all&cursor=&limit=` (`nextCursor`),
  `GET /v1/org/requests/summary`, `PUT /v1/org/requests/:id/status` (0068; был `/handled`).
  Схемы — `packages/contracts/src/requests.ts`; тексты ошибок — `t.requests.api`.
- **Приложение покупателя:** `apps/client/app/product/[id].tsx` (карточка),
  `apps/client/app/apply/[id].tsx` (заявка и «Заявка отправлена»),
  заявки — во вкладке «Рассрочки» (`?part=requests`), архив —
  `apps/client/app/requests.tsx`; карточка, «⋯», отмена с причиной, удаление
  и тост «Вернуть» — `src/installments/requests.tsx` (D-108, D-109, D-112);
  свайп влево — `SwipeRow` кита (`packages/ui-native/src/components/SwipeRow.tsx`,
  PanResponder + Reanimated, без библиотеки жестов): у живой заявки «В архив»,
  в архиве «Вернуть» (кроме отменённой) и «Удалить» с подтверждением; кнопки
  свайпа скрыты от диктора и Tab — у него те же действия в «⋯»; в вебе клик
  сразу после протяжки мышью не открывает товар; ширина кнопки —
  `size.swipeAction`, доезд — `motion.swipe`; в тестах — `drag()` из
  `@rasrochka/ui-native/testing/swipe`; демо — заявки Газикова, Котиева и Евлоевой в сиде
  (`seedBuyerRequests`, даты — прошлые дни: не занимают дневной лимит заявок),
  тап по открытой карточке закрывает её, помощники —
  `apps/client/src/requests.ts`, запросы — `src/api/queries.ts`
  (`myRequestsQuery`, `sendRequest`, `profileQuery`, `archiveRequest`,
  `cancelRequest`, `deleteRequest`). Тексты — `t.requests`.
- **Избранное (D-113):** база — `0059_favorites.sql` (`client_favorite_set`,
  `client_favorites`; RSF01 — больше `MARKETPLACE.favoritesMax`), API —
  `GET /v1/buyer/favorites`, `PUT /v1/buyer/favorites/:id` (`routes/catalog.ts`);
  сердечко — `FavoriteButton` в `packages/ui-native/src/rasrochka/ProductCard.tsx`
  (плитка и галерея товара), состояние — `apps/client/src/catalog/favorites.ts`,
  экран — `app/favorites.tsx`, строка — `(tabs)/profile.tsx`; тексты —
  `t.buyer.catalog.favorites`; тесты — `apps/api/test/favorites.test.ts`,
  `apps/client/test/catalog.test.tsx` («избранное»).
- **Фильтры раздела и столбики цены (D-114, этап 5, макет `cat-filters`):** база —
  `0060_catalog_filters.sql` (`category_filters` — какие характеристики раздела
  стоят фильтрами, вид `list` | `chips`, лист наследует фильтры корня;
  `app_catalog_filters`, `app_catalog_attrs_match`, `app_catalog_attrs_check`,
  `app_catalog_filter_values`; `app_catalog_shown(…, p_attrs)`, в
  `client_catalog_facets` — `priceBins` и `filters`). Новый фильтр — строка в
  `category_filters` миграцией. API — параметр `attrs` (JSON) у
  `GET /v1/buyer/catalog` и `/facets`, схема — `catalogAttrsSchema`
  (`packages/contracts/src/catalog.ts`), отпечаток курсора — `attrsMark`
  (`routes/catalog.ts`). Пределы — `MARKETPLACE.priceBins`, `filterValuesMax`,
  `filterListShown`, `filterSearchFrom`, `attrFiltersMax`, `attrValuesMax`,
  `attrTextMax` (база читает через `app_rule_int('marketplace.*')`). Шторка —
  `apps/client/src/catalog/filter-sheet.tsx` (`AttrFilter`, `toggleAttr`,
  `binInRange`), сброс при смене раздела и счётчик — `browser.tsx`; кит —
  `CheckList`, `ToggleRow` (`packages/ui-native/src/components`), `PriceBars`
  (`src/rasrochka`). Тексты — `t.buyer.catalog.filters` (`allValues`,
  `findValue`, `valueChip`, `priceBarsLabel`), подсказка «Бренд» первой —
  `t.products.attributes.hints`. Тесты — `apps/api/test/catalog-filters.test.ts`,
  `apps/client/test/catalog.test.tsx` («фильтры раздела»). Демо-сид пишет
  «Бренд» по названию (`attributesOf` в `apps/api/scripts/demo-seed.ts`).
- **Архив и отмена у покупателя (D-112):** база — `0057_product_request_actions.sql`
  (`restored_at`, `app_product_request_archived`, `client_product_request_archive`
  / `_cancel` / `_delete`; RSQ11, RSQ12) «Вернуть» под замком покупателя — `0058_product_request_restore_lock.sql`, API — `PUT /v1/buyer/requests/:id/archived`,
  `POST …/:id/cancel`, `DELETE …/:id`; правила — `PRODUCT_REQUESTS.autoArchiveDays`,
  `cancelReasons`, `undoMs`; тесты — `apps/api/test/requests-actions.test.ts`,
  `apps/client/test/requests.test.tsx`.
- **Заявка в «Сейфе» (этап 8, D-146, 16.11.2026; макет `ux2/smes/5-application`):** у
  каждой — кто (имя своего покупателя → карточка), ответ «давать ли ещё» по истории и «в
  пределах подсказки», «Хочет купить» (цена · взнос · срок), расчёт ядром по условиям
  магазина (`apps/web/src/features/requests/request-quote.ts`; взнос не подходит — с
  наименьшим и пометкой), «После покупки: будет должен всего / в месяц» и «и сначала
  просрочка X»; «Оформить» и следующий шаг — кнопками, «Оформили» — с подтверждением.
- **Кабинет:** раздел «Заявки» (`/requests`, `apps/web/src/access/sections.ts`,
  значок — `section-glyph.tsx`), экран —
  `apps/web/src/features/requests/requests-page.tsx`, счётчик у пункта меню —
  `section-badge.tsx`, «Показать ещё» — следующая страница; данные —
  `apps/web/src/api/adapter.ts`
  (`requestsQueryOptions`, `requestsSummaryQueryOptions`, `setRequestStatus`);
  живой поток перечитывает ключ `["requests"]` (`live-events.tsx`).
- **Статус заявки и заявка с витрины (14.11.2026, D-124, E3.7–E3.8):**
  правила — `REQUEST_STATUSES`, `REQUEST_STATUS_NEXT`, `requestStatusAllowed`,
  `PRODUCT_REQUESTS.perBuyerStoreDay` и `declineReasonMax`
  (`packages/rules/src/requests.ts`); пилюля — `STATUS_LOOK.request`
  (`status-look.ts`), подписи магазина — `t.status.request`, покупателя —
  `t.requests.mine.status`. База — `db/migrations/0068_product_request_status.sql`:
  `status`, `status_at`, `status_by`, `decline_reason` (старый `handled_at` →
  «связались»), `org_product_request_status` (RSQ13 — переход нельзя),
  заявка с витрины `client_store_request_create` (товара нет, срок «обсудим»,
  одна живая на магазин), общий предел `app_product_request_limits` (RSQ14 —
  в один магазин за сутки), список магазина — новые сверху (курсор — ранг,
  время, id; `app_product_request_rank`), `clientPersonId` и `declineReason` в
  виде для магазина, триггер `product_requests_audit` → `audit_log`
  (`request.create/status/cancel/archive/restore/delete/erase`; текста причины
  отказа в журнале нет — только `hasReason`), удаление аккаунта стирает и
  причину отказа, отменённая покупателем — магазину без номера. API —
  `PUT /v1/org/requests/:id/status`, `POST /v1/buyer/requests` с `productId` или
  `storeId`. Кабинет — `requests-page.tsx`: пилюля статуса, кнопка следующего
  шага, «⋯» с остальными переходами и «Оформить договор» (мастер
  `/contracts/new` с товаром и клиентом, если он клиент магазина), лист отказа с
  причиной; плашка о новой заявке — `new-request-notice.tsx` (в `app-layout.tsx`).
  Приложение — «Подать заявку» на витрине (`app/store/[id].tsx` →
  `app/apply-store/[id].tsx`), общая форма — `src/apply-form.tsx`, статус в
  карточке заявки — `src/installments/requests.tsx`. Демо — `seedBuyerRequests`:
  8 заявок, у «Электроники» и «Мебели Магас» в разных статусах, одна с витрины,
  у Котиева — новая в «Мебели Магас» и отказ в «Электронике». Тесты —
  `apps/api/test/requests-status.test.ts`, `requests-flow.test.tsx`,
  `apps/client/test/requests.test.tsx`, `catalog.test.tsx`.
- **Push магазину о новой заявке (14.11.2026, D-131, E3.12, 0074):** первый
  кусок E1.7 на таблицах `notifications`, `notification_prefs`, `devices`.
  Триггер `product_requests_push` (`app_product_request_push`) в той же
  транзакции кладёт push `application.new` (в `payload` — только `requestId`)
  каждому активному сотруднику магазина с `requests.handle`
  (`app_push_request_staff`), кроме выключивших «Новые заявки»
  (`app_push_muted`) и тех, кого тот же покупатель будил за
  `NOTIFICATIONS.sameBuyerHours`; тихие часы — `app_notify_at`
  (`NOTIFICATIONS.quiet`, `packages/rules/src/notifications.ts`). Отправка —
  `PushDispatcher` (`apps/api/src/notify/push/dispatcher.ts`; таймер — `server.ts`,
  сразу — `kick()` после новой заявки в `routes/requests.ts`): `app_push_claim`
  снимает разобранные, отменённые, без права, выключенные и старше
  `staleHours`, отдаёт товар, имя клиента магазина «Мурад А.» (D-111) и телефоны
  приложения магазина с живой сессией; `app_push_done` пишет итог и стирает
  мёртвые токены. Текст — `t.notifications.requestNew`. Провайдеры —
  `notify/push/apns.ts`, `fcm.ts` (из xtrud), выбор — `sender.ts` по
  `APNS_*`, `FCM_SERVICE_ACCOUNT_PATH`; без ключей dev и демо — журнал API,
  production — ждёт ключа. API — `GET /v1/org/requests/:id`
  (`org_product_request`), `GET/PUT /v1/me/notification-prefs`. Приложение
  магазина — токен после входа (`src/push.ts`, `registerPush` в `gate.tsx`,
  expo-notifications; веб — `push.web.ts`), касание → `/request/:id?org=`
  (`PushOpen` в `_layout.tsx`, `src/push-href.ts`), экран заявки
  `app/request/[id].tsx` (позвонить, WhatsApp, срок и взнос, статус;
  другой свой магазин — переключение), «Уведомления → Новые заявки» в «Ещё»
  (`src/notification-prefs.tsx`). Telegram не используем (06 §1). Тесты —
  `apps/api/test/request-push.test.ts`, `apps/business/test/request.test.tsx`.
- **Тесты:** `apps/api/test/requests.test.ts` (ключ повтора, одна живая на
  товар, предел за сутки, сроки магазина, свои/чужие у покупателя и магазина,
  права ролей, имя только клиента, удаление аккаунта через
  `client_account_delete`, тот же ключ — другое тело, повтор по скрытому товару,
  страницы, отказы по статусу магазина, вызов функции в обход API, параллельный
  предел, страж),
  матрица изоляции (`route-matrix.ts`, `requestA`), `rls-coverage`
  (`API_CANNOT_READ`); `apps/client/test/requests.test.tsx`;
  `apps/web/src/features/requests/requests-flow.test.tsx`.

### Поиск с опечатками, «без поручителей», город (14.11.2026, E3.5, D-125)

- **База:** `db/migrations/0069_catalog_search.sql` — справочник `cities`
  (Назрань, Магас, Карабулак, Малгобек, Сунжа); `app_search_norm` (ключ: регистр,
  ё/е, знаки → пробел), `app_search_layout` (латинская раскладка → кириллица),
  `app_catalog_text_match` (подстрока, tsvector, `pg_trgm <%` от 3 букв, порог
  `MARKETPLACE.searchFuzzyMin`; индекс `products_title_search_trgm`),
  `app_catalog_tariff_fits` (условие под «без взноса» и «без поручителей» сразу),
  `app_catalog_shown` / `client_catalog` / `client_catalog_facets` — + `p_no_guarantor`,
  `p_city`, счётчики `cities`; `app_catalog_tariff` + `guarantorsRequired`.
- **API:** `GET /v1/buyer/catalog` и `/facets` — `noGuarantor`, `city` (курсор
  привязан и к ним); «от X» под фильтром — `fromMonthly(…, zeroDown, noGuarantor)`;
  `GET /v1/org/contacts` + `cityId`, `cities`; `PUT /v1/org/contacts/city` (владелец).
- **Приложение:** чип «Без поручителей», в «Фильтрах» — переключатель и «Город»
  (`src/catalog/browser.tsx`, `filter-sheet.tsx`). **Кабинет:** лист «WhatsApp и
  город» (`features/shell/store-whatsapp.tsx`).
- **Демо:** город магазина по адресу, «Кухни на заказ» — с поручителем.
- **Тесты:** `apps/api/test/catalog-search.test.ts` (фильтры, «от X», город в
  кабинете, свойства ключа и совпадения fast-check на базе, план через индекс),
  `apps/client/test/catalog.test.tsx`, `apps/web/src/features/clients/whatsapp.test.tsx`.

### Ссылки `/p/:товар`, `/s/:магазин` и «Поделиться» (14.11.2026, E3.10, D-126)

- **База:** `public_share_product`, `public_share_store` (0069, security definer):
  видно то же, что в ленте покупателя; только публичные поля.
- **API:** `apps/api/src/routes/share.ts` — `GET /p/:код`, `GET /s/:код` вне `/v1`,
  без входа (контекст system): HTML с OG-тегами, `noindex`, строгий CSP, 404 одной
  страницей; код — `src/share/code.ts` (UUID ↔ 22 знака base64url). `shareUrl` в
  `GET /v1/buyer/catalog/:id` и `/stores/:id` (от `CLIENT_APP_URL`; нет — null).
- **Приложение:** `src/catalog/share.ts` (Share / navigator.share / копия),
  `src/catalog/share-button.tsx`; кнопка на `app/product/[id].tsx` и
  `app/store/[id].tsx`. Иконка `ACTION_ICON.share` = `share-2`.
- **Caddy демо:** `@share path /p/* /s/*` на хосте приложения покупателя → API.
- **Тесты:** `apps/api/test/share.test.ts` (код fast-check, OG-теги, экранирование,
  без телефона, скрытый/архив/снятый/нет в наличии/магазин не работает → одна 404,
  чужой код), `apps/client/test/catalog.test.tsx` («Поделиться» в витрине магазина).

## Подтверждение договора покупателем (E1.6г, D-081)

- **Правила:** `CONTRACTS.confirm.app`, `CONTRACTS.appConfirmPollSec`,
  `CONTRACT_CONFIRM_METHODS` (`packages/rules/src/contracts.ts`);
  `CLIENT_ACTIONS["client.contracts.confirm"]`, `CLIENT.disputeReasons`,
  `disputeCommentMax` (`client.ts`).
- **База:** `db/migrations/0023_contract_app_confirm.sql` — `client_contract_confirm`
  (подпись `in_app` с хэшем PDF, повтор — тот же ответ), `client_contract_dispute`
  («Это не я»), `client_contract_terms` (профиль, пункты, поручители, состояние),
  `app_client_own_contract` (только свой договор, проверенный вход),
  `app_client_contract_row.awaitsMe`, порядок в `client_contracts`,
  `org_today_disputes`; столбцы `contracts.client_disputed_at/_reason/_comment`.
- **API:** `apps/api/src/routes/buyer.ts` — `POST /v1/me/contracts/:id/confirm`,
  `POST /v1/me/contracts/:id/dispute`, `GET /v1/me/contracts/:id` (+ `terms`,
  «= X %» — `markupShareBp` ядра); кабинет — `clientDispute` в карточке
  (`routes/contracts.ts`), `disputes` в `/v1/org/today` (`routes/payments.ts`).
- **Схемы:** `packages/contracts/src/client.ts` (`terms`, `clientConfirm*`,
  `clientDispute*`), `contracts.ts` (`clientDispute`), `payments.ts` (`disputes`).
- **Приложение:** `apps/client/app/contract/[id]/confirm.tsx` (раскрытие условий,
  «Подтверждаю», «Это не я»), плашка — `(tabs)/index.tsx`, `contract/[id]/index.tsx`;
  запросы — `src/api/queries.ts` (`confirmContract`, `disputeContract`); компонент —
  `NoticePlate` (`packages/ui-native/src/rasrochka/NoticePlate.tsx`, галерея).
- **Кабинет:** мастер — способ «Клиент подтвердит в приложении», ожидание —
  `AppConfirm` в `features/contracts/contract-new-page.tsx`; плашка «Это не я» —
  `contract-card-page.tsx`; «Сегодня» → «Клиент не подтвердил» — `today-page.tsx` (`DisputeRow`).
- **Тексты:** `t.buyer.confirm`, `t.contracts.wizard.reviewBy/reviewByHint/app*`,
  `t.contracts.card.disputed*`, `t.contracts.disputeReason`, `t.today.disputes`,
  `t.api.client.confirm*`; суммы — общие `t.domain.installment` (с PDF и кабинетом).
- **Демо:** `DEMO_BUYERS.akhilgova`, вход `/demo/buyer-confirm`
  (`apps/api/src/demo/people.ts`, `DEMO_BUYER_LOGINS`), договор — `seedContracts`.
- **Тесты:** `apps/api/test/buyer.test.ts` (блок «E1.6г»), матрица изоляции
  (две строки), `apps/client/test/screens.test.tsx` (плашка, условия, «Подтверждаю»,
  «Это не я»), `apps/web/src/features/today/payments-flow.test.tsx`,
  `packages/ui-native/src/rasrochka/buyer-components.test.tsx` (`NoticePlate`).

## Сотрудники (E1.8, D-082)

- **Правила:** `packages/rules/src/staff.ts` — `STAFF` (роли для приглашения,
  срок, лимит в сутки, «владелец — только через поддержку», `minOwners`,
  `roleSummaryActions`), `STAFF_INVITABLE_ROLES`, `STAFF_INVITE_STATUSES`; право —
  `staff.manage` (`permissions.ts`); имя — `DISPLAY_NAME` (`limits.ts`). В базе —
  `app_rule('staff.…')` (`sql.ts`).
- **База:** `db/migrations/0025_staff.sql` — `org_invites` (RLS: владелец своего
  магазина, админка; Б-1), `org_staff`, `org_staff_invite`, `org_staff_invite_revoke`,
  `org_staff_set_role`, `org_staff_disable`, `my_invites`, `invite_answer`,
  `app_org_owners`, `app_staff_audit`; запись в `org_members` у `app_api` отозвана.
  Отказ отключённому — `apps/api/src/auth/authenticate.ts` (членство на каждом запросе).
- **API:** `apps/api/src/routes/staff.ts` — `GET /v1/org/staff`,
  `POST /v1/org/staff/invites`, `DELETE /v1/org/staff/invites/:id`,
  `PUT /v1/org/staff/:userId/role`, `POST /v1/org/staff/:userId/disable`,
  `GET /v1/me/invites`, `POST /v1/me/invites/:id/accept|decline`; схемы —
  `packages/contracts/src/staff.ts`.
- **Кабинет:** `/staff` — `apps/web/src/features/staff/staff-page.tsx` (список,
  приглашение, роль, «Отключить доступ»); «Вас пригласили» —
  `features/staff/invites-gate.tsx` (в `features/shell/app-layout.tsx` перед
  выбором магазина); запросы — `api/adapter.ts` (раздел «сотрудники»); раздел —
  `access/sections.ts` (`staff`); «Первые шаги» — шаг «Пригласите продавца».
- **Имена:** «Сотрудники», касса (`/v1/org/cash` → `byStaff.name`) и журнал
  договора — одно поле `users.display_name` (регистрация владельца, приглашение).
- **Тексты:** `t.staff` (`packages/texts/src/ru/staff.ts`), роли — `t.domain.role`,
  что роль может — `t.domain.actionPhrase` по `ORG_ACTIONS`; ошибки — `t.api.staff`.
- **Демо:** `DEMO_PEOPLE.invited`, вход `/demo/invited`, приглашение — сид
  (`apps/api/scripts/demo-seed.ts`), кнопка — `deploy/demo/landing/index.html`.
- **Тесты:** `apps/api/test/staff.test.ts` (приглашение без дубликатов, лимит,
  принять / отказаться, отключение — отказ на следующем запросе, роль сразу,
  последний владелец, аудит), матрица изоляции (8 строк), `rls.test.ts`,
  `rls-coverage.test.ts`; `apps/web/src/features/staff/staff-flow.test.tsx`.

## Компоненты приложений (телефон)

- **Код:** `packages/ui-native/src` (общие для `apps/client`, `apps/business`).
- **Тесты:** `packages/ui-native/src/**/*.test.tsx`, `contracts/contracts.test.ts`
  (цвета мимо токенов, запрещённые слова).
- **Тексты:** `t.native`.

## Рейтинг клиента

- **Ядро:** `packages/core/src/rating/score.ts`; эталон — `docs/spec/rating.reference.mjs`.
- **Тесты:** `packages/core/test/*rating*`. **Тексты:** `t.core.rating`.

## Поля и формы (цикл 10)

Разбор — `docs/reviews/2026-11-05-polya-i-formy.md`; вид — 09 §4.1.

- **Токены:** `packages/tokens/src/field.ts` (`field` — высота 52, край, отступы,
  шаг между полями, шрифт 16; `fieldColors` — цвета по состояниям),
  `size.input` в `scales.ts`; в CSS — `--field-*` (`packages/tokens/src/css.ts`),
  в Tailwind — `h-field`, `px-field-x`, `gap-field-label`, `gap-field-gap`,
  `rounded-field`, `text-field`, `bg-field-*` (`apps/web/src/styles/app.css`).
  Поменять высоту, рамку или фокус «везде» — одна строка в `field.ts`.
- **Веб (кабинет, админка, демо):** `apps/web/src/components/ui/field.tsx` —
  `Field` (подпись, подсказка, ошибка, aria сами), `Input`, `AffixInput` (₽,
  «% с каждых 100 ₽»), `SearchInput`, `Select`, `DateInput` / `DateField`,
  `Textarea` (растёт), `Stepper`, `Checkbox`, `Radio`, `FileInput`, `TextField`,
  `FormGrid`, `FormFooter` (низ формы над меню, safe-area и клавиатурой),
  `focusFirstInvalid`; выбор одного — `components/ui/choice-chips.tsx`.
  Клавиатура телефона — `apps/web/src/lib/keyboard.ts` (`--keyboard-inset`,
  нижнее меню прячется — `features/shell/sidebar.tsx`).
- **Где используется:** все формы кабинета — операции E1.9
  (`features/contracts/operations/operation-page.tsx`), новый договор, фильтры
  договоров, новый клиент, заметка клиента, приём и сторно
  (`features/payments/*-dialog.tsx`), отмена договора, сотрудники, условия
  (`tariff-editor.tsx`, `tariff-products.tsx`), товар, импорт, цены пачкой,
  калькулятор, «Как вам платят», регистрация магазина, админка (магазины,
  решение по магазину, люди), тема.
- **Сайт:** `apps/site/src/fields.ts` (`textField`), вид — `apps/site/src/site.css`
  на тех же `--field-*`; страница удаления аккаунта.
- **Приложения:** `packages/ui-native/src/components/Input.tsx` (`Input`,
  `TextArea`), `FormFields.tsx` (`Select` — шторка с вариантами, `DateField` —
  календарь в шторке, на вебе — системный выбор, `Stepper`, `FieldShell`),
  `SearchField.tsx`; галерея — `gallery/UiGallery.tsx` («Поля»).
- **Запрет голых полей:** `scripts/check-sources.mjs` (пятое правило, в
  `pnpm check`): `<input>`, `<select>`, `<textarea>` в `apps/web/src` вне
  `components/ui` и в `apps/site/src` вне `fields.ts`, `TextInput` в
  `apps/client`, `apps/business` и пакетах кроме `ui-native` — ошибка.
  Компоненты набора считаются полями для правила подписи — `biome.json`
  (`noLabelWithoutControl.inputComponents`).
- **Тесты:** `apps/web/src/components/ui/field.test.tsx`,
  `packages/ui-native/src/components/FormFields.test.tsx`,
  `packages/ui-native/src/contracts/contracts.test.ts` (высота поля и поиска),
  `packages/tokens/src/tones.test.ts` (край поля ≥ 3:1, шрифт ≥ 16, высота 48–52).
  В браузере — `apps/web/scripts/shots-forms.py` (390 px с эмуляцией iPhone и
  1440: нет прокрутки вбок, все поля одной высоты, поле не за краем, шрифт
  ≥ 16; код выхода 1 — нарушение).
- **Тексты:** `t.common.optional`, `t.common.pickDate`, `t.native.fields`.

## Метка клиента и «Не оформлять» (цикл 10, D-090, D-091)

- **Правило буквы:** `packages/core/src/rating/letter.ts` (`clientLetter`,
  `LETTER_RANK`, `LETTER_TONE`) — из рейтинга v2 (`score.ts`) и его фактов;
  пороги — `packages/rules/src/client-mark.ts` (`CLIENT_LETTER`,
  `CLIENT_LETTER_ORDER`, `CLIENT_STOP`, `stopNeedsComment`); в базе —
  `app_rule('clientMark')`.
- **Вид в кабинете (с 10.11.2026):** вместо буквы в кружке — слово в пилюле цветом тона
  (`t.clientMark.short`: «Платит вовремя», «Бывают задержки», «Платит тяжело», «Новый
  клиент») и пилюля «■ Не оформлять»; легенда букв убрана. Приложение магазина (Expo,
  `packages/ui-native`) пока с буквами.
- **Тексты:** `t.clientMark` (`packages/texts/src/ru/clientMark.ts`): буквы, слова,
  причины, «Не оформлять», предупреждение в мастере договора, блок
  покупателя; ошибки — `t.api.clients.stopInvalid`, `t.api.contracts.clientStop`;
  права — `t.domain.action["clients.stop"]`, `["contracts.overrideStop"]`.
- **Цвета:** тона `packages/tokens/src/tones.ts` (`good` — А, `warning` — Б,
  `danger` — В, `neutral` — Н, `stop` — ■), размеры знака — `size.mark*`.
- **Права:** `clients.stop`, `contracts.overrideStop` (владелец) —
  `packages/rules/src/permissions.ts`.
- **База:** миграция `db/migrations/0041_client_stop.sql` — таблица
  `org_client_stops` (RLS: только кабинет своего магазина), `org_client_stop_set`,
  `org_client_stop_clear` (аудит `client.stop_set` / `client.stop_clear`, только
  код причины), страж-триггер, `app_client_stop_guard` в `create_contract_draft`
  и `update_contract_draft` (событие договора `contract.stop_override`).
- **API:** факты одним запросом на список — `apps/api/src/clients/marks.ts`
  (`loadMarks`, `markOf`); поле `mark` в `GET /v1/org/clients` (фильтр
  `letter`, сортировка `sort=letter`, счётчики `letters`), `GET /v1/org/clients/:id`,
  `GET /v1/org/contracts` и `/:id` (`client.mark`), `GET /v1/org/today`
  (очереди);
  `PUT` / `DELETE /v1/org/clients/:id/stop`; покупателю — `GET /v1/me/marks`
  (без отметки). Схемы — `packages/contracts/src/client-mark.ts`.
- **Веб:** компонент `apps/web/src/components/client-mark.tsx` (`ClientMark` —
  по касанию и наведению пояснение; `interactive={false}` внутри другой ссылки
  или кнопки; `LetterDot`, `MarkLegend`); где стоит — список клиентов (фильтр,
  «Сначала трудные», легенда), карточка клиента (`features/clients/client-stop.tsx`:
  «Как платит», «Не оформлять» с окном причины), карточка и список договоров,
  «Сегодня» (очередь, ждём сегодня), мастер
  договора (поиск клиента, выбранный клиент, предупреждение ■).
- **Приложения:** `packages/ui-native/src/rasrochka/ClientMark.tsx` — с 10.11.2026,
  как в кабинете, слово в пилюле («Платит вовремя»…) и «■ Не оформлять»; покупатель —
  «Как вы платите» в профиле (`apps/client/app/(tabs)/profile.tsx`, `marksQuery`):
  магазин, под ним метка и причины; бизнес-приложение — «Сегодня»
  (`apps/business/app/(tabs)/index.tsx`), метка в строке под именем.
- **Демо:** `apps/api/scripts/demo-seed.ts` (`seedMarks`) — в «Электронике»,
  «Мебели» и «Большом магазине» клиенты А, Б, В, Н и ■; «Дом и уют» на проверке —
  договоров в нём нет.
- **Тесты:** `packages/core/test/letter.test.ts` (9 типовых клиентов 05 §4.2 и
  свойства), `apps/api/test/client-mark.test.ts` (права, RLS, запись мимо функций,
  покупатель не видит отметку, договор только владельцу с причиной),
  `apps/web/src/components/client-mark.test.tsx`,
  `packages/tokens/src/tones.test.ts` (контраст тонов).

## Графики (цикл 10, угол Б)

Разбор — `docs/reviews/2026-11-05-vizualizacii.md`; вид и движение — 09 §6.1.

- **Логика (чистые функции, тесты):** `packages/core/src/visual/payments.ts` —
  `paymentDots` (точка на строку графика: оплачен, с опозданием, частично,
  просрочен, сейчас, впереди, прощён, отменён; перенесён — флаг), `dotsSummary`
  (подпись ленты для диктора), `paymentProgress` (полоса «оплачено N из M ·
  X из Y ₽» — деньги как в сверке Р-14…Р-16), `historyDots` (история клиента);
  `charts.ts` — `dayProgress` (кольцо «пришло / ждём ещё»), `sparkline` (мини-
  график; все нули — «пусто», текст). Тона — `DOT_TONE`, `HISTORY_TONE` = тона
  букв (packages/tokens `tones.ts`). Тесты — `packages/core/test/visual.test.ts`.
- **Тексты:** `t.visual` (`packages/texts/src/ru/visual.ts`).
- **Токены:** `size.dot*`, `progressBar`, `spark`, `ring`, `history*`;
  движение `motion.chartFill` 300, `motion.dotIn` 180 (150–300 мс; при
  уменьшении движения — `animation: none`, конечный вид).
- **API (факты для точек):** `apps/api/src/contracts/visual-rows.ts`
  (`scheduleFacts`: день оплаты, дни опоздания после льготных, «перенесён» =
  версия строки > 1) — в `GET /v1/org/contracts/:id` и `GET /v1/me/contracts/:id`
  (`schedule[].paidOn`, `lateDays`, `moved`); история клиента —
  `historyOf` (`apps/api/src/clients/marks.ts`) → `GET /v1/org/clients/:id`
  (`history`); «Сегодня» — `days` (пришло по дням за `COLLECTIONS.sparkDays`).
- **Веб (рисуют):** `apps/web/src/components/charts/` — `payment-progress.tsx`,
  `payment-ribbon.tsx` (и мини-лента `size="sm"`), `sparkline.tsx`,
  `day-ring.tsx`, `history-dots.tsx`; анимации — `fill-grow`, `dot-in`,
  `ring-draw`, `spark-draw` в `apps/web/src/styles/app.css`.
- **Карточка договора после редизайна (10.11.2026, голос владельца «непонятно, когда
  платил и сколько осталось»):** у действующего — герой «Осталось», под ним
  «Следующий платёж» и «Последний платёж» (`HeroFact`; последний — первый
  подтверждённый из `GET /v1/org/contracts/:id/payments`, тексты
  `t.contracts.card.heroNext/heroLast/heroNoPayments`); у закрытого и
  возвращённого — `PaymentsGlance`: полоса и строка «Последний платёж …»
  (`lastPaidLine`, `noPaymentsYet`), ленты кружков с легендой там больше нет.
  Номер договора и телефоны — без табличных цифр: у Inter `tnum` расширяет дефис
  («А - 000017»). Тест — `payments-flow.test.tsx` «герой договора».
  Раскладка «А1» (студия `docs/prototype/studio/screens/contract-a1.html`, выбор владельца
  12.11.2026): клиент → при просрочке красная карточка долга `OverdueCard`
  (`data-testid="contract-overdue"`: «Просрочено 38 дней», «с 5 октября», сумма `overdueKop`,
  внутри красная кнопка «Принять платёж», вариант `alert`; `t.contracts.card.overdueTitle/overdueSince`)
  → синий герой «Осталось» с «из …» справа, лентой месяцев и строкой «Следующий платёж» →
  без долга синяя кнопка «Принять платёж» в потоке → товар → другие рассрочки → вкладки.
  Так же в приложении магазина (`ContractHero`, `testID="contract-overdue"`; на экране
  «Принять» карточка долга без кнопки). «Последний платёж» — во вкладке «Платежи».
- **Разделы карточки договора (11.11.2026, голос владельца «долг, что взял, когда,
  график, где просрочил — сразу; личное — не вперёд»):** сверху — товар, статус,
  «ФИО · Взял 1 ноября» (`signedOn`, иначе `activatedAt`), «Это не я», герой
  «Осталось». Отметка просрочки — первой во вкладке «График» (пункт «⋯» открывает
  эту вкладку). Ниже — вкладки `TabStrip`/`TabPanel`
  (`apps/web/src/components/ui/tabs.tsx`, шаблон WAI-ARIA Tabs, лента прилипает
  под шапкой): «График» (первая; бейдж — число просроченных платежей; у строки —
  «Просрочка N дн.» от срока до сегодня и «с опозданием N дн.» из `lateDays`
  базы), «Платежи» (`PaymentsList`, сторно в «⋯»), «Товар» (`GoodsTab`: серийный
  номер, «Клиент видел товар»), «Условия» (`TermsTab`: итог, условия рассрочки,
  день платежа, подпись, документы), «Клиент» (`ClientTab`: звонок, буква,
  телефон, паспорт маской, заметка магазина из `GET /v1/org/clients/:id` при
  `clients.view`, поручители со звонком, «Все данные клиента»), «История»
  (`HistoryTab`: журнал, новые сверху). Черновик — без «График»/«Платежи», если
  графика нет. Нижняя панель телефона на `/contracts/:id` и операциях скрыта
  (`CONTRACT_PAGE` в `features/shell/sidebar.tsx`), в мастере `/contracts/new` —
  есть. Тексты — `t.contracts.card.tab*`, `takenOn`, `paidLate`, `overdueDays`.
  Тесты — `payments-flow.test.tsx` «разделы карточки договора»,
  `shell.test.tsx` «внутри договора нижней панели нет».
- **Где:** карточка договора (`PaymentsGlance` в `contract-card-page.tsx`),
  «Сегодня» (`TodayGlance` в `today-page.tsx`), карточка клиента (точки истории
  в «Как платит»), операции E1.9 («было / станет» мини-лентами в
  `operation-page.tsx`, `BeforeAfter` — по ширине блока).
- **Приложения:** `packages/ui-native/src/rasrochka/PaymentRibbon.tsx` (и
  прежние `ProgressLine`, `ScheduleList`, `CountUpMoney`); договор покупателя —
  `apps/client/app/contract/[id]/index.tsx`.
- **Первый взнос у покупателя (11.11.2026, голос владельца «первый взнос должен
  быть показан, в синей плашке слишком много текста»):** в герое договора полоса и
  строка «Оплачено 7 499 ₽ из 83 089 ₽» — со взносом (как в кабинете); строки
  «Осталось N платежей» больше нет, «Последний платёж» — только если был платёж по
  графику (взнос туда не идёт). В «Графике платежей» (договор и `…/schedule.tsx`)
  первая строка — «Первый взнос», «Оплачен», счётчик раздела вместе с ним.
  Взнос — принятые платежи `kind = down_payment` (`downPaid` в
  `apps/client/src/ui/schedule.ts`), строка — проп `down` у `ScheduleRows`
  (`apps/client/src/ui/payment-row.tsx`). Тест — `apps/client/test/screens.test.tsx`
  «первый взнос». Полоса карточки на «Рассрочках» — тоже со взносом: строка договора
  отдаёт `downPaidKop` (принятые `down_payment`, миграция `0054_client_down_paid`,
  `app_client_contract_row`), считает `apps/client/src/ui/installment.tsx`. Тест —
  `apps/api/test/buyer.test.ts` «ждёт меня — первым».
- **Свой вид первого взноса везде (D-103, голос владельца 12.11.2026):** сиреневый.
  Цвет — токены `down` / `downSoft` / `downInk` и `material.down`
  (`packages/tokens`, таблица 09 §2.2), тон `down` (`tones.ts`), статус графика
  `down` — кошелёк и «Взнос» (`packages/rules` `STATUS_LOOK`, `t.status.schedule`).
  Где виден: полоса оплаты — первая часть своим цветом (`ProgressLine` /
  `PaidProgress` / `MoneyHero` проп `downKop`; веб — `ScheduleBar`
  `bg-material-down`); строки графика и платежей — сиреневая плитка даты или
  кошелёк (`PaymentLine` со статусом `down`, `ScheduleList` статус `down`, веб —
  `TimelineRow mark="down"`, `Avatar tone="down"`); строка «Первый взнос» в
  калькуляторе и итогах — сиреневый кошелёк перед словом (`ListRow down`,
  `DownMark`, `InstallmentCalculator`; веб — `DownLabel`
  `apps/web/src/components/ui/down-label.tsx`). Приложения: покупатель (договор,
  «Рассрочки», «Платежи», подтверждение, товар), магазин (`apps/business/src/contract-card.tsx`:
  герой, график, платежи), кабинет (карточка договора, калькулятор, итог мастера).
- **Вторая очередь:** сделана в цикле 11 — см. «Столбики и сравнение с прошлым
  периодом».

## Столбики и сравнение с прошлым периодом (цикл 11, этап 2)

Разбор — `docs/reviews/2026-11-06-dlina-i-nazhatiya.md`; вид и движение — 09 §6.1.

- **Логика (чистые функции, тесты):** `packages/core/src/visual/charts.ts` —
  `bars` (доля от максимума, крошечный столбик виден, пустой — признак; сумма
  столбиков = сумма периодов), `barList` (полоски «кто сколько принял»),
  `agingBar` (полоса возраста долга без пустых частей, ступень по месту группы),
  `periodChange` (+12 % к прошлому периоду; прошлого нет — «new»),
  `sparklinePair` (текущий и прошлый период на одной высоте), `statTile`
  (плитка: число, изменение, мини-график, «мало данных»); `formatRubCompact`
  (`format.ts`, «127 тыс ₽» над столбиком). Тесты — `packages/core/test/visual-second.test.ts`
  (свойства на случайных данных).
- **Веб:** `apps/web/src/components/charts/` — `bars.tsx`, `aging-bar.tsx`,
  `staff-bars.tsx`, `stat-tile.tsx`, `sparkline.tsx` (пунктир прошлых двух недель,
  `changeText`); анимация `bar-grow` (`app.css`).
- **Приложения:** `packages/ui-native/src/rasrochka/Bars.tsx`, `StatTile.tsx`
  (`changeLabel`) — в галерее `/dev/ui` («Столбики и плитки»).
- **API:** `GET /v1/org/today` — `previousDays` (прошлые `sparkDays` дней);
  `GET /v1/org/collections/rows` — список под столбиком.
- **Токены:** `size.bars`, `barsTall`, `agingBar`, `staffBar`, `tileSpark`.
- **Тексты:** `t.visual.change` (слово «процент» не пишем — знак %, это доля
  прихода), `t.visual.bars`, `t.visual.aging`, `t.visual.tile`,
  `t.today.forecast.*` (экран прогноза).
- **Где:** «Сегодня» (мини-график, столбики, полоса, «Итог дня»), экран прогноза,
  обзор админки (плитки).

## Выгрузка для бухгалтера (цикл 11, этап 3, Д-8)

- **Правила:** право `cash.export` (`packages/rules/src/permissions.ts` — те же роли,
  что `CASH.allStaffRoles`, сверка — `rules.test.ts`), месяцы в выборе —
  `CASH.exportMonthsBack` (`payments.ts`).
- **База:** `db/migrations/0043_cash_export_payoff_certificate.sql` —
  `org_cash_export_log` (право и запись `cash.export` в журнал),
  `org_cash_export_buyers` (только ФИО покупателей своих договоров: роль API не
  читает имена из `persons` напрямую).
- **API:** `GET /v1/org/cash/export?month=YYYY-MM` — `apps/api/src/routes/payments.ts`
  (`exportPeriod`, `cashExport`): итоги дня — та же `cashDay`, что «Касса», строки
  платежей и сторно — те же условия `acceptedIn` / `reversedIn`; своей математики
  нет. Книга — `apps/api/src/cash/workbook.ts` (листы: итоги по дням, платежи,
  сторно, списания, договоры; деньги — `rubDecimal` из `packages/core/src/format.ts`,
  даты — день Excel по бизнес-дню). Паспортов нет.
- **Веб:** «Касса» → «Выгрузить за месяц» — `apps/web/src/features/today/cash-export.tsx`
  (`CashExportButton`, `exportMonths`), вызов — `downloadCashMonth` в `api/adapter.ts`.
- **Тесты:** `apps/api/test/cash-export.test.ts` (итоги = «Касса» каждого дня,
  строки сходятся с итогами, без паспорта и чужого магазина, кассиру и продавцу —
  403, журнал), `apps/web/src/features/today/cash-export.test.tsx`,
  `packages/core/test/format-input.test.ts` (`rubDecimal`, свойство).
- **Тексты:** `t.cash.export` (кнопка, окно, листы, колонки, виды списаний),
  `t.api.contracts.exportMonthInvalid`, журнал — `t.domain.auditAction["cash.export"]`.
- **Где ещё:** матрица маршрутов `apps/api/test/support/route-matrix.ts`.

## Справка «Долга нет» (цикл 11, этап 3, Д-8)

- **Правила:** право `contracts.payoffCertificate` (все, кто видит договор: в справке
  нет паспорта), `PAYOFF_CERTIFICATE` (`packages/rules/src/payments.ts`): статусы
  договора, длина и группы кода проверки.
- **База:** `0043` — вид документа `payoff_certificate` и `contract_documents.verify_code`
  (уникален, только у справки; одна справка на договор — уникальный индекс),
  `app_payoff_contract` (магазин — право и свой магазин, покупатель — свой договор;
  незакрытый — `RSC13`), `payoff_certificate_data`, `payoff_certificate_issue`
  (повтор — та же справка; журнал `contract.payoff_certificate` /
  `contract.payoff_certificate_client`; событие договора), `payoff_certificate_check`
  (открытая проверка: магазин, номер, даты — без имени и сумм).
- **API:** `apps/api/src/contracts/payoff.ts` (код Crockford base32 — `newVerifyCode`,
  `formatVerifyCode`, `parseVerifyCode`; `issuePayoffCertificate`), PDF —
  `renderPayoffCertificate` в `apps/api/src/contracts/pdf.ts`; маршруты
  `POST /v1/org/contracts/:id/payoff-certificate` (`routes/contracts.ts`),
  `POST /v1/me/contracts/:id/payoff-certificate` (`routes/buyer.ts`),
  `GET /v1/payoff-certificates/:code` (без входа); адрес страницы проверки на
  справке — настройка `CABINET_URL` (`config.ts`).
- **Веб:** кнопка в карточке закрытого договора — `features/contracts/contract-card-page.tsx`
  (`openPayoffCertificate` в `api/adapter.ts`); страница проверки `/proverka` —
  `features/payoff/check-page.tsx` (`router.tsx`).
- **Приложение покупателя:** плашка на закрытом договоре — `apps/client/app/contract/[id]/index.tsx`
  (`PayoffCertificate`), вызов — `payoffCertificate` в `apps/client/src/api/queries.ts`.
- **Тесты:** `apps/api/test/cash-export.test.ts` (по незакрытому — отказ, одна
  справка, PDF, проверка по коду без имени, покупатель — своя, чужие — 404),
  `apps/web/src/features/today/cash-export.test.tsx` (страница проверки),
  `apps/web/src/features/today/payments-flow.test.tsx` (кнопка в карточке).
- **Тексты:** `t.contracts.payoff` (кнопка, PDF, страница проверки),
  `t.api.contracts.payoffNotClosed`, `payoffNotFound`.

## Вид статусов, иконки, картинки и компоненты лёгкости (цикл 12)

- **Статус → пилюля:** таблица `STATUS_LOOK` — `packages/rules/src/status-look.ts`
  (тон из `packages/tokens/src/tones.ts`, иконка Lucide; списки статусов
  `STATUS_LISTS`); подписи — `t.status` (`packages/texts/src/ru/status.ts`, на
  него ссылаются `t.contracts.status`, `t.domain.orgStatus`, `t.payments.status`,
  `t.buyer.paymentStatus`, `t.native.status`). Рисуют: веб —
  `apps/web/src/components/ui/status-pill.tsx`, приложения —
  `packages/ui-native/src/components/StatusPill.tsx` (`lookOf`).
  **Тесты:** `packages/rules/src/status-look.test.ts` (каждый статус — ровно одна
  пилюля, fast-check), `apps/api/test/rules-sync.test.ts` (каждый статус из схемы
  — в таблице), `apps/web/src/components/ui/lightness.test.tsx`,
  `packages/ui-native/src/components/StatusPill.test.tsx`.
  Поменять цвет или иконку статуса — одна строка в `STATUS_LOOK`; подпись — одна
  строка в `t.status`.
- **Иконки:** карта «раздел / действие → иконка» — `packages/rules/src/icons.ts`
  (`SECTION_ICON`, `ACTION_ICON`, `APP_TAB_ICON`, тип `IconName`). Реестры:
  веб — `apps/web/src/components/ui/icons.ts` (`ICON_BY_NAME`, все иконки веба
  импортируются отсюда) и обёртка `icon.tsx`; приложения —
  `packages/ui-native/src/components/icons.ts` (`ICON_BY_NAME`) и `Icon`.
  Разделы меню берут иконку из `SECTION_ICON` (`apps/web/src/access/sections.ts`).
  **Проверка:** прямой импорт `lucide-react` / `lucide-react-native` вне реестров —
  `scripts/check-sources.mjs` (`pnpm check`).
- **Иллюстрации «Рисунок»** (12.11.2026, вместо объёмных 3D; docs/09 §9.1): пакет
  `packages/illustrations` — `ILLUSTRATIONS` (где какой используется), фигуры
  `src/drawings.ts` (перенос из студии `core/ill.js`, `?ill=ink`), слои и цвета
  `src/ink.ts` (`inkLayers`, `inkPalette` из токенов темы, `INK_CSS` для веба). Рисуют:
  веб — `apps/web/src/components/illustration.tsx` (`<svg>`, CSS-переменные «Неба» и
  «Тетради»), приложения — ui-native `Illustration` / `InkDrawing` (react-native-svg,
  `useTheme().colors`). Где стоят: пустые состояния (`EmptyState`, `StateCard`), экраны
  успеха, вход (кошелёк — покупатель, магазин — кабинет и приложение магазина), «Нет
  связи» (`ErrorState` приложений; в вебе — `ErrorState` без сети), «ничего не нашли»
  (лупа: витрина покупателя, поиск магазина, люди в админке), долг закрыт (подарок).
  Размеры — токены `size.artSmall` / `art` / `artLarge` / `artHero`; «парение» —
  `motion.float` (веб — утилита `float` в `app.css`, приложения — `Float` из
  ui-native; при «уменьшить движение» стоит). Вид товара по названию —
  `goodsArt()` (телефон, ноутбук, ТВ, диван, кровать, наушники, часы,
  фотоаппарат, приставка, авто; не узнали — коробка): товар без фото в
  `ProductPhoto`, `ProductArt`, `ProductCard` и в «Товарах» кабинета. **Тест:**
  `packages/illustrations/src/illustrations.test.ts` (имена = фигуры = описание,
  ≤ 30 штук, фигуры в поле, у каждого контур и акцент, цвета из токенов, подбор по
  названию). Фото до/после — `docs/shots/2026-11-12-ink/`.
- **Компоненты лёгкости** (пары веб / приложения, docs/09 §7.0):
  «Подробнее» — `components/ui/details.tsx` / `Details`; лист снизу —
  `components/ui/bottom-sheet.tsx` / `Sheet`; главная сумма —
  `components/ui/money-hero.tsx` / `MoneyHero` (`CountUpMoney`); пустое состояние
  с картинкой — `components/states/empty-state.tsx` (`art`) / `EmptyState`
  (`art`); экран успеха — `components/ui/success-screen.tsx` / `SuccessScreen`.
  Анимации — CSS `pill-in`, `success-in`, `dialog.sheet` в
  `apps/web/src/styles/app.css`; кит — `motion/reduced-motion.test.tsx`.
- **Витрины:** веб — `/dev/ui` (только демо-сборка,
  `apps/web/src/features/dev/ui-page.tsx`), приложения — `/dev/ui`
  (`packages/ui-native/src/gallery/UiGallery.tsx`, раздел «Главное видно,
  лишнее убрано»).
- **Экраны, упрощённые в цикле 12** (разбор `docs/reviews/2026-11-07-ierarkhiya-ekranov.md`):
  - главная покупателя — `apps/client/app/(tabs)/index.tsx`: при просрочке «К оплате
    сейчас» (`DueNowCard` кита: `MoneyHero` + пилюля + одна кнопка, «Мне трудно» —
    ссылкой), подтверждение договора — тихой кнопкой; строка договора —
    `ContractRow` с пилюлей статуса; тексты `t.buyer.home.remainingAll`,
    `t.buyer.overdue.pill`, `calmLine`. Тест — `apps/client/test/screens.test.tsx`.
  - договор покупателя — `apps/client/app/contract/[id]/index.tsx`: пилюля статуса,
    «К оплате сейчас» при просрочке, товары, цены и PDF — в `Details`.
  - договор у магазина — `apps/web/src/features/contracts/contract-card-page.tsx`:
    `MoneyHero` «Осталось» + пилюля просрочки + следующий платёж; печать и
    напоминание — в «Ещё» (`MoreMenu`); «Сторно» — в «⋯» строки платежа
    (`RowMenu`); товары, поручители, документы, журнал — в `Details`; статус строки
    графика — пилюлей (`ScheduleTable` принимает узлы). Тесты —
    `features/today/payments-flow.test.tsx`, `contracts/operations/operations-flow.test.tsx`.
  - список клиентов — `apps/web/src/features/clients/clients-page.tsx`: долг в
    строке (`debt` из `GET /v1/org/clients`: `apps/api/src/clients/debts.ts`,
    схема `clientDebtSchema` в `packages/contracts/src/clients.ts`), первые
    `LISTS.clientsPreview` строк и «Показать все · N». Карточка —
    `client-card-page.tsx`: `MoneyHero` «Должен в этом магазине» (`debt` из
    `GET /v1/org/clients/:id`), паспорт, адрес, заметка — в `Details`. Тесты —
    `apps/api/test/client-debt.test.ts` (числа как у договора, чужой магазин — 0),
    `features/clients/clients-flow.test.tsx`.
  - экраны успеха — «Договор оформлен» (`contract-new-page.tsx`, `DoneStep`) и
    «Платёж принят» (`features/payments/accept-dialog.tsx`, `Done`).
  - карточка магазина в админке — `features/admin/org-page.tsx`: статус пилюлей
    всегда, «Заблокировать» — в «⋯».
  - пустые состояния с картинкой: «Сегодня», «Касса», «Договоры», «Клиенты»,
    главная покупателя.
  - старые `StatusBadge` (договор) и `OrgStatusBadge` (магазин) рисуют общую
    `StatusPill` — своих таблиц цвета больше нет.

## Проверка всего функционала (09.11.2026): что поправлено

- **Приложение магазина, очередь без сети:** одна очередь на человека и магазин на
  всё приложение (`apps/business/src/outbox.tsx`, `outboxFor`) — вкладки и экран
  «Принять» видят одни записи, «Выйти» не стирает неотправленное. Экраны веба — без
  догрузки по требованию (`asyncRoutes.web: false` в `app.config.ts` магазина и
  покупателя): без сети не белый экран.
- **Демо-Caddy:** `deploy/demo/build.sh` (шаг 6в) ставит `deploy/demo/Caddyfile.demo`
  с проверкой и откатом.
- **Покупатель:** строка графика — сумма к оплате без списанного + «списано …», частичная
  оплата у просроченной (`apps/client/src/ui/schedule.ts`, `ScheduleList`); «Оплачено … из
  …» — из суммы без списанного; «Оформляется в магазине» вместо «Ждёт подтверждения»,
  когда ждут не покупателя; без сводки «Все оплачены», пока договоры только оформляются.
- **Кабинет:** «Пришло» на «Сегодня» — принято − сторно; метка «напоминали сегодня» в
  очереди; «Платёж в месяц» — по действующему
  графику; «Было / станет» — обычный платёж по целым строкам (`openSummary`) и «последний
  …»; причины сторно и списаний — словами (API `reversalText`, выгрузка); `/contracts/new`
  и прогноз без права — «нет доступа» с понятной причиной; фильтр договоров — все статусы;
  `org.required` перечитывает «кто я» (отключённый сотрудник).
- **Админка:** без пустой плашки решения у работающего магазина; «ждёт подтверждения» в
  «Людях» — один раз.

### Товар и шкала оплаты в строках (11.11.2026, просьба владельца)

- **Что видно:** в «С кого начинать», «Ждём сегодня», «Рассрочках» и в договорах карточки
  клиента под именем — товар («Холодильник LG · 3 товара», самый дорогой товар договора и
  всего штук). В ленте «Покупателей» и у клиента (D-156, вместо шкалы «был → срок»): под
  товаром — ближайший платёж («Просрочка 10 дн. · 6 000 ₽» красным, больше месяца —
  плашкой; «Ждём с 14 нояб.» в льготные дни и «Сегодня» — латунью; «Завтра», «Через 3 дня»;
  «Платёж 6 дек.», «Первый платёж …» — тихо), отрезки по платежам (оплаченные — фирменным,
  просроченные — красным, текущий — латунной обводкой, будущие — серые; больше 24 — сплошной
  полосой) с подписью «оплачено 4 из 10» (из тетради — «осталось 6 платежей»), справа остаток.
- **Одно место:** строка рассрочки — `apps/web/src/features/contracts/contract-row.tsx`
  (лента «Покупателей» и карточка клиента); что в ней — `storeContractRow`
  (`packages/views`: `state`, `segments`); товар и отрезки — `components/ui/contract-brief.tsx`
  (`GoodsLine`, `PaySegments`); слоты `sub`, `fact` и `meter` — у общей `ListRow`. Тексты —
  `t.contracts.brief`. Просроченные платежи — `paymentsLate` в `contracts/brief.ts`.
- **Данные:** API `apps/api/src/contracts/brief.ts` (`loadContractBriefs`, один запрос на
  экран): поля `goods` и `lastPaidOn` (последний подтверждённый платёж без первого взноса) в
  `GET /org/contracts` и в строках `GET /org/today`; схема —
  `packages/contracts/src/contract-brief.ts`.
- **Выкладка без падений:** куски сборки прошлого выпуска демо хранит двое суток
  (`deploy/demo/build.sh`), веб при пропавшем куске один раз перезагружает страницу
  (`apps/web/src/lib/stale-build.ts`).

### Меню группами и раздел «Клиенты» (14.11.2026, D-132, голос владельца)

- **Группы меню кабинета:** «Главное» (Сегодня, Заявки, Клиенты, Товары), «Деньги» (Касса,
  Калькулятор, Отчёты), «Настройки» (Варианты рассрочки, Сотрудники); админка — «Платформа».
  Группа и порядок — `menu.group` / `order` в `packages/rules/src/screens/web.ts`, порядок
  групп — `MENU_GROUPS` (`screens/types.ts`), подписи — `t.shell.nav.groups`. Сборка групп —
  `sectionGroups` (`apps/web/src/access/sections.ts`); боковое меню и лист «Все разделы» —
  `NavGroup` / `TileGroup` (`features/shell/sidebar.tsx`). «Главное» — подпись и значки ink,
  названия body; остальные — тише (mute, small). Карта окон показывает группы
  (`packages/site-map`).
- **Нижняя панель телефона:** Сегодня, Заявки, Покупатели + «Ещё» (первые три раздела;
  с D-144 — ровный ряд из 4 вкладок, активная цветом бренда, без подложки).
- Раздел `/contracts` в меню — «Покупатели» (с D-144; до того «Клиенты»,
  `t.sections.contracts.title`), вкладки внутри —
  «Рассрочки» (`t.sections.contracts.tab`) и «Все клиенты» (`/clients`,
  `t.sections.clients.title`). Тесты: `access/sections.test.ts`, `shell/shell.test.tsx`,
  `rules/src/screens/screens.test.ts`.

### «Клиенты» — вкладка «Рассрочек» (11.11.2026, просьба владельца; с 14.11 — D-132 выше)

- В меню (боковом, нижней панели телефона и «Ещё») один пункт раздела; на страницах
  `/contracts` и `/clients` вместо заголовка — крупные вкладки «Рассрочки  Все клиенты» с полоской
  под выбранной. Адреса прежние, закладки не ломаются.
- **Одно место:** `inside: "contracts"` у раздела `clients` (`apps/web/src/access/sections.ts`,
  `isInSection` — пункт родителя подсвечен на адресах вкладки); вкладки — проп `tabs` общей
  `Page` (`components/page.tsx`), список вкладок — `features/contracts/installment-tabs.ts`.

### «Варианты рассрочки» вместо «Условий рассрочки» (11.11.2026, просьба владельца)

- **Название везде:** раздел, кнопки, ошибки API, права («менять варианты рассрочки»),
  калькулятор, мастер договора, товары, админка. Понятие в единственном числе: «вариант
  «Основной»», готовый вариант — «Основной» (демо-сид тоже). «Условия» договора (вкладка
  карточки, «условия не те») — это другое понятие, они не переименованы. Тексты —
  `packages/texts/src/ru/tariffs.ts` и `domain.installment.tariffs*`.
- **Новый вид списка** (`features/tariffs/tariffs-page.tsx`): сверху поле «Посчитать для
  товара за … ₽» пересчитывает все карточки; в карточке — название, метки, «Взнос от … ·
  Для всех товаров» и плитка на каждый срок (платёж в месяц и наценка, самый лёгкий платёж
  выделен, неподходящий срок — пунктиром); «+ Новый вариант» — плиткой в сетке. Размер
  плитки — `--spacing-term-tile` (`apps/web/src/styles/app.css`).
### Приложение покупателя: «Рассрочки» и «Платежи» заново (11.11.2026, просьба владельца)

- **«Рассрочки»** (`apps/client/app/(tabs)/index.tsx`): без просрочки герой — ближайший
  платёж крупно (`NextDueCard`): сумма, чип срока «Через 5 дней» / «Сегодня» / «Срок был …»,
  дата и магазин, в подвале — «Осталось по всем рассрочкам» и сколько рассрочек действует.
  При просрочке — прежний `DueNowCard`. «Мои рассрочки» и «Закрытые» — каждая своей
  карточкой `InstallmentCard`: фото товара (пока нет в API — рисунок вида товара),
  магазин, плитка ближайшего платежа со сроком (просрочка — красная плитка «К оплате
  сейчас»), полоса «Оплачено 2 из 6 платежей · осталось …». Карточки появляются по очереди,
  полосы заливаются за ними.
- **«Платежи»** (`apps/client/app/(tabs)/payments.tsx`): календарь — сегмент «Ближайшие /
  История», внутри месяцы (`MonthGroup`) с итогом справа («К оплате …», «Внесено …» — только
  принятые). Строка — `PaymentLine`: плитка даты в тоне статуса, товар и магазин, сумма и
  срок словом («Просрочка · 3 дня», «Сегодня», «Через 2 дня», «Принято», «Отменён»). В
  истории — чем и как внесено: «Наличные · в магазине».
- **Одно место:** общие куски — в `packages/ui-native/src/rasrochka/`: `Due.tsx`
  (`dueStatus`, `DueText`, `DateTile`), `PaymentCalendar.tsx` (`PaymentLine`, `MonthGroup`,
  `groupByMonth`, `monthTitle`), `PaidProgress.tsx`, `InstallmentCard.tsx`,
  `NextDueCard.tsx`. Перевод ответа API — `apps/client/src/ui/installment.tsx`
  (`Installment`), `apps/client/src/ui/payment-row.tsx` (`PaymentRow`, `DueRow`,
  `ScheduleRows`), `apps/client/src/ui/schedule.ts` (`scheduleLines`, `rowDue`). Та же
  строка платежа — в договоре (график и принятые платежи), на подтверждении договора и в
  «Графике платежей»; та же полоса `PaidProgress` — на герое договора, там же чип срока.
- **Герой договора — лента месяцев (12.11.2026, голос владельца; макет выбран из трёх
  вариантов дизайн-ревью):** покупатель, приложение магазина, кабинет. Под «Осталось» —
  «Оплачено … из …» и лента: по части на взнос и строку графика, подпись месяца под
  частью (больше 8 частей — у взноса, следующего и последнего; больше 24 — сплошная
  полоса). Взнос сиреневый, оплачено голубым (частично — долей), просрочка красная,
  следующий — белой рамкой. Расчёт частей — `paymentRibbon` в
  `packages/core/src/visual/payments.ts` (там же `monthlyKop` и `nextDueRow` — одно правило
  «следующего»: первая незакрытая строка, которую база не считает просроченной, в льготные
  дни — ещё следующая); рисуют `MonthRibbon`
  (`packages/ui-native/src/rasrochka/MonthRibbon.tsx`) и `ScheduleBar` в кабинете. Подвал —
  `HeroDue` (ui-native и кабинет): «Следующий платёж» дата слева, сумма к оплате справа,
  не как в месяц — «в месяц …»; у магазина и в кабинете ещё «Последний платёж». Чипа
  срока («Сегодня») у покупателя больше нет — только чип просрочки. В графике следующий
  выделен: строка на `brand-soft` в рамке `brand`, плитка даты/кружок залиты `brand`,
  пометка «Ждём оплату» (`PaymentLine` проп `next`, `ScheduleList` статус `next`,
  `TimelineRow` в кабинете). Тексты — `t.contracts.card.ribbonDown/heroNextMonthly/awaitingPay`,
  токен — `size.ribbon`. Экраны — `apps/client/app/contract/[id]/index.tsx`,
  `apps/business/src/contract-card.tsx` (`ContractHero`),
  `apps/web/src/features/contracts/contract-card-page.tsx`. Тесты —
  `packages/core/test/visual.test.ts` «лента месяцев», `apps/client/test/screens.test.tsx` «герой».
- **Правила и тексты:** срок — `dueState` и `BUYER_DUE.soonDays` (3 дня) в
  `packages/rules/src/client.ts` (просрочку по-прежнему решает база); итог месяца —
  `sumKop` в `packages/core/src/money.ts`; слова — `t.buyer.due`, `t.buyer.card`,
  `t.buyer.feed` (`monthDue`, `monthPaid`, `installment`, `source`, `how`),
  `t.buyer.home` (`remainingAllLabel`, `activeCount`, `nextWhere`). API не менялся.
### «Товары» карточками, как витрина (11.11.2026, просьба владельца)

- **Что видно:** сетка карточек — фото квадратом (нет фото — картинка вида товара и
  «Добавить фото» у владельца и продавца, «Без фото» у остальных), название в две строки,
  крупно «от 3 100 ₽/мес», под ним срок, взнос и наценка того же варианта (D-054), цена
  тише; метки «Скрыт», «В архиве», «Под заказ», «Нет в наличии» поверх фото. Телефон —
  2 колонки, шире — сколько помещается (на ПК 3–5, колонка не уже `--spacing-product-card`
  13rem). Карточки появляются ступенькой (`row-rise`), на ПК при наведении — лёгкий подъём
  (`lift` в `apps/web/src/styles/app.css`).
- **Вид «Карточки / Список»:** переключатель вверху, выбор запоминается на этом компьютере
  (`localStorage` `rasrochka:products-view`). Список — прежние строки с виртуализацией.
- **Добавление:** первая карточка сетки «+ Добавить товар» (в списке — кнопка сверху)
  открывает быстрое окно `features/products/quick-add-dialog.tsx`: фото, название и цена,
  под ценой «от X ₽ в месяц»; «Сохранить и добавить ещё» оставляет окно для следующего;
  «Заполнить подробно» переносит введённое в черновик полной формы. Не догрузились фото —
  повторное «Сохранить» догружает, второй товар не создаётся.
- **Выбор для действий сразу с несколькими:** на карточке флажок виден при наведении (и с
  клавиатуры) или в режиме «Выбрать»; в режиме выбора нажатие на карточку выбирает её.
  Панель действий (цена, наличие, показ, рассрочка, архив) — прежняя. Правка цены прямо на
  карточке — как в строке, с «Отменить».
- **Файлы:** Excel и фото — одно меню «Загрузить» (из Excel, фото папкой, выгрузка, образец).
  Сетка сама подгружает следующую страницу у конца; без IntersectionObserver — «Показать ещё».
- **Одно место (вид товара):** `apps/web/src/components/ui/product-tile.tsx` —
  `ProductCard` (карточка сетки), `ProductLine` (строка: «Товары» в виде списка и выбор товара
  в калькуляторе и мастере нового договора через `features/calculator/fields.tsx`
  `ProductPicker`), `ProductPhoto`, `ProductThumb`, `productTags`. Тексты —
  `t.products.card`, `t.products.view`, `t.products.quickAdd`, `t.products.more.upload`.
- **Не переведено на общую строку:** список товаров особых условий
  (`features/tariffs/tariff-products.tsx`) — там данные `TariffProduct` без фото и метки
  «вне границ цены»; раздел меняет другой агент.

### «Отчёты» — аналитика магазина (11.11.2026, просьба владельца)

- **Экран** `/reports` (`apps/web/src/features/reports/reports-page.tsx`; кнопка «Отчёты» в
  шапке «Сегодня» и пункт меню): плитки «Должны всего» (рассрочек, клиентов), «Просрочено»
  (доля долга, договоров), «Платят вовремя» (за 90 дней), «Собрали по графику» — оплачено по
  платежам со сроком с 1-го по вчера из их суммы, строкой ниже «Пришло с 1-го: платежи, взносы»
  (`monthToDate` ответа, разбор «Сейфа» 5а, 16.11.2026); «Поступления по месяцам» — пришло против графика за полгода (контур
  и заливка, легенда); «Как платят» — вовремя / с опозданием / ещё не оплачено и возраст
  долга; «Новые рассрочки» по месяцам; «Сотрудники · месяц» — кто сколько принял и оформил.
- **Месяц в «Сейфе» (этап 8, 16.11.2026; макет `ux2/smes/6-report`):** сверху пять ответов —
  «Собрали по графику» (с людьми: не оплатил / внесено / оплачен, первые
  `COLLECTIONS.reportPeopleShown`), «Пришло в <месяце>» (платежи + взносы), «Просрочено» по
  срокам до 2 недель · 15–30 дней · больше месяца с именами (`COLLECTIONS.reportOverdueBuckets`),
  «Ждём до <конца месяца>» (из них — у людей с просрочкой), «Должны магазину» (выдано, в
  рассрочку по новым, закрыто). Вид — `features/reports/month-report.tsx`; ответ API —
  `monthToDate.people/closedContracts/newFinancedKop`, `restOfMonth`, `overduePeople`; имена —
  функция базы `org_report_names` (миграция 0082). Плиток прежнего верха и второй шкалы
  «возраст долга» в «Как платят» больше нет.
- **API** `GET /org/reports` (`apps/api/src/routes/reports.ts`, схема
  `packages/contracts/src/reports.ts`, тест `apps/api/test/reports.test.ts`): один ответ на
  экран; возраст долга — `public.org_collections()`, как у прогноза; «вовремя» — день оплаты
  по `paidDaySql`, как у букв клиента. Длины периодов — `COLLECTIONS.reportMonths`,
  `reportOnTimeDays` (`packages/rules`).
- **Права:** `reports.view` — владелец, продавец, наблюдатель (раньше «все»): портфель и работа
  сотрудников кассиру не показываем. Тексты — `t.reports`.

### Экран рассрочки, очередь должников, возраст долга, поиск по паспорту (11.11.2026, замечания владельца)

- **Экран рассрочки** (`apps/web/src/features/contracts/contract-card-page.tsx`): шапка — имя
  клиента крупно (ссылка на карточку клиента), знак, звонок; под ним товар со статусом и датой;
  номер договора — тихо сверху. `OtherContracts` — другие рассрочки клиента карточками в ряд
  (список договоров с `personId`, без черновиков и отменённых) и «Все рассрочки клиента».
  Лента графика — взнос первой строкой, у платежей номер в кружке; «Оплачено» и полоса героя
  считают взнос; у следующего платежа — «2-й из 6», последний-взнос подписан «взнос».
  Вкладки: «Платежи» (график + «Принятые деньги» со сторно), «Товар и условия», «Клиент»,
  «История». Тексты — `t.contracts.card` (`tab`, `others`, `planSummary`, `seqOf`…).
- **«С кого начинать»** (`features/today/today-page.tsx`, `DueRow`): справа — просроченная
  сумма с подписью «просрочено», фактами — дни, «платил …» / «ни разу не платил», весь долг
  (если больше просроченного). Тексты — `t.today.overdueAmount`, `paidSince`, `debtTotal`.
- **Возраст долга** (`components/charts/aging-bar.tsx`): лесенка строк, заливка — доля долга,
  анимация `aging-pour` и `aging-row` (`styles/app.css`), самая давняя группа штрихована
  (`aging-hatch`), под лесенкой — её доля (`t.today.aging.oldShare`).
- **Списки:** строка рассрочки начинается с картинки товара (`GoodsThumb` в
  `features/contracts/contract-row.tsx`; плитка всегда спокойная, при просрочке — красная
  точка в углу, 17.11.2026) — не путается с клиентом. Под отрезками — «оплачено N из M» и
  красным «просрочено K» (`PaySegments.lateNote`, `t.contracts.brief.lateOf`), под суммой
  справа видна подпись «осталось» / «итого».
- **«Не оформлять»:** знак ⊘ — `apps/web/src/components/ui/stop-sign.tsx`,
  `packages/ui-native/src/components/StopSign.tsx`; тон `stop` — цвета опасности.
- **Поиск по паспорту:** серия и номер целиком (10 цифр, пробелы и «№» можно) в «Клиентах» и
  «Рассрочках». API считает HMAC (`passportQuery` в `apps/api/src/crypto/passport.ts`),
  функции `org_client_list` / `org_contract_list` принимают `p_passport_hash` (миграция 0049).
  По части номера не ищем: в базе только хэш. Тесты — `apps/api/test/clients.test.ts`,
  `contracts.test.ts`.

## Тема оформления «Небо» / «Тетрадь» (D-104, 12.11.2026)

- **Что:** две светлые темы на выбор человека вместо светлой и тёмной; по умолчанию «Небо».
  Тёмный режим телефона и браузера вид не меняет.
- **Токены:** `packages/tokens/src/colors.ts` (`colors.nebo`, `colors.tetrad`, `THEMES`;
  цвета героя — `material*`, контур — `line`, сдвинутая тень — `offset`),
  `depth.ts` (`depth.card/raised/button`, `edge` — толщина контура), `material.ts`
  (геометрия и глубина героя). Таблица — 09 §2.2–2.3, тест контраста — обе темы.
- **Приложения:** `ThemeProvider` (`mode` = тема), `useDepth` (тень и контур),
  `MaterialCard`, `Button` (контур и тень в «Тетради»), `Sheet`. Переключатель — профиль
  клиента (`apps/client/app/(tabs)/profile.tsx`) и «Ещё» магазина
  (`apps/business/app/(tabs)/more.tsx`), выбор хранится в `prefs` под ключом `theme`.
- **Кабинет:** `apps/web/src/lib/theme.ts` (`data-theme="tetrad"` на `<html>`, ключ
  `rasrochka.theme`), `public/theme-init.js` (до первой отрисовки), переключатель —
  `components/theme-switch.tsx` и меню пользователя в `features/shell/sidebar.tsx`;
  карточки, кнопки и герой — `styles/app.css` (`--edge-width`, `--shadow-button`).
- **Сайт:** только «Небо» (`color-scheme: light`).
- **Тексты:** `t.states.theme.nebo/tetrad`.

## Дизайн «Премиум» возвращён (D-143, 15.11.2026)

- **Что:** вместо «Строгого» (D-127) снова «Премиум» D-104 во всех окнах: темы «Небо» /
  «Тетрадь» с переключателем, мягкие карточки, круглые аватары с кольцом оплаты, Inter,
  бренд `#1570A8`. Сохранённые «light»/«dark» читаются как «Небо».
- **Токены:** `packages/tokens` — как до D-127, плюс `size.artMaterial` (84, рисунок на плашке).
- **Рисунки:** `packages/illustrations/src/ink.ts` — контур цветной (`brandSoftInk`), на плашке —
  `inkPaletteOnMaterial`; `Illustration onMaterial` в `packages/ui-native`.
- **Рисунок на главной плашке покупателя:** `MoneyHero art` → `NextDueCard art` →
  `apps/client/src/home/blocks.tsx` (`goodsArt` по названию договора ближайшего платежа).
- **Виджет iOS:** цвета «Неба» (`apps/client/src/widget/swift.ts` → `targets/widget/Generated.swift`,
  `expo-target.config.js`), подпись без капители (`PaymentWidget.swift`).
- **Осталось от «Строгого»:** графики по `docs/prototype/studio/CHARTS.md` — `features/today/board.tsx`
  кабинета (полоса к плану, долг одной полосой, метка срока, прогноз столбцами) и лента платежей
  `PaidProgress` в карточке рассрочки покупателя.

## Тема «Сейф» веб-кабинета и меню из 4 вкладок (D-144, 15.11.2026)

- **Что:** третья, тёмная тема «Сейф» (прототип «Ночной сейф · Люди · Смесь v2»,
  `docs/prototype/redesign-20261115/ux2/smes`) — только у веба. Кабинет без сохранённого
  выбора — «Сейф», админка и открытые страницы (`/photo`, `/proverka`) — «Небо»;
  выбор «Сейф · Небо · Тетрадь» запоминается и действует везде. Латунь — бренд (кнопки,
  активная вкладка, фокус), коралл — просрочка, шалфей — «оплачено вовремя», янтарь — «ждёт».
- **Токены:** `packages/tokens/src/colors.ts` — `webColors.seyf`, `WEB_THEMES`,
  `WebThemeName` (`ThemeName` приложений не расширен); новые токены `good`, `goodSoft`,
  `goodInk` (тон `good`; в светлых темах = бренд); глубина — `depth.ts`, `material.ts`
  (ключ `seyf`); CSS — `buildWebThemesCss()` в `css.ts`, подключает
  `apps/web/vite.config.ts`. Таблица — 09 §2.2 (колонка «Сейф»), контраст — тот же тест.
- **Веб:** `apps/web/src/lib/theme.ts` (`defaultTheme(pathname)`, `syncThemeWithPath`),
  `public/theme-init.js` (то же правило до отрисовки, сверяет `lib/theme.test.ts`),
  корень маршрутов `ThemedRoot` (`router.tsx`) — тема следует за адресом;
  переключатель — `THEME_OPTIONS` в `components/theme-switch.tsx`.
- **Меню телефона:** `MobileBars` в `features/shell/sidebar.tsx` — «Сегодня · Заявки ·
  Покупатели · Ещё», счётчик заявок у значка; тест — `shell.test.tsx`.
- **Тексты:** `t.states.theme.seyf`, `t.sections.contracts.title` = «Покупатели».

## Тема «Сейф · день» веб-кабинета (D-147 … D-154, D-155, 16.11.2026)

- **Что:** светлая тема «Графит» (D-153): холст светло-серый `#F4F4F2`, карточки белые с
  тонким контуром без тени, плашки внутри — `#F5F5F3`, текст `#0E0F0C` / `#5E5E5A`. Всё главное —
  графит `#1C1C1A`: герой-плашка с белой суммой и полосой, главная кнопка с белым текстом,
  ссылки, активная вкладка. Просрочка — бордо: карточки стопки «Просрочено» и панели с тоном
  `danger` (карточка покупателя: «Давать ли ещё», «Получить сейчас») — тёмный градиент
  `#6E1631`→`#3F0A1B`, белые текст и суммы, тёмные плитки. «Оплачено» —
  бутылочный зелёный `#1E5B43`; круг «Уже заплатили» на «Сегодня» — сплошной зелёный с белой
  галочкой (во всех темах: `bg-tone-good text-on-brand`). «Ждёт», «с опозданием», «внесено» и
  предупреждения — латунь (D-155), взнос — серый, карточка «Ждут подписи» белая. Просрочка —
  тёмное бордо «Вино и серебро»: внутри только белое, «Принять» — белая кнопка с бордовым текстом.
  В переключателе «День» (`Сейф · День · Небо · Тетрадь`), по умолчанию — «Сейф».
- **Где:** `webColors.seyfDay` (`packages/tokens/src/colors.ts`), тени — `depth.ts`,
  `material.ts`; тёмная просрочка — `packages/tokens/src/late.ts` (`lateInverse`,
  `lateInverseCss`, проверка — `late.test.ts`); CSS — `buildWebThemesCss()`
  (`:root[data-theme="seyfDay"]` и блок просрочки); таблица — 09 §2.2 (колонка «Сейф · день»),
  контраст — `contrast.test.ts` (пары `stackLate` в теме с тёмной просрочкой пропускаются через
  `except`); веб — `public/theme-init.js`, `lib/theme.ts`; текст — `t.states.theme.seyfDay`;
  круг «Уже заплатили» — `features/today/today-page.tsx`.
  Снимки — `docs/shots/2026-11-15-seyf/den/`.

## Логотип магазина (фаза 3, E3.1, D-128, 14.11.2026)

Владелец ставит квадратный логотип в кабинете; покупатель видит его на
витрине магазина, в товаре, в плитке ленты и в превью ссылок. Нет — инициалы.

- **Правила:** `STORE_LOGO` в `packages/rules/src/marketplace.ts` (сторона 512,
  границы 96–1024, вес 400 КБ, допуск квадрата); право `org.showcase` (владелец)
  в `permissions.ts`.
- **База:** `db/migrations/0070_store_logo.sql` — `app_org_logo` (какой логотип
  показать: файл не удалён), `orgs_logo_guard` (только свой файл каталога,
  картинка); `logoFileId` / `storeLogoFileId` в `client_catalog`,
  `client_catalog_product`, `client_catalog_store`, `client_favorites`,
  `public_share_product`, `public_share_store`.
- **API:** `apps/api/src/routes/showcase.ts` — `GET /v1/org/showcase`,
  `PUT /v1/org/showcase/logo`, `DELETE /v1/org/showcase/logo`; проверка —
  `checkLogo` (тип `sniffImage`, размер `files/image-size.ts`); файл —
  `insertCatalogFiles` (`files/product-photo.ts`, общий с фото товаров).
  Ссылки покупателю — `logoUrl` / `storeLogoUrl` (`routes/catalog.ts`), превью —
  `routes/share.ts`. Тесты — `test/store-logo.test.ts`, `src/files/image-size.test.ts`.
- **Кабинет:** `apps/web/src/features/shell/store-showcase.tsx` (лист из меню у
  имени), обрезка — `resizeLogo` в `features/products/photos.ts`.
- **Приложение:** `StoreLogo` (`packages/ui-native/src/components/StoreLogo.tsx`) —
  шапка витрины `app/store/[id].tsx`, строка магазина в `app/product/[id].tsx`,
  значок у имени в `ProductCard` (`src/catalog/grid.tsx`).
- **Тексты:** `t.org.showcase`, `t.api.logo`.

## Проверка витрины площадкой (фаза 3, E3.3, D-129, 14.11.2026)

Новые и изменённые товары и логотипы — в очереди админки; отклонённый товар
не виден покупателю, причину видит магазин; новый магазин — первые 20 товаров
только после одобрения.

- **Правила:** `MODERATION` в `packages/rules/src/marketplace.ts` (`trustedAfter`,
  `queueLimit`, переходы `next`), право `showcase.moderate` в `permissions.ts`
  (в базу — через `sqlRules`).
- **База:** `db/migrations/0071_showcase_moderation.sql` — `app_listing_shown`
  (одно правило показа), `products_guard` (новый — на проверку, магазин показ не
  меняет), `products_photo_recheck`, `orgs.showcase_trusted`,
  `orgs.logo_pending_file_id`, `orgs.logo_note`, `orgs_showcase_guard`,
  `admin_product_moderate`, `admin_logo_moderate`, `admin_moderation_queue`.
  Правки ревью — `0073_showcase_review_fixes.sql`: решение о том, что видел
  модератор (`seenAt` = `updatedAt` товара, `fileId` логотипа; иначе 409),
  перенос и замена файла фото — снова на проверку, файл каталога не подменить
  (`files_catalog_guard`), фото в «Моих заявках» и `file_on_storefront` — по
  `app_listing_shown`, очередь — только магазины с включённой витриной; загрузка
  и удаление логотипа — в журнале (`org.logo_upload`, `org.logo_remove`).
- **API:** `apps/api/src/routes/moderation.ts` — `GET /v1/admin/moderation`,
  `POST /v1/admin/moderation/products/:id`, `POST /v1/admin/moderation/logos/:id`;
  в товаре кабинета — `moderation { status, reason }` (`routes/products.ts`);
  в `GET /v1/org/showcase` — `pendingLogoUrl`, `logoReason`. Тесты —
  `test/moderation.test.ts`.
- **Админка:** `apps/web/src/features/admin/moderation-page.tsx` (окно
  `admin-moderation`), причина — `ReasonDialog` из `org-page.tsx`; тест —
  `moderation-flow.test.tsx`.
- **Кабинет:** метка «Отклонён площадкой» — `productTags`
  (`components/ui/product-tile.tsx`), причина — `product-editor.tsx`, логотип на
  проверке — `features/shell/store-showcase.tsx`.
- **Тексты:** `t.admin.moderation`, `t.api.moderation`, `t.products.editor.moderation*`,
  `t.org.showcase.pending/rejected`, журнал — `t.domain.auditAction` (`product.*`,
  `org.logo_*`, `org.showcase_trusted`).

## Флаг витрины «Товары» (фаза 3, E3.11, D-130, 14.11.2026)

Витрину выключают в окружении (без новой сборки приложения) и для отдельного
магазина (площадка).

- **Окружение:** `MARKETPLACE_ENABLED` (`apps/api/src/config.ts`, `.env.example`);
  хук `requireMarketplace` (`apps/api/src/http/marketplace.ts`) — `routes/catalog.ts`
  целиком, `POST /v1/buyer/requests`; `/p/`, `/s/` — `routes/share.ts`;
  `features.marketplace` в `GET /v1/me` (`routes/me.ts`).
- **Приложение:** `useMarketplaceOn` (`apps/client/src/api/queries.ts`), вкладки
  `MARKETPLACE_TABS` (`packages/rules/src/marketplace.ts`) прячут
  `app/(tabs)/_layout.tsx` и `_layout.web.tsx`.
- **Магазин:** `orgs.is_listed` — `db/migrations/0072_marketplace_flag.sql`
  (`admin_org_showcase`, `o.is_listed` в функциях витрины, заявки и ссылок);
  `POST /v1/admin/orgs/:id/showcase` (`routes/moderation.ts`), `showcase` в карточке
  магазина админки (`routes/admin.ts`, `features/admin/org-page.tsx`
  `ShowcaseFlag`), `listed` в `GET /v1/org/showcase` и предупреждение в
  `features/shell/store-showcase.tsx`.
- **Тесты:** `apps/api/test/marketplace-flag.test.ts`,
  `apps/web/src/features/admin/moderation-flow.test.tsx`.


## Онлайн-оплата взноса через ЮKassa магазина (фаза 4, п. 1, D-135, 14.11.2026)

Покупатель платит взнос в приложении (карта, СБП) — деньги сразу на счёт
магазина в ЮKassa, платёж сам ложится в график тем же разнесением, что касса.

- **База:** `db/migrations/0077_online_pay.sql` — `org_online_pay` (ключ
  шифртекстом), `online_payments` (попытки), функции `org_online_pay_set/disable`,
  `client_online_pay_start/set/available`, `online_pay_find/prepare/apply/cancel/pending`
  (поверхность `system`).
- **API:** `apps/api/src/online-pay/` — `PaymentProvider` (`provider.ts`), ЮKassa
  (`yookassa.ts`, адреса уведомлений), выдуманный (`fake.ts`, `ONLINE_PAY_FAKE=1`),
  сервис (`service.ts`: старт, проверка у провайдера, проведение, чек, сверка);
  маршруты `routes/online-pay.ts`; разнесение — общее с кассой
  `apps/api/src/payments/state.ts`; сверка раз в 10 минут — `server.ts`.
- **Правила и тексты:** `packages/rules/src/online-pay.ts` (`ONLINE_PAY`), права
  `org.onlinePay` (владелец), `client.contracts.pay` (покупатель);
  `t.onlinePay` (`packages/texts/src/ru/online-pay.ts`), способ «Онлайн» —
  `t.payments.method.online`.
- **Кабинет:** меню у имени → «Онлайн-оплата» —
  `apps/web/src/features/shell/store-online-pay.tsx`; знак онлайн-платежа в
  договоре — `contract-card-page.tsx` (`METHOD_ICON.online`); подсказка в сторно —
  `features/payments/reverse-dialog.tsx`; в «Кассе» — строка способа «Онлайн».
- **Приложение покупателя:** «Оплатить» и статус после возврата —
  `apps/client/src/pay/online-pay.tsx`, в договоре `app/contract/[id]/index.tsx`
  (`?pay=<id>`).
- **Демо:** «Электроника» подключена в демо-режиме (`scripts/demo-seed.ts`),
  страница «Оплатить (демо)» — `GET /v1/online-pay/demo/:id`.
- **Тесты:** `apps/api/test/online-pay.test.ts`,
  `apps/web/src/features/shell/store-online-pay.test.tsx`,
  `apps/client/test/screens.test.tsx` («договор: онлайн-оплата»).
