-- =============================================================================
-- Миграция 0052 «whatsapp» (11.11.2026, D-101): кнопка WhatsApp рядом со
-- «Позвонить», если номер WhatsApp указан.
--
--   * org_clients.whatsapp — номер WhatsApp клиента, который вписал магазин.
--     Хранится у записи клиента магазина, как org_clients.phone (0014): другой
--     магазин его не видит (RLS org_clients_business_read), в persons и
--     person_phones он не попадает. Форма — как у телефона: +7XXXXXXXXXX.
--   * Пишет только функция org_client_set_whatsapp (у org_clients нет прав
--     на запись у роли API, 0014): право clients.edit, статус «можно менять»,
--     запись в журнал аудита, как у заметки.
--   * orgs.whatsapp (колонка с 0000) — та же форма; правит владелец магазина
--     (org.contacts) через политику orgs_business_update.
--   * Покупателю — store.whatsapp в карточке договора (client_contract) и в
--     карточке товара (client_catalog_product): рядом с уже отдаваемым телефоном
--     магазина. Тела функций — из 0020 и 0051, добавлено одно поле.
--   Платформа сама в WhatsApp ничего не шлёт (D-032): только ссылка wa.me.
-- =============================================================================

alter table public.org_clients add column whatsapp text
  constraint org_clients_whatsapp_check check (whatsapp ~ '^\+7\d{10}$');
--> statement-breakpoint
alter table public.orgs add constraint orgs_whatsapp_check check (whatsapp ~ '^\+7\d{10}$');
--> statement-breakpoint
create or replace function public.org_client_set_whatsapp(p_person uuid, p_whatsapp text, p_ip inet)
returns boolean
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_whatsapp text := nullif(btrim(coalesce(p_whatsapp, '')), '');
begin
  perform public.app_client_guard('clients.edit', 'write');
  if v_whatsapp is not null and v_whatsapp !~ '^\+79\d{9}$' then
    raise exception 'org_client_set_whatsapp: номер в виде +79XXXXXXXXX' using errcode = '22023';
  end if;
  update public.org_clients c set whatsapp = v_whatsapp, updated_at = now()
   where c.org_id = public.app_org() and c.person_id = p_person;
  if not found then
    return false;
  end if;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip)
  values (public.app_user(), public.app_org(), 'client.update', 'person', p_person, p_ip);
  return true;
end
$$;
--> statement-breakpoint
revoke all on function public.org_client_set_whatsapp(uuid, text, inet) from public;
--> statement-breakpoint
grant execute on function public.org_client_set_whatsapp(uuid, text, inet) to app_api;
--> statement-breakpoint
create or replace function public.client_contract(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  o public.orgs;
  d public.org_payment_details;
  v_last text;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  select * into c from public.contracts where id = p_id and id in (select public.app_client_contract_ids());
  if c.id is null then
    raise exception 'client: договора нет' using errcode = 'RS404';
  end if;
  select * into o from public.orgs where id = c.org_id;
  -- Магазин, который не может принимать оплаты (заблокирован, отклонён), — без реквизитов.
  if public.app_status_can(o.status, 'paymentsRecord') then
    select * into d from public.org_payment_details where org_id = c.org_id;
  end if;
  select p.last_name into v_last from public.persons p where p.id = c.person_id;
  return public.app_client_contract_row(c) || pg_catalog.jsonb_build_object(
    'dealType', c.deal_type,
    'buyerLastName', v_last,
    'prices', pg_catalog.jsonb_build_object(
      'cashPriceKop', c.cash_price, 'downPaymentKop', c.down_payment, 'markupKop', c.markup_amount,
      'totalPriceKop', c.total_price, 'termMonths', c.term_months),
    'store', pg_catalog.jsonb_build_object(
      'id', o.id, 'name', o.name, 'address', o.address, 'phone', o.phone, 'whatsapp', o.whatsapp,
      'payment', case when d.org_id is null then null else pg_catalog.jsonb_build_object(
        'sbpPhone', d.sbp_phone, 'sbpBank', d.sbp_bank, 'recipient', d.recipient,
        'cardNumber', d.card_number, 'cashAddress', coalesce(d.cash_address, o.address),
        'cashHours', d.cash_hours, 'note', d.note) end),
    'items', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                'name', i.name, 'qty', i.qty, 'amountKop', i.amount) order by i.amount desc, i.name), '[]'::jsonb)
                from public.contract_items i where i.contract_id = c.id),
    'schedule', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                   'seq', i.seq, 'dueDate', i.due_date, 'amountKop', i.amount,
                   'paidKop', i.paid_amount, 'waivedKop', i.waived_amount, 'status', i.status) order by i.seq), '[]'::jsonb)
                   from public.installments i where i.contract_id = c.id and i.is_active),
    'payments', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                   'id', p.id, 'amountKop', p.amount, 'paidOn', p.paid_on, 'method', p.method,
                   'source', p.source, 'status', p.status, 'kind', p.kind,
                   'reversalCode', p.reversal_code,
                   'rejectReason', case when p.source = 'client_report' then p.reject_reason end,
                   'hasScreenshot', p.evidence_file_id is not null,
                   'createdAt', p.created_at, 'confirmedAt', p.confirmed_at, 'reversedAt', p.reversed_at)
                   order by p.created_at desc, p.id), '[]'::jsonb)
                   from public.payments p where p.contract_id = c.id),
    'documents', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                    'id', x.id, 'kind', x.kind, 'createdAt', x.created_at) order by x.created_at desc), '[]'::jsonb)
                    from public.contract_documents x where x.contract_id = c.id and x.kind = 'contract_pdf'));
end
$$;
--> statement-breakpoint
create or replace function public.client_catalog_product(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v jsonb;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  select pg_catalog.jsonb_build_object(
           'id', p.id, 'orgId', p.org_id, 'title', p.title, 'description', p.description,
           'priceKop', p.price, 'stockStatus', p.stock_status,
           'installmentsAllowed', p.installment_enabled and coalesce(k.installments_allowed, true)
                                    and not public.app_goods_forbidden(p.title),
           'photos', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                         'fileId', pp.file_id, 'thumbFileId', coalesce(pp.thumb_file_id, pp.file_id))
                         order by pp.sort, pp.file_id), '[]'::jsonb)
                        from public.product_photos pp
                        join public.files f on f.id = pp.file_id and f.deleted_at is null
                       where pp.product_id = p.id),
           'tariffIds', (select coalesce(pg_catalog.jsonb_agg(tp.tariff_id), '[]'::jsonb)
                           from public.tariff_products tp
                           join public.tariffs t on t.id = tp.tariff_id and t.is_active
                          where tp.product_id = p.id),
           'store', pg_catalog.jsonb_build_object(
             'name', o.name, 'address', o.address, 'phone', o.phone, 'whatsapp', o.whatsapp,
             -- Часы работы — текстом, если магазин их указал («Пн–Сб 9:00–19:00»).
             'hours', case when pg_catalog.jsonb_typeof(o.hours) = 'string' then o.hours #>> '{}' end),
           'tariffs', (select coalesce(pg_catalog.jsonb_agg(public.app_catalog_tariff(t) order by t.sort, t.id), '[]'::jsonb)
                         from public.tariffs t
                        where t.org_id = p.org_id and t.is_active and t.markup_mode <> 'fixed'))
    into v
    from public.products p
    join public.orgs o on o.id = p.org_id and o.status = 'active'
    left join public.categories k on k.id = p.category_id
   where p.id = p_id
     and p.status = 'active' and p.archived_at is null and p.listing <> 'rejected'
     and p.stock_status <> 'out' and coalesce(k.is_active, true);
  return v;
end
$$;
