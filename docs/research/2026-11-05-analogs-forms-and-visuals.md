# Аналоги: поля/формы и визуализации — факты из открытых источников

Дата сбора: 2026-11-05. Источники — справки, документация, описания и скриншоты в App Store
(получены через iTunes Lookup API, разглядывались вручную). В приложения и кабинеты не входили.
Обозначения: **FACT** — видно в источнике по ссылке; **UNKNOWN** — не нашли подтверждения.
Скриншоты App Store — маркетинговые макеты, а не гарантия текущего интерфейса.

---

## Часть А. Поля и формы

### Т-Банк (перевод по номеру, по реквизитам)
- FACT: путь «Платежи» → «Перевод по телефону» → номер или контакт → банк получателя из списка («Другой банк») → сумма → подтверждение. Источник вторичный (сводки): https://www.banki.ru/webview/dialog/articles/57874/ , https://t-j.ru/payments/
- FACT (вторичный): по реквизитам — «Платежи» → «Переводы» → «По реквизитам»; нужны БИК, счёт, ФИО: https://kod.ru/t-bank-srochnyi-perevod/amp
- FACT: приложения Т-Банка в App Store РФ нет (поиск iTunes API выдал только «T Bank TPay» другого продавца), страница Google Play `com.idamob.tinkoff.android` отдаёт «Не найдено». Поэтому скриншотов из магазинов нет.
- UNKNOWN: высота/кегль полей, где подпись и ошибка, кнопка над клавиатурой. Официальную справку tbank.ru с картинками формы найти не удалось.

### Revolut (перевод, настройки карты)
- FACT: перевод: «Transfers/Send» → «+ New» или поиск → получатель по Revtag, телефону или реквизитам → сумма → подтверждение. Комиссии и лимиты показываются до отправки: https://help.revolut.com/en-BR/help/transfers/internal-transfers/how-do-i-send-money-to-other-revolut-customers/
- FACT (скриншот App Store, экран «Send money quickly & safely»): перевод другу оформлен как чат. Сумма — крупным кеглем в «пузыре», под ней комментарий («For dinner»). Внизу две кнопки-капсулы «Request» и «Send», под ними поле «Type a message…»: https://apps.apple.com/gb/app/revolut-mobile-finance/id932493382
- FACT (тот же источник, экран «Security»): настройки — список строк с иконкой слева и шевроном справа («Card security», «Card connections», «Payments»…). Сверху три круглые кнопки быстрых действий («Report fraud», «Lost card», «Lost device»).
- FACT: экран «Customise card» — три кнопки-иконки с подписями (Generate / Sticker / Text) под превью карты.
- UNKNOWN: пиксельные размеры полей, поведение клавиатуры, вид ошибок.

### Stripe Dashboard (счёт/invoice, клиент) и дизайн-система
- FACT: создание счёта — 11 шагов, из них 6 необязательных. «Create Invoice» открывает редактор, черновик сохраняется при любом выходе. Клиента можно выбрать или создать там же через «Add new customer» (обязательно только имя). Затем «Add one-time item» → Quantity и Price. Опции позиции (налог, купон) спрятаны в «Item options», валюта — в меню «⋯». Дальше способ доставки (4 радио-варианта), «Advanced options» свёрнуты, финал — «Review invoice» → Send: https://docs.stripe.com/invoicing/dashboard
- FACT: ошибочный счёт не правят, а дублируют («Duplicate invoice») и аннулируют старый (там же).
- FACT: компонент TextField (Stripe Apps UI toolkit): `label` видим и кликабелен, `description` рисуется рядом с подписью, `error` — под полем. `invalid` даёт красную обводку. `hiddenElements` визуально прячет подпись или ошибку, оставляя её для скринридера. Размеры small/medium/large, по умолчанию medium, «не смешивайте размеры в одной форме»: https://docs.stripe.com/stripe-apps/components/textfield.md?app-sdk-version=9
- FACT: DateField по размерам совпадает с TextField того же size: https://edge-docs.stripe.com/stripe-apps/components/datefield
- FACT: длинные формы Stripe ведёт в FocusView — отдельный вид с блокирующим фоном для задач «от начала до конца»: https://docs.stripe.com/stripe-apps/design
- FACT (скриншот App Store Stripe Dashboard, экран Payment link): главная кнопка «Copy link» внизу на всю ширину (фиолетовая), рядом квадратная «⋯». Детали — список «подпись слева, значение справа»: https://apps.apple.com/us/app/stripe-dashboard/id978516833
- UNKNOWN: высота поля в px и кегль у Stripe (в открытой документации чисел нет).

### Kaspi Магазин / Kaspi Pay (создание товара)
- FACT: два входа: приложение Kaspi Pay («Магазин на Kaspi.kz → Товары → Добавить новый») и веб-кабинет («Товары → Управление товарами → Добавить товар»): https://guide.kaspi.kz/partner/ru/shop/goods/add/q2222
- FACT: товар не заводят с нуля, а **ищут карточку в каталоге** по названию → выбирают из предложенного списка → сверяют характеристики → вводят остатки по складам и цену (опция «Одна цена для всех городов») → сохраняют. Проверка занимает до 15 минут. То есть продавцу остаются 2–3 поля: https://guide.kaspi.kz/partner/ru/shop/goods/add/q3147
- FACT: новую карточку можно создать («Добавить новую карточку товара»). Новый бренд или значение характеристики добавляется прямо из выпадающего списка пунктом «Добавить новое значение». Kaspi AI по названию или артикулу генерирует фото, характеристики и описание, генерацию можно повторить до 3 раз или поправить вручную: https://guide.kaspi.kz/partner/ru/shop/goods/add
- FACT (скриншот App Store Kaspi.kz, экран перевода «Kaspi клиентіне»): сверху карточка счёта списания с остатком. Сегменты «Телефон / Карта / Kaspi QR». Поля — серые плашки со скруглением, **без обводки, подпись внутри поля** («Алушының Kaspi Gold картасы» мелко над значением). После ввода сразу показано подтверждение получателя: плашка с именем «Ахметжан А.» и фото. Поле комментария со счётчиком «7/50» справа под полем. Главная кнопка внизу на всю ширину, **в тексте кнопки сумма**: «10 000 ₸ аудару»: https://apps.apple.com/kz/app/kaspi-kz-суперприложение/id1195076505
- UNKNOWN: размеры полей в кабинете продавца, вид ошибок.

### Square Dashboard (дополнительно, форма счёта поставщика)
- FACT (скриншот App Store, «Bill details»): сумма — первое поле, огромным кеглем («$0.00»), подпись «Bill amount» мелко внутри блока над значением. Ниже поля-селекты с шевроном (Vendor name, Category, Due date), подпись внутри. **Главная кнопка «Next» — справа вверху в навбаре**, слева «✕»: https://apps.apple.com/us/app/square-dashboard-for-pos/id992958748

### Общие правила платформ
- FACT Apple HIG, Accessibility: размер контрола iOS по умолчанию 44×44 pt, минимум 28×28 pt. Отступ вокруг элемента с фоном ≈12 pt, без фона ≈24 pt. Информацию не передавать только цветом — добавлять форму или иконку: https://developer.apple.com/design/human-interface-guidelines/accessibility
- FACT Apple HIG, Text fields: плейсхолдер исчезает при вводе, поэтому полезна отдельная подпись. Поля ставить столбиком одинаковой ширины. Валидацию email делать при уходе с поля, а пароля — до ухода. Нужен правильный тип клавиатуры, number formatter для денег и кнопка Clear справа: https://developer.apple.com/design/human-interface-guidelines/text-fields
- FACT Apple HIG, Pickers: для короткого списка вместо пикера — pull-down button, для очень длинного — список/таблица. Не переключать экран ради пикера, показывать его в контексте. Стили даты: compact (кнопка → модальный календарь), inline, wheels. «Compact — когда мало места»: https://developer.apple.com/design/human-interface-guidelines/pickers
- FACT Apple HIG, Steppers: сам степпер значение не показывает, его ставят рядом с полем значения. Подходит для малых изменений, а при широком диапазоне его стоит сочетать с текстовым полем: https://developer.apple.com/design/human-interface-guidelines/steppers
- FACT Material 3 (Compose): `TextFieldDefaults.MinHeight = 56.dp`, `MinWidth = 280.dp` — исходник AndroidX `compose/material3/.../TextFieldDefaults.kt`, строки 83/89: https://github.com/androidx/androidx/blob/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/TextFieldDefaults.kt
- FACT Material Web: supporting text под полем, при валидации заменяется текстом ошибки: https://material-web.dev/components/text-field
- UNKNOWN: официальные типы date picker M3 (docked/modal/modal input) — m3.material.io отдаёт пустую страницу без JS, текст не проверен: https://m3.material.io/components/date-pickers/guidelines
- FACT (вторичные, единодушно): iOS Safari увеличивает страницу при фокусе на поле, если вычисленный font-size < 16px. Правильное лечение — 16px у input/select/textarea, а не `maximum-scale=1` / `user-scalable=no`, которые ломают zoom для слабовидящих. Ловушка: `1rem` при корневом 14px = 14px → zoom: https://docs.squirrelscan.com/rules/mobile/input-zoom , https://weblog.west-wind.com/posts/2023/Apr/17/Preventing-iOS-Textbox-Auto-Zooming-and-ViewPort-Sizing
- FACT WebKit Bug 301648 (NEW, не исправлен): date/time-инпуты с padding неверно считают `width:100%` на iOS (воспроизведено на iOS 26.0.1, по комментарию — и на 26.5), на macOS всё нормально: https://bugs.webkit.org/show_bug.cgi?id=301648
- FACT WebKit Bug 198959 (NEW): пустой `input[type=date]` на iOS сжимается по высоте. Обход: `input::-webkit-date-and-time-value { height: 1.5em; }`: https://bugs.webkit.org/show_bug.cgi?id=198959
- FACT WebKit Bug 290080: длинное значение даты на iOS переносилось на вторую строку, помечено исправленным: https://bugs.webkit.org/show_bug.cgi?id=290080
- FACT (блог): Safari даёт временным инпутам `display:inline-flex`. В iOS 17 из-за этого `width:100%` игнорировался, в iOS 18+ это исправлено, но лишние внутренние padding остались. Обход: `width:100%` всем, `display:block` только не-временным, обнулить padding у `::-webkit-datetime-edit*`: https://gomakethings.com/fixing-temporal-input-styling-in-safari/
- FACT (StackOverflow-архив): при `-webkit-appearance:none` ширина начинает работать, но пропадает стрелка. Обход: `-webkit-min-logical-width: calc(100% - 16px)`: https://kiwix.lema.org/stackoverflow.com_en_all_2023-11/questions/18381594/input-type-date-appearance-in-safari-on-ios

### Что взять нам (Часть А)
1. Поле ≥ 44 pt по высоте (HIG); в веб-кабинете — тот же ориентир (M3 даёт 56dp, Stripe — фиксированные size без чисел). Внутри одной формы один размер поля (Stripe).
2. Кегль поля в веб-версии ≥ 16px всегда, включая `select` и дату. `user-scalable=no` не использовать.
3. Подпись — видимая и постоянная (над полем или мелко внутри плашки, как в Kaspi и Square). Плейсхолдер подписью не считается (HIG). Ошибка — под полем, текстом и не только красной обводкой (Stripe `error`, WCAG F81).
4. Денежное поле — первым и крупно (Square «Bill amount», Dolyame «8 000 ₽», Kaspi), с цифровой клавиатурой и форматтером разрядов.
5. Сумму повторять в главной кнопке («Оформить 12 000 ₽»), как Kaspi «10 000 ₸ аудару»: человек видит итог там, где нажимает.
6. После ввода телефона или ID покупателя сразу показывать, кто это (имя + фото), как Kaspi при переводе, чтобы исключить ошибку адресата до отправки.
7. Минимум полей: Kaspi не заставляет продавца заполнять карточку, а ищет её в каталоге и оставляет цену и остаток. У Stripe всё необязательное спрятано в «Item options» / «Advanced options». Черновик сохраняется сам (Stripe).
8. Дата: на iOS — нативный compact date picker (HIG). В вебе `input[type=date]` — только с обходами WebKit 301648/198959 (без padding на самом input, height у `::-webkit-date-and-time-value`) и с проверкой на iPhone. Иначе — кнопка-строка с модальным календарём.
9. Счётчик −/+ (срок, количество) — только для малых шагов и рядом с видимым значением. Для выбора срока из 3–6 вариантов лучше сегменты-«чипы»: Tabby — 12/8/6/4/3, Tamara — 6/4/3/2.
10. Главная кнопка: в мобильном — внизу на всю ширину (Kaspi, Stripe Payment link, Tabby «Continue»). Вариант Square с «Next» в навбаре — для пошаговых мастеров. На одном экране выбирать один вариант.

---

## Часть Б. Визуализации вместо текста

### Т-Банк «Долями»
- FACT (скриншот App Store «Долями», экран заказа): сверху крупно сумма заказа «8 000 ₽», под ней серым «Осталось 3 платежа на 6 000 ₽». Чёрная кнопка на всю ширину «Оплатить сразу 6 000 ₽». Ниже заголовок «Осталось 3 платежа» и **вертикальный список шагов с номерами в кружках 1–4**: оплаченный — бледный серый кружок и «Оплачен 1 августа», ближайший — **залитый синий кружок** и «Спишется 14 августа» с кнопкой-капсулой «Оплатить сейчас» справа, будущие — серые кружки и «Спишется …». Внизу «Списывается с карты MasterCard *2132»: https://apps.apple.com/ru/app/долями-оплата-частями-онлайн/id1553066657
- FACT: схема 25% сразу + 3 × 25% каждые 2 недели («Долями 6 недель»): https://dolyame.ru/
- FACT: на баннерах товаров разбивка «438 ₽ х 4» (там же).
- UNKNOWN: цвет просрочки, анимация.

### Kaspi Red / Kaspi рассрочка
- FACT (скриншот App Store Kaspi.kz, «Жеке Банк / Мой Банк»): строка «Бөліп төлеу 0-0-12» с иконкой «0·0·12». Под заголовком **горизонтальная полоса прогресса (зелёная заливка примерно на половину, серый остаток)** и подпись «12 төлемнің 6 төленді» («из 12 платежей оплачено 6»). Ниже ссылка «+ Кредит немесе Бөліп төлеу рәсімдеу». У Kaspi Red+ строка «Бөліп төлеу Сатып алу 0%» и сумма справа: https://apps.apple.com/kz/app/kaspi-kz-суперприложение/id1195076505
- UNKNOWN: экран деталей рассрочки, цвет просрочки, анимация.

### Tabby
- FACT (скриншот App Store): экран выбора «Choose how to pay» — сверху сумма «1,600.00» крупно, «Number of payments» — ряд круглых чипов 12/8/6/4/3 (выбранный чёрный). Ниже строка «400.00/mo · No interest. No fees.» с иконкой-кольцом слева: https://apps.apple.com/ae/app/tabby-send-spend-and-save/id1528022364
- FACT: полный график приходит в приложение и на email после покупки. Предстоящие платежи во вкладке Payments/Money, досрочная оплата бесплатна. Напоминания по email/SMS до и после срока, при просрочке новые покупки ставятся на паузу: https://tabby.ai/en-AE/help/help-payments/how-do-i-make-a-payment , https://tabby.ai/help/help-pay-later/what-happens-if-i-dont-pay-my-bill-on-time
- UNKNOWN: вид экрана графика (кольцо из сегментов, цвета статусов) — на сайте у картинок нет alt, в скриншотах App Store экрана графика нет.

### Tamara
- FACT (скриншот App Store «Split your payments in 3, 4, or more»): экран «Choose plan» — сегментированный переключатель 6/4/3/2 (выбранный — белая «таблетка»), бейдж «4 PAYMENTS» фиолетовым: https://apps.apple.com/sa/app/tamara-own-your-dream/id1533512531
- FACT: на главной есть карточка «Sharia Compliant». План показывается на чекауте и дублируется email, напоминания приходят SMS и push (вторичные страницы магазинов): https://help.namshi.com/portal/en/kb/articles/how-do-i-make-a-payment
- UNKNOWN: экран прогресса оплат, цвета статусов, анимация.

### Яндекс Сплит
- FACT (вторичные): дата каждого платежа видна уже при оформлении. График и досрочное погашение — в Яндекс ID. При просрочке Сплит раз в сутки пытается списать деньги: https://finuslugi.ru/navigator/kredity/stat_yandeks-split-ili-dolyami-chto-budet-esli-propustit-platezh , https://t-j.ru/yandex-split/
- UNKNOWN: визуал графика. split.yandex.ru переадресует на splitbnpl.yandex.ru, текстом визуал не описан. Отдельного приложения Сплита в App Store РФ поиск не нашёл.

### Alif Nasiya (Таджикистан/Узбекистан)
- FACT (скриншоты App Store Alif): «Рассрочка Alif Nasiya» — первая категория в «Оплате», товары подписаны «прямо в приложении». Цена в рассрочку в карточке — зелёная плашка «820 000 сум × 3»: https://apps.apple.com/tj/app/alif-переводы-оплаты-насия/id1331374853
- UNKNOWN: экран графика и прогресса платежей насии.

### Stripe Dashboard (главная)
- FACT (скриншот App Store Stripe Dashboard, Home): плитки «Today» — Gross volume $7.8K / Payments 215 / Customers 213. «Reports overview» с чипами периода 1W/4W/1Y/MTD/QTD/YTD/ALL (выбранный — фиолетовая капсула). График Gross volume: **текущий период — фиолетовая линия, прошлый — серая**. Над графиком слева текущее значение «$178.02K, Jun 18 – Today» (фиолетовым), справа прошлое «$164.4K, May 20 – Jun 17» и зелёное «+8.3%»: https://apps.apple.com/us/app/stripe-dashboard/id978516833
- FACT: на веб-главной первый выпадающий список — период (пресет или свой), отдельный — интервал (час/день/неделя/месяц), третий — период сравнения. Виджеты можно добавлять, удалять и переставлять (Add/Edit): https://support.stripe.com/questions/dashboard-home-page-charts-for-business-insights
- FACT Stripe Apps «Chart layout»: «показывайте текущее значение над графиком — человек получает ответ до тренда». Line — тренд, Bar — суммы по категориям, Meter (одна горизонтальная полоса из сегментов) — доли, Sparkline — мини-тренд у KPI без осей. Высота 180px в карточке и 320px в крупном виде, не больше 3 графиков в ряд (уже ~200px не читается). Одинаковая высота для loading/error/empty/data, чтобы ничего не прыгало: https://docs.stripe.com/stripe-apps/patterns/chart-layout.md
- UNKNOWN: пунктир у линии сравнения в веб-Dashboard. В мобильном скриншоте линия серая сплошная.

### Square Dashboard
- FACT (скриншот App Store): навигатор периода «‹ Today ›» и кнопка выбора точки. Сверху «Gross sales $26,281.34», под ним столбики по часам. Блок «Metrics» с переключателем «vs. Prior Monday» и зелёным бейджем «▲ 2.41%» (стрелка + цвет). «Gross sales by item» — столбики, отсортированные от «Bottom 5» к «Top 5», лидер выделен синим, остальные бледные: https://apps.apple.com/us/app/square-dashboard-for-pos/id992958748
- FACT: в «Pay bills» есть группы «Overdue» и «This month», у строки подпись статуса цветом и словом («Overdue», «Scheduled») — там же.

### Shopify Analytics
- FACT: по умолчанию сравнение «сегодня vs вчера». Чекбокс «Compare to previous dates» (прошлый период / тот же период год назад / свои даты), у метрик показан % изменения: https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/overview-dashboard
- FACT: пользователи жалуются, что видят только % без абсолютных чисел прошлого периода: https://community.shopify.com/t/request-bring-back-compare-to-figures-and-dates-in-analytics/377695
- UNKNOWN: стиль линии сравнения (пунктир) — в источниках не подтверждён.

### Доступность графиков и круговые диаграммы
- FACT WCAG 2.2 SC 1.4.1 (уровень A): цвет не должен быть единственным визуальным способом передать информацию. Пример из Understanding — «продажи Мэри красным, Тома синим». F81 — обязательные и ошибочные поля только цветом: https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html
- FACT W3C G111 — цвет вместе с узором (паттерном): https://www.w3.org/WAI/WCAG22/Techniques/general/G111.html
- FACT WAI Tutorials, Complex images: графику нужна двухчастная альтернатива — короткое описание и длинное (значения, тренды, при необходимости таблица), доступное всем: https://www.w3.org/WAI/tutorials/images/complex/
- FACT Apple HIG: «Convey information with more than color alone» — форма или иконка вместе с цветом (галочка в зелёном круге, крест в красном восьмиугольнике): https://developer.apple.com/design/human-interface-guidelines/accessibility
- FACT EU Data Visualisation Guide: круговая диаграмма с более чем 5 секторами читается хуже. Мелкие доли объединять в «Другое», сортировать и начинать с 12 часов, подписывать сектора напрямую без легенды: https://data.europa.eu/apps/data-visualisation-guide/guidelines-for-pie-charts , https://data.europa.eu/apps/data-visualisation-guide/save-the-pies-for-dessert
- FACT (вторичный): Stephen Few, «Save the Pies for Dessert» (Perceptual Edge, 2010) — подробная критика пирогов: углы и площади человек сравнивает хуже длин. На статью ссылается https://medium.com/geckoboard-under-the-hood/think-before-you-pie-chart-and-more-effective-ways-to-visualize-your-data-862ea3456b26 . Оригинал PDF не открывался.

### Что взять нам (Часть Б)
1. Покупателю — вертикальный список платежей с номерами в кружках, как у Долями: оплачен (галочка + «Оплачен 1 авг.»), ближайший (акцентный залитый кружок + дата + «Оплатить сейчас»), будущие (серые). Статус всегда дублируется словом и датой, а не только цветом (WCAG 1.4.1, HIG).
2. Над списком одна короткая полоса прогресса с подписью «Оплачено 6 из 12» — как Kaspi «12 төлемнің 6 төленді». Полоса заменяет абзац текста, число остаётся для скринридера.
3. Крупно показывать одно число — «осталось заплатить X» или сумму ближайшего платежа (Долями: 8 000 ₽ крупно, «осталось 3 платежа на 6 000 ₽» мелко). Остальное мельче.
4. Просрочка: отдельный цвет плюс иконка и слово «Просрочен на N дн.», группа «Просрочено» сверху, как у Square «Overdue». UNKNOWN, как это делают BNPL-аналоги, — их экранов просрочки в открытых источниках нет.
5. Срок рассрочки выбирать сегментами или чипами (Tabby 12/8/6/4/3, Tamara 6/4/3/2), сумму платежа сразу пересчитывать строкой «N ₽/мес».
6. Магазину на главной — 2–3 плитки KPI (как «Today» у Stripe) и под ними один график: текущее значение крупно над графиком, прошлый период серой линией, справа значение прошлого периода и «+8,3%» со стрелкой (Stripe, Square «▲ 2.41%»). Изменение показывать и в процентах, и абсолютным числом (жалоба на Shopify).
7. Переключатель периода — одна строка чипов (Неделя / Месяц / Квартал / Год) или «‹ Сегодня ›» как у Square. Не больше 3 графиков в ряд, фиксированная высота контейнера одинаково для загрузки, пустоты, ошибки и данных (Stripe 180/320px).
8. Доли (например, «оплачено / в графике / просрочено» по магазину) — одной сегментированной полосой (Stripe MeterChart) с прямыми подписями, а не пирогом. Пирог — максимум 2–5 секторов с подписью на секторе.
9. У каждого графика текстовая альтернатива: короткая подпись с выводом («Выручка за месяц 178 тыс., +8 % к прошлому») и доступная всем таблица значений (WAI Complex images).
10. Анимацию прогресса делать только как мягкое заполнение при первом показе и выключать при Reduce Motion. UNKNOWN, анимируют ли прогресс Долями, Kaspi, Tabby — в источниках не видно.
