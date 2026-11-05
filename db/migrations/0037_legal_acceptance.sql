-- =============================================================================
-- Миграция 0037 «legal_acceptance»: согласие и правовые тексты (разбор цикла 9,
-- угол 2, Л-1 и Л-4).
--  * Покупатель при первом входе принимает правила и политику обработки данных:
--    какой документ, какая версия, когда, с какой поверхности — функцией
--    me_legal_accept. Текст и версия — packages/texts/src/ru/legal.ts; API
--    принимает только текущую версию.
--  * Договор хранит версию согласия на обработку данных, страница которого
--    вошла в PDF договора (contract_consent_set — в той же транзакции, что
--    фиксация условий); подписывается той же подписью, что договор.
--  * Журнал согласий не стирается при удалении аккаунта: это доказательство
--    (152-ФЗ ст. 9 ч. 3), личных данных в нём нет — только id входа.
-- =============================================================================

create table public.legal_acceptances (
  id bigserial primary key,
  user_id uuid not null references public.users (id),
  doc text not null check (doc in ('terms', 'privacy')),
  version text not null check (version ~ '^\d+\.\d+$'),
  surface text not null check (surface in ('client', 'business', 'admin')),
  ip inet,
  accepted_at timestamptz not null default now()
);
--> statement-breakpoint
create index legal_acceptances_user on public.legal_acceptances (user_id, doc, accepted_at desc);
--> statement-breakpoint
revoke all on public.legal_acceptances from app_api, app_system;
--> statement-breakpoint
grant usage on sequence public.legal_acceptances_id_seq to app_api;
--> statement-breakpoint

-- Что этот человек уже принял: последняя версия каждого документа.
create or replace function public.me_legal_state() returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'terms', (select a.version from public.legal_acceptances a
               where a.user_id = public.app_user() and a.doc = 'terms' order by a.accepted_at desc, a.id desc limit 1),
    'privacy', (select a.version from public.legal_acceptances a
                 where a.user_id = public.app_user() and a.doc = 'privacy' order by a.accepted_at desc, a.id desc limit 1))
$$;
--> statement-breakpoint
revoke all on function public.me_legal_state() from public;
--> statement-breakpoint
grant execute on function public.me_legal_state() to app_api;
--> statement-breakpoint

create or replace function public.me_legal_accept(p_terms text, p_privacy text, p_ip inet) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_user uuid := public.app_user();
begin
  if v_user is null or public.app_surface() is null then
    raise exception 'legal: нет входа' using errcode = '42501';
  end if;
  insert into public.legal_acceptances (user_id, doc, version, surface, ip)
  values (v_user, 'terms', p_terms, public.app_surface(), p_ip),
         (v_user, 'privacy', p_privacy, public.app_surface(), p_ip);
end
$$;
--> statement-breakpoint
revoke all on function public.me_legal_accept(text, text, inet) from public;
--> statement-breakpoint
grant execute on function public.me_legal_accept(text, text, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- договор
alter table public.contracts add column pd_consent_version text
  check (pd_consent_version is null or pd_consent_version ~ '^\d+\.\d+$');
--> statement-breakpoint
-- Версия согласия на странице PDF договора: ставится, когда условия
-- зафиксированы (договор ждёт подтверждения), и больше не меняется.
create or replace function public.contract_consent_set(p_id uuid, p_version text) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_contract_guard('contracts.sign', 'write');
  update public.contracts set pd_consent_version = p_version
   where id = p_id and org_id = public.app_org() and status = 'awaiting_signature'
     and pd_consent_version is distinct from p_version;
end
$$;
--> statement-breakpoint
revoke all on function public.contract_consent_set(uuid, text) from public;
--> statement-breakpoint
grant execute on function public.contract_consent_set(uuid, text) to app_api;
