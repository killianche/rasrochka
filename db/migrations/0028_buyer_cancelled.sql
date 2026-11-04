-- =============================================================================
-- Миграция 0028 «buyer_cancelled» (E1.9, D-083): покупатель видит отменённый
-- договор в «Закрытых» со строкой «Договор отменён» — но только тот, что уже
-- был у него (отправлен на подтверждение: есть PDF условий). Черновик, который
-- отменили до отправки, покупатель не видел — и не увидит.
-- Список статусов — client.contractStatuses (packages/rules/src/client.ts).
-- =============================================================================

create or replace function public.app_client_contract_ids() returns setof uuid
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select c.id from public.contracts c
   where public.app_surface() = 'client' and public.app_person() is not null
     and public.app_client_verified()
     and c.status = any (select pg_catalog.jsonb_array_elements_text(public.app_rule('client.contractStatuses')))
     and (c.status <> 'cancelled'
          or exists (select 1 from public.contract_documents d
                      where d.contract_id = c.id and d.kind = 'contract_pdf'))
     and ((c.person_id = public.app_person()
           and (public.app_rules() -> 'clientActions' -> 'client.contracts.view') ? 'buyer')
          or ((public.app_rules() -> 'clientActions' -> 'client.contracts.view') ? 'guarantor'
              and public.app_is_guarantor(c.id)))
$$;
