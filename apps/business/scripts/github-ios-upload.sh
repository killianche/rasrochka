#!/usr/bin/env bash
set -euo pipefail
: "${ASC_KEY_ID:?Создайте секрет ASC_KEY_ID}"
: "${ASC_ISSUER_ID:?Создайте секрет ASC_ISSUER_ID}"
: "${ASC_KEY_P8_BASE64:?Создайте секрет ASC_KEY_P8_BASE64}"
shopt -s nullglob
ipa=("$1"/*.ipa)
if (( ${#ipa[@]} != 1 )); then echo "::error::Ожидался один подписанный IPA"; exit 1; fi
umask 077
mkdir -p "$HOME/private_keys"
key="$HOME/private_keys/AuthKey_$ASC_KEY_ID.p8"
if [[ -e "$key" ]]; then echo "::error::Файл ключа уже существует"; exit 1; fi
trap 'rm -f "$key"' EXIT
printf '%s' "$ASC_KEY_P8_BASE64" | base64 -D > "$key"
xcrun altool --upload-app -t ios -f "${ipa[0]}" \
  --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID"
