# 12. API: соглашения и перечень маршрутов

> Точные схемы запросов и ответов живут в коде (`packages/contracts`, zod) и
> публикуются как OpenAPI. Здесь — соглашения и полный перечень маршрутов, чтобы
> реализацию можно было резать на задачи.

## 1. Соглашения

| Тема | Правило |
|---|---|
| Базовый путь | `https://api.<домен>/v1` |
| Формат | JSON, `camelCase` в API (`snake_case` только в БД) |
| Деньги | Целые **копейки** (`amountKop: 710000`), валюта всегда RUB, отдельного поля нет |
| Даты | Бизнес-даты — `YYYY-MM-DD`; метки времени — ISO 8601 с зоной |
| Идентификаторы | UUID (v7), человекочитаемые номера — отдельным полем (`number`) |
| Пагинация | Курсорная: `?cursor=…&limit=30` → `{ items, nextCursor }` |
| Ошибки | `{ error: { code: 'payment.exceeds_remaining', message: 'Сумма больше остатка', details } }`; `code` стабилен, `message` — для показа |
| Идемпотентность | Все создающие операции с деньгами — заголовок `Idempotency-Key: <uuid>`; ключ создаёт устройство, поэтому повтор из офлайн-очереди безопасен |
| Офлайн-платежи | Тот же `POST /contracts/:id/payments` + поле `deviceRecordedAt`; если к моменту синхронизации платёж больше остатка — 409 и платёж в `pending` «разобрать вручную», а не потеря |
| Версии | Ломающее изменение = новый `/v2/…` для этого маршрута; `/v1` живёт, пока есть старые сборки |
| Аутентификация | `Authorization: Bearer <access JWT>`; refresh — отдельным маршрутом |
| Контекст магазина | Из токена (`org_id`); сменить магазин — `POST /auth/switch-org` |
| Права | Маршрут объявляет действие из матрицы `packages/rules` (`config.action`), проверка — до чтения тела (роль по матрице, статус магазина по `ORG_ACTION_NEEDS`); отказ по роли — 403 `org.role_forbidden` / `admin.role_forbidden`, `details.action`, текст из матрицы (D-073). Тексты `message` — каталог `packages/texts` (`t.api`) |
| Лимиты | 429 + `Retry-After`; OTP — отдельные лимиты |
| Реальное время | `GET /v1/events` (SSE): `payment.reported`, `contract.confirmed`, `application.new`… |

## 2. Вход (все приложения)

| Метод | Путь | Назначение |
|---|---|---|
| POST | `/auth/otp/start` | Начать вход: обратный звонок или SMS. Ответ — способ и время жизни |
| POST | `/auth/otp/verify` | Код → access + refresh, флаг «нужна привязка личности» |
| POST | `/auth/refresh` | Ротация refresh |
| POST | `/auth/logout` | Отозвать сессию |
| GET / PATCH | `/me` | Профиль, магазины и роли, флаги функций; PATCH — имя для напоминаний (`displayName`, D-048) |
| POST | `/me/devices` | Регистрация push-токена (provider, token, app, platform) |
| POST | `/me/identity/link` | Подтверждение личности при первом входе (4 цифры паспорта / дата рождения) |
| DELETE | `/me` | Удаление аккаунта (требование сторов) — с объяснением, что станет с договорами |
| POST | `/auth/switch-org` | Сотрудник: выбрать магазин (заблокированный — 403 `auth.org_blocked`, D-070) |
| POST | `/auth/second-step` | Админ платформы: код TOTP — второй шаг; без него роль платформы не действует (D-071) |
| GET | `/auth/second-step/demo-code` | Только демо (`TOTP_DEMO_ON_SCREEN=1`): текущий код своего номера; в рабочем режиме адреса нет |
| POST | `/auth/demo-login` | Только демо (`DEMO_LOGIN=1`, провайдер dev, не production): вход по ссылке `/demo/<кто>` без номера и кода; кто есть кто — `apps/api/src/demo/people.ts`; в рабочем режиме адреса нет (D-077) |

## 3. Бизнес-приложение (магазин)

### 3.1. Магазин и команда

| Метод | Путь | Назначение |
|---|---|---|
| POST | `/orgs` | Регистрация магазина (статус `pending`) |
| GET / PATCH | `/org` | Профиль и настройки (напоминания, SMS, порог поручителям, шаблон договора). Шариатский профиль, советник, сертификат — меняет только владелец, запись в аудит; смена с AAOIFI отклоняется, пока в тарифах включены его опции (`409 sharia_profile_conflict`) |
| GET / POST / PATCH | `/org/branches` | Филиалы |
| GET / POST / PATCH / DELETE | `/org/members` | Сотрудники: пригласить по телефону, роль, отключить |
| GET / POST | `/org/tariffs` | Условия рассрочки (тарифы): список — любой сотрудник, создать — владелец |
| GET / PUT | `/org/tariffs/:id` | Один тариф; `PUT` — замена целиком, все поля обязательны (владелец). Не удаляется — выключается `isActive` (D-064) |
| POST | `/org/tariffs/:id/quote` | Котировка (то же, что считает ядро в браузере): `termMonths` не задан — по всем срокам при минимальном взносе. В ответе `options[]` (срок с расчётом или с причиной, почему посчитать нельзя) и `warnings[]` — `{termMonths, code, text}`, например `dum_chr_cap` при профиле «ДУМ ЧР 2026» |
| POST | `/org/tariffs/suggest` | Подбор вариантов под желаемый платёж |

### 3.2. Клиенты и доверие

| Метод | Путь | Назначение |
|---|---|---|
| POST | `/org/persons/lookup` | Есть ли человек с этим телефоном на платформе: «Имя Ф.» и «уже ваш клиент»; лимит 50 / 20 в день, аудит (Б-3, D-072) |
| GET | `/org/clients?q=&offset=` | Свои клиенты: поиск по ФИО (Ӏ = I = 1 = l) и цифрам телефона, страницы по 50; паспорт — маской (D-074) |
| POST | `/org/clients` | Завести клиента: человек + телефон + карточка; «номер / паспорт уже на платформе» — 409 (это поиск, лимиты D-072) |
| POST | `/org/clients/link` | Добавить человека платформы: телефон, фамилия и паспорт — доказательство; не совпало — 404 |
| GET | `/org/clients/:personId` | Карточка: ФИО, телефон, который знает магазин, дата рождения, адрес (только если ввёл этот магазин), паспорт маской, заметка |
| PATCH | `/org/clients/:personId` | Заметка магазина |
| POST | `/org/clients/:personId/passport` | Паспорт целиком: только магазину, который его вписал, работающему; лимит в сутки; запись в аудит |
| POST | `/trust/lookups` | Запросить историю (push или SMS-код) |
| POST | `/trust/lookups/:id/verify` | Ввести код клиента |
| GET | `/trust/persons/:personId/summary` | Сводка и рейтинг (только при действующем согласии) |

### 3.3. Договоры

| Метод | Путь | Назначение |
|---|---|---|
| POST | `/contracts` | Черновик: клиент, товары, тариф, срок, взнос, день платежа |
| PATCH | `/contracts/:id` | Правка черновика |
| POST | `/contracts/:id/guarantors` | Добавить поручителя (+ запрос подтверждения) |
| POST | `/contracts/:id/sign/start` | Отправить клиенту подтверждение (push / SMS-код) или выбрать «на бумаге» |
| POST | `/contracts/:id/sign/verify` | Ввести код клиента → активация, первый взнос записывается платежом |
| POST | `/contracts/:id/sign/paper` | Фото подписанного договора → активация (без попадания в общий рейтинг) |
| GET | `/contracts?status=&overdue=&q=&cursor=` | Список с фильтрами |
| GET | `/contracts/:id` | Договор: товары, график, платежи, документы, журнал |
| GET | `/contracts/:id/documents/:docId` | Ссылка на PDF (5 мин) |
| POST | `/contracts/:id/cancel` | Отмена (черновик / 24 ч без платежей) |
| POST | `/contracts/:id/payoff` | Досрочное погашение (+ необязательная скидка по решению магазина) |
| POST | `/contracts/:id/restructure` | Отсрочка: новые даты/количество платежей, долг не растёт |
| POST | `/contracts/:id/return` | Возврат товара (полный / частичный) |
| POST | `/contracts/:id/forgive` | Простить долг (садака), полностью или частично |
| POST | `/contracts/:id/bad-debt` | Признать безнадёжным (≥ 90 дней просрочки) |
| POST | `/contracts/:id/promises` | Записать обещание оплатить |
| POST | `/contracts/:id/flags` | Особый случай (смерть клиента), «в работе» |
| PUT | `/contracts/:id/murabaha-purchase` | Мурабаха: закупка (поставщик, цена, скидка, расходы, чек на компанию, получение товара сотрудником компании, `receiptMode`) — без неё договор не активируется |
| POST | `/contracts/:id/delinquency` | Классификация просрочки с причиной: `hardship` / `force_majeure` / `procrastinator` |
| GET / POST | `/contracts/:id/hardship-requests`, `/hardship-requests/:id/decide` | Заявления «трудно платить» и решение (отсрочка / отказ с причиной) |
| GET / POST | `/org/charity-ledger` | Реестр садака-фонда: начисления, поступления, передача получателю (фаза 2, только профиль AAOIFI) |
| POST | `/contracts/:id/goods-inspected` | «Клиент видел товар» (время, кто отметил) — без этого при шафиитском профиле договор не подписывается |
| POST | `/contracts/:id/pledge` | Залог проданного товара — отдельным соглашением **после** подписи (документ `pledge_agreement`) |

### 3.4. Платежи

| Метод | Путь | Назначение |
|---|---|---|
| POST | `/contracts/:id/payments` | Принять платёж (сумма по умолчанию — к оплате сегодня) |
| GET | `/payments?status=pending` | Сообщения клиентов об оплате, ждущие подтверждения |
| POST | `/payments/:id/confirm` | Подтвердить сообщение клиента |
| POST | `/payments/:id/reject` | Отклонить с причиной |
| POST | `/payments/:id/reverse` | Сторно с причиной |
| GET | `/payments/cashbook?date=&memberId=` | Касса за день: кто сколько принял и каким способом |

### 3.5. Экран «Сегодня», отчёты, импорт

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/dashboard/today` | Ждём сегодня, просрочка, сообщения об оплате, обещания, итоги дня |
| GET | `/reports/portfolio` | Портфель: выдано, получено, остаток, просрочка по срокам |
| GET | `/reports/cashflow?from=&to=` | Поступления по дням и прогноз на 3 месяца |
| GET | `/reports/export?type=` | Выгрузка в Excel |
| POST | `/imports` | Загрузить Excel/CSV |
| POST | `/imports/:id/mapping` | Сопоставить колонки |
| POST | `/imports/:id/run` | Импорт (после проверки) |
| GET | `/imports/:id` | Ход и ошибки |
| GET / POST | `/reviews/...` | Отзывы о клиентах, ответы на отзывы о магазине |

### 3.6. Маркетплейс (фаза 3)

| Метод | Путь | Назначение |
|---|---|---|
| GET / POST / PATCH / DELETE | `/org/products` | Товары магазина |
| GET / PATCH | `/org/storefront` | Витрина: описание, обложка, часы, точка на карте |
| GET | `/org/applications?status=` | Входящие заявки |
| POST | `/org/applications/:id/offer` | Предложить условия (тариф, срок, взнос) |
| POST | `/org/applications/:id/reject` | Отказ с причиной |
| POST | `/org/applications/:id/contract` | Создать договор из заявки |
| GET / POST | `/conversations/...` | Переписка по заявке |

## 4. Клиентское приложение

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/my/summary` | Главная: общий остаток, ближайший платёж, просрочки |
| GET | `/my/contracts?status=` | Мои рассрочки |
| GET | `/my/contracts/:id` | Договор: товары, график, платежи, документы, магазин |
| POST | `/my/contracts/:id/confirm` | Подтвердить договор в приложении |
| GET | `/my/payments/upcoming` | Календарь платежей по всем магазинам |
| POST | `/my/contracts/:id/payment-reports` | «Я оплатил»: сумма, способ, скриншот |
| POST | `/my/contracts/:id/hardship` | «Мне сейчас трудно платить» |
| GET | `/my/contracts/:id/pay-info` | Как оплатить: реквизиты магазина (СБП/карта/наличные), позже — онлайн |
| GET | `/my/guarantees` | Где я поручитель и статус платежей |
| POST | `/my/guarantees/:contractId/confirm` | Согласиться быть поручителем |
| GET | `/my/trust` | Мой рейтинг и причины; кто смотрел историю |
| POST | `/my/lookups/:id/approve` / `deny` | Ответ на запрос истории |
| GET / POST | `/my/reviews` | Мои отзывы о магазинах, ответы на отзывы обо мне, споры |
| POST | `/my/contracts/:id/delinquency/dispute` | Оспорить отметку «злостная просрочка» (D-047): причина; пока спор открыт, отметка не видна другим магазинам |
| GET | `/my/notifications` | Лента уведомлений |
| PATCH | `/my/notification-prefs` | Настройки напоминаний |
| GET | `/my/qr` | Короткоживущий QR для продавца (найти меня/договор за 1 скан) |
| GET | `/stores`, `/stores/:slug` | Магазины (фаза 3) |
| GET | `/products?q=&category=&price=`, `/products/:id` | Каталог (фаза 3) |
| POST | `/applications` | Заявка на рассрочку (фаза 3) |
| GET | `/my/applications` | Мои заявки (фаза 3) |

## 5. Админка

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/admin/dashboard` | Магазины, договоры, оборот, просрочка, SMS-расходы |
| GET / PATCH | `/admin/orgs`, `/admin/orgs/:id` | Список, верификация, блокировка, тариф платформы, отметка «сертификат проверен» |
| GET | `/admin/persons?q=` | Поиск людей (с аудитом) |
| POST | `/admin/persons/merge` | Слияние дублей |
| GET / PATCH | `/admin/reviews`, `/admin/disputes` | Модерация отзывов и споров, включая споры по отметке просрочки (`delinquency_disputes`): решение за 14 дней, доказывает магазин |
| GET / PATCH | `/admin/products` | Модерация товаров (фаза 3) |
| GET / PUT | `/admin/notification-templates` | Шаблоны уведомлений |
| GET | `/admin/notifications` | Журнал отправок, доставка, стоимость |
| GET / PUT | `/admin/reference/{cities,categories,holidays}` | Справочники |
| GET / POST | `/admin/plans`, `/admin/subscriptions` | Тарифы платформы |
| GET | `/admin/audit?entity=&actor=` | Журнал аудита |
| POST | `/admin/impersonate` | Вход «от имени» магазина для поддержки (с записью в аудит и уведомлением владельцу) |

## 6. Публичное (без входа)

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/public/stores/:slug`, `/public/products/:id` | Данные для страниц-превью |
| GET | `https://<домен>/s/:slug`, `/p/:id` | HTML с Open Graph (красивое превью в WhatsApp/Telegram) + «Открыть в приложении» |
| GET | `/.well-known/apple-app-site-association`, `/.well-known/assetlinks.json` | Универсальные ссылки |
| POST | `/webhooks/sms/:provider`, `/webhooks/payments/:provider` | Статусы доставки SMS, онлайн-оплаты (фаза 4) |
