#!/usr/bin/env bash
# Проверка схемы на живом PostgreSQL 17 в одноразовом контейнере.
# Запуск: bash docs/spec/verify-schema.sh   (нужен docker)
set -euo pipefail
cd "$(dirname "$0")"
NAME="rasrochka-schema-check-$$"
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
for i in $(seq 1 30); do docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 1
psql() { docker exec -i "$NAME" psql -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
echo "1) схема применяется без ошибок"
psql < schema.sql
echo "   таблиц: $(psql -At -c "select count(*) from information_schema.tables where table_schema='public'")"
echo "2) тестовые сценарии"
psql < verify-schema.test.sql
echo "ВСЁ ПРОШЛО"
