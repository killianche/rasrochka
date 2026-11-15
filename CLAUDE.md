# CLAUDE.md

Платформа исламской рассрочки для магазинов Ингушетии: клиентское и
бизнес-приложение (Expo), веб-кабинет + админка (Vite/React), API (Fastify +
PostgreSQL 17). Сейчас стадия — **фаза 1 «веб-первый»** (D-051: магазин —
сначала в веб-кабинете, клиент — в телефоне); план и статус эпиков —
[`docs/superpowers/plans/2026-11-03-phase-1-web-first.md`](docs/superpowers/plans/2026-11-03-phase-1-web-first.md).
Фаза 0 закрыта по коду, кроме того, что ждёт владельца (staging в РФ, сборки,
пробы push/SMS) — [`docs/superpowers/plans/2026-11-02-phase-0.md`](docs/superpowers/plans/2026-11-02-phase-0.md).

## Читать перед работой

1. [`docs/00-summary.md`](docs/00-summary.md) — что строим и почему.
2. [`docs/decisions.md`](docs/decisions.md) — принятые решения (главный источник).
3. Профильный документ задачи: движок рассрочки `docs/04`, доверие `docs/05`,
   уведомления `docs/06`, экраны `docs/08`, дизайн `docs/09`, архитектура
   `docs/10`, данные `docs/11`, API `docs/12`, процесс `docs/14`.

Порядок источников при конфликте — `docs/14-dev-workflow.md` §1.

## Непереговорные правила

- **Деньги — целые копейки** (`bigint`/integer), проценты — базисные пункты.
  Никаких float в деньгах. Вся математика — в `packages/core`, эталон —
  `docs/spec/installments.reference.mjs`.
- **Подписанная цена не растёт.** Нет пени и процентов за просрочку;
  реструктуризация не увеличивает долг; уменьшение долга — только через
  списания (`waived_amount`, `contract_adjustments`). Это защищено и в базе.
- В интерфейсе не пишем «кредит», «заём», «процент», «ставка», «переплата», «пеня».
- Изоляция магазинов — RLS + проверка прав в коде. Новая таблица с `org_id`
  без политики RLS — дефект.
- **На этом сервере (США) — только синтетические данные.** Реальные паспорта и
  долги — только на проде в РФ.
- Платёж не удаляется — только сторно с причиной. Операции с деньгами
  идемпотентны (`Idempotency-Key`).
- UI: дизайн «Revolut Премиум» (D-050, `docs/09`): фирменный цвет — сине-голубой
  `#1570A8` (D-098 вместо изумруда), единственный; токены только из
  `packages/tokens`; две светлые темы «Небо» и «Тетрадь» (D-104, тёмной нет), Dynamic Type, состояния загрузка/пусто/
  ошибка/нет сети на каждом экране. Исключение — веб-кабинет магазина: по умолчанию
  тёмная тема «Сейф» с латунью (D-144).
- Клиент API не пишется руками — генерируется из OpenAPI (Hey API).
- Правки — в одном месте (D-073): тексты — только `packages/texts`, права,
  статусы и лимиты — только `packages/rules`, цвета и размеры — токены;
  окна, вкладки, меню, адреса, переходы и порядок блоков главных окон (`blocks`) — карта окон
  `packages/rules/src/screens` (D-115; ссылки — `clientHref`/`businessHref`/
  `webPath`, после правки — `pnpm --filter @rasrochka/site-map generate` →
  [`docs/site-map.md`](docs/site-map.md) и `/karta/`);
  `pnpm check` ловит нарушения. **При каждом изменении функции обновляй карту
  [`docs/feature-map.md`](docs/feature-map.md).**
- Готово = команда проверки + её вывод. Ревью — отдельным агентом.
- Коммит — сразу после зелёной проверки, без вопроса (владелец, 11.11.2026);
  push — только по слову владельца.

## Правки — в одном месте

Переставить окна, блоки или сведения — одна правка, остальное следует само:

- **Список окон, вкладки, меню, адреса, переходы** — реестр
  `packages/rules/src/screens/{client,business,web}.ts` (D-115); после правки —
  `pnpm --filter @rasrochka/site-map generate` → `docs/site-map.md` и `/karta/`.
- **Порядок блоков главных окон** — `blocks` того же реестра; код блоков —
  `apps/client/src/home/blocks.tsx`, `TODAY_BLOCKS` в
  `apps/business/app/(tabs)/index.tsx` и `apps/web/src/features/today/today-page.tsx`.
- **Общие блоки приложений** (покупатель и магазин) — `packages/ui-native/src/rasrochka`
  (`ContactButtons`, `HeroNextDue`, `MoneyHero`, `InstallmentCard`, `PaymentLine` …).
- **Что показывает блок во всех трёх приложениях** (поля, порядок, подписи,
  суммы, тон) — `packages/views/src`: герой договора `contractHero`, платёж
  `paymentView`, статус `contractStatusView`, строки рассрочки
  `storeContractRow` / `buyerContractRow`. Добавить или убрать сведение —
  здесь; веб и приложения только рисуют.

## Проверки, которые уже работают

```bash
node docs/spec/installments.reference.mjs   # эталон расчёта рассрочки
node docs/spec/rating.reference.mjs         # эталон рейтинга
bash docs/spec/verify-schema.sh             # схема БД на живом PostgreSQL 17 (нужен docker)
```

Монорепо (pnpm + Turborepo; на сервере глобально `NODE_ENV=production` —
тестам с React нужен `env: { NODE_ENV: "test" }` в конфиге Vitest):

```bash
pnpm i && pnpm check                        # biome ci + api:check + turbo typecheck test (всё)
pnpm --filter @rasrochka/core test:coverage # ядро: эталон + property-тесты, 100 % ветвлений
pnpm --filter @rasrochka/tokens test        # токены = таблица docs/09 §2.2, контраст пар
pnpm --filter @rasrochka/api test           # API + RLS на одноразовом PostgreSQL 17 (docker)
pnpm api:generate && pnpm api:check         # OpenAPI → Hey API → packages/api-client, сверка
bash apps/api/scripts/dev-login.sh          # вход против локального API (провайдер dev)
```

Локально API (`cp .env.example .env`; docker compose на сервере не установлен):

```bash
docker run -d --name rasrochka-dev-pg -e POSTGRES_DB=rasrochka \
  -e POSTGRES_PASSWORD=dev_postgres_synthetic -p 127.0.0.1:5440:5432 \
  -v rasrochka_pgdata:/var/lib/postgresql/data postgres:17-alpine
pnpm --filter @rasrochka/api db:migrate && pnpm --filter @rasrochka/api dev
# → http://127.0.0.1:3200/v1/health
```

Установка пакетов, когда параллельно работают несколько агентов, — только под
замком: `flock /tmp/rasrochka-pnpm.lock pnpm --filter <пакет> add …`.

## Страницы и макеты

Где работает демо, как выкладывать и журнал выкладок — [`DEPLOY.md`](DEPLOY.md).

Скилы агента для этого проекта — `.claude/settings.json` (`skillOverrides`):
лишние (видео, офисные файлы, браузер на Mac, дубли процессов) выключены,
чтобы не тратить контекст. Действует, когда Claude запущен в этой папке
(в боте — `/cd /root/projects/rasrochka`).

Только на нашем сервере (Caddy), **никогда не на claude.ai** (ни Artifact, ни
Claude Docs). Макеты экранов: `bash docs/prototype/publish.sh` →
https://rasrochka.217-177-75-68.sslip.io/ (noindex).
Карта окон для владельца — https://rasrochka.217-177-75-68.sslip.io/karta/.
Дизайн-студия (концепты на всех экранах сразу, потом перенос в код) —
[`docs/prototype/studio/README.md`](docs/prototype/studio/README.md), https://rasrochka.217-177-75-68.sslip.io/studio/.

## Код

Идентификаторы — по-английски; комментарии и документация — по-русски.
Скилы проекта — в `.claude/skills/`, когда какой применять —
`docs/14-dev-workflow.md` §6.1.
