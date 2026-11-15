# Фаза 4, п. 3 — виджет iOS «следующий платёж» и Live Activity в день платежа

> 13-roadmap «Фаза 4» п. 3; D-133 (напоминания и «Показывать суммы»: выключено —
> push и SMS без суммы, «телефон видят родственники»); D-134 (экран блокировки
> видят другие — в push поручителю только магазин и дни); D-127 (дизайн
> «Строгий»); D-097 (оплат в приложении покупателя нет, кроме онлайн-оплаты
> магазина D-135). Решение — **D-138** (умолчания до ответа владельца:
> «продолжай по плану, все пункты выполни»). Базы и API не меняет.

## Что получится

Покупатель ставит на экран «Домой» виджет «Рассрочка» (малый или средний) или
на экран блокировки — строку/кружок. Виджет показывает ближайший платёж:
дату, сумму, магазин и сколько рассрочек действует. Просрочка — «К оплате
сейчас» и «Срок был 4 ноября». Платежей нет — «Платежей нет». Не вошёл или
вышел — «Войдите в приложение». Касание — экран договора (или «Рассрочки»,
если магазинов несколько).

В день платежа, когда покупатель открывает приложение, на экране блокировки
и в Dynamic Island появляется Live Activity «Платёж сегодня» с магазином и
суммой. Заплатил (следующий срок уже не сегодня), вышел из приложения или день
закончился — Live Activity исчезает.

**«Показывать суммы» выключено — суммы нет нигде вне приложения**: ни на
«Домой», ни на экране блокировки, ни в Live Activity. Снимок для виджета
пишется уже без суммы (`amountKop: null`), так что Swift-код не может её
показать по ошибке. Сумма включена — на экране блокировки она всё равно
скрывается, пока телефон заблокирован (`.privacySensitive()`).

## Технология

| Что | Выбор | Почему | Отвергли |
|---|---|---|---|
| Цель WidgetKit в Xcode | **`@bacons/apple-targets` 5** (плагин конфигурации): папка `apps/client/targets/widget` с `expo-target.config.js` и Swift-файлами → при `expo prebuild` цель «widget» в проекте Xcode, App Group, цвета | Проверенный путь для Expo (виджет Pillar Valley), без ручного проекта Xcode; цель описана файлами в git | Свой плагин, который сам правит `project.pbxproj` (сотни строк, хрупко); `react-native-widget-extension` (меньше поддержки) |
| Общие данные приложение ↔ виджет | **App Group** `group.app.rasrochka.client.dev` (временный, как bundle id — D-001) + `UserDefaults(suiteName:)`, один ключ `nextPayment.v1` со строкой JSON | Стандарт Apple; виджет не ходит в сеть и не знает токенов входа | Сеть из виджета (нужен токен в общем хранилище — хуже для приватности); Keychain group |
| Запись из JS и Live Activity | **Локальный модуль Expo** `apps/client/modules/rasrochka-widget` (Swift): `write(json?)` → App Group + `WidgetCenter.reloadAllTimelines()`; `activityCurrent / activityStart / activityUpdate / activityEnd` → ActivityKit | Один маленький модуль, всё нативное в одном месте; JS-обвязку легко подменить в тестах | `ExtensionStorage` из того же пакета (покрывает только запись, Live Activity всё равно нужен модуль); `expo-live-activity` (готовый шаблон, не «Строгий») |
| Live Activity | **ActivityKit, запуск самим приложением** на переднем плане в день платежа; конец — приложением или по `staleDate`/`dismissalPolicy` в конце дня | Без сервера и ключей APNs; push-to-start (iOS 17.2+) требует токенов и отправки с сервера — потом | Push-to-start и обновления через APNs (позже, когда будут ключи) |
| Цвета | `Generated.swift` из `@rasrochka/tokens` (обе темы) генерирует `pnpm --filter @rasrochka/client widget:swift`; тест сверяет файл с токенами | Цвета — только токены (D-073) | Ручные константы в Swift |
| Тексты | Постоянные строки виджета — `t.buyer.widget` → в тот же `Generated.swift`; строки с датой, суммой, числом рассрочек JS готовит заранее и кладёт в снимок | Тексты — только `packages/texts`; русские склонения не дублируем в Swift | Строки в Swift вручную |

Цель виджета — iOS 17+ (`containerBackground`, современный WidgetKit);
модуль запускает Live Activity тоже только на iOS 17+ (у старых нет её вида в
расширении). Android и веб: модуль — заглушка (`bridge.ts`), ничего не делает.

## Снимок (`apps/client/src/widget/snapshot.ts`)

```ts
interface WidgetSnapshot {
  v: 1;
  kind: "next" | "overdue" | "none";
  date: string | null;        // YYYY-MM-DD: ближайший срок (next) или день, с которого просрочка (overdue)
  amountKop: number | null;   // null — «Показывать суммы» выключено или настройка не загрузилась
  store: string | null;       // магазин; null — несколько магазинов (тогда stores > 1)
  stores: number;             // сколько магазинов в этом платеже / просрочке
  installments: number;       // сколько рассрочек действует
  late: boolean;              // срок прошёл, льготные дни (summary.next.late)
  url: string;                // rasrochka-client://contract/<id> или rasrochka-client://installments
  text: { date, amount, store, installments, overdue };  // готовые строки t.buyer.widget
  updatedAt: string;          // ISO, когда записан
}
```

- Источник — те же `GET /v1/me/contracts` (`summary` + строки), что у «Главной»;
  деньги не пересчитываем: сумма — `summary.overdueKop` / `summary.next.amountKop`;
  несколько магазинов с платежом в тот же день — сумма их `nextDueKop`
  (сложение целых копеек с сервера).
- Сумма показывается, только если `notifications.amounts` загружено и включено.
  Не загрузилось — без суммы (приватность важнее).
- Пишется при изменении данных или настройки (`WidgetSync` в корне приложения,
  сравнение без `updatedAt` — лишних записей нет); при возврате приложения на
  передний план — пересчёт Live Activity (день мог смениться).
- **Выход** (любой: «Выйти», удаление аккаунта, истёкшая сессия) → `useSignedIn()`
  = false → снимок стирается (`write(null)`), Live Activity заканчивается.
- Личность не подтверждена (D-079) — данных нет, снимок не пишется (виджет
  «Войдите в приложение»).

## Виджет (`apps/client/targets/widget`)

- `PaymentWidget.swift` — `@main WidgetBundle`: виджет `PaymentWidget`
  (`.systemSmall`, `.systemMedium`, `.accessoryRectangular`, `.accessoryInline`,
  `.accessoryCircular`) и `PaymentDayLiveActivity`.
- `Snapshot.swift` — разбор JSON, состояние на момент записи таймлайна:
  `signedOut` (снимка нет / сломан), `none`, `next(today|future|stale)`,
  `late`, `overdue`. «Сегодня» — по бизнес-поясу (`BUSINESS_TIME.timeZone`).
  Срок прошёл, а свежего снимка нет — «Обновите в приложении» (могли уже
  заплатить — не пугаем).
- Таймлайн: записи на «сейчас», ближайшую полночь бизнес-пояса и полночь дня
  срока — подпись «Сегодня» меняется без приложения.
- Вид «Строгий»: белый холст, волосок `line`, подпись капителью `label`,
  крупная сумма, просрочка — `dangerInk`; цвета — `Generated.swift`.
- Касание — `widgetURL(snapshot.url)` (только наша схема, иначе «Рассрочки»).

## Live Activity

- `PaymentDayAttributes` (Swift, одинаковый файл в модуле и в цели виджета —
  тест сверяет): `key` (договор + дата) и `ContentState { title, store, amount?,
  date, url }`.
- JS `paymentDayPlan(snapshot, today)` → что должно быть: ничего / активность с
  ключом. `syncPaymentDay` сравнивает с `activityCurrent()`: нет нужды — `end`;
  другой ключ — `end` + `start`; тот же — `update` (например, выключили суммы).
- Только `kind: "next"`, срок сегодня, без просрочки. Сумма — по тем же правилам.
- Swift: `Activity.request(…, pushType: nil)`, `staleDate` — конец бизнес-дня,
  конец — `dismissalPolicy: .immediate`; выключено в настройках iOS
  (`areActivitiesEnabled`) — молча ничего.

## Шаги

1. [x] Ответы владельца по E1.7 записаны (отдельный коммит).
2. [x] План и D-138.
3. [ ] JS: `ids.ts`, `snapshot.ts` (снимок, ссылка, план Live Activity),
   `bridge.ts` / `bridge.ios.ts`, `WidgetSync` в корне; тексты `t.buyer.widget`.
4. [ ] Модуль `modules/rasrochka-widget` (Swift, podspec, `expo-module.config.json`).
5. [ ] Цель `targets/widget`: конфиг, Swift виджета и Live Activity,
   `Generated.swift` из токенов и текстов (`widget:swift`).
6. [ ] `app.config.ts`: плагин `@bacons/apple-targets`, App Group,
   `NSSupportsLiveActivities`, `appleTeamId` из `APPLE_TEAM_ID`.
7. [ ] Тесты: снимок (суммы скрыты, выход, несколько магазинов, просрочка,
   пусто), ссылка, план Live Activity, синхронизация, конфиг (снимок цели и
   плагина), сверка `Generated.swift` и копий `PaymentDayAttributes`.
8. [ ] Проверка `expo prebuild` цели на сервере (шаблон из пакета, без pod install).
9. [ ] Ревью отдельным агентом (корректность, приватность экрана блокировки).
10. [ ] Демо, roadmap, feature-map.

## Сборка и проверка на iPhone (ждёт владельца: Mac или EAS)

Собрать здесь нельзя (нужен Xcode). Порядок:

1. `APPLE_TEAM_ID=<id> npx expo prebuild -p ios --clean` в `apps/client`
   (или EAS Build с профилем development). В Xcode — цели `RasrochkaClient` и
   `widget`; у обеих в Signing & Capabilities — App Group
   `group.app.rasrochka.client.dev` (EAS добавит сам по entitlements).
2. Apple Developer: App Group и два App ID (`app.rasrochka.client.dev`,
   `app.rasrochka.client.dev.widget`) с этой группой.
3. Поставить dev build, войти демо-покупателем → добавить виджет на «Домой»
   (малый, средний) и на экран блокировки.
4. Проверить: сумма и дата как на «Главной»; «Профиль → Уведомления →
   Показывать суммы» выкл → виджет и экран блокировки без суммы (в течение
   секунд, приложение открыто); «Выйти» → «Войдите в приложение»; касание →
   договор; два магазина в один день → «2 магазина», касание → «Рассрочки».
5. Live Activity: демо-договор со сроком сегодня (на демо `reset.sh` ставит
   сроки от сегодняшнего дня) → открыть приложение → активность на экране
   блокировки и в Dynamic Island; отметить оплату в кабинете → открыть
   приложение → активность исчезла.
6. Тёмная тема iOS — цвета тёмной темы токенов.

## Android — следующий шаг (не строим)

`react-native-android-widget` (MIT, Expo config plugin, вид виджета — JSX,
рисуется в фоне через headless JS): тот же снимок из `snapshot.ts` → хранилище
пакета, `requestWidgetUpdate` при изменении данных, тексты и цвета — те же
токены. Оценка — 1–2 дня с проверкой на телефоне; нужен dev build Android.
Live Activity на Android нет; аналог — постоянное уведомление «Платёж сегодня»
(Android 16 Live Updates) — позже.

## Открытые вопросы владельцу

1. Сумма на экране блокировки при включённом «Показывать суммы»: сейчас
   скрыта, пока телефон заблокирован (`.privacySensitive`), видна после Face ID.
   Нужно ли показывать и на заблокированном?
2. Live Activity — только в день платежа или с вечера накануне?
3. Push-to-start Live Activity с сервера (без открытия приложения в этот день) —
   когда будут ключи APNs.
4. Название и знак бренда (D-001) — имя виджета и App Group поменяются вместе
   с bundle id.
