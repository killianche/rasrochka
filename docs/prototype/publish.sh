#!/usr/bin/env bash
# Публикация макетов на наш сервер (Caddy): https://rasrochka.217-177-75-68.sslip.io/
# Корень — сравнение вариантов, variants/<вариант>/ — варианты, v0/ — прежний макет.
# Запуск: bash docs/prototype/publish.sh
set -euo pipefail
cd "$(dirname "$0")"
rsync -a --delete --exclude '.hallmark/' --exclude 'publish.sh' ./ /srv/rasrochka/
find /srv/rasrochka -type f -exec chmod 644 {} +
echo "Опубликовано: https://rasrochka.217-177-75-68.sslip.io/"
