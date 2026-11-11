#!/usr/bin/env bash
# Демо «Рассрочки» на этом сервере: собрать выпуск и переключиться на него.
#   bash deploy/demo/build.sh
# Берёт рабочую копию репозитория (отслеживаемые и новые файлы без
# игнорируемых), кладёт её в /opt/rasrochka-demo/releases/<выпуск>, ставит
# зависимости из общего хранилища pnpm, собирает боевые сборки (кабинет —
# Vite, приложения — Expo web), ставит плашку «ДЕМО» и переключает `current`.
# Разработка в репозитории дальше не трогает работающее демо.
# Данные не сбрасывает — это reset.sh (первый запуск: build.sh, затем reset.sh).
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
ROOT=/opt/rasrochka-demo
SHA="$(git -C "$REPO" rev-parse --short HEAD)"
DIRTY=""
[[ -n "$(git -C "$REPO" status --porcelain)" ]] && DIRTY="-dirty"
ID="$(date +%Y%m%d-%H%M%S)-$SHA$DIRTY"
REL="$ROOT/releases/$ID"

log() { printf '\n== %s\n' "$*"; }

log "1. снимок рабочей копии → $REL"
mkdir -p "$REL"
# Удалённые, но ещё не закоммиченные файлы git тоже перечисляет — их пропускаем.
# Скилы агентов (.claude, .agents) выпуску не нужны: там жёсткие ссылки и
# символические ссылки другого инструмента, tar на них падает.
git -C "$REPO" ls-files -z -co --exclude-standard \
  | (cd "$REPO" && while IFS= read -r -d '' f; do
      [[ $f == .claude/* || $f == .agents/* ]] && continue
      [[ -e $f ]] && printf '%s\0' "$f"
    done) \
  | (cd "$REPO" && tar --null -T - -cf -) | tar -xf - -C "$REL"
printf '%s\n' "$ID" > "$REL/RELEASE"

log "2. зависимости (из общего хранилища pnpm)"
cd "$REL"
# На сервере NODE_ENV=production: без явного development pnpm не поставит
# devDependencies, а сборщики (Vite, Expo) — в них.
NODE_ENV=development CI=1 pnpm install --frozen-lockfile --reporter=append-only \
  --filter '@rasrochka/api...' --filter '@rasrochka/web...' \
  --filter '@rasrochka/client...' --filter '@rasrochka/business...' \
  --filter '@rasrochka/site...' \
  | tail -3

log "3. кабинет (Vite)"
# VITE_DEMO_LOGIN=1 — вход по ссылке /demo/<кто>; в рабочей сборке его нет
# (проверка apps/web/scripts/check-prod-build.mjs в pnpm check).
(cd apps/web && VITE_DEMO_LOGIN=1 pnpm build | tail -2)

log "4. приложения покупателя и магазина (Expo web)"
# Покупатель — export:web (tree shaking Metro, E1.6: «Рассрочки» на слабом
# телефоне); вход по ссылке /demo/<кто> — страница deploy/demo/client-demo.
# Ссылки «Правила» и «Вопросы и ответы» в профиле — на сайт демо (1.21).
(cd apps/client && EXPO_PUBLIC_SITE_URL=https://rasrochka-sait.217-177-75-68.sslip.io pnpm export:web | tail -2)
# Магазин (цикл 13): EXPO_PUBLIC_DEMO=1 — переключатель «Представить, что нет
# сети» в «Ещё» (в рабочей сборке его нет: apps/business/metro.config.js);
# вход по ссылке /demo/<кто> — страница deploy/demo/business-demo.
(cd apps/business && EXPO_PUBLIC_DEMO=1 pnpm export:web | tail -2)

log "4б. сайт (1.21): страницы из packages/texts и packages/tokens, noindex"
(cd apps/site && SITE_DEMO=1 SITE_CLIENT_URL=https://rasrochka-klient.217-177-75-68.sslip.io \
  SITE_CABINET_URL=https://rasrochka-kabinet.217-177-75-68.sslip.io pnpm build | tail -1)

log "5. плашка «ДЕМО» и запрет индексации"
node "$REL/deploy/demo/inject-banner.mjs" \
  apps/web/dist/index.html apps/client/dist/web/index.html apps/business/dist/web/index.html
if [[ -f deploy/demo/photos/SOURCES.md ]]; then
  node deploy/demo/credits.mjs deploy/demo/photos/SOURCES.md deploy/demo/landing/credits.html
fi

# Куски сборки прошлого выпуска — рядом с новыми (11.11.2026): вкладка, открытая
# до выкладки, догружает разделы по старым именам и не падает в «Не удалось
# загрузить». Имена с хешем — новые файлы старые не перезаписывают.
PREV="$(readlink -f "$ROOT/current" 2>/dev/null || true)"
if [[ -n "$PREV" && -d "$PREV/apps/web/dist/assets" ]]; then
  # -p сохраняет время файла: куски старше двух суток уходят, папка не растёт.
  cp -rnp "$PREV/apps/web/dist/assets/." apps/web/dist/assets/
  find apps/web/dist/assets -type f -mtime +2 -delete
fi

log "6. переключение, миграции и правила базы, перезапуск API"
ln -sfn "$REL" "$ROOT/current.next"
mv -T "$ROOT/current.next" "$ROOT/current"
# Миграции выпуска и правила packages/rules → app_rules() (D-073): смена
# правила в модуле доходит до базы с каждой выкладкой, данные не трогаются.
(
  set -a
  # shellcheck disable=SC1091
  . "$ROOT/env"
  # shellcheck disable=SC1091
  . "$ROOT/env.admin"
  set +a
  cd "$REL/apps/api" && node_modules/.bin/tsx src/db/migrate-cli.ts
)
if systemctl is-enabled --quiet rasrochka-demo-api 2>/dev/null; then
  systemctl restart rasrochka-demo-api
  for _ in $(seq 1 30); do
    curl -fsS http://127.0.0.1:3210/v1/health >/dev/null 2>&1 && break
    sleep 1
  done
  curl -fsS http://127.0.0.1:3210/v1/health && echo
fi

log "6б. таймеры systemd: время и пояс — из BUSINESS_TIME (packages/rules)"
# Шаблоны deploy/demo/systemd/*.timer (@BUSINESS_TZ@ …) → готовые таймеры;
# ставим, только если изменились. Оставшийся «@» — ошибка render-timers.
RENDERED="$REL/deploy/demo/systemd-rendered"
(cd "$REL/apps/api" && node_modules/.bin/tsx scripts/render-timers.ts "$REL/deploy/demo/systemd" "$RENDERED")
changed=0
for timer in "$RENDERED"/*.timer; do
  dest="/etc/systemd/system/$(basename "$timer")"
  if [[ -f "$dest" ]] && ! cmp -s "$timer" "$dest"; then
    cp "$timer" "$dest"
    changed=1
  fi
done
if [[ $changed -eq 1 ]]; then systemctl daemon-reload; fi

log "6в. Caddy: конфиг демо — из выпуска (иначе сервер отстаёт от репозитория)"
CADDY_DEST=/etc/caddy/rasrochka-demo.caddy
if ! cmp -s "$REL/deploy/demo/Caddyfile.demo" "$CADDY_DEST"; then
  cp "$CADDY_DEST" "$CADDY_DEST.prev" 2>/dev/null || true
  cp "$REL/deploy/demo/Caddyfile.demo" "$CADDY_DEST"
  if caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1; then
    systemctl reload caddy
  else
    echo "Caddy: новый конфиг не прошёл проверку — вернул прежний" >&2
    cp "$CADDY_DEST.prev" "$CADDY_DEST"
  fi
fi

log "7. старые выпуски: оставляем три последних"
ls -1dt "$ROOT"/releases/*/ | tail -n +4 | while read -r old; do
  [[ "$(readlink -f "$ROOT/current")/" == "$old" ]] || rm -rf "$old"
done

echo "Готово: выпуск $ID"
