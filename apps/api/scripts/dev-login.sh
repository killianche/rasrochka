#!/usr/bin/env bash
# Сквозной вход против локально запущенного API (NODE_ENV=development,
# провайдер кода dev — код приходит в ответе как devCode):
#   start → verify → /me → refresh → /me → logout → /me (401).
# Только синтетические номера. Нужны curl и jq.
#   bash apps/api/scripts/dev-login.sh [телефон] [адрес API]
set -euo pipefail

PHONE="${1:-+7928$(printf '%07d' $(( (RANDOM * 32768 + RANDOM) % 10000000 )))}"
API="${2:-${API_URL:-http://127.0.0.1:3200}}"

BODY=""
STATUS=""
# call МЕТОД ПУТЬ [JSON] [ACCESS] — тело в $BODY, код в $STATUS
call() {
  local method=$1 path=$2 data=${3:-} token=${4:-}
  local args=(-sS -X "$method" "$API$path" -w '\n%{http_code}')
  [[ -n "$data" ]] && args+=(-H 'content-type: application/json' -d "$data")
  [[ -n "$token" ]] && args+=(-H "authorization: Bearer $token")
  local out
  out=$(curl "${args[@]}")
  STATUS=${out##*$'\n'}
  BODY=${out%$'\n'*}
}
step() { printf '\n== %s\n' "$*"; }
expect() {
  if [[ "$STATUS" != "$1" ]]; then
    printf 'ОШИБКА: ждали %s, получили %s: %s\n' "$1" "$STATUS" "$BODY" >&2
    exit 1
  fi
}
short() { printf '%s…' "${1:0:16}"; }

step "0. API жив: GET /v1/health"
call GET /v1/health
expect 200
echo "$BODY"

step "1. запрос кода: POST /v1/auth/otp/start ($PHONE)"
call POST /v1/auth/otp/start "$(jq -nc --arg phone "$PHONE" '{phone: $phone}')"
expect 200
OTP_ID=$(jq -r .otpId <<<"$BODY")
DEV_CODE=$(jq -r '.devCode // empty' <<<"$BODY")
if [[ -z "$DEV_CODE" ]]; then
  echo "devCode нет: API должен работать с NODE_ENV=development и OTP_PROVIDER=dev" >&2
  exit 1
fi
echo "метод: $(jq -r .method <<<"$BODY"), otpId: $OTP_ID, код живёт $(jq -r .expiresInSec <<<"$BODY") с, devCode: $DEV_CODE"

step "2. вход: POST /v1/auth/otp/verify"
call POST /v1/auth/otp/verify "$(jq -nc --arg otpId "$OTP_ID" --arg code "$DEV_CODE" '{otpId: $otpId, code: $code, app: "client"}')"
expect 200
ACCESS=$(jq -r .accessToken <<<"$BODY")
REFRESH=$(jq -r .refreshToken <<<"$BODY")
echo "пользователь: $(jq -c .user <<<"$BODY"), нужна привязка личности: $(jq -r .needsIdentityLink <<<"$BODY")"
echo "access до $(jq -r .accessExpiresAt <<<"$BODY"): $(short "$ACCESS")"
echo "refresh до $(jq -r .refreshExpiresAt <<<"$BODY"): $(short "$REFRESH")"

step "3. профиль: GET /v1/me"
call GET /v1/me "" "$ACCESS"
expect 200
echo "$BODY"

step "4. обновление: POST /v1/auth/refresh"
call POST /v1/auth/refresh "$(jq -nc --arg t "$REFRESH" '{refreshToken: $t}')"
expect 200
ACCESS=$(jq -r .accessToken <<<"$BODY")
REFRESH=$(jq -r .refreshToken <<<"$BODY")
echo "новый access: $(short "$ACCESS"), новый refresh: $(short "$REFRESH")"
call GET /v1/me "" "$ACCESS"
expect 200
echo "GET /v1/me с новым access: $STATUS"

step "5. выход: POST /v1/auth/logout"
call POST /v1/auth/logout "$(jq -nc --arg t "$REFRESH" '{refreshToken: $t}')"
expect 204
echo "logout: $STATUS"
call GET /v1/me "" "$ACCESS"
expect 401
echo "GET /v1/me после выхода: $STATUS $(jq -c .error <<<"$BODY")"

printf '\nВХОД РАБОТАЕТ\n'
