#!/usr/bin/env bash
# Локальный стенд для проверки сессии в браузере (разбор 2026-11-04, угол 1):
# своя база (контейнер rasrochka-session-pg), API на 127.0.0.1:3230 с демо-
# флагами (код dev, вход по ссылке), демо-данные сида, кабинет — рабочая
# сборка за `vite preview` на 127.0.0.1:4190. Только выдуманные данные.
#   bash apps/web/scripts/session-stand.sh up     — поднять (база с нуля)
#   bash apps/web/scripts/session-stand.sh down   — остановить API и preview
# Журнал API — /tmp/rasrochka-session-api.log (JSON pino).
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../../.." && pwd)"
PG=rasrochka-session-pg
PG_PORT=5443
API_PORT=3230
WEB_PORT=4190
RUN=/tmp/rasrochka-session
mkdir -p "$RUN/files"

export NODE_ENV=development
export PORT=$API_PORT HOST=127.0.0.1 LOG_LEVEL=info OTP_PROVIDER=dev
export DATABASE_URL="postgres://app_api:session_app_api_synthetic@127.0.0.1:$PG_PORT/rasrochka"
export MIGRATION_DATABASE_URL="postgres://postgres:session_postgres_synthetic@127.0.0.1:$PG_PORT/rasrochka"
export JWT_SECRET=session-stand-synthetic-jwt-secret-0123456789
export OTP_SECRET=session-stand-synthetic-otp-secret-0123456789
export DATA_ENCRYPTION_KEY="$(printf 'session-stand-data-key-32-bytes!' | base64)"
export PASSPORT_HMAC_KEY="$(printf 'session-stand-hmac-key-32-bytes!' | base64)"
export TOTP_DEMO_ON_SCREEN=1 DEMO_LOGIN=1 FILES_DIR="$RUN/files"

down() {
  # По занятому порту, а не только по pid: npx и tsx запускают дочерний процесс.
  for port in "$API_PORT" "$WEB_PORT"; do
    for pid in $(ss -ltnpH "sport = :$port" | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u); do
      kill "$pid" 2>/dev/null || true
    done
  done
  for f in "$RUN/api.pid" "$RUN/web.pid"; do
    [[ -f $f ]] && kill "$(cat "$f")" 2>/dev/null || true
    rm -f "$f"
  done
}

case "${1:-up}" in
down)
  down
  exit 0
  ;;
up) ;;
*)
  echo "up | down" >&2
  exit 2
  ;;
esac

down
if ! docker ps --format '{{.Names}}' | grep -qx "$PG"; then
  docker rm -f "$PG" >/dev/null 2>&1 || true
  docker run -d --name "$PG" -e POSTGRES_DB=rasrochka -e POSTGRES_PASSWORD=session_postgres_synthetic \
    -p "127.0.0.1:$PG_PORT:5432" postgres:17-alpine >/dev/null
fi
for _ in $(seq 1 60); do docker exec "$PG" pg_isready -q -U postgres && break; sleep 1; done
docker exec -i "$PG" psql -qAt -U postgres -d postgres \
  -c "drop database if exists rasrochka with (force)" -c "create database rasrochka"
rm -rf "${RUN:?}/files" && mkdir -p "$RUN/files"

cd "$REPO/apps/api"
node_modules/.bin/tsx src/db/migrate-cli.ts >/dev/null
nohup node_modules/.bin/tsx src/server.ts >/tmp/rasrochka-session-api.log 2>&1 &
echo $! >"$RUN/api.pid"
for _ in $(seq 1 40); do curl -fsS "http://127.0.0.1:$API_PORT/v1/health" >/dev/null 2>&1 && break; sleep 1; done
DEMO_API="http://127.0.0.1:$API_PORT" DEMO_PHOTOS="$REPO/deploy/demo/photos" \
  node_modules/.bin/tsx scripts/demo-seed.ts | tail -2
docker exec -i "$PG" psql -qAt -U postgres -d rasrochka -c "delete from otp_codes where purpose = 'login'"

cd "$REPO/apps/web"
VITE_DEMO_LOGIN=1 npx vite build --configLoader runner --outDir "$RUN/web" --emptyOutDir --logLevel error
API_PROXY_TARGET="http://127.0.0.1:$API_PORT" nohup npx vite preview --configLoader runner \
  --outDir "$RUN/web" --port "$WEB_PORT" --strictPort >"$RUN/preview.log" 2>&1 &
echo $! >"$RUN/web.pid"
for _ in $(seq 1 30); do curl -fsS "http://127.0.0.1:$WEB_PORT/" >/dev/null 2>&1 && break; sleep 1; done
echo "стенд: кабинет http://127.0.0.1:$WEB_PORT, API http://127.0.0.1:$API_PORT"
