#!/usr/bin/env bash
set -euo pipefail

: "${APPLE_CERT_P12_BASE64:?Создайте секрет APPLE_CERT_P12_BASE64}"
: "${APPLE_CERT_P12_PASSWORD:?Создайте секрет APPLE_CERT_P12_PASSWORD}"
: "${APPLE_PROFILE_BASE64:?Создайте секрет APPLE_PROFILE_BASE64}"
: "${IOS_BUNDLE_IDENTIFIER:?Задайте IOS_BUNDLE_IDENTIFIER}"
: "${RUNNER_TEMP:?Требуется временный каталог раннера}"

umask 077
signing_dir=$(mktemp -d "$RUNNER_TEMP/rasrochka-signing.XXXXXX")
keychain="$signing_dir/build.keychain-db"
installed_profile=
cleanup() {
  security delete-keychain "$keychain" >/dev/null 2>&1 || true
  if [[ -n "$installed_profile" ]]; then rm -f "$installed_profile"; fi
  rm -rf "$signing_dir"
}
trap cleanup EXIT

printf '%s' "$APPLE_PROFILE_BASE64" | base64 -D > "$signing_dir/profile.mobileprovision"
security cms -D -i "$signing_dir/profile.mobileprovision" > "$signing_dir/profile.plist"
uuid=$(plutil -extract UUID raw -o - "$signing_dir/profile.plist")
team=$(plutil -extract TeamIdentifier.0 raw -o - "$signing_dir/profile.plist")
app_id=$(/usr/libexec/PlistBuddy -c 'Print :Entitlements:application-identifier' "$signing_dir/profile.plist")
if [[ ! "$uuid" =~ ^[0-9A-Fa-f-]{36}$ || ! "$team" =~ ^[A-Z0-9]{10}$ || "$app_id" != "$team.$IOS_BUNDLE_IDENTIFIER" ]]; then
  echo "::error::Профиль подписи должен быть выпущен для IOS_BUNDLE_IDENTIFIER"
  exit 1
fi
profiles="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
mkdir -p "$profiles"
installed_profile="$profiles/$uuid.mobileprovision"
cp "$signing_dir/profile.mobileprovision" "$installed_profile"

keychain_password=$(openssl rand -hex 24)
security create-keychain -p "$keychain_password" "$keychain"
security set-keychain-settings -lut 7200 "$keychain"
security unlock-keychain -p "$keychain_password" "$keychain"
security list-keychains -d user -s "$keychain" login.keychain-db
printf '%s' "$APPLE_CERT_P12_BASE64" | base64 -D > "$signing_dir/distribution.p12"
security import "$signing_dir/distribution.p12" -k "$keychain" -P "$APPLE_CERT_P12_PASSWORD" \
  -T /usr/bin/codesign -T /usr/bin/security >/dev/null
rm -f "$signing_dir/distribution.p12"
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$keychain_password" "$keychain" >/dev/null
unset APPLE_CERT_P12_BASE64 APPLE_CERT_P12_PASSWORD APPLE_PROFILE_BASE64

# Профиль относится к приложению. Подмена настроек всей сборки затронула бы и CocoaPods.
workspace=(ios/*.xcworkspace)
project=(ios/*.xcodeproj)
test -d "${workspace[0]}" && test -d "${project[0]}"
scheme=$(basename "${project[0]}" .xcodeproj)
ruby -rxcodeproj - "${project[0]}" "$team" "$uuid" "$IOS_BUNDLE_IDENTIFIER" <<'RUBY'
project_path, team, profile, bundle = ARGV
project = Xcodeproj::Project.open(project_path)
targets = project.targets.select { |target| target.product_type == "com.apple.product-type.application" }
abort "Ожидается один target приложения магазина" unless targets.length == 1

config = targets.first.build_configurations.find { |item| item.name == "Release" }
abort "Нет конфигурации Release у приложения магазина" unless config
config.build_settings.merge!(
  "PRODUCT_BUNDLE_IDENTIFIER" => bundle,
  "CODE_SIGN_STYLE" => "Manual",
  "CODE_SIGN_IDENTITY" => "Apple Distribution",
  "DEVELOPMENT_TEAM" => team,
  "PROVISIONING_PROFILE_SPECIFIER" => profile
)
project.save
RUBY

archive="$RUNNER_TEMP/rasrochka-business.xcarchive"
xcodebuild archive -workspace "${workspace[0]}" -scheme "$scheme" \
  -configuration Release -destination 'generic/platform=iOS' -archivePath "$archive" \
  2>&1 | tee "$RUNNER_TEMP/rasrochka-ios.log"

options="$signing_dir/export.plist"
plutil -create xml1 "$options"
plutil -insert method -string app-store-connect "$options"
plutil -insert signingStyle -string manual "$options"
plutil -insert teamID -string "$team" "$options"
/usr/libexec/PlistBuddy -c 'Add :provisioningProfiles dict' "$options"
/usr/libexec/PlistBuddy -c "Add :provisioningProfiles:$IOS_BUNDLE_IDENTIFIER string $uuid" "$options"
xcodebuild -exportArchive -archivePath "$archive" -exportOptionsPlist "$options" \
  -exportPath "$RUNNER_TEMP/rasrochka-ios-export" 2>&1 | tee -a "$RUNNER_TEMP/rasrochka-ios.log"
