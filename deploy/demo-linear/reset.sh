#!/usr/bin/env bash
# Reset only this isolated synthetic dataset, using the original application's seed.
set -euo pipefail
base=/opt/rasrochka-linear
app=$base/source/apps/api
exec 9>"$base/private/reset.lock"
flock -n 9 || exit 0
set -a
. "$base/private/api"
. "$base/private/migration"
set +a
pg() { docker exec -i rasrochka-linear-pg psql -v ON_ERROR_STOP=1 -qAt -U postgres "$@"; }
systemctl stop rasrochka-linear-api
trap 'systemctl start rasrochka-linear-api' EXIT
pg -d postgres -c 'drop database rasrochka with (force)' -c 'create database rasrochka'
find /var/lib/rasrochka-linear/files -mindepth 1 -delete
cd "$app"
node_modules/.bin/tsx src/db/migrate-cli.ts
systemctl start rasrochka-linear-api
for i in {1..50}; do curl -fsS "http://127.0.0.1:$PORT/v1/health" >/dev/null && break; sleep 1; done
seed_status=0
DEMO_API="http://127.0.0.1:$PORT" DEMO_PHOTOS="$base/source/deploy/demo/photos" node_modules/.bin/tsx scripts/demo-seed.ts || seed_status=$?
pg -d rasrochka < "$base/testflight-fixtures.sql"
pg -d rasrochka -c "delete from otp_codes where purpose = 'login'"
exit "$seed_status"
