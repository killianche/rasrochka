-- =============================================================================
-- Миграция 0000 «init»: схема базы 1:1 из docs/spec/schema.sql (спецификация,
-- проверенная docs/spec/verify-schema.sh). Ниже шапки — файл спецификации без
-- изменений; сверка: diff <(tail -n +14 db/migrations/0000_init.sql) docs/spec/schema.sql
--
-- Файл создан `drizzle-kit generate`, а SQL затем заменён спецификацией: так
-- снимок meta/0000_snapshot.json описывает таблицы apps/api/src/db/schema.ts,
-- и следующие миграции drizzle-kit считает от него, а не с нуля.
-- Таблицы спецификации, которых ещё нет в schema.ts, уже созданы здесь: добавляя
-- такую таблицу в schema.ts, очистите сгенерированный CREATE TABLE (или
-- сделайте миграцию через `drizzle-kit generate --custom`).
-- Применённую миграцию не править — изменения схемы только новыми миграциями.
-- =============================================================================
-- =============================================================================
-- Схема базы платформы рассрочки — СПЕЦИФИКАЦИЯ (PostgreSQL 17).
-- Проверяется скриптом docs/spec/verify-schema.sh в одноразовом контейнере.
-- В реализации превращается в миграции (Drizzle) 1:1; расхождение — дефект.
--
-- Соглашения:
--   * id — uuid (в приложении генерируется UUIDv7, здесь default v4 как запасной);
--   * деньги — bigint в КОПЕЙКАХ; проценты — int в базисных пунктах (1% = 100);
--   * перечисления — text + CHECK (миграции проще, чем у PG enum);
--   * бизнес-даты — date (Europe/Moscow), события — timestamptz;
--   * таблицы магазина несут org_id и закрыты RLS (см. конец файла).
-- =============================================================================

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------- справочники
create table cities (
  id          smallserial primary key,
  name        text not null,
  region      text not null default 'Республика Ингушетия',
  is_active   boolean not null default true
);

create table categories (
  id                 serial primary key,
  parent_id          int references categories(id),
  slug               text not null unique,
  name               text not null,
  icon               text,                          -- имя иконки Phosphor
  -- false для золота/серебра: по большинству мнений их нельзя продавать в рассрочку
  installments_allowed boolean not null default true,
  sort               int not null default 0,
  is_active          boolean not null default true
);

create table holidays (                          -- дни без напоминаний о просрочке
  day   date primary key,
  name  text not null
);

-- ---------------------------------------------------------------- файлы
create table files (
  id             uuid primary key default gen_random_uuid(),
  bucket         text not null,
  key            text not null,
  mime           text not null,
  size_bytes     bigint not null check (size_bytes > 0),
  sha256         text not null,
  visibility     text not null check (visibility in ('private','public')),
  owner_user_id  uuid,
  org_id         uuid,
  created_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  unique (bucket, key)
);

-- ---------------------------------------------------------------- пользователи и вход
create table users (
  id               uuid primary key default gen_random_uuid(),
  phone            text not null unique check (phone ~ '^\+7\d{10}$'),
  phone_verified_at timestamptz,
  password_hash    text,                                   -- только для сотрудников, по желанию
  display_name     text check (char_length(display_name) <= 40), -- имя сотрудника для напоминаний: «Магомед из …» (D-048)
  platform_role    text check (platform_role in ('superadmin','moderator','support','finance')),
  totp_secret_enc  bytea,                                  -- 2FA админов
  status           text not null default 'active' check (status in ('active','blocked','deleted')),
  created_at       timestamptz not null default now(),
  last_login_at    timestamptz,
  deleted_at       timestamptz
);

create table sessions (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references users(id),
  app                 text not null check (app in ('client','business','admin')),
  refresh_token_hash  text not null unique,
  device_id           uuid,
  ip                  inet,
  user_agent          text,
  created_at          timestamptz not null default now(),
  last_used_at        timestamptz not null default now(),
  expires_at          timestamptz not null,
  revoked_at          timestamptz
);
create index on sessions (user_id) where revoked_at is null;

create table devices (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references users(id),
  app            text not null check (app in ('client','business')),
  platform       text not null check (platform in ('ios','android','web')),
  push_provider  text check (push_provider in ('apns','fcm','rustore','webpush')),
  push_token     text,
  app_version    text,
  os_version     text,
  last_seen_at   timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  unique (push_provider, push_token)
);
create index on devices (user_id);

create table otp_codes (
  id           uuid primary key default gen_random_uuid(),
  phone        text not null,
  purpose      text not null check (purpose in ('login','contract_confirm','lookup','guarantor_confirm')),
  code_hash    text not null,
  attempts     smallint not null default 0 check (attempts <= 5),
  context      jsonb not null default '{}',
  ip           inet,
  expires_at   timestamptz not null,
  consumed_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index on otp_codes (phone, purpose, created_at desc);

-- ---------------------------------------------------------------- люди (глобально)
create table persons (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid unique references users(id),     -- появляется, когда человек вошёл в приложение и подтвердил личность
  last_name             text not null,
  first_name            text not null,
  middle_name           text,
  birth_date            date,
  passport_enc          bytea,                                -- AES-256-GCM: серия, номер, кем/когда выдан, код подразделения
  passport_hash         bytea unique,                         -- HMAC-SHA256(серия+номер) для поиска дублей без расшифровки
  registration_address  text,
  actual_address        text,
  city_id               smallint references cities(id),
  status                text not null default 'active' check (status in ('active','deceased','merged')),
  merged_into           uuid references persons(id),
  created_by_org_id     uuid,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check ((status = 'merged') = (merged_into is not null))
);
-- Поиск по ФИО: ингушская палочка «Ӏ» и её замены «I», «1», «l» — одна буква; «ё» = «е».
-- Тот же norm_name() вызывает код поиска (/org/clients?q=), иначе индекс не используется.
create or replace function norm_name(s text) returns text language sql immutable parallel safe as
  $$ select translate(lower(s), 'i1lё', 'ӏӏӏе') $$;
create index persons_name_trgm on persons
  using gin (norm_name(last_name || ' ' || first_name || ' ' || coalesce(middle_name,'')) gin_trgm_ops);

create table person_phones (
  person_id        uuid not null references persons(id),
  phone            text not null check (phone ~ '^\+7\d{10}$'),
  is_primary       boolean not null default false,
  verified_at      timestamptz,
  added_by_org_id  uuid,
  created_at       timestamptz not null default now(),
  primary key (person_id, phone)
);
create index on person_phones (phone);
create unique index person_one_primary_phone on person_phones (person_id) where is_primary;

-- ---------------------------------------------------------------- магазины
create table orgs (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('store','installment_company')),
  name          text not null,
  legal_name    text,
  inn           text check (inn ~ '^\d{10}(\d{2})?$'),
  city_id       smallint references cities(id),
  address       text,
  phone         text,
  whatsapp      text,
  logo_file_id  uuid references files(id),
  slug          text unique,                       -- для витрины маркетплейса
  description   text,
  lat           double precision,
  lon           double precision,
  hours         jsonb,
  is_listed     boolean not null default false,    -- показывать в маркетплейсе
  status        text not null default 'pending' check (status in ('pending','active','suspended','blocked')),
  verified_at   timestamptz,
  verified_by   uuid references users(id),
  settings      jsonb not null default '{}',       -- напоминания, SMS, порог поручителям, шаблон договора
  -- шариатский профиль (docs/04 §12.5, research/01 §6.7): задаёт допустимые настройки тарифов
  sharia_profile     text not null default 'shafii' check (sharia_profile in ('shafii','aaoifi','dum_chr_2026')),
  sharia_advisor     text,                         -- кто утвердил шаблоны договора
  sharia_certificate jsonb,                        -- {"number":"…","issued":"2026-11-01","by":"Ассоциация при ДУМ ЧР"}
  created_at    timestamptz not null default now()
);

create table org_branches (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references orgs(id),
  name       text not null,
  address    text,
  phone      text,
  is_active  boolean not null default true
);

create table org_members (
  org_id      uuid not null references orgs(id),
  user_id     uuid not null references users(id),
  role        text not null check (role in ('owner','manager','cashier','viewer')),
  branch_id   uuid references org_branches(id),
  status      text not null default 'invited' check (status in ('invited','active','disabled')),
  invited_by  uuid references users(id),
  created_at  timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on org_members (user_id);

create table org_clients (                         -- карточка клиента у конкретного магазина
  org_id      uuid not null references orgs(id),
  person_id   uuid not null references persons(id),
  note        text,
  tags        text[] not null default '{}',
  created_by  uuid references users(id),
  created_at  timestamptz not null default now(),
  primary key (org_id, person_id)
);

create table lookup_grants (                       -- согласие клиента на просмотр истории + журнал
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references orgs(id),
  person_id     uuid not null references persons(id),
  requested_by  uuid not null references users(id),
  method        text not null check (method in ('push','sms_code')),
  status        text not null default 'pending' check (status in ('pending','approved','denied','expired')),
  otp_id        uuid references otp_codes(id),
  approved_at   timestamptz,
  valid_until   timestamptz,
  created_at    timestamptz not null default now()
);
create index on lookup_grants (org_id, person_id, valid_until);
create index on lookup_grants (org_id, created_at);

-- ---------------------------------------------------------------- тарифы
create table tariffs (
  id                      uuid primary key default gen_random_uuid(),
  org_id                  uuid not null references orgs(id),
  name                    text not null,
  description             text,
  is_active               boolean not null default true,
  sort                    int not null default 0,
  price_min               bigint not null check (price_min > 0),
  price_max               bigint not null,
  terms                   smallint[] not null check (cardinality(terms) > 0 and 3 <= all (terms)), -- минимум 3 платежа (D-030)
  markup_mode             text not null check (markup_mode in ('table','per_month','linear','price_ranges','fixed')),
  markup_table            jsonb,                 -- {"3":1000,"6":1800}; коэффициент ×1,1801 = 1801
  markup_per_month_bp     int check (markup_per_month_bp between 0 and 10000),
  markup_linear           jsonb,                 -- {"base_bp":900,"per_month_bp":300} = 9% + 3% × мес
  markup_ranges           jsonb,                 -- [{"from":100,"to":2000000,"amounts":{"3":200000,"4":300000}}] — копейки, границы включительно
  min_markup              bigint not null default 0 check (min_markup >= 0 and min_markup % 100 = 0), -- целые рубли
  markup_base             text not null default 'financed' check (markup_base in ('financed','price')),
  down_min_bp             int not null check (down_min_bp between 0 and 10000),
  down_max_bp             int not null check (down_max_bp between 0 and 10000),
  allow_zero_down         boolean not null default false,
  payment_round           bigint not null default 5000 check (payment_round in (100,1000,5000,10000)),
  equal_payments          boolean not null default false,
  grace_days              smallint not null default 3 check (grace_days between 0 and 15),
  guarantors_required     smallint not null default 0 check (guarantors_required between 0 and 3),
  guarantor_rules         jsonb not null default '{}', -- {"min_age":25,"not_spouse":true,"from_amount":7000000}
  eligibility             jsonb not null default '{}', -- {"zero_down_after_closed":1} — лояльность
  min_age                 smallint,
  max_age                 smallint,
  required_documents      jsonb not null default '[]',
  max_active_per_client   smallint,
  allocation_order        text not null default 'fifo' check (allocation_order in ('fifo','from_end')),
  charity_penalty         jsonb,                 -- null = выключено (по умолчанию)
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  check (price_max >= price_min),
  check (down_max_bp >= down_min_bp),
  check (markup_mode <> 'table' or markup_table is not null),
  check (markup_mode <> 'per_month' or markup_per_month_bp is not null),
  check (markup_mode <> 'linear' or (markup_linear is not null and markup_linear ?& array['base_bp','per_month_bp'])),
  check (markup_mode <> 'price_ranges'
         or case when jsonb_typeof(markup_ranges) = 'array' then jsonb_array_length(markup_ranges) > 0 else false end)
  -- непересечение диапазонов и суммы в целых рублях проверяет редактор тарифа (код + тест)
);
create index on tariffs (org_id) where is_active;

-- ---------------------------------------------------------------- договоры
create table contracts (
  id                    uuid primary key default gen_random_uuid(),
  org_id                uuid not null references orgs(id),
  branch_id             uuid references org_branches(id),
  number                text not null,                         -- «А-000123», уникален в магазине
  person_id             uuid not null references persons(id),
  created_by            uuid not null references users(id),
  source                text not null default 'store' check (source in ('store','marketplace','import')),
  application_id        uuid,
  status                text not null default 'draft'
                          check (status in ('draft','awaiting_signature','active','completed','cancelled','returned','written_off')),
  -- тип сделки (research/01 HAL-01): магазин продаёт свой товар / мурабаха рассрочечной компании
  deal_type             text not null default 'store_sale'
                          check (deal_type in ('store_sale','murabaha','murabaha_agent')),
  cost_price            bigint check (cost_price > 0),              -- себестоимость C: раскрывается в мурабахе (HAL-15)
  -- классификация просрочки вручную магазином (HAL-40): санкции и негатив — только для procrastinator (мумтали)
  delinquency_status    text not null default 'none'
                          check (delinquency_status in ('none','hardship','force_majeure','procrastinator')),
  delinquency_reason    text,
  delinquency_set_at    timestamptz,
  clauses               jsonb not null default '{}',               -- факультативные условия (04 §12.2): acceleration, collection_costs; только AAOIFI: charity_pledge, binding_promise, urbun
  goods_inspected_at    timestamptz,                                -- клиент видел товар до подписи (шафиитский профиль, D-042)
  risk_transferred_at   timestamptz,                                -- акт передачи товара клиенту (HAL-23)
  tariff_id             uuid references tariffs(id),
  tariff_snapshot       jsonb not null,
  cash_price            bigint not null check (cash_price > 0),
  down_payment          bigint not null default 0 check (down_payment >= 0),
  financed_amount       bigint not null,
  markup_amount         bigint not null check (markup_amount >= 0),
  total_price           bigint not null,
  installments_total    bigint not null,
  term_months           smallint not null check (term_months between 1 and 60),
  payment_day           smallint not null check (payment_day between 1 and 28),
  first_due_date        date not null,
  signed_on             date,
  activated_at          timestamptz,
  closed_at             timestamptz,
  confirmed_by_client   boolean not null default false,       -- только такие идут в общий рейтинг
  client_confirmed_at   timestamptz,
  confirmation_method   text check (confirmation_method in ('otp','in_app','paper')),
  in_collection         boolean not null default false,
  -- денормализация для быстрых списков (пересчитывается при каждом платеже и ночью)
  -- remaining_total = installments_total − paid_total − waived_total
  paid_total            bigint not null default 0,
  waived_total          bigint not null default 0,
  remaining_total       bigint not null,
  overdue_amount        bigint not null default 0,
  overdue_days          int not null default 0,
  next_due_date         date,
  next_due_amount       bigint,
  notes                 text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (org_id, number),
  -- инварианты цены: проверяются базой, а не только кодом
  check (financed_amount = cash_price - down_payment),
  check (total_price = cash_price + markup_amount),
  check (installments_total = total_price - down_payment),
  check (down_payment < cash_price),
  check (paid_total >= 0 and waived_total >= 0 and remaining_total >= 0),
  check (remaining_total = installments_total - paid_total - waived_total),
  check (confirmed_by_client = (client_confirmed_at is not null)),
  check ((deal_type = 'store_sale') or cost_price is not null),     -- мурабаха без себестоимости невозможна
  check (term_months >= 3 or source = 'import'),                   -- минимум 3 платежа (D-030); старые договоры из тетради — как есть
  check ((delinquency_status = 'none') = (delinquency_set_at is null)),
  check (delinquency_status in ('none') or delinquency_reason is not null)
);
create index on contracts (org_id, status, next_due_date);
create index on contracts (org_id, overdue_days desc) where status = 'active' and overdue_days > 0;
create index on contracts (person_id, status);

create table contract_items (
  id            uuid primary key default gen_random_uuid(),
  contract_id   uuid not null references contracts(id),
  product_id    uuid,
  category_id   int references categories(id),
  name          text not null,
  serial        text,                                 -- IMEI / серийный номер
  qty           int not null default 1 check (qty > 0),
  unit_price    bigint not null check (unit_price > 0),
  amount        bigint not null,
  photo_file_ids uuid[] not null default '{}',
  check (amount = unit_price * qty)
);
create index on contract_items (contract_id);
create index on contract_items (serial) where serial is not null;

create table contract_guarantors (
  contract_id   uuid not null references contracts(id),
  person_id     uuid not null references persons(id),
  relation      text,                                  -- брат, отец, коллега…
  status        text not null default 'invited' check (status in ('invited','confirmed','declined','paper')),
  confirmed_at  timestamptz,
  liability     text not null default 'joint' check (liability in ('joint','subsidiary')),  -- солидарно / сначала с должника (HAL-71)
  limit_amount  bigint check (limit_amount > 0),                   -- предел ответственности, если задан
  primary key (contract_id, person_id)
);
create index on contract_guarantors (person_id);

create table contract_documents (
  id           uuid primary key default gen_random_uuid(),
  contract_id  uuid not null references contracts(id),
  kind         text not null check (kind in ('contract_pdf','schedule_pdf','signed_scan','pledge_agreement','passport','income','other')), -- pledge_agreement — залог отдельно, после подписи
  file_id      uuid not null references files(id),
  sha256       text not null,
  created_by   uuid references users(id),
  created_at   timestamptz not null default now()
);

create table contract_signatures (
  id                uuid primary key default gen_random_uuid(),
  contract_id       uuid not null references contracts(id),
  signer_person_id  uuid not null references persons(id),
  role              text not null check (role in ('client','guarantor')),
  method            text not null check (method in ('otp','in_app','paper')),
  otp_id            uuid references otp_codes(id),
  device_id         uuid,
  ip                inet,
  document_sha256   text not null,                      -- хэш PDF, который подписан
  signed_at         timestamptz not null default now()
);

create table installments (
  id            uuid primary key default gen_random_uuid(),
  contract_id   uuid not null references contracts(id),
  seq           smallint not null,
  version       smallint not null default 1,          -- растёт при реструктуризации
  due_date      date not null,
  amount        bigint not null check (amount > 0),
  paid_amount   bigint not null default 0,
  -- списано магазином (скидка при досрочном погашении, прощение, возврат товара).
  -- Подписанная цена договора не меняется — уменьшение долга живёт здесь и в contract_adjustments.
  waived_amount bigint not null default 0,
  status        text not null default 'upcoming'
                  check (status in ('upcoming','due','partial','paid','overdue','waived','cancelled')),
  paid_at       timestamptz,
  is_active     boolean not null default true,         -- false — заменён новой версией графика
  created_at    timestamptz not null default now(),
  check (paid_amount >= 0 and waived_amount >= 0 and paid_amount + waived_amount <= amount)
);
create unique index installments_active_seq on installments (contract_id, seq) where is_active;
create index on installments (due_date) where is_active and status in ('upcoming','due','partial','overdue');

create table payments (
  id                  uuid primary key default gen_random_uuid(),
  org_id              uuid not null references orgs(id),
  contract_id         uuid not null references contracts(id),
  amount              bigint not null check (amount > 0),
  paid_on             date not null,
  method              text not null check (method in ('cash','card_transfer','bank_transfer','terminal','online','other')),
  source              text not null check (source in ('merchant','client_report','online','import')),
  status              text not null check (status in ('pending','confirmed','rejected','reversed')),
  received_by         uuid references users(id),
  reported_by_user_id uuid references users(id),
  evidence_file_id    uuid references files(id),        -- скриншот перевода от клиента
  comment             text,
  reject_reason       text,
  reversed_at         timestamptz,
  reversed_by         uuid references users(id),
  reversal_reason     text,
  idempotency_key     uuid not null unique,              -- двойной тап не создаёт второй платёж
  device_recorded_at  timestamptz,                       -- когда продавец принял платёж на устройстве (офлайн-режим)
  created_at          timestamptz not null default now(),
  check ((status = 'reversed') = (reversed_at is not null)),
  check (status <> 'rejected' or reject_reason is not null)
);
create index on payments (org_id, paid_on desc);
create index on payments (contract_id);
create index on payments (org_id, status) where status = 'pending';

create table payment_allocations (
  payment_id      uuid not null references payments(id),
  installment_id  uuid not null references installments(id),
  amount          bigint not null check (amount > 0),
  primary key (payment_id, installment_id)
);

create table contract_adjustments (
  id           uuid primary key default gen_random_uuid(),
  contract_id  uuid not null references contracts(id),
  kind         text not null check (kind in ('early_payoff_discount','forgiveness','return_full','return_partial','bad_debt','restructure','acceleration')),
  amount       bigint not null default 0 check (amount >= 0),   -- только уменьшение долга (или 0)
  reason       text not null,
  payload      jsonb not null default '{}',
  created_by   uuid not null references users(id),
  created_at   timestamptz not null default now()
);

create table contract_events (                       -- журнал, только INSERT
  id             bigserial primary key,
  contract_id    uuid not null references contracts(id),
  org_id         uuid not null references orgs(id),
  type           text not null,
  actor_user_id  uuid references users(id),
  payload        jsonb not null default '{}',
  created_at     timestamptz not null default now(),
  -- цепочка хэшей внутри договора: подмену любой записи задним числом видно
  prev_hash      bytea,
  hash           bytea not null
);
create index on contract_events (contract_id, id);

-- hash = sha256(prev_hash || contract_id || type || payload || created_at); считается базой, не кодом
-- security definer: цепочка считается по всем записям договора, независимо от RLS вызывающего
create or replace function contract_events_chain() returns trigger language plpgsql
  security definer set search_path = public, pg_temp as $$
begin
  select e.hash into new.prev_hash from contract_events e
   where e.contract_id = new.contract_id order by e.id desc limit 1;
  new.hash := digest(coalesce(new.prev_hash, ''::bytea)
                     || convert_to(new.contract_id::text || new.type || new.payload::text || new.created_at::text, 'UTF8'),
                     'sha256');
  return new;
end $$;
create trigger contract_events_chain before insert on contract_events
  for each row execute function contract_events_chain();

create table payment_promises (
  id           uuid primary key default gen_random_uuid(),
  contract_id  uuid not null references contracts(id),
  promised_on  date not null,
  amount       bigint check (amount > 0),
  note         text,
  status       text not null default 'open' check (status in ('open','kept','broken')),
  created_by   uuid not null references users(id),
  created_at   timestamptz not null default now()
);

-- Мурабаха: компания сначала покупает и получает товар сама (HAL-02). Без этой записи договор не активируется.
create table murabaha_purchases (
  contract_id         uuid primary key references contracts(id),
  supplier_name       text not null,                     -- магазин-поставщик (третье лицо, HAL-05)
  supplier_inn        text,
  supplier_org_id     uuid references orgs(id),          -- если поставщик тоже на платформе
  purchase_price      bigint not null check (purchase_price > 0),
  supplier_discount   bigint not null default 0 check (supplier_discount >= 0),
  direct_costs        bigint not null default 0 check (direct_costs >= 0),   -- только оплаченное третьим лицам
  paid_by_company     boolean not null check (paid_by_company),              -- оплата со счёта компании, не клиентом
  purchase_doc_file_id uuid references files(id),        -- чек/накладная на компанию
  purchased_at        timestamptz not null,
  goods_received_at   timestamptz,                       -- переход риска к компании (кабд)
  received_by_user_id uuid references users(id),          -- сотрудник КОМПАНИИ, принявший товар (не поставщика, D-042)
  receipt_mode        text not null default 'strict' check (receipt_mode in ('strict','constructive')),  -- HAL-03; constructive — только профиль AAOIFI
  agent_person_id     uuid references persons(id),       -- только для murabaha_agent (HAL-04)
  agent_notice_at     timestamptz,
  company_accept_at   timestamptz,
  check (goods_received_at is null or goods_received_at >= purchased_at),
  check (agent_person_id is null or (agent_notice_at is not null and company_accept_at > agent_notice_at))
);

-- «Мне сейчас трудно платить» (HAL-32): заявление клиента → решение магазина об отсрочке без надбавки (инзар)
create table hardship_requests (
  id           uuid primary key default gen_random_uuid(),
  contract_id  uuid not null references contracts(id),
  person_id    uuid not null references persons(id),
  message      text,
  status       text not null default 'open' check (status in ('open','granted','declined')),
  decided_by   uuid references users(id),
  decided_at   timestamptz,
  decision_note text,
  created_at   timestamptz not null default now()
);
create index on hardship_requests (contract_id, status);

-- Садака-фонд магазина (HAL-110…112): учитывается ОТДЕЛЬНО от долга и не является доходом магазина
create table charity_ledger (
  id                    uuid primary key default gen_random_uuid(),
  org_id                uuid not null references orgs(id),
  contract_id           uuid references contracts(id),
  kind                  text not null check (kind in ('obligation','received','paid_out')),
  amount                bigint not null check (amount > 0),
  recipient             text,                            -- для paid_out: фонд/получатель
  confirmation_file_id  uuid references files(id),
  created_by            uuid references users(id),
  created_at            timestamptz not null default now(),
  check (kind <> 'paid_out' or recipient is not null)
);
create index on charity_ledger (org_id, created_at);

-- ---------------------------------------------------------------- рейтинг и отзывы
create table person_scores (
  person_id        uuid primary key references persons(id),
  score            smallint check (score between 0 and 100),   -- null = «новый клиент»
  tier             text not null check (tier in ('new','excellent','good','fair','weak','risky')),
  reasons          text[] not null default '{}',
  facts            jsonb not null default '{}',
  formula_version  smallint not null,
  computed_at      timestamptz not null default now()
);

create table reviews (
  id              uuid primary key default gen_random_uuid(),
  contract_id     uuid not null references contracts(id),
  direction       text not null check (direction in ('org_to_person','person_to_org')),
  org_id          uuid not null references orgs(id),
  person_id       uuid not null references persons(id),
  author_user_id  uuid not null references users(id),
  stars           smallint not null check (stars between 1 and 5),
  tags            text[] not null default '{}',
  body            text,
  status          text not null default 'published' check (status in ('published','hidden','disputed')),
  reply_body      text,
  reply_at        timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (contract_id, direction)
);

create table review_disputes (
  id                 uuid primary key default gen_random_uuid(),
  review_id          uuid not null references reviews(id),
  opened_by_user_id  uuid not null references users(id),
  reason             text not null,
  status             text not null default 'open' check (status in ('open','upheld','rejected')),
  resolved_by        uuid references users(id),
  resolved_at        timestamptz,
  resolution_note    text
);

-- Спор клиента по отметке «злостная просрочка» (D-047, 05 §4.5). Пока спор открыт, отметка не видна
-- другим магазинам и не входит в рейтинг. Видимость другим магазинам считается кодом:
-- contracts.delinquency_set_at + 7 дней и нет открытого спора.
create table delinquency_disputes (
  id                 uuid primary key default gen_random_uuid(),
  contract_id        uuid not null references contracts(id),
  opened_by_user_id  uuid not null references users(id),
  reason             text not null,
  status             text not null default 'open' check (status in ('open','upheld','removed')), -- upheld — отметка остаётся, removed — снята
  store_evidence     jsonb not null default '[]',               -- договор, платежи, переписка — доказывает магазин
  due_at             timestamptz not null default now() + interval '14 days',
  resolved_by        uuid references users(id),
  resolved_at        timestamptz,
  resolution_note    text,
  created_at         timestamptz not null default now(),
  check ((status = 'open') = (resolved_at is null))
);
create unique index delinquency_one_open_dispute on delinquency_disputes (contract_id) where status = 'open';

-- ---------------------------------------------------------------- уведомления
create table notification_templates (
  code      text not null,
  channel   text not null check (channel in ('push','sms','inapp','telegram','max')),
  locale    text not null default 'ru',
  title     text,
  body      text not null,
  is_active boolean not null default true,
  primary key (code, channel, locale)
);

create table notifications (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid references users(id),
  person_id            uuid references persons(id),
  phone                text,
  org_id               uuid references orgs(id),        -- кто платит за SMS
  contract_id          uuid references contracts(id),
  installment_id       uuid references installments(id),
  code                 text not null,
  channel              text not null check (channel in ('push','sms','inapp','telegram','max')),
  payload              jsonb not null default '{}',
  status               text not null default 'queued' check (status in ('queued','sent','delivered','read','failed','cancelled')),
  scheduled_for        timestamptz not null default now(),
  sent_at              timestamptz,
  delivered_at         timestamptz,
  read_at              timestamptz,
  provider_message_id  text,
  cost_kop             int,
  error                text,
  created_at           timestamptz not null default now(),
  check (user_id is not null or person_id is not null or phone is not null)
);
create index on notifications (status, scheduled_for) where status = 'queued';
create index on notifications (user_id, created_at desc);
create index on notifications (org_id, created_at) where channel = 'sms';

create table notification_prefs (
  user_id  uuid not null references users(id),
  code     text not null,
  enabled  boolean not null,
  primary key (user_id, code)
);

-- ---------------------------------------------------------------- маркетплейс (фаза 3)
create table products (
  id                   uuid primary key default gen_random_uuid(),
  org_id               uuid not null references orgs(id),
  category_id          int references categories(id),
  title                text not null,
  description          text,
  price                bigint not null check (price > 0),
  status               text not null default 'draft' check (status in ('draft','moderation','active','hidden','rejected')),
  stock_status         text not null default 'in_stock' check (stock_status in ('in_stock','on_order','out')),
  installment_enabled  boolean not null default true,
  attributes           jsonb not null default '{}',
  search               tsvector generated always as (
                         setweight(to_tsvector('russian', coalesce(title,'')), 'A') ||
                         setweight(to_tsvector('russian', coalesce(description,'')), 'C')) stored,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index on products using gin (search);
create index on products (org_id, status);
create index on products (category_id, status, price);

create table product_photos (
  product_id  uuid not null references products(id),
  file_id     uuid not null references files(id),
  sort        smallint not null default 0,
  primary key (product_id, file_id)
);

create table favorites (
  user_id     uuid not null references users(id),
  product_id  uuid not null references products(id),
  created_at  timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table applications (                      -- заявка на рассрочку из маркетплейса
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references orgs(id),
  user_id        uuid not null references users(id),
  person_id      uuid references persons(id),
  items          jsonb not null,                 -- снимок: товар, цена, количество
  cash_price     bigint not null check (cash_price > 0),
  tariff_id      uuid references tariffs(id),
  term_months    smallint,
  down_payment   bigint,
  quote          jsonb,
  comment        text,
  status         text not null default 'submitted'
                   check (status in ('submitted','in_review','offer','accepted','contract_created','rejected','cancelled','expired')),
  offer          jsonb,
  contract_id    uuid references contracts(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index on applications (org_id, status, created_at desc);
create index on applications (user_id, created_at desc);

-- ---------------------------------------------------------------- тарифы платформы
create table plans (
  code                    text primary key,
  name                    text not null,
  price_month             bigint not null,
  active_contracts_limit  int,
  sms_included            int not null default 0,
  employees_limit         int,                               -- null = без лимита (D-046)
  overage_per_contract    bigint not null default 0,         -- копейки за активный договор сверх лимита в месяц (300 = 3 ₽)
  sms_price               bigint not null default 1200,      -- копейки за SMS-напоминание с баланса (12 ₽)
  features                jsonb not null default '{}'
);

create table subscriptions (
  org_id              uuid primary key references orgs(id),
  plan_code           text not null references plans(code),
  status              text not null check (status in ('trial','active','past_due','cancelled')),
  current_period_end  date not null,
  created_at          timestamptz not null default now()
);

create table usage_counters (
  org_id            uuid not null references orgs(id),
  period            date not null,                 -- первое число месяца
  active_contracts  int not null default 0,
  sms_sent          int not null default 0,
  sms_cost_kop      bigint not null default 0,
  primary key (org_id, period)
);

-- ---------------------------------------------------------------- админка, импорт, аудит
create table imports (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references orgs(id),
  file_id     uuid not null references files(id),
  status      text not null default 'uploaded' check (status in ('uploaded','mapped','validating','ready','importing','done','failed')),
  mapping     jsonb,
  stats       jsonb,
  errors      jsonb,
  created_by  uuid not null references users(id),
  created_at  timestamptz not null default now()
);

create table audit_log (                          -- кто что смотрел/менял (чувствительное)
  id             bigserial primary key,
  actor_user_id  uuid references users(id),
  actor_org_id   uuid references orgs(id),
  action         text not null,                  -- person.view_history, document.download, payment.reverse…
  entity         text not null,
  entity_id      uuid,
  ip             inet,
  meta           jsonb not null default '{}',
  created_at     timestamptz not null default now()
);
create index on audit_log (actor_org_id, created_at desc);
create index on audit_log (entity, entity_id);

-- =============================================================================
-- RLS: изоляция магазинов и клиентов. API выполняет каждый запрос в транзакции и ставит:
--   select set_config('app.user_id', '<uuid>', true),
--          set_config('app.org_id',  '<uuid или пусто>', true),
--          set_config('app.surface', 'business' | 'client' | 'admin' | 'system', true);
-- Подключение API — роль app_api (без BYPASSRLS). Фоновые задачи — app_system (BYPASSRLS).
--
-- Правила (docs/11 §4–5):
--   * каждая политика требует контекст: без set_config не видно ничего;
--   * магазин (business) видит и пишет только своё: org_id = app_org(), а в дочерних
--     таблицах договора — только по договорам своего магазина;
--   * клиент (client) — чтение своего (договоры, где он покупатель или поручитель) и
--     только явно разрешённые действия: сообщить об оплате, «трудно платить», спор, отзыв;
--   * админка (admin) — чтение; запись — отдельными политиками по мере появления функций
--     (сейчас: справочники и проверка магазина);
--   * system под app_api не видит ничего: фоновые задачи — только ролью app_system.
-- Чтение и запись — разными политиками: политика «for all» по видимости договора дала бы
-- писать каждому, кто договор видит (клиенту, админке).
-- Подзапросы в политиках привязываются к таблицам при создании политики, поэтому их
-- нельзя подменить временной таблицей; функции ниже ищут объекты только в pg_catalog.
--
-- Без RLS — сознательно, с причиной (страж — тест «каждая таблица с org_id/contract_id под RLS»):
--   users, sessions, devices, otp_codes — с ними работает модуль входа до появления
--     контекста запроса (вход, обновление токена);
--   persons, person_phones — люди глобальны, доступ только через функции API,
--     которые проверяют карточку магазина и согласие клиента (§5).
-- =============================================================================
create or replace function app_org() returns uuid language sql stable as
  $$ select nullif(pg_catalog.current_setting('app.org_id', true), '')::uuid $$;
create or replace function app_user() returns uuid language sql stable as
  $$ select nullif(pg_catalog.current_setting('app.user_id', true), '')::uuid $$;
create or replace function app_surface() returns text language sql stable as
  $$ select coalesce(nullif(pg_catalog.current_setting('app.surface', true), ''), 'none') $$;
-- Человек, связанный с текущим пользователем клиентского приложения.
-- security definer: видит persons целиком; search_path закреплён, таблица указана со
-- схемой — подложить свою «persons» во временной схеме нельзя.
create or replace function app_person() returns uuid language sql stable security definer
  set search_path = pg_catalog, pg_temp as
  $$ select p.id from public.persons p where p.user_id = public.app_user() $$;

-- Поручитель ли текущий клиент по договору. security definer — чтобы политика contracts
-- не ссылалась на RLS contract_guarantors, а та — обратно на contracts (бесконечная рекурсия).
create or replace function app_is_guarantor(contract uuid) returns boolean language sql stable security definer
  set search_path = pg_catalog, pg_temp as
  $$ select exists (select 1 from public.contract_guarantors g
                     where g.contract_id = contract and g.person_id = public.app_person()) $$;

-- Временные таблицы приложению не нужны; без них нечем подменять объекты по search_path.
do $$ begin
  execute format('revoke temporary on database %I from public', current_database());
end $$;

-- ---------------------------------------------------------------- справочники: читают все поверхности, пишет админка
alter table cities                 enable row level security;
alter table categories             enable row level security;
alter table holidays               enable row level security;
alter table notification_templates enable row level security;
alter table plans                  enable row level security;
create policy cities_read on cities for select using (app_surface() in ('business','client','admin'));
create policy cities_admin on cities for all using (app_surface() = 'admin') with check (app_surface() = 'admin');
create policy categories_read on categories for select using (app_surface() in ('business','client','admin'));
create policy categories_admin on categories for all using (app_surface() = 'admin') with check (app_surface() = 'admin');
create policy holidays_read on holidays for select using (app_surface() in ('business','client','admin'));
create policy holidays_admin on holidays for all using (app_surface() = 'admin') with check (app_surface() = 'admin');
create policy notification_templates_read on notification_templates for select using (app_surface() in ('business','client','admin'));
create policy notification_templates_admin on notification_templates for all using (app_surface() = 'admin') with check (app_surface() = 'admin');
create policy plans_read on plans for select using (app_surface() in ('business','client','admin'));
create policy plans_admin on plans for all using (app_surface() = 'admin') with check (app_surface() = 'admin');

-- ---------------------------------------------------------------- магазины
alter table orgs enable row level security;
-- Карточка магазина видна всем поверхностям (название в «Мои магазины», витрина)
create policy orgs_read on orgs for select using (app_surface() in ('business','client','admin'));
create policy orgs_business_update on orgs for update
  using (app_surface() = 'business' and id = app_org())
  with check (app_surface() = 'business' and id = app_org());
create policy orgs_admin_update on orgs for update   -- проверка и блокировка магазина
  using (app_surface() = 'admin') with check (app_surface() = 'admin');

alter table org_branches enable row level security;
create policy org_branches_business on org_branches for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org());
create policy org_branches_admin_read on org_branches for select using (app_surface() = 'admin');

alter table org_members enable row level security;
-- Свои места работы человек видит на любой поверхности: вход, «Мои магазины», выбор магазина
create policy org_members_self_read on org_members for select
  using (app_surface() in ('business','client','admin') and user_id = app_user());
create policy org_members_business on org_members for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org());
create policy org_members_admin_read on org_members for select using (app_surface() = 'admin');

alter table org_clients enable row level security;
create policy org_clients_business on org_clients for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org());
create policy org_clients_admin_read on org_clients for select using (app_surface() = 'admin');

alter table lookup_grants enable row level security;
create policy lookup_grants_business on lookup_grants for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org());
create policy lookup_grants_client_read on lookup_grants for select
  using (app_surface() = 'client' and person_id = app_person());
create policy lookup_grants_admin_read on lookup_grants for select using (app_surface() = 'admin');

alter table files enable row level security;
create policy files_business on files for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org());
-- Клиент загружает своё (скриншот перевода) — без магазина или для магазина своего договора
create policy files_client on files for all
  using (app_surface() = 'client' and owner_user_id = app_user())
  with check (app_surface() = 'client' and owner_user_id = app_user()
              and (org_id is null or exists (select 1 from contracts c where c.org_id = files.org_id)));
create policy files_public_read on files for select
  using (visibility = 'public' and app_surface() in ('business','client','admin'));
create policy files_admin_read on files for select using (app_surface() = 'admin');

-- ---------------------------------------------------------------- тарифы и договоры
alter table tariffs enable row level security;
create policy tariffs_business on tariffs for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org());
create policy tariffs_public_read on tariffs for select using (is_active and app_surface() = 'client');
create policy tariffs_admin_read on tariffs for select using (app_surface() = 'admin');

alter table contracts enable row level security;
-- Магазин видит только свои договоры
create policy contracts_business on contracts for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org());
-- Клиент видит свои договоры и те, где он поручитель (только чтение)
create policy contracts_client on contracts for select
  using (app_surface() = 'client' and (person_id = app_person() or app_is_guarantor(id)));
create policy contracts_admin on contracts for select using (app_surface() = 'admin');

-- Дочерние таблицы договора: читает тот, кто видит договор (RLS contracts действует и в
-- подзапросе); пишет только магазин — и только по договорам своего магазина.
alter table contract_items        enable row level security;
alter table contract_guarantors   enable row level security;
alter table contract_documents    enable row level security;
alter table contract_signatures   enable row level security;
alter table contract_adjustments  enable row level security;
alter table payment_promises      enable row level security;
alter table installments          enable row level security;
alter table murabaha_purchases    enable row level security;

create policy contract_items_read on contract_items for select
  using (exists (select 1 from contracts c where c.id = contract_items.contract_id));
create policy contract_items_business on contract_items for all
  using (app_surface() = 'business' and exists (select 1 from contracts c where c.id = contract_items.contract_id and c.org_id = app_org()))
  with check (app_surface() = 'business' and exists (select 1 from contracts c where c.id = contract_items.contract_id and c.org_id = app_org()));

create policy contract_guarantors_read on contract_guarantors for select
  using (exists (select 1 from contracts c where c.id = contract_guarantors.contract_id));
create policy contract_guarantors_business on contract_guarantors for all
  using (app_surface() = 'business' and exists (select 1 from contracts c where c.id = contract_guarantors.contract_id and c.org_id = app_org()))
  with check (app_surface() = 'business' and exists (select 1 from contracts c where c.id = contract_guarantors.contract_id and c.org_id = app_org()));

create policy contract_documents_read on contract_documents for select
  using (exists (select 1 from contracts c where c.id = contract_documents.contract_id));
create policy contract_documents_business on contract_documents for all
  using (app_surface() = 'business' and exists (select 1 from contracts c where c.id = contract_documents.contract_id and c.org_id = app_org()))
  with check (app_surface() = 'business' and exists (select 1 from contracts c where c.id = contract_documents.contract_id and c.org_id = app_org()));

create policy contract_signatures_read on contract_signatures for select
  using (exists (select 1 from contracts c where c.id = contract_signatures.contract_id));
create policy contract_signatures_business on contract_signatures for all
  using (app_surface() = 'business' and exists (select 1 from contracts c where c.id = contract_signatures.contract_id and c.org_id = app_org()))
  with check (app_surface() = 'business' and exists (select 1 from contracts c where c.id = contract_signatures.contract_id and c.org_id = app_org()));

create policy contract_adjustments_read on contract_adjustments for select
  using (exists (select 1 from contracts c where c.id = contract_adjustments.contract_id));
create policy contract_adjustments_business on contract_adjustments for all
  using (app_surface() = 'business' and exists (select 1 from contracts c where c.id = contract_adjustments.contract_id and c.org_id = app_org()))
  with check (app_surface() = 'business' and exists (select 1 from contracts c where c.id = contract_adjustments.contract_id and c.org_id = app_org()));

create policy payment_promises_read on payment_promises for select
  using (exists (select 1 from contracts c where c.id = payment_promises.contract_id));
create policy payment_promises_business on payment_promises for all
  using (app_surface() = 'business' and exists (select 1 from contracts c where c.id = payment_promises.contract_id and c.org_id = app_org()))
  with check (app_surface() = 'business' and exists (select 1 from contracts c where c.id = payment_promises.contract_id and c.org_id = app_org()));

create policy installments_read on installments for select
  using (exists (select 1 from contracts c where c.id = installments.contract_id));
create policy installments_business on installments for all
  using (app_surface() = 'business' and exists (select 1 from contracts c where c.id = installments.contract_id and c.org_id = app_org()))
  with check (app_surface() = 'business' and exists (select 1 from contracts c where c.id = installments.contract_id and c.org_id = app_org()));

create policy murabaha_read on murabaha_purchases for select
  using (exists (select 1 from contracts c where c.id = murabaha_purchases.contract_id));
create policy murabaha_business on murabaha_purchases for all
  using (app_surface() = 'business' and exists (select 1 from contracts c where c.id = murabaha_purchases.contract_id and c.org_id = app_org()))
  with check (app_surface() = 'business' and exists (select 1 from contracts c where c.id = murabaha_purchases.contract_id and c.org_id = app_org()));

-- Журнал договора: читает тот, кто видит договор; добавляет только магазин (изменить и
-- удалить нельзя никому — триггер ниже)
alter table contract_events enable row level security;
create policy contract_events_read on contract_events for select
  using (exists (select 1 from contracts c where c.id = contract_events.contract_id));
create policy contract_events_business_insert on contract_events for insert
  with check (app_surface() = 'business' and org_id = app_org()
              and exists (select 1 from contracts c where c.id = contract_events.contract_id and c.org_id = app_org()));

-- ---------------------------------------------------------------- деньги
alter table payments enable row level security;
create policy payments_business on payments for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org());
create policy payments_client_read on payments for select
  using (app_surface() = 'client' and exists (select 1 from contracts c where c.id = payments.contract_id));
-- Клиент может только СООБЩИТЬ об оплате (pending), подтверждает магазин
create policy payments_client_report on payments for insert
  with check (app_surface() = 'client' and source = 'client_report' and status = 'pending'
              and exists (select 1 from contracts c where c.id = payments.contract_id and c.person_id = app_person()));
create policy payments_admin on payments for select using (app_surface() = 'admin');

alter table payment_allocations enable row level security;
create policy payment_allocations_read on payment_allocations for select
  using (exists (select 1 from payments p where p.id = payment_allocations.payment_id));
create policy payment_allocations_business on payment_allocations for all
  using (app_surface() = 'business' and exists (select 1 from payments p where p.id = payment_allocations.payment_id and p.org_id = app_org()))
  with check (app_surface() = 'business' and exists (select 1 from payments p where p.id = payment_allocations.payment_id and p.org_id = app_org()));

-- ---------------------------------------------------------------- исламские правила
alter table hardship_requests enable row level security;
create policy hardship_by_contract on hardship_requests for select
  using (exists (select 1 from contracts c where c.id = hardship_requests.contract_id));
-- Заявление «трудно платить» — только по своему договору
create policy hardship_client_insert on hardship_requests for insert
  with check (app_surface() = 'client' and person_id = app_person()
              and exists (select 1 from contracts c where c.id = hardship_requests.contract_id and c.person_id = app_person()));
create policy hardship_business_decide on hardship_requests for update
  using (app_surface() = 'business' and exists (select 1 from contracts c where c.id = hardship_requests.contract_id and c.org_id = app_org()))
  with check (app_surface() = 'business' and exists (select 1 from contracts c where c.id = hardship_requests.contract_id and c.org_id = app_org()));

alter table charity_ledger enable row level security;
create policy charity_business on charity_ledger for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org());
create policy charity_client_read on charity_ledger for select
  using (app_surface() = 'client' and exists (select 1 from contracts c where c.id = charity_ledger.contract_id));
create policy charity_admin_read on charity_ledger for select using (app_surface() = 'admin');

alter table delinquency_disputes enable row level security;
create policy delinquency_disputes_read on delinquency_disputes for select
  using (exists (select 1 from contracts c where c.id = delinquency_disputes.contract_id));
-- Спор открывает покупатель по своему договору; доказательства добавляет магазин
create policy delinquency_disputes_client_open on delinquency_disputes for insert
  with check (app_surface() = 'client' and opened_by_user_id = app_user()
              and exists (select 1 from contracts c where c.id = delinquency_disputes.contract_id and c.person_id = app_person()));
create policy delinquency_disputes_business_update on delinquency_disputes for update
  using (app_surface() = 'business' and exists (select 1 from contracts c where c.id = delinquency_disputes.contract_id and c.org_id = app_org()))
  with check (app_surface() = 'business' and exists (select 1 from contracts c where c.id = delinquency_disputes.contract_id and c.org_id = app_org()));

-- ---------------------------------------------------------------- рейтинг и отзывы
alter table person_scores enable row level security;
-- Считает и пишет только фоновая задача (app_system). Клиент видит свой рейтинг;
-- магазин — только при действующем согласии клиента (lookup_grants)
create policy person_scores_client_read on person_scores for select
  using (app_surface() = 'client' and person_id = app_person());
create policy person_scores_business_read on person_scores for select
  using (app_surface() = 'business' and exists (
    select 1 from lookup_grants g
     where g.org_id = app_org() and g.person_id = person_scores.person_id
       and g.status = 'approved' and g.valid_until > now()));
create policy person_scores_admin_read on person_scores for select using (app_surface() = 'admin');

alter table reviews enable row level security;
create policy reviews_business_read on reviews for select using (app_surface() = 'business' and org_id = app_org());
create policy reviews_business_insert on reviews for insert
  with check (app_surface() = 'business' and org_id = app_org() and direction = 'org_to_person'
              and exists (select 1 from contracts c where c.id = reviews.contract_id and c.org_id = app_org()));
create policy reviews_business_update on reviews for update   -- свой отзыв и ответ на отзыв клиента
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org());
create policy reviews_client_read on reviews for select using (app_surface() = 'client' and person_id = app_person());
create policy reviews_client_write on reviews for insert
  with check (app_surface() = 'client' and person_id = app_person() and direction = 'person_to_org'
              and exists (select 1 from contracts c where c.id = reviews.contract_id and c.person_id = app_person()));
create policy reviews_client_update on reviews for update
  using (app_surface() = 'client' and person_id = app_person() and direction = 'person_to_org')
  with check (app_surface() = 'client' and person_id = app_person() and direction = 'person_to_org');
create policy reviews_admin_read on reviews for select using (app_surface() = 'admin');

alter table review_disputes enable row level security;
create policy review_disputes_read on review_disputes for select
  using (exists (select 1 from reviews r where r.id = review_disputes.review_id));
create policy review_disputes_open on review_disputes for insert
  with check (app_surface() in ('business','client') and opened_by_user_id = app_user()
              and exists (select 1 from reviews r where r.id = review_disputes.review_id));

-- ---------------------------------------------------------------- уведомления (создаёт app_system)
alter table notifications enable row level security;
create policy notifications_own on notifications for select
  using (app_surface() in ('business','client','admin') and user_id = app_user());
create policy notifications_own_read_mark on notifications for update   -- «прочитано»
  using (app_surface() in ('business','client','admin') and user_id = app_user())
  with check (app_surface() in ('business','client','admin') and user_id = app_user());
create policy notifications_business_read on notifications for select   -- журнал SMS магазина
  using (app_surface() = 'business' and org_id = app_org());
create policy notifications_admin_read on notifications for select using (app_surface() = 'admin');

alter table notification_prefs enable row level security;
create policy notification_prefs_own on notification_prefs for all
  using (app_surface() in ('business','client','admin') and user_id = app_user())
  with check (app_surface() in ('business','client','admin') and user_id = app_user());

-- ---------------------------------------------------------------- маркетплейс
alter table products enable row level security;
create policy products_business on products for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org());
create policy products_public_read on products for select
  using (status = 'active' and app_surface() in ('business','client','admin'));
create policy products_admin_read on products for select using (app_surface() = 'admin');

alter table product_photos enable row level security;
create policy product_photos_read on product_photos for select
  using (exists (select 1 from products p where p.id = product_photos.product_id));
create policy product_photos_business on product_photos for all
  using (app_surface() = 'business' and exists (select 1 from products p where p.id = product_photos.product_id and p.org_id = app_org()))
  with check (app_surface() = 'business' and exists (select 1 from products p where p.id = product_photos.product_id and p.org_id = app_org()));

alter table favorites enable row level security;
create policy favorites_own on favorites for all
  using (app_surface() = 'client' and user_id = app_user())
  with check (app_surface() = 'client' and user_id = app_user());

alter table applications enable row level security;
create policy applications_business on applications for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org());
create policy applications_client_read on applications for select
  using (app_surface() = 'client' and user_id = app_user());
create policy applications_client_submit on applications for insert
  with check (app_surface() = 'client' and user_id = app_user() and status = 'submitted');
create policy applications_client_update on applications for update   -- отменить свою заявку
  using (app_surface() = 'client' and user_id = app_user())
  with check (app_surface() = 'client' and user_id = app_user());
create policy applications_admin_read on applications for select using (app_surface() = 'admin');

-- ---------------------------------------------------------------- платформа (счета и лимиты пишет app_system)
alter table subscriptions enable row level security;
create policy subscriptions_business_read on subscriptions for select using (app_surface() = 'business' and org_id = app_org());
create policy subscriptions_admin_read on subscriptions for select using (app_surface() = 'admin');

alter table usage_counters enable row level security;
create policy usage_counters_business_read on usage_counters for select using (app_surface() = 'business' and org_id = app_org());
create policy usage_counters_admin_read on usage_counters for select using (app_surface() = 'admin');

alter table imports enable row level security;
create policy imports_business on imports for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org());
create policy imports_admin_read on imports for select using (app_surface() = 'admin');

-- Аудит: пишет любая поверхность от своего имени, читает только админка
alter table audit_log enable row level security;
create policy audit_log_write on audit_log for insert
  with check (app_surface() in ('business','client','admin') and actor_user_id = app_user()
              and (actor_org_id is null or actor_org_id = app_org()));
create policy audit_log_admin_read on audit_log for select using (app_surface() = 'admin');

-- Журнал событий — только добавление
create or replace function forbid_change() returns trigger language plpgsql as
  $$ begin raise exception '% is append-only', tg_table_name; end $$;
create trigger contract_events_append_only before update or delete on contract_events
  for each row execute function forbid_change();
create trigger audit_log_append_only before update or delete on audit_log
  for each row execute function forbid_change();

-- Мурабаха: договор с клиентом — только после покупки и получения товара компанией (HAL-02)
-- security definer: проверка видит сотрудников и поставщика, а не только то, что пускает RLS магазина
create or replace function contracts_murabaha_guard() returns trigger language plpgsql
  security definer set search_path = public, pg_temp as $$
declare r record; prof text;
begin
  if new.deal_type <> 'store_sale' and new.status = 'active' and old.status is distinct from 'active' then
    select * into r from murabaha_purchases where contract_id = new.id;
    if r is null or r.goods_received_at is null or r.received_by_user_id is null then
      raise exception 'Мурабаха %: нельзя активировать договор до покупки и получения товара компанией', new.number;
    end if;
    -- товар принимает сотрудник самой компании, а не поставщик (Муфтият РД; D-042)
    if not exists (select 1 from org_members m
                   where m.org_id = new.org_id and m.user_id = r.received_by_user_id and m.status = 'active') then
      raise exception 'Мурабаха %: товар должен принять сотрудник компании', new.number;
    end if;
    if r.supplier_org_id is not null and exists (select 1 from org_members m
                   where m.org_id = r.supplier_org_id and m.user_id = r.received_by_user_id) then
      raise exception 'Мурабаха %: товар принял сотрудник поставщика — нужна приёмка компанией', new.number;
    end if;
    select sharia_profile into prof from orgs where id = new.org_id;
    if r.receipt_mode = 'constructive' and prof <> 'aaoifi' then
      raise exception 'Мурабаха %: «конструктивное» владение допускается только в профиле AAOIFI', new.number;
    end if;
    if new.cost_price <> r.purchase_price - r.supplier_discount + r.direct_costs then
      raise exception 'Мурабаха %: себестоимость в договоре не совпадает с закупкой', new.number;
    end if;
  end if;
  return new;
end $$;
create trigger contracts_murabaha_guard before update on contracts
  for each row execute function contracts_murabaha_guard();

-- Шариатский профиль (D-042): опции AAOIFI недоступны шафиитскому профилю и «ДУМ ЧР 2026»;
-- при шафиитском профиле договор не активируется, пока не отмечено «клиент видел товар».
create or replace function contracts_sharia_guard() returns trigger language plpgsql
  security definer set search_path = public, pg_temp as $$
declare prof text;
begin
  select sharia_profile into prof from orgs where id = new.org_id;
  if prof <> 'aaoifi' and new.clauses ?| array['charity_pledge','binding_promise','urbun'] then
    raise exception 'Договор %: садака-обязательство, обязывающее обещание и урбун доступны только в профиле AAOIFI', new.number;
  end if;
  if tg_op = 'UPDATE' and prof <> 'aaoifi' and new.status = 'active' and old.status is distinct from 'active'
     and new.goods_inspected_at is null then
    raise exception 'Договор %: нельзя подписать, пока клиент не видел товар', new.number;
  end if;
  return new;
end $$;
create trigger contracts_sharia_guard before insert or update on contracts
  for each row execute function contracts_sharia_guard();

create or replace function tariffs_sharia_guard() returns trigger language plpgsql
  security definer set search_path = public, pg_temp as $$
begin
  if new.charity_penalty is not null
     and (select sharia_profile from orgs where id = new.org_id) <> 'aaoifi' then
    raise exception 'Тариф «%»: садака-обязательство доступно только в профиле AAOIFI', new.name;
  end if;
  return new;
end $$;
create trigger tariffs_sharia_guard before insert or update on tariffs
  for each row execute function tariffs_sharia_guard();

-- Смена профиля с AAOIFI: сначала выключить в тарифах то, что новому профилю недоступно.
-- Подписанные договоры не меняются — их условия зафиксированы при подписи (P2).
create or replace function orgs_profile_guard() returns trigger language plpgsql
  security definer set search_path = public, pg_temp as $$
begin
  if new.sharia_profile <> 'aaoifi' and old.sharia_profile = 'aaoifi'
     and exists (select 1 from tariffs t where t.org_id = new.id and t.charity_penalty is not null) then
    raise exception 'Магазин %: сначала выключите садака-обязательство в тарифах', new.name;
  end if;
  return new;
end $$;
create trigger orgs_profile_guard before update of sharia_profile on orgs
  for each row execute function orgs_profile_guard();

-- Цена договора после активации не растёт (P2 из 04-installments-engine.md)
create or replace function contracts_price_guard() returns trigger language plpgsql as $$
begin
  if old.status not in ('draft','awaiting_signature') then
    if new.total_price > old.total_price or new.installments_total > old.installments_total then
      raise exception 'Нельзя увеличить стоимость подписанного договора % (было %, стало %)', old.number, old.total_price, new.total_price;
    end if;
  end if;
  return new;
end $$;
create trigger contracts_price_guard before update on contracts
  for each row execute function contracts_price_guard();
