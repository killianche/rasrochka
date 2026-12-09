# Сборки приложения магазина

Приложение `apps/business` собирается в GitHub Actions по схеме Magas Paddle.
Expo Prebuild создаёт нативные проекты из конфигурации. GitHub Actions
использует lockfile pnpm в корне монорепозитория.

## iOS и TestFlight

Процесс [iOS TestFlight](../../.github/workflows/ios.yml) на `macos-26`
использует Xcode 26.6, устанавливает зависимости CocoaPods, подписывает
архив и выгружает IPA в артефакты прогона. После сборки `altool` отправляет
IPA в App Store Connect.

1. В App Store Connect зарегистрируйте приложение магазина с выбранным
   Bundle ID. Включите Push Notifications для идентификатора. Выпустите
   профиль App Store для него и сертификат Apple Distribution с закрытым ключом.
2. В GitHub **Settings → Secrets and variables → Actions** задайте переменные
   `IOS_BUNDLE_IDENTIFIER` и `PREVIEW_API_URL`. URL должен быть HTTPS.
3. Добавьте секреты `APPLE_CERT_P12_BASE64`, `APPLE_CERT_P12_PASSWORD`,
   `APPLE_PROFILE_BASE64`. Для отправки нужны также `ASC_KEY_ID`,
   `ASC_ISSUER_ID` и `ASC_KEY_P8_BASE64` с правом загрузки сборок приложения.
4. Запустите **Actions → iOS TestFlight → Run workflow**. Флажок отправки
   можно снять, чтобы получить только подписанный IPA. Пуш в `build-ios`
   запускает сборку и отправку. Номер новой сборки берётся из номера прогона.
5. После обработки Apple добавьте сборку в группу TestFlight. Проверьте вход
   тестовым сотрудником, выбор магазина и переход от клиента к рассрочке.

При ошибке загрузки после сохранения IPA запустите **Actions → Отправить готовую сборку в TestFlight**. Введите числовой идентификатор из адреса исходного запуска iOS. Повторная отправка использует тот же подписанный файл и номер сборки.

Для проверки Xcode до настройки подписи выберите **Проверить сборку Xcode
без подписи** при ручном запуске. Этот режим сохраняет журнал сборки.
Если GitHub сообщает о нехватке ARM-раннеров, при ручном запуске можно
выбрать стандартный раннер `macos-26-intel` с тем же Xcode 26.6.
На установку зависимостей и компиляцию с нуля отведено до двух часов.

## Android

Процесс [Android APK и AAB](../../.github/workflows/android.yml) на Linux
создаёт проект Gradle, собирает и подписывает два файла. APK предназначен
для проверки на телефоне, AAB — для загрузки в Google Play.

- Переменные Actions — `ANDROID_PACKAGE` и `PREVIEW_API_URL`.
- Секреты Actions — `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
  `ANDROID_KEY_ALIAS` и `ANDROID_KEY_PASSWORD`.
- Запуск — кнопкой **Run workflow** или пушем в `build-android`.
  Оба файла будут доступны в артефактах прогона.

Учётная запись сотрудника должна быть подключена к учебному магазину
на тестовом API. Сертификаты, приватные ключи и пароли хранятся в
секретах GitHub Actions. Профили EAS, подготовленные ранее, находятся
рядом в `eas.json`.
