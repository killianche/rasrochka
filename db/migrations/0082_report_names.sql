-- =============================================================================
-- Миграция 0082 «report_names» (16.11.2026; этап 8 переноса «Ночного сейфа», D-144).
-- Отчёт кабинета называет людей: «Собрали по графику» (кто платил с 1-го),
-- «Просрочено» по срокам (до 2 недель · 15–30 дней · больше месяца — с именами).
--
-- org_report_names(p_ids) — имя и фамилия людей из списка, у которых есть договор
-- в магазине сессии (app_org()); чужие и лишние id молча пропускаются. Роль API
-- persons напрямую не читает (как в 0081), поэтому — security definer со своей
-- проверкой права reports.view. Только ФИО — без телефона и паспорта.
-- =============================================================================

create or replace function public.org_report_names(p_ids uuid[]) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_action_guard('reports.view');
  return coalesce((
    select pg_catalog.jsonb_object_agg(pe.id::text, pg_catalog.jsonb_build_object(
             'lastName', pe.last_name, 'firstName', pe.first_name))
      from public.persons pe
     where pe.id = any(p_ids)
       and exists (select 1 from public.contracts c
                    where c.person_id = pe.id and c.org_id = public.app_org())), '{}'::jsonb);
end
$$;
--> statement-breakpoint
revoke all on function public.org_report_names(uuid[]) from public;
--> statement-breakpoint
grant execute on function public.org_report_names(uuid[]) to app_api;
