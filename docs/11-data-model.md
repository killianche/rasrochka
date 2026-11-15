# 11. Модель данных

> Источник истины — [`spec/schema.sql`](spec/schema.sql) (PostgreSQL 17, 46 таблиц).
> Он проверяется на живой базе: `bash docs/spec/verify-schema.sh` — 36 сценариев
> (инварианты цены, изоляция магазинов во всех таблицах с `org_id`/`contract_id`,
> запись в договор только магазином, права клиента и админки, неизменяемость журнала,
> цепочка хэшей журнала договора, мурабаха только после закупки и приёмки
> сотрудником компании, классификация просрочки только с причиной, формы
> тарифов, шариатский профиль магазина).
> При реализации схема переносится в миграции Drizzle **1:1**, а сценарии
> проверки — в интеграционные тесты API.

## 1. Карта сущностей

```mermaid
erDiagram
    users ||--o| persons : "входит как клиент"
    users ||--o{ org_members : "работает в"
    orgs ||--o{ org_members : ""
    orgs ||--o{ org_branches : ""
    orgs ||--o{ tariffs : ""
    orgs ||--o{ org_clients : "карточки клиентов"
    persons ||--o{ org_clients : ""
    persons ||--o{ person_phones : ""
    orgs ||--o{ contracts : ""
    persons ||--o{ contracts : "покупатель"
    contracts ||--o{ contract_items : "товары"
    contracts ||--o{ contract_guarantors : ""
    persons ||--o{ contract_guarantors : "поручитель"
    contracts ||--o{ installments : "график"
    contracts ||--o{ payments : ""
    payments ||--o{ payment_allocations : ""
    installments ||--o{ payment_allocations : ""
    contracts ||--o{ contract_events : "журнал"
    contracts ||--o{ contract_adjustments : "скидки/возвраты"
    contracts ||--o{ reviews : "отзывы в обе стороны"
    persons ||--|| person_scores : "рейтинг"
    orgs ||--o{ lookup_grants : "запросы истории"
    orgs ||--o{ products : "маркетплейс"
    users ||--o{ applications : "заявки"
```

## 2. Группы таблиц

| Группа | Таблицы | Комментарий |
|---|---|---|
| Вход | `users`, `sessions`, `devices`, `otp_codes` | Один `user` на телефон — и для клиентского, и для бизнес-приложения |
| Люди | `persons`, `person_phones` | Глобальны. Паспорт зашифрован (`passport_enc`), для дублей — `passport_hash` |
| Магазины | `orgs`, `org_branches`, `org_members`, `org_clients`, `lookup_grants` | `org_clients` — карточка человека у конкретного магазина; `orgs.sharia_profile` (`shafii` по умолчанию / `aaoifi` / `dum_chr_2026`), `sharia_advisor`, `sharia_certificate` — D-042 |
| Условия | `tariffs` | Снимок тарифа копируется в договор; режимы наценки `table` / `per_month` / `linear` / `price_ranges` / `fixed`, `min_markup`, `guarantor_rules`, `eligibility` ([04 §3](04-installments-engine.md)); `charity_penalty` — только профиль AAOIFI (триггер) |
| Договоры | `contracts`, `contract_items`, `contract_guarantors`, `contract_documents`, `contract_signatures`, `installments`, `contract_adjustments`, `contract_events`, `payment_promises` | Ядро; `contracts.deal_type` — продажа своего товара или мурабаха; `delinquency_status` — трудности / форс-мажор / злостная |
| Исламские правила | `murabaha_purchases`, `hardship_requests`, `charity_ledger` | Закупка компанией до договора; заявления «трудно платить»; садака-фонд отдельно от долга |
| Деньги | `payments`, `payment_allocations` | Платёж не удаляется — только сторно |
| Доверие | `person_scores`, `person_score_history`, `reviews`, `review_disputes` | Рейтинг (0062, D-117): считает база (`app_rating_facts` → `app_rating_score`), причины — кодами в jsonb; пересчёт — отложенный триггер на `contracts` и ночной шаг; история — строка при изменении, 36 мес.; у роли API прав нет: покупателю — `client_trust()`, магазину — только уровень в `org_history_summary` |
| Уведомления | `notification_templates`, `notifications`, `notification_prefs` | — |
| Маркетплейс | `products`, `product_photos`, `favorites`, `applications`, `categories` | Фаза 3 |

Поручители (0064, D-120): `contract_guarantors.status` — `invited` → `confirmed` / `declined` (`paper` — старые записи фазы 1); согласие — `confirmed_at`, `decided_at`, `consent_version`, `answer_ip`, `document_sha256` (хэш PDF; та же подпись — в `contract_signatures`, роль `guarantor`, способ `in_app`). Триггер `contracts_guarantor_gate`: «на подписи» — не меньше `guarantorsRequired` снимка тарифа, «действует» — все поручители согласились. Поручитель читает договор только функциями `client_guarantees` / `client_guarantee`, не под RLS.
| Платформа | `plans`, `subscriptions`, `usage_counters`, `imports`, `audit_log`, `files`, `cities` (`holidays` удалена в 0079, D-141) | — |

## 3. Ключевые решения

1. **Деньги — `bigint` копейки.** Проценты — `int` базисные пункты.
2. **Инварианты в базе, а не только в коде.** `CHECK` на договоре:
   `financed = cash − down`, `total = cash + markup`,
   `installments_total = total − down`, `remaining = installments_total − paid − waived`.
   Триггер `contracts_price_guard` запрещает увеличивать стоимость после подписания.
3. **Подписанные цифры договора не меняются.** Скидки, прощение и возвраты —
   это `contract_adjustments` + `installments.waived_amount`. История честная:
   видно, что было подписано и что потом списали.
4. **Реструктуризация = новая версия графика.** Старые неоплаченные строки
   `installments` получают `is_active = false`, новые — `version + 1`.
   Оплаченные строки и разнесения платежей остаются нетронутыми.
5. **Денормализация для скорости.** `contracts.paid_total / remaining_total /
   overdue_* / next_due_*` пересчитываются в той же транзакции, что и платёж,
   плюс ночной задачей. Списки «Сегодня» и «Просрочка» читают только `contracts`
   по индексам, без агрегатов.
6. **Журналы только на добавление.** `contract_events`, `audit_log` — триггер
   запрещает `UPDATE`/`DELETE`. У `contract_events` ещё и **цепочка хэшей**:
   каждая запись хранит `prev_hash` и `hash`, считает их триггер базы — подмену
   записи задним числом видно.
6а. **Офлайн-платежи.** `payments.device_recorded_at` — когда продавец принял
   деньги на устройстве без сети; `idempotency_key` создаётся на устройстве,
   повторная отправка из очереди не задваивает платёж.
7. **Перечисления — `text` + `CHECK`.** Добавить значение — одна миграция, без
   `ALTER TYPE`.
8. **Идемпотентность платежей.** `payments.idempotency_key unique`.
9. **Номер договора** — человекочитаемый, уникален внутри магазина
   (`А-000123`), генерируется счётчиком магазина в транзакции.

## 4. Изоляция данных (RLS)

Каждый запрос API выполняется в транзакции, которая сначала выставляет
контекст:

```sql
select set_config('app.user_id', $1, true),
       set_config('app.org_id',  $2, true),   -- пусто для клиента
       set_config('app.surface', $3, true);   -- business | client | admin
```

- API ходит в базу ролью `app_api` **без** `BYPASSRLS`. Фоновые задачи
  (уведомления, пересчёт рейтинга) — ролью `app_system` с `BYPASSRLS`.
- Политики: магазин видит только `org_id = app_org()`; клиент — договоры, где он
  покупатель или поручитель; клиент может вставить платёж только как
  `client_report / pending`.
- **Забыли выставить контекст → пустой ответ, а не все данные** (проверено
  сценарием).
- RLS — вторая линия обороны. Первая — проверка прав в коде маршрута
  (роль сотрудника → разрешение, см. [03-product-spec.md](03-product-spec.md) §2).

## 5. Глобальные данные о людях

Один человек — у многих магазинов. С миграции `0012_person_lookup` (Б-3,
D-072) `persons` и `person_phones` под RLS: человек видит себя, магазин — только
своих клиентов (`org_clients`), админка — всех; писать напрямую роль API не
может, вписать себе чужого человека в `org_clients` — тоже (политики без
INSERT). «Есть ли человек с этим телефоном» — только функция
`find_person_by_phone` (лимиты в день на магазин и на человека, аудит, наружу
«Имя Ф.», id — только своего клиента). Остальной доступ — **только через
функции API**, которые проверяют:

- магазин имеет карточку `org_clients` для этого человека (свой клиент) — видит
  ФИО, телефоны и паспорт, который сам ввёл;
- для **истории** на платформе нужен действующий `lookup_grants`
  (согласие клиента), иначе — только «есть такой человек». С 0061 (E2.1,
  D-116) запрос и согласие пишут только функции (`org_history_request`,
  `client_lookup_answer`, `org_history_code_confirm`), у записи — срок ответа
  и версия текста согласия; открытая сводка — `history_views` (сотрудник,
  24 ч, водяной знак), роль API её не читает;
- **QR клиента** (0067, E2.8, D-123): `client_qr_tokens` (sha256 кода, 90 с,
  одноразовый) и `client_qr_scans` (попытки скана) — роль API не читает,
  только функции `client_qr_issue`, `client_qr_status`, `org_client_qr_scan`;
  скан находит только своего клиента (`org_clients`), чужому — ничего;
- каждый просмотр истории и документов → `audit_log`.

## 6. Объёмы и индексы

Ориентир на 2 года: 300 магазинов × 1 000 договоров = 300 тыс. договоров,
~3 млн плановых платежей, ~3 млн платежей, ~20 млн уведомлений. Для PostgreSQL
на одном сервере это немного. Критичные индексы уже в схеме:

- `contracts (org_id, status, next_due_date)` — экран «Сегодня»;
- `contracts (org_id, overdue_days desc) where active and overdue_days > 0` — «Просрочка»;
- `installments (due_date) where active and open` — ночной план напоминаний;
- `notifications (status, scheduled_for) where queued` — очередь отправки;
- `persons` trigram по `norm_name(ФИО)` (ингушская палочка «Ӏ» и её замены «I», «1», «l» — одна буква, «ё» → «е»; код поиска вызывает ту же функцию), `person_phones (phone)` — поиск клиента;
- `products` GIN по `tsvector` (russian) — поиск в маркетплейсе.

`notifications` и `audit_log` — кандидаты на партиционирование по месяцам,
когда перевалят за 50 млн строк. До этого не усложняем.
