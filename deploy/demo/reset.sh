#!/usr/bin/env bash
# Демо «Рассрочки»: вернуть данные к исходным (каждую ночь — таймер
# rasrochka-demo-reset.timer; вручную — тот же скрипт).
#   bash deploy/demo/reset.sh
# База пересоздаётся с нуля, миграции — те же, что у выпуска, данные —
# scripts/demo-seed.ts через настоящий API (вход, магазины, условия, товары,
# фото), чего API не умеет (проверка магазина админом, сотрудники) — SQL.
set -euo pipefail

ROOT=/opt/rasrochka-demo
APP="$ROOT/current/apps/api"
exec 9>"$ROOT/.reset.lock"
flock -n 9 || { echo "сброс уже идёт"; exit 0; }

set -a
# shellcheck source=/dev/null
. "$ROOT/env"
# shellcheck source=/dev/null
. "$ROOT/env.admin"
set +a

psql_admin() { docker exec -i rasrochka-demo-pg psql -v ON_ERROR_STOP=1 -qAt -U postgres "$@"; }

echo "== 1. остановить API"
systemctl stop rasrochka-demo-api || true

echo "== 2. база с нуля, файлы — пусто"
psql_admin -d postgres -c "drop database if exists rasrochka with (force)" -c "create database rasrochka"
find "$ROOT/files" -mindepth 1 -delete

echo "== 3. миграции выпуска $(cat "$ROOT/current/RELEASE")"
(cd "$APP" && node_modules/.bin/tsx src/db/migrate-cli.ts)

echo "== 4. запустить API"
systemctl start rasrochka-demo-api
for _ in $(seq 1 40); do
  curl -fsS "http://127.0.0.1:$PORT/v1/health" >/dev/null 2>&1 && break
  sleep 1
done

echo "== 5. демо-данные"
(cd "$APP" && DEMO_API="http://127.0.0.1:$PORT" DEMO_PHOTOS="$ROOT/current/deploy/demo/photos" \
  node_modules/.bin/tsx scripts/demo-seed.ts)

echo "== 6. коды входа сида — в архив: лимиты частоты считаются с нуля"
psql_admin -d rasrochka -c "delete from otp_codes where purpose = 'login'"

echo "Готово: $(date '+%d.%m.%Y %H:%M %Z')"
