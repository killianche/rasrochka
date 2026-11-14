// По строке почти в каждую таблицу (поверх seedBase): страж RLS проверяет, что
// без контекста не видно ничего, — на пустых таблицах такая проверка ничего не доказывает.
// Только синтетика; пишет владелец схемы.
import type pg from "pg";
import { ids } from "./fixtures";

export const extraIds = {
  file: "50000000-0000-4000-8000-00000000000a",
  payment: "60000000-0000-4000-8000-00000000000a",
  review: "70000000-0000-4000-8000-00000000000a",
  product: "80000000-0000-4000-8000-00000000000a",
  importId: "90000000-0000-4000-8000-00000000000a",
  draft: "40000000-0000-4000-8000-0000000000cc",
  invite: "a0000000-0000-4000-8000-00000000000a",
  clientDoc: "b0000000-0000-4000-8000-00000000000a",
  clientDocFile: "b0000000-0000-4000-8000-00000000000b",
  clientDocPreview: "b0000000-0000-4000-8000-00000000000c",
  rejection: "c0000000-0000-4000-8000-00000000000a",
  request: "d0000000-0000-4000-8000-00000000000a",
  lookup: "e0000000-0000-4000-8000-00000000000a",
  onlinePayment: "f0000000-0000-4000-8000-00000000000a",
} as const;

export async function seedEveryTable(admin: pg.Pool): Promise<void> {
  const { orgA, ownerA, clientUser, clientPerson, contractA, murabaha } = ids;
  const { file, payment, review, product, importId, draft, invite } = extraIds;
  const { clientDoc, clientDocFile, clientDocPreview } = extraIds;
  await admin.query(
    `insert into categories (slug, name) values ('test-phones', 'Телефоны');
     insert into holidays (day, name) values ('2026-12-31', 'Новый год');
     insert into notification_templates (code, channel, body) values ('due.today', 'push', 'Сегодня платёж');
     insert into plans (code, name, price_month) values ('start', 'Старт', 99000);
     insert into sessions (user_id, app, refresh_token_hash, expires_at)
       values ('${clientUser}', 'client', 'synthetic-hash', now() + interval '1 day');
     insert into devices (user_id, app, platform) values ('${clientUser}', 'client', 'android');
     insert into otp_codes (phone, purpose, code_hash, expires_at)
       values ('+79280000003', 'login', 'synthetic-hash', now() + interval '5 minutes');
     insert into person_phones (person_id, phone, is_primary) values ('${clientPerson}', '+79280000003', true);
     insert into org_branches (org_id, name) values ('${orgA}', 'Центральный');
     insert into org_clients (org_id, person_id) values ('${orgA}', '${clientPerson}');
     insert into lookup_grants (id, org_id, person_id, requested_by, method, expires_at)
       values ('${extraIds.lookup}', '${orgA}', '${clientPerson}', '${ownerA}', 'push', now() + interval '1 day');
     insert into history_views (org_id, person_id, grant_id, viewed_by, expires_at)
       values ('${orgA}', '${clientPerson}', '${extraIds.lookup}', '${ownerA}', now() + interval '1 day');
     insert into files (id, bucket, key, mime, size_bytes, sha256, visibility, org_id)
       values ('${file}', 'private', 'a/contract.pdf', 'application/pdf', 1000, 'synthetic-sha', 'private', '${orgA}');
     -- Товар договора A уже есть (seedBase); поручитель — у черновика: в подписанный
     -- договор поручителя не добавить (0015).
     insert into contracts (id, org_id, number, person_id, created_by, tariff_snapshot, cash_price, down_payment,
         financed_amount, markup_amount, total_price, installments_total, term_months, payment_day, first_due_date,
         remaining_total)
       values ('${draft}', '${orgA}', 'А-000002', '${clientPerson}', '${ownerA}', '{}', 4599000, 1000000, 3599000,
         647800, 5246800, 4246800, 6, 5, '2026-12-05', 4246800);
     insert into contract_guarantors (contract_id, person_id) values ('${draft}', '${clientPerson}');
     insert into contract_documents (contract_id, kind, file_id, sha256) values ('${contractA}', 'contract_pdf', '${file}', 'synthetic-sha');
     insert into contract_signatures (contract_id, signer_person_id, role, method, document_sha256)
       values ('${contractA}', '${clientPerson}', 'client', 'otp', 'synthetic-sha');
     insert into contract_adjustments (contract_id, kind, amount, reason, created_by)
       values ('${contractA}', 'forgiveness', 0, 'Синтетика', '${ownerA}');
     insert into payment_promises (contract_id, promised_on, created_by) values ('${contractA}', '2026-12-10', '${ownerA}');
     insert into murabaha_purchases (contract_id, supplier_name, purchase_price, paid_by_company, purchased_at)
       values ('${murabaha}', 'Поставщик', 4599000, true, now());
     insert into contract_events (contract_id, org_id, type) values ('${contractA}', '${orgA}', 'contract.activated');
     insert into payments (id, org_id, contract_id, amount, paid_on, method, source, status, idempotency_key, confirmed_at)
       values ('${payment}', '${orgA}', '${contractA}', 710000, '2026-12-05', 'cash', 'merchant', 'confirmed', gen_random_uuid(), now());
     insert into payment_allocations (payment_id, installment_id, amount)
       select '${payment}', id, 710000 from installments where contract_id = '${contractA}' and seq = 1;
     -- Оплачено по строке и договору = разнесения (страж сверки 0027 на коммите).
     update installments set paid_amount = 710000 where contract_id = '${contractA}' and seq = 1;
     update contracts set paid_total = 710000, remaining_total = installments_total - 710000
      where id = '${contractA}';
     -- Заявление пишут только функции базы (0031): здесь — флагом их транзакции.
     select set_config('app.hardship_fn', 'on', false);
     insert into hardship_requests (contract_id, person_id) values ('${contractA}', '${clientPerson}');
     select set_config('app.hardship_fn', '', false);
     insert into charity_ledger (org_id, kind, amount) values ('${orgA}', 'received', 50000);
     insert into delinquency_disputes (contract_id, opened_by_user_id, reason) values ('${contractA}', '${clientUser}', 'Синтетика');
     insert into person_scores (person_id, tier, formula_version) values ('${clientPerson}', 'new', 3);
     insert into person_score_history (person_id, tier, formula_version, cause) values ('${clientPerson}', 'new', 3, 'seed');
     insert into reviews (id, contract_id, direction, org_id, person_id, author_user_id, stars)
       values ('${review}', '${contractA}', 'person_to_org', '${orgA}', '${clientPerson}', '${clientUser}', 5);
     insert into review_disputes (review_id, opened_by_user_id, reason) values ('${review}', '${ownerA}', 'Синтетика');
     insert into notifications (user_id, org_id, code, channel) values ('${clientUser}', '${orgA}', 'due.today', 'push');
     insert into notification_prefs (user_id, code, enabled) values ('${clientUser}', 'due.today', true);
     insert into products (id, org_id, title, price, status) values ('${product}', '${orgA}', 'Смартфон', 4599000, 'active');
     insert into product_photos (product_id, file_id) values ('${product}', '${file}');
     -- Заявку пишут только функции базы (0056): здесь — флагом их транзакции.
     select set_config('app.product_request_fn', 'on', false);
     insert into product_requests (id, org_id, product_id, user_id, person_id, product_title, price_kop, phone,
         term_months, down_kind, comment, idempotency_key)
       values ('${extraIds.request}', '${orgA}', '${product}', '${clientUser}', '${clientPerson}', 'Смартфон', 4599000,
         '+79280000003', 6, 'none', 'Перевёл со своей карты', gen_random_uuid());
     select set_config('app.product_request_fn', '', false);
     insert into favorites (user_id, product_id) values ('${clientUser}', '${product}');
     insert into applications (org_id, user_id, items, cash_price) values ('${orgA}', '${clientUser}', '[]', 4599000);
     insert into subscriptions (org_id, plan_code, status, current_period_end) values ('${orgA}', 'start', 'trial', '2026-12-31');
     insert into usage_counters (org_id, period) values ('${orgA}', '2026-11-01');
     insert into imports (id, org_id, file_id, created_by, kind) values ('${importId}', '${orgA}', '${file}', '${ownerA}', 'products');
     insert into import_rows (import_id, org_id, row_no, action) values ('${importId}', '${orgA}', 2, 'create');
     insert into import_photos (import_id, org_id, product_id, url, sort) values ('${importId}', '${orgA}', '${product}', 'https://example.ru/a.jpg', 0);
     insert into photo_links (org_id, product_id, token_hash, created_by, expires_at)
       values ('${orgA}', '${product}', repeat('a', 64), '${ownerA}', now() + interval '10 minutes');
     insert into tariff_products (tariff_id, product_id, org_id)
       select id, '${product}', '${orgA}' from tariffs where org_id = '${orgA}' limit 1;
     insert into org_payment_details (org_id, sbp_phone, sbp_bank, recipient) values ('${orgA}', '+79280000001', 'Т-Банк', 'Ибрагим М.');
     insert into org_invites (id, org_id, phone, role, invited_by, expires_at) values ('${invite}', '${orgA}', '+79280009999', 'cashier', '${ownerA}', now() + interval '3 days');
     insert into audit_log (actor_user_id, actor_org_id, action, entity) values ('${ownerA}', '${orgA}', 'person.view_history', 'person');
     select set_config('app.client_stop_fn', '1', true);
     insert into org_client_stops (org_id, person_id, reason, set_by) values ('${orgA}', '${clientPerson}', 'other', '${ownerA}');
     insert into files (id, bucket, key, mime, size_bytes, sha256, visibility, org_id)
       values ('${clientDocFile}', 'client-docs', 'client-docs/${orgA}/${clientDocFile}', 'image/webp', 10, repeat('a', 64), 'private', '${orgA}'),
              ('${clientDocPreview}', 'client-docs', 'client-docs/${orgA}/${clientDocPreview}', 'image/webp', 10, repeat('b', 64), 'private', '${orgA}');
     insert into client_documents (id, org_id, person_id, file_id, preview_file_id, created_by)
       values ('${clientDoc}', '${orgA}', '${clientPerson}', '${clientDocFile}', '${clientDocPreview}', '${ownerA}');
     insert into payment_rejections (id, org_id, amount, method, idempotency_key, received_by, device_recorded_at, code)
       values ('${extraIds.rejection}', '${orgA}', 710000, 'cash', gen_random_uuid(), '${ownerA}', now(), 'RS412');
     insert into org_online_pay (org_id, provider, shop_id, secret_enc, connected_by)
       values ('${orgA}', 'yookassa', '123456', '\\x01'::bytea, '${ownerA}');
     insert into online_payments (id, org_id, contract_id, person_id, user_id, amount, provider,
                                  provider_payment_id, status, idempotency_key)
       values ('${extraIds.onlinePayment}', '${orgA}', '${contractA}', '${clientPerson}', '${clientUser}',
               710000, 'yookassa', 'yk-seed-a', 'pending', gen_random_uuid());`,
  );
}
