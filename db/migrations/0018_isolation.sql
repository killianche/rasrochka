-- =============================================================================
-- Миграция 0018 «isolation»: сквозной проход по изоляции перед приложением
-- покупателя (разбор docs/reviews/2026-11-04-client-app-and-isolation.md,
-- угол 1; матрица — apps/api/test/isolation-matrix.test.ts).
--
--   * Б-4: магазин и тариф покупатель напрямую не читает. orgs_read отдавал
--     любой поверхности все магазины любого статуса вместе с inn, phone и
--     settings; tariffs_public_read — активные тарифы любого магазина.
--     Теперь строку магазина видят его сотрудники (на любой поверхности —
--     «Мои магазины» в /v1/me) и админка; покупатель получает название,
--     адрес, телефон и реквизиты только функциями приложения покупателя
--     (0019) и только магазинов своих договоров. Условия рассрочки
--     покупатель видит только снимком в своём договоре (tariff_snapshot).
--   * Б-5: org_members_business был «for all» для любого сотрудника —
--     продавец мог бы сделать себя владельцем. Состав и роли пишут только
--     функции (register_org, сид); сотрудник только читает свой магазин.
--   * files_client: покупатель сам файлов не пишет — скриншот перевода
--     записывает payment_claim (security definer, 0017) после проверки, что
--     договор его. Политика вставки давала писать файл «для магазина любого
--     договора, который он видит», в том числе как поручитель.
-- =============================================================================

-- Работает ли текущий пользователь в магазине. security definer: политика
-- orgs не должна идти через RLS org_members, а та — через ограничения статуса
-- магазина обратно в orgs.
create or replace function public.app_is_member(p_org uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (select 1 from public.org_members m
                  where m.org_id = p_org and m.user_id = public.app_user() and m.status = 'active')
$$;
--> statement-breakpoint
revoke all on function public.app_is_member(uuid) from public;
--> statement-breakpoint
grant execute on function public.app_is_member(uuid) to app_api, app_system;
--> statement-breakpoint

-- ---------------------------------------------------------------- Б-4
drop policy orgs_read on public.orgs;
--> statement-breakpoint
create policy orgs_member_read on public.orgs for select
  using (public.app_surface() in ('business', 'client', 'admin') and public.app_is_member(id));
--> statement-breakpoint
create policy orgs_admin_read on public.orgs for select using (public.app_surface() = 'admin');
--> statement-breakpoint
drop policy tariffs_public_read on public.tariffs;
--> statement-breakpoint

-- ---------------------------------------------------------------- Б-5
drop policy org_members_business on public.org_members;
--> statement-breakpoint
create policy org_members_business_read on public.org_members for select
  using (public.app_surface() = 'business' and org_id = public.app_org());
--> statement-breakpoint

-- ---------------------------------------------------------------- файлы покупателя
drop policy files_client on public.files;
--> statement-breakpoint
create policy files_client_read on public.files for select
  using (public.app_surface() = 'client' and owner_user_id = public.app_user());
--> statement-breakpoint
drop policy if exists payments_client_report on public.payments;
--> statement-breakpoint

-- Витрина (0004): «магазин проверен и показан» — функцией, а не чтением orgs
-- под RLS покупателя (её больше нет).
create or replace function public.app_org_listed(p_org uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$ select exists (select 1 from public.orgs o where o.id = p_org and o.status = 'active' and o.is_listed) $$;
--> statement-breakpoint
revoke all on function public.app_org_listed(uuid) from public;
--> statement-breakpoint
grant execute on function public.app_org_listed(uuid) to app_api, app_system;
--> statement-breakpoint
drop policy products_client_read on public.products;
--> statement-breakpoint
create policy products_client_read on public.products for select
  using (public.app_surface() = 'client'
         and listing = 'listed' and status = 'active' and archived_at is null
         and public.app_org_listed(org_id)
         and exists (select 1 from public.categories c
                      where c.id = products.category_id and c.is_active));
--> statement-breakpoint

-- ---------------------------------------------------------------- поручитель и черновик
-- Ревью безопасности угла 1, п. 1: поручитель в любом статусе — в том числе
-- вписанный магазином без его согласия (contract_set_guarantor сразу ставит
-- 'paper') — видел под RLS договор покупателя целиком (заметки магазина,
-- отметку просрочки) и всё, что к нему привязано. Поручитель видит договор
-- только после своего согласия в приложении ('confirmed', 08 §1.2 «Я
-- поручитель» — следующий эпик); черновик покупатель не видит вовсе.
create or replace function public.app_is_guarantor(contract uuid) returns boolean language sql stable security definer
  set search_path = pg_catalog, pg_temp as
  $$ select exists (select 1 from public.contract_guarantors g
                     where g.contract_id = contract and g.person_id = public.app_person()
                       and g.status = 'confirmed') $$;
--> statement-breakpoint
drop policy contracts_client on public.contracts;
--> statement-breakpoint
create policy contracts_client on public.contracts for select
  using (public.app_surface() = 'client' and status <> 'draft'
         and (person_id = public.app_person() or public.app_is_guarantor(id)));
--> statement-breakpoint
-- Журнал договора (IP и id сотрудников, причины, суммы просрочки) покупатель
-- напрямую не читает: что ему показать — функции приложения покупателя (0019).
drop policy contract_events_read on public.contract_events;
--> statement-breakpoint
create policy contract_events_read on public.contract_events for select
  using (public.app_surface() in ('business', 'admin')
         and exists (select 1 from public.contracts c where c.id = contract_events.contract_id));
