---
version: alpha
name: T-Bank-mobile-design-analysis
description: |
  Мобильное приложение Т-Банка (бывший Тинькофф), платформа iOS, светлая и
  тёмная тема. Белый экран, белые карточки с мягкой тенью и радиусом 24px,
  системный шрифт SF Pro (суммы набраны SF Pro Rounded), фирменный жёлтый
  `#FFDD2D` только на главной кнопке, синий `#428BF9` на действиях, ссылках
  и активной вкладке. Значения взяты из рабочих CSS-переменных Т-Банка
  для iOS (`ios.min.css`, см. «Источники» [S1]) и CSS мобильных компонентов
  официального сайта [S4–S10]. Если значение оценено по скриншоту, это
  сказано прямо в тексте. Логотип и название банка в макете не используются.

# Соглашение: `<имя>` = светлая тема, `<имя>-dark` = тёмная тема.
# Hex из 8 цифр = #RRGGBBAA (так записано в источнике [S1]).
colors:
  brand-yellow: "#FFDD2D"            # [S1] --tui-brand-t-bank, --tui-background-accent-1 (обе темы)
  brand-yellow-pressed: "#FFCD33"    # [S1] --tui-background-accent-1-pressed
  brand-yellow-deep: "#FAB619"       # [S1] --tds-color-primary-active
  on-brand-yellow: "#333333"         # [S1] --tui-text-primary-on-accent-1 (обе темы)
  accent: "#428BF9"                  # [S1] --tui-background-accent-2 (обе темы)
  accent-pressed: "#126DF7"          # [S1] --tui-background-accent-2-pressed
  on-accent: "#FFFFFF"               # [S1] --tui-text-primary-on-accent-2
  action: "#428BF9"                  # [S1] --tui-text-action (светлая)
  action-dark: "#66A3FF"             # [S1] --tui-text-action (тёмная)
  action-pressed: "#156ED4"          # [S1] --tui-text-action-pressed (обе темы)
  canvas: "#FFFFFF"                  # [S1] --tui-background-base
  canvas-dark: "#000000"
  canvas-alt: "#F6F7F8"              # [S1] --tui-background-base-alt
  canvas-alt-dark: "#333333"
  surface: "#FFFFFF"                 # [S1] --tui-background-elevation-1
  surface-dark: "#1C1C1E"
  surface-raised: "#FFFFFF"          # [S1] --tui-background-elevation-2
  surface-raised-dark: "#2C2C2E"
  surface-top: "#FFFFFF"             # [S1] --tui-background-elevation-3
  surface-top-dark: "#4D4D4D"
  surface-plain: "#F6F7F8"           # [S1] --tui-background-neutral-1-on-base
  surface-plain-dark: "#1C1C1E"
  fill: "#00102408"                  # [S1] --tui-background-neutral-1
  fill-dark: "#FFFFFF1A"
  fill-pressed: "#0010240F"          # [S1] --tui-background-neutral-1-pressed
  fill-pressed-dark: "#FFFFFF26"
  fill-strong: "#0010240F"           # [S1] --tui-background-neutral-2
  fill-strong-dark: "#FFFFFF26"
  opposite: "#000000"                # [S1] --tui-background-accent-opposite
  opposite-dark: "#FFFFFF"
  on-opposite: "#FFFFFF"             # [S1] --tui-text-primary-on-opposite
  on-opposite-dark: "#000000"
  ink: "#333333"                     # [S1] --tui-text-primary
  ink-dark: "#F6F7F8"
  ink-pressed: "#575B61"             # [S1] --tui-text-primary-pressed
  ink-pressed-dark: "#9299A2"
  ink-secondary: "#9299A2"           # [S1] --tui-text-secondary (одинаков в обеих темах)
  ink-secondary-dark: "#9299A2"
  ink-tertiary: "#00102438"          # [S1] --tui-text-tertiary
  ink-tertiary-dark: "#FFFFFF4D"
  border: "#0010241F"                # [S1] --tui-border-normal
  border-dark: "#FFFFFF30"
  border-pale: "#00102412"           # [S1] --tui-border-normal-pale
  border-pale-dark: "#FFFFFF21"
  border-darkmode-only: "#00000000"  # [S1] --tui-border-darkmode-only
  border-darkmode-only-dark: "#FFFFFF1A"
  positive: "#00B92D"                # [S1] --tui-status-positive (обе темы)
  positive-text: "#00B92D"           # [S1] --tui-text-positive
  positive-text-dark: "#00D635"
  positive-pale: "#00B92D29"         # [S1] --tui-background-positive
  positive-pale-dark: "#144823"
  negative: "#F52222"                # [S1] --tui-status-negative (обе темы)
  negative-text: "#F52222"           # [S1] --tui-text-negative
  negative-text-dark: "#FF4D4D"
  negative-pale: "#F5222224"         # [S1] --tui-background-negative
  negative-pale-dark: "#591E20"
  warning: "#FAA805"                 # [S1] --tui-status-warning (обе темы)
  warning-text: "#EF8007"            # [S1] --tui-text-warning
  warning-text-dark: "#FAB619"
  warning-pale: "#FFDD2D4D"          # [S1] --tui-background-warning
  warning-pale-dark: "#614F23"
  info: "#428BF9"                    # [S1] --tui-status-info
  info-pale: "#428BF929"             # [S1] --tui-background-info
  info-pale-dark: "#263B5C"
  status-neutral: "#838B95"          # [S1] --tui-status-neutral
  status-neutral-dark: "#8C8C8C"
  badge-notification: "#F52222"      # [S1] --tui-background-badge-notification
  tab-bar: "#F6F7F8CC"               # [S1] --tui-component-tab-bar-background-ios
  tab-bar-dark: "#1A1A1DB3"
  glass: "#FFFFFFB3"                 # [S1] --tui-background-ios-liquid-glass
  glass-dark: "#3B3B3B4D"
  glass-glow: "#FFFFFF"              # [S1] --tui-background-ios-liquid-glass-glow
  glass-glow-dark: "#1F1F1FCC"
  backdrop: "#00000080"              # [S1] --tui-service-backdrop (обе темы)
  autofill: "#FFF5C2"                # [S1] --tui-service-autofill-background
  autofill-dark: "#614F23"
  skeleton: "#00000008"              # [S1] --tui-service-skeleton
  skeleton-dark: "#FFFFFF1A"
  link-visited: "#8B4EA6"            # [S1] --tui-service-link-visited
  link-visited-dark: "#D08FFF"

typography:
  # [S1]: семейства --tui-font-heading / --tui-font-text / --tui-font-numbers;
  # размеры и межстрочные из --tui-typography-* (base-font-size × line-height-ratio).
  # letter-spacing в токенах не задан (--tui-font-letter-spacing-reset: normal).
  heading-l:
    fontFamily: SF Pro Display
    fontSize: 30px
    fontWeight: 700
    lineHeight: 36px
  heading-m:
    fontFamily: SF Pro Display
    fontSize: 20px
    fontWeight: 700
    lineHeight: 24px
  heading-s:
    fontFamily: SF Pro Display
    fontSize: 17px
    fontWeight: 600
    lineHeight: 20px
  heading-s-bold:
    fontFamily: SF Pro Display
    fontSize: 17px
    fontWeight: 700
    lineHeight: 20px
  body-l:
    fontFamily: SF Pro Text
    fontSize: 17px
    fontWeight: 400
    lineHeight: 24px
  body-l-bold:
    fontFamily: SF Pro Text
    fontSize: 17px
    fontWeight: 700
    lineHeight: 24px
  body-m:
    fontFamily: SF Pro Text
    fontSize: 15px
    fontWeight: 400
    lineHeight: 20px
  body-m-bold:
    fontFamily: SF Pro Text
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
  body-s:
    fontFamily: SF Pro Text
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
  body-xs:
    fontFamily: SF Pro Text
    fontSize: 12px
    fontWeight: 400
    lineHeight: 17px
  ui-l:
    fontFamily: SF Pro Text
    fontSize: 17px
    fontWeight: 400
    lineHeight: 20px
  ui-l-bold:
    fontFamily: SF Pro Text
    fontSize: 17px
    fontWeight: 700
    lineHeight: 20px
  ui-m:
    fontFamily: SF Pro Text
    fontSize: 15px
    fontWeight: 400
    lineHeight: 18px
  ui-m-bold:
    fontFamily: SF Pro Text
    fontSize: 15px
    fontWeight: 600
    lineHeight: 18px
  ui-s:
    fontFamily: SF Pro Text
    fontSize: 13px
    fontWeight: 400
    lineHeight: 16px
  ui-s-bold:
    fontFamily: SF Pro Text
    fontSize: 13px
    fontWeight: 600
    lineHeight: 16px
  ui-xs:
    fontFamily: SF Pro Text
    fontSize: 12px
    fontWeight: 400
    lineHeight: 14px
  ui-2xs:
    fontFamily: SF Pro Text
    fontSize: 11px
    fontWeight: 400
    lineHeight: 13px
  caps-s:
    fontFamily: SF Pro Text
    fontSize: 13px
    fontWeight: 500
    lineHeight: 16px
    textTransform: uppercase
  numbers-2xl:
    fontFamily: SF Pro Rounded
    fontSize: 48px
    fontWeight: 700
    lineHeight: 57px
  numbers-xl:
    fontFamily: SF Pro Rounded
    fontSize: 30px
    fontWeight: 700
    lineHeight: 36px
  numbers-m:
    fontFamily: SF Pro Rounded
    fontSize: 20px
    fontWeight: 700
    lineHeight: 24px
  button-l:                          # [S4] --tui-button-font для data-size=l → text-mobile-l
    fontFamily: SF Pro Text
    fontSize: 17px
    fontWeight: 400
    lineHeight: 20px
  button-m:                          # [S4] data-size=m → text-mobile-m
    fontFamily: SF Pro Text
    fontSize: 15px
    fontWeight: 400
    lineHeight: 18px
  button-s:                          # [S4] data-size=s → text-ui-mobile-s-bold
    fontFamily: SF Pro Text
    fontSize: 13px
    fontWeight: 600
    lineHeight: 16px
  tab-label:                         # [S12] Taiga tab-bar.style.less (не токен Т-Банка)
    fontFamily: system-ui
    fontSize: 10px
    fontWeight: 400
    lineHeight: 12px

rounded:
  none: 0px
  xs: 4px          # [S1] --border-radius-s
  sm: 8px          # [S1] --border-radius-l; [S8] плашка M/S
  md: 12px         # [S4] кнопка M; [S5] поле ввода; [S6] сегменты M; [S8] плашка L
  seg-s: 10px      # [S6] сегменты S
  lg: 16px         # [S4] кнопка L; [S6] сегменты L; [S8] тост
  xl: 24px         # [S5] surface; [S7] панели; [S5] шторка сверху; [S12] tuiCardLarge normal
  full: 9999px     # [S4] кнопка S (100px); [S12] таб-бар Liquid Glass (62.5rem)

spacing:           # [S1] --spacing-*
  tiny: 2px
  xxxs: 4px
  xxs: 8px
  xs: 12px
  s: 16px
  m: 20px
  l: 24px
  xl: 32px
  xxl: 48px
  xxxl: 64px
  huge: 128px
  screen-x: 16px   # [S10] мобильный контейнер, padding 10px 16px
  card-pad: 20px   # [S12] addon-mobile card-large normal (1.25rem)
  card-gap: 20px   # оценка по скриншоту [V1]

components:
  button-primary:
    backgroundColor: "{colors.brand-yellow}"
    backgroundColorDark: "{colors.brand-yellow}"
    textColor: "{colors.on-brand-yellow}"
    textColorDark: "{colors.on-brand-yellow}"
    typography: "{typography.button-l}"
    rounded: "{rounded.lg}"
    padding: 8px 16px
    height: 56px
  button-primary-pressed:
    backgroundColor: "{colors.brand-yellow-pressed}"
    textColor: "{colors.on-brand-yellow}"
    rounded: "{rounded.lg}"
  button-accent:
    backgroundColor: "{colors.accent}"
    backgroundColorDark: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.button-l}"
    rounded: "{rounded.lg}"
    padding: 8px 16px
    height: 56px
  button-secondary:
    backgroundColor: "{colors.fill}"
    backgroundColorDark: "{colors.fill-dark}"
    textColor: "{colors.action}"
    textColorDark: "{colors.action-dark}"
    typography: "{typography.button-l}"
    rounded: "{rounded.lg}"
    padding: 8px 16px
    height: 56px
  button-opposite:
    backgroundColor: "{colors.opposite}"
    backgroundColorDark: "{colors.opposite-dark}"
    textColor: "{colors.on-opposite}"
    textColorDark: "{colors.on-opposite-dark}"
    typography: "{typography.button-l}"
    rounded: "{rounded.lg}"
    height: 56px
  button-flat:
    backgroundColor: transparent
    textColor: "{colors.action}"
    textColorDark: "{colors.action-dark}"
    typography: "{typography.button-l}"
  button-disabled:
    backgroundColor: "{colors.fill}"
    backgroundColorDark: "{colors.fill-dark}"
    textColor: "{colors.ink-tertiary}"
    textColorDark: "{colors.ink-tertiary-dark}"
  button-m:
    typography: "{typography.button-m}"
    rounded: "{rounded.md}"
    padding: 6px 10px
    height: 44px
  button-s:
    typography: "{typography.button-s}"
    rounded: "{rounded.full}"
    padding: 2px 7px
    height: 30px
  card:
    backgroundColor: "{colors.surface}"
    backgroundColorDark: "{colors.surface-dark}"
    textColor: "{colors.ink}"
    textColorDark: "{colors.ink-dark}"
    shadow: 0 6px 34px 0 #0000001F
    rounded: "{rounded.xl}"
    padding: 20px
  card-plain:
    backgroundColor: "{colors.surface-plain}"
    backgroundColorDark: "{colors.surface-plain-dark}"
    rounded: "{rounded.xl}"
    padding: 20px
  list-row:
    minHeight: 56px
    padding: 8px 0
    leadingSize: 40px
    titleTypography: "{typography.ui-l}"
    subtitleTypography: "{typography.ui-s}"
    subtitleColor: "{colors.ink-secondary}"
  segmented:
    backgroundColor: "{colors.fill}"
    backgroundColorDark: "{colors.fill-dark}"
    thumbColor: "{colors.surface-top}"
    thumbColorDark: "{colors.surface-top-dark}"
    thumbShadow: 0 5px 20px 0 #0000001A
    typography: "{typography.ui-m}"
    rounded: "{rounded.md}"
    padding: 2px
    height: 44px
  text-input:
    backgroundColor: "{colors.fill}"
    backgroundColorDark: "{colors.fill-dark}"
    textColor: "{colors.ink}"
    textColorDark: "{colors.ink-dark}"
    typography: "{typography.ui-l}"
    rounded: "{rounded.md}"
    padding: 0 16px
    height: 56px
  search-field:
    backgroundColor: "{colors.fill}"
    backgroundColorDark: "{colors.fill-dark}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.ui-l}"
    rounded: "{rounded.full}"
    height: 44px
  app-bar:
    backgroundColor: "{colors.canvas}"
    backgroundColorDark: "{colors.canvas-dark}"
    typography: "{typography.heading-s}"
    height: 44px
  large-title:
    typography: "{typography.heading-l}"
    padding: 0 16px
  tab-bar:
    backgroundColor: "{colors.tab-bar}"
    backgroundColorDark: "{colors.tab-bar-dark}"
    activeColor: "{colors.action}"
    activeColorDark: "{colors.action-dark}"
    inactiveColor: "{colors.ink-secondary}"
    typography: "{typography.tab-label}"
    height: 56px
  tab-bar-glass:
    backgroundColor: "{colors.glass}"
    backgroundColorDark: "{colors.glass-dark}"
    indicatorColor: "{colors.fill-strong}"
    indicatorColorDark: "{colors.fill-strong-dark}"
    rounded: "{rounded.full}"
    padding: 4px
    height: 54px
    itemWidth: 94px
  bottom-sheet:
    backgroundColor: "{colors.surface}"
    backgroundColorDark: "{colors.surface-dark}"
    rounded: 24px 24px 0 0
    backdrop: "{colors.backdrop}"
  toast:
    backgroundColor: "{colors.surface-top}"
    backgroundColorDark: "{colors.surface-top-dark}"
    shadow: 0 8px 28px 0 rgba(0,0,0,.16)
    rounded: "{rounded.lg}"
  status-banner:
    backgroundColor: "{colors.info-pale}"
    backgroundColorDark: "{colors.info-pale-dark}"
    rounded: "{rounded.md}"
    padding: 16px
    minHeight: 56px
  quick-action:
    size: 56px
    backgroundColor: "{colors.surface}"
    backgroundColorDark: "{colors.surface-dark}"
    iconColor: "{colors.ink}"
    labelTypography: "{typography.ui-s}"
    gap: 8px
---

## Обзор

Документ описывает стиль **мобильного приложения Т-Банка на iOS** в том виде,
в каком его задают рабочие CSS-переменные банка для платформы iOS [S1].
Селекторы этого файла: `:root[data-ib-os="ios"]` и `[data-web-os="ios"]`. Так
оформляются веб-экраны внутри приложения и мобильный сайт на iPhone. Мы
предполагаем, что `ib` значит «интернет-банк», но это не подтверждено. Темы
переключаются атрибутом `data-ib-layout-theme="light|dark"`.
Токены названы так же, как в открытой библиотеке Т-Банка Taiga UI (`--tui-*`).
Но в открытой Taiga по умолчанию стоит нейтральная тема: акцент `#526ed3`,
шрифт Manrope [S12]. Фирменные значения Т-Банк подставляет только в
продакшене [S1]. Поэтому брать цвета из исходников Taiga нельзя.

Характер стиля такой. **Белый экран** (`{colors.canvas}`); белые карточки с
мягкой тенью и **радиусом 24px**. Шрифт системный: **SF Pro**, а суммы набраны
**SF Pro Rounded**. Текст не чисто чёрный, а графитовый `#333333`, вторичный
текст серый `#9299A2`. Фирменный **жёлтый `#FFDD2D` стоит на главной кнопке**
с тёмным текстом `#333333`. **Синий `#428BF9` отвечает за действия**: ссылки,
вторичные кнопки, активную вкладку, иконки действий. Тёмная тема на чистом
чёрном `#000000` со ступенями поверхностей `#1C1C1E` / `#2C2C2E` / `#4D4D4D` [S1].

Приложение в октябре 2026 вышло в новой версии (8.2+) [S14][S15]. На главном
экране больше нет историй (сторис) и рекламы. Есть два вида главной: «фокусный»
(один крупный баланс) и «компактный» (до четырёх счетов рядом). Под счетами
ряд быстрых действий «Пополнить / Сканировать / Перевести» плюс до пяти своих
[S15]. Нижняя панель: «Главная, Платежи, Город, Чат, Витрина» (по скриншоту
[V1]).

**Главное:**
- Экран белый, контент лежит в карточках с радиусом `{rounded.xl}` (24px) [S5][S7][S12].
- Главная кнопка жёлтая `{colors.brand-yellow}`, высота 56px, радиус 16px, текст `#333333` [S4].
- Все действия, кроме главного, синие `{colors.action}`: вторичная кнопка (синий текст на серой подложке), ссылки, активный таб [S4][S1].
- Шрифт SF Pro, суммы в SF Pro Rounded 700 [S1]. Межбуквенный интервал по умолчанию [S1].
- Тени мягкие и широкие (`0 6px 34px #0000001F`), рамок у карточек нет [S1][S5].
- Статусы показаны «бледной» подложкой и насыщенным текстом: зелёный `#00B92D`, красный `#F52222`, оранжевый `#FAA805` / `#EF8007` [S1].

## Цвета

Все hex взяты из [S1] (`ios.min.css`, блоки `data-ib-layout-theme="light"` и
`"dark"`), если рядом не указано иное. Восьмизначный hex означает `#RRGGBBAA`.

### Бренд и действия

| Роль | Токен | Светлая | Тёмная | Источник |
|---|---|---|---|---|
| Фирменный жёлтый (главная кнопка) | `{colors.brand-yellow}` | `#FFDD2D` | `#FFDD2D` | [S1] `--tui-background-accent-1`, `--tui-brand-t-bank`; [S11] `theme_color` в manifest tinkoff.ru |
| Жёлтый нажатый | `{colors.brand-yellow-pressed}` | `#FFCD33` | `#FFCD33` | [S1] |
| Жёлтый глубокий (active, старая TDS) | `{colors.brand-yellow-deep}` | `#FAB619` | `#FAB619` | [S1] `--tds-color-primary-active` |
| Текст на жёлтом | `{colors.on-brand-yellow}` | `#333333` | `#333333` | [S1] `--tui-text-primary-on-accent-1` |
| Синий акцент (заливка) | `{colors.accent}` | `#428BF9` | `#428BF9` | [S1] `--tui-background-accent-2` |
| Синий нажатый | `{colors.accent-pressed}` | `#126DF7` | `#126DF7` | [S1] |
| Текст действия / ссылка / активный таб | `{colors.action}` | `#428BF9` | `#66A3FF` | [S1] `--tui-text-action`; [S12] таб-бар: `--tui-active-color: var(--tui-text-action)` |
| Текст действия нажатый | `{colors.action-pressed}` | `#156ED4` | `#156ED4` | [S1] |

Жёлтый одинаков в обеих темах. Текст на нём всегда тёмный `#333333`, белый
текст на жёлтом не используется [S1][S4].

### Поверхности

| Роль | Токен | Светлая | Тёмная | Источник |
|---|---|---|---|---|
| Фон экрана | `{colors.canvas}` | `#FFFFFF` | `#000000` | [S1] `--tui-background-base` |
| Альтернативный фон | `{colors.canvas-alt}` | `#F6F7F8` | `#333333` | [S1] `--tui-background-base-alt` |
| Карточка (уровень 1) | `{colors.surface}` | `#FFFFFF` | `#1C1C1E` | [S1] `--tui-background-elevation-1` |
| Модалка, шторка над карточкой (уровень 2) | `{colors.surface-raised}` | `#FFFFFF` | `#2C2C2E` | [S1] `--tui-background-elevation-2` |
| Бегунок сегментов, тост (уровень 3) | `{colors.surface-top}` | `#FFFFFF` | `#4D4D4D` | [S1] `--tui-background-elevation-3`; [S6][S8] |
| «Плоская» карточка на фоне экрана | `{colors.surface-plain}` | `#F6F7F8` | `#1C1C1E` | [S1] `--tui-background-neutral-1-on-base`; [S5] surface `plain` |
| Подложка полей, вторичных кнопок, сегментов | `{colors.fill}` | `#00102408` | `#FFFFFF1A` | [S1] `--tui-background-neutral-1` |
| Подложка нажатая | `{colors.fill-pressed}` | `#0010240F` | `#FFFFFF26` | [S1] |
| Подложка сильнее (индикатор таба) | `{colors.fill-strong}` | `#0010240F` | `#FFFFFF26` | [S1] `--tui-background-neutral-2` |
| Инверсия (чёрная/белая кнопка) | `{colors.opposite}` | `#000000` | `#FFFFFF` | [S1] `--tui-background-accent-opposite` |
| Нижняя панель (классическая) | `{colors.tab-bar}` | `#F6F7F8CC` | `#1A1A1DB3` | [S1] `--tui-component-tab-bar-background-ios` |
| Liquid Glass | `{colors.glass}` | `#FFFFFFB3` | `#3B3B3B4D` | [S1] `--tui-background-ios-liquid-glass` |
| Затемнение под шторкой | `{colors.backdrop}` | `#00000080` | `#00000080` | [S1] `--tui-service-backdrop` |
| Скелетон | `{colors.skeleton}` | `#00000008` | `#FFFFFF1A` | [S1] |
| Автозаполнение поля | `{colors.autofill}` | `#FFF5C2` | `#614F23` | [S1] |

В тёмной теме тёмные ступени `#1C1C1E` / `#2C2C2E` совпадают с системными
цветами iOS. Свечение карточек там не работает. Для отделения элементов
предусмотрен токен `--tui-border-darkmode-only`: прозрачный в светлой теме,
`#FFFFFF1A` в тёмной [S1]. Этой рамкой обведён тост [S8].

### Текст

| Роль | Токен | Светлая | Тёмная | Источник |
|---|---|---|---|---|
| Основной | `{colors.ink}` | `#333333` | `#F6F7F8` | [S1] `--tui-text-primary` |
| Основной нажатый | `{colors.ink-pressed}` | `#575B61` | `#9299A2` | [S1] |
| Вторичный (подписи, даты) | `{colors.ink-secondary}` | `#9299A2` | `#9299A2` | [S1] `--tui-text-secondary` |
| Третичный (неактивный, плейсхолдер) | `{colors.ink-tertiary}` | `#00102438` | `#FFFFFF4D` | [S1] `--tui-text-tertiary` |
| На инверсии | `{colors.on-opposite}` | `#FFFFFF` | `#000000` | [S1] |
| Посещённая ссылка | `{colors.link-visited}` | `#8B4EA6` | `#D08FFF` | [S1] |

Кроме `--tui-*`, в файле [S1] есть устаревший набор `--color-text-primary:
rgba(0,0,0,.8)` и TDS `--tds-color-text-01: #000000CC`. Для макета берём
семантический `--tui-text-primary: #333333`.

### Статусы

| Роль | Насыщенный | Текст (светлая / тёмная) | Бледная подложка (светлая / тёмная) | Источник |
|---|---|---|---|---|
| Успех, зачисление | `#00B92D` | `#00B92D` / `#00D635` | `#00B92D29` / `#144823` | [S1] `--tui-status-positive`, `--tui-text-positive`, `--tui-background-positive` |
| Ошибка, просрочка | `#F52222` | `#F52222` / `#FF4D4D` | `#F5222224` / `#591E20` | [S1] `…-negative` |
| Предупреждение | `#FAA805` | `#EF8007` / `#FAB619` | `#FFDD2D4D` / `#614F23` | [S1] `…-warning` |
| Информация | `#428BF9` | `#428BF9` / `#66A3FF` | `#428BF929` / `#263B5C` | [S1] `…-info`, `--tui-text-action` |
| Нейтральный | `#838B95` / `#8C8C8C` | не задан (берём `{colors.ink-secondary}`) | `#00102414` / `#FFFFFF26` | [S1] `--tui-status-neutral`, `--tui-status-neutral-pale` |
| Счётчик-бейдж | `#F52222` | `#FFFFFF` | — | [S1] `--tui-background-badge-notification` |

Бледная подложка предупреждения сделана из фирменного жёлтого (`#FFDD2D` с
альфой 0x4D) [S1].

### Цвета, которые в макет не берём

В [S1] есть цвета продуктов и подбрендов: `--tui-brand-premium #4972CF`,
`--tui-brand-pro #85E808`, `--tui-brand-t-mobile #5848C3`, градиенты карт
`--tui-gradient-brand-*`. Есть и 22 вспомогательных цвета `--tui-support-*`
для иконок категорий. Это чужие продукты Т-Банка, к нашему продукту они не
относятся.

## Типографика

### Семейства

| Платформа | Заголовки | Текст | Цифры (суммы) | Источник |
|---|---|---|---|---|
| **iOS (наш случай)** | SF Pro Display | SF Pro Text | **SF Pro Rounded** | [S1] `--tui-font-heading`, `--tui-font-text`, `--tui-font-numbers`, `--tui-typography-font-family-*` |
| Android | Roboto | Roboto | Open Runde | [S3] |
| Десктоп-сайт | **T-Sans** (фирменный) | Neue Haas Unica W1G | T-Sans | [S2] |
| Сайт tinkoff.ru, 2023 (до ребрендинга) | TinkoffSans (`dsHeading`) | Neue Haas Unica W1G (`dsText`, `haas`) | — | [S11] `@font-face` |

**Вывод.** На iOS Т-Банк не встраивает фирменный шрифт, а берёт системный SF
Pro [S1]. Фирменный T-Sans нужен только десктопному сайту [S2] и
маркетинговым картинкам. Заголовки на промо-скриншотах RuStore набраны
плотным гротеском; что это T-Sans, мы оцениваем по скриншоту [V5] без
подтверждения.

**Фирменные шрифты закрыты.**
- `T-Sans`. Название взято из [S2]. Автор, лицензия и публичная загрузка не установлены.
- `TinkoffSans`. Шрифт на tinkoff.ru 2023 года [S11]. Агентство ONY в 2019 году сделало для «Тинькофф» два шрифта: широкий для названий и узкий гротеск для кириллицы [S19]. Названия в статье не указаны, поэтому связь TinkoffSans с этой работой вероятна, но не подтверждена.
- `Neue Haas Unica W1G`. Коммерческий шрифт; его название записано в [S2][S11].

**Открытая замена (Google Fonts, с кириллицей):**
1. **В iOS-приложении и макете на iPhone/Mac замена не нужна.** Пишем
   `font-family: -apple-system, "SF Pro Text", system-ui` так же, как Т-Банк [S1].
   Для сумм пишем `ui-rounded, "SF Pro Rounded"`: так в [S1] записан fallback.
2. **Для превью на не-Apple устройствах подходит Inter.** Он есть в Google Fonts с
   наборами `cyrillic` и `cyrillic-ext` [S22]. Довод: сам Т-Банк на Android
   набирает суммы шрифтом Open Runde [S3], а это скруглённый вариант Inter под
   лицензией OFL [S23]. Значит, Inter уже есть в фирменном стеке. Open Runde
   на Google Fonts нет, его кириллица не установлена.
3. **Если нужен фирменный «заголовочный» голос в стиле T-Sans**, формальный
   довод есть только у **Manrope**: это открытый шрифт по умолчанию в Taiga UI,
   библиотеке Т-Банка [S12], и в Google Fonts у него есть кириллица [S22].
   Внешнее сходство Manrope с T-Sans не проверялось. В iOS-приложении T-Sans
   по токенам не используется [S1], поэтому в макете он не нужен.

### Шкала (iOS)

Размер и межстрочный интервал вычислены по токенам [S1]:
`--tui-typography-<имя>-base-font-size × line-height-ratio`. Колонка
«Где применять» — наша оценка по скриншотам [V1–V4], если не указано иное.

| Токен | Размер / строка | Вес | Семейство | Где применять |
|---|---|---|---|---|
| `{typography.heading-l}` | 30 / 36 | 700 | SF Pro Display | Крупный заголовок экрана («Платежи») [V3] |
| `{typography.heading-m}` | 20 / 24 | 700 | SF Pro Display | Заголовок секции в карточке («Переводы») [V3]; имя в шапке [V2] |
| `{typography.heading-s}` | 17 / 20 | 600 | SF Pro Display | Заголовок в навбаре, заголовок плитки («Все операции») [V2] |
| `{typography.body-l}` | 17 / 24 | 400 | SF Pro Text | Основной многострочный текст |
| `{typography.body-m}` | 15 / 20 | 400 | SF Pro Text | Описания, вторичный текст |
| `{typography.body-s}` | 13 / 18 | 400 | SF Pro Text | Подписи, сноски |
| `{typography.body-xs}` | 12 / 17 | 400 | SF Pro Text | Мелкие пояснения |
| `{typography.ui-l}` | 17 / 20 | 400 (bold 700) | SF Pro Text | Заголовок строки списка, текст в поле, кнопка L [S4] |
| `{typography.ui-m}` | 15 / 18 | 400 (bold 600) | SF Pro Text | Кнопка M [S4], сегменты M [S6] |
| `{typography.ui-s}` | 13 / 16 | 400 (bold 600) | SF Pro Text | Подзаголовок строки, подпись быстрого действия; кнопка S — bold [S4] |
| `{typography.ui-xs}` | 12 / 14 | 400 | SF Pro Text | Метки, бейджи |
| `{typography.ui-2xs}` | 11 / 13 | 400 | SF Pro Text | Самые мелкие метки |
| `{typography.caps-s}` | 13 / 16 | 500, uppercase | SF Pro Text | Надзаголовки групп |
| `{typography.numbers-2xl}` | 48 / 57 | 700 | SF Pro Rounded | Главный баланс на «фокусной» главной |
| `{typography.numbers-xl}` | 30 / 36 | 700 | SF Pro Rounded | Сумма в карточке продукта, сумма перевода |
| `{typography.numbers-m}` | 20 / 24 | 700 | SF Pro Rounded | Суммы в плитках счетов [V1] |
| `{typography.tab-label}` | 10 / 12 | 400 | system-ui | Подпись в нижней панели [S12] (токен Taiga, не Т-Банка) |

В [S1] есть ещё `ui-3xs` 9/11 и `caps-2xs` 11/13 uppercase.

### Принципы
- Весов три: 400 для текста, 600 для полужирного UI, 700 для заголовков и сумм [S1]. Вес 500 встречается только у caps [S1].
- Каждый размер в токенах задан как `calc(var(--tui-font-offset, 0px) + base)` [S1], то есть шкала рассчитана на Dynamic Type: при сдвиге межстрочный интервал растёт пропорционально.
- Суммы набираются отдельным округлым семейством. Так деньги визуально отличаются от текста [S1].
- Межбуквенный интервал не меняется (`--tui-font-letter-spacing-reset: normal`) [S1].

## Сетка и отступы

### Шкала отступов
`{spacing.tiny}` 2 · `{spacing.xxxs}` 4 · `{spacing.xxs}` 8 · `{spacing.xs}` 12 ·
`{spacing.s}` 16 · `{spacing.m}` 20 · `{spacing.l}` 24 · `{spacing.xl}` 32 ·
`{spacing.xxl}` 48 · `{spacing.xxxl}` 64 · `{spacing.huge}` 128 [S1]. Базовый шаг 4px.

### Однозначные значения для макета (iPhone, 390–430pt)

| Что | Значение | Источник |
|---|---|---|
| Поля экрана слева и справа | **16px** | [S10] `padding: 10px 16px` у мобильного контейнера; по скриншоту [V1] около 16dp |
| Внутренний отступ карточки | **20px** | [S12] addon-mobile `card-large` normal = 1.25rem; [S7] панель `padding: 20px 24px` |
| Расстояние между карточками и плитками | **20px** | Оценка по скриншоту [V1], около 20–22dp; совпадает с `{spacing.m}` |
| Расстояние между секциями экрана | **20px** | Оценка по скриншоту [V3] |
| Плитки счетов на «компактной» главной | **2 колонки**, до 4 плиток, остальные в карусели с точками | [S15]; [V1] |
| Вертикальный шаг строки списка | **56px** (иконка 40 + 8 + 8) | [S5] `--tui-cell-height: 40px`, `padding: 8px` (mode default) |
| Строка «просторная» | 80px (40 + 20 + 20) | [S5] mode `spacious` |
| Промежуток «иконка → подпись» у вертикальной кнопки | 8px | [S12] `[tuiButtonVertical] { gap: 0.5rem }` |
| Отступ под таб-баром Liquid Glass | `max(safe-area-inset-bottom, 20px)` | [S12] `--t-tabbar-offset` |

## Глубина и тени

| Уровень | Светлая | Тёмная | Где | Источник |
|---|---|---|---|---|
| 0 — экран | `#FFFFFF` | `#000000` | Фон | [S1] |
| 1 — карточка | `#FFFFFF` + `0 6px 34px 0 #0000001F` | `#1C1C1E` | Карточки, плитки счетов | [S1] `--tui-shadow-medium`; [S5] surface `elevated` |
| 1′ — плоская карточка | `#F6F7F8` без тени | `#1C1C1E` | Группы на белом фоне | [S5] surface `plain` |
| 2 — модальный слой | `#FFFFFF` | `#2C2C2E` | Шторка, модалка | [S1] |
| 3 — плавающее | `#FFFFFF` + `0 5px 20px 0 #0000001A` | `#4D4D4D` | Бегунок сегментов | [S6]; [S1] `--tui-shadow-small` |
| Тост | `#FFFFFF` + `0 8px 28px 0 rgba(0,0,0,.16)` | `#4D4D4D` + рамка `#FFFFFF1A` | Уведомление сверху | [S8] |
| Поповер | `0 10px 40px 0 #00000024` | — | Меню | [S1] `--tui-shadow-popup` |

Тени мягкие, большого радиуса, низкой плотности. Рамок у карточек в светлой
теме нет [S5].

### Движение
Длительности: 75 / 150 / 300 / 500 / 700 мс [S1]. Кривые:
`productive-standard cubic-bezier(0.2, 0, 0.4, 0.9)` для служебных
переходов и `expressive-entrance cubic-bezier(0.35, 1.3, 0.25, 1)` для
появления с лёгким перелётом [S1].

## Формы

| Токен | Значение | Где | Источник |
|---|---|---|---|
| `{rounded.xs}` | 4px | Мелкие метки, миниатюры | [S1] `--border-radius-s` |
| `{rounded.sm}` | 8px | Плашка-статус M/S | [S1] `--border-radius-l`; [S8] |
| `{rounded.md}` | 12px | Кнопка M, поле ввода, сегменты M, плашка-статус L | [S4][S5][S6][S8] |
| `{rounded.seg-s}` | 10px | Сегменты S | [S6] |
| `{rounded.lg}` | 16px | **Кнопка L**, сегменты L, тост | [S4][S6][S8] |
| `{rounded.xl}` | 24px | **Карточки, панели**, верх шторки | [S5][S7]; [S12] `tuiCardLarge` normal = 1.5rem |
| `{rounded.full}` | 9999px | Кнопка S, чипы, аватары, поиск, таб-бар Liquid Glass | [S4] `100px`; [S12] `62.5rem`; поиск — оценка по [V1] |

## Компоненты

Ниже однозначные значения для сборки. Светлая/тёмная тема через «/».

### Кнопки

**`button-primary`** — главная, жёлтая
- Фон `#FFDD2D` / `#FFDD2D`, текст `#333333` / `#333333`, нажатие `#FFCD33` [S4][S1].
- Высота **56px**, радиус **16px**, padding `8px 16px`, у текста ещё `0 8px` [S4].
- Шрифт `{typography.button-l}`: **17/20, вес 400** [S4]. В открытой Taiga addon-mobile у кнопки L стоит body-l bold [S12], но продакшен-CSS Т-Банка задаёт 400 [S4].
- Обычно растянута на ширину экрана минус 2×16px и стоит внизу экрана или карточки. Ширина и место — оценка по скриншоту [V4].
- Отключённая: фон `{colors.fill}`, текст `{colors.ink-tertiary}` [S4].

**`button-secondary`** — вторичная
- Фон `#00102408` / `#FFFFFF1A`, текст синий `#428BF9` / `#66A3FF`, нажатие `#0010240F` / `#FFFFFF26` [S4][S1].
- Геометрия та же, что у главной: 56/16 для L, 44/12 для M [S4].

**`button-accent`** — синяя заливка, текст белый, нажатие `#126DF7` [S4]. Для
второго «сильного» действия, когда жёлтая уже занята.

**`button-opposite`** — чёрная `#000000` с белым текстом в светлой теме, белая
`#FFFFFF` с чёрным в тёмной [S4][S1].

**`button-flat`** — без фона, синий текст [S4].

**Размеры** [S4]: L 56px / радиус 16 / 17px 400 · M 44px / радиус 12 / 15px 400 ·
S 30px / пилюля / 13px 600.

### Карточка `card`
- Фон `#FFFFFF` / `#1C1C1E`, тень `0 6px 34px 0 #0000001F` (в тёмной теме не видна), радиус **24px**, padding **20px**, без рамки [S5][S1][S12].
- Заголовок карточки `{typography.heading-m}` 20/24 700. Ссылка «Все» справа в цвете `{colors.action}` [V3].
- Вариант `card-plain`: фон `#F6F7F8` / `#1C1C1E` без тени [S5]. Подходит для групп внутри белого экрана.

### Плитка счёта (компактная главная)
Всё ниже оценено по скриншоту [V1], кроме радиуса и фона.
- Плитка — это `card`: фон `{colors.surface}` [S5], радиус 24px [S5], две колонки, промежуток 20px.
- Сверху слева миниатюра карты примерно 48×32 с радиусом 4–6; справа бейдж-пилюля с суммой кэшбэка (обводка, `{typography.ui-xs}`).
- Ниже сумма `{typography.numbers-m}` 20/24 700 цвета `{colors.ink}`, под ней название счёта `{typography.ui-l}`.

### Строка списка `list-row`
- Минимальная высота **56px**: ведущий элемент 40px и padding 8px сверху и снизу [S5].
- Ведущий элемент — круг **40px** (иконка категории или аватар) [S5]. Иконка в синем круге — оценка по скриншоту [V2].
- Заголовок `{typography.ui-l}` 17/20 `{colors.ink}`, подзаголовок `{typography.ui-s}` 13/16 `{colors.ink-secondary}`. Сочетание размеров — оценка.
- Сумма справа `{typography.ui-l}`: расход `{colors.ink}`, приход `{colors.positive-text}`, ошибка `{colors.negative-text}` [S1]. Раскладка — оценка по скриншоту [V2].
- Разделителей между строками внутри карточки нет (оценка по [V2][V3]). Если нужны, берём `{colors.border-pale}` 1px.
- Горизонтальные поля: внутри карточки 20px (padding карточки), на голом экране 16px.

### Сегменты `segmented`
- Контейнер: фон `{colors.fill}`, внутренний отступ 2px, промежуток 4px [S6].
- Бегунок: `{colors.surface-top}` (`#FFFFFF` / `#4D4D4D`), тень `0 5px 20px 0 #0000001A`, радиус = радиус контейнера − 2px [S6].
- Размеры [S6]: **M 44px / радиус 12** (по умолчанию в макете) · L 56px / 16 · S 32px / 10.
- Текст `{typography.ui-m}` `{colors.ink}`. Разделители между неактивными сегментами `{colors.border}` высотой 16px [S6].

### Поле ввода `text-input`
- Фон `{colors.fill}` (`#00102408` / `#FFFFFF1A`), без рамки, радиус **12px** [S5].
- Высота **56px** (L; M — 44, S — 32) [S9]. Высота растёт с Dynamic Type: `calc(44px * max(1, min(scale − 0.15, 2)))` [S5].
- Текст `{typography.ui-l}`, плейсхолдер `{colors.ink-secondary}`. Шрифт и цвет плейсхолдера — оценка.
- Ошибка: подсказка под полем `{colors.negative-text}` (оценка). Автозаполнение подсвечивается `{colors.autofill}` [S1].

### Поиск `search-field`
- Пилюля высотой **44px**, фон `{colors.fill}`, слева иконка лупы и плейсхолдер «Поиск» `{colors.ink-secondary}` (оценка по скриншоту [V1]). Цвет фона по токену [S1].
- На главной стоит в шапке между аватаром (44px) и круглой кнопкой справа (44px) (оценка по [V1]).

### Шапка экрана `app-bar` и крупный заголовок
- Навбар высотой **44px** [S12] (`tui-app-bar` `block-size: 2.75rem`). Заголовок по центру `{typography.heading-s}` 17/20 600 — это оценка; в открытой Taiga заголовок шапки body-m bold [S12]. Кнопка «назад» слева цвета `{colors.action}` (цвет — оценка).
- Под навбаром крупный заголовок слева `{typography.heading-l}` 30/36 700 с отступом 16px (оценка по скриншотам [V3][V4]).
- Шапка главной: аватар-круг 44px, поиск-пилюля, справа круглая кнопка 44px. Всё по [V1], оценка.
- В режиме iOS 26 у Taiga шапка прозрачная, верхний отступ 20px (16px на экранах уже 428px) [S12].

### Нижняя панель `tab-bar`
- **5 вкладок**: «Главная, Платежи, Город, Чат, Витрина» в версии 2026 [V1]. В 2024 последняя вкладка была «Ещё» [V2].
- Классическая: высота **56px** плюс safe area, фон `#F6F7F8CC` / `#1A1A1DB3` с размытием, сверху линия `{colors.border}` 1px [S1][S12].
- Подпись 10/12 [S12]. Активная вкладка: иконка и подпись `{colors.action}` (`#428BF9` / `#66A3FF`), неактивные `{colors.ink-secondary}` [S12][S1]. Синий цвет активной вкладки виден на скриншотах [V1][V2].
- Вариант iOS 26 `tab-bar-glass` (Taiga addon-mobile [S12], фон из токена Т-Банка [S1]): плавающая пилюля высотой **54px**, padding 4px, ширина пункта 94px, иконка 24px, отступ снизу `max(safe-area, 20px)`. Фон `#FFFFFFB3` / `#3B3B3B4D`, индикатор активной вкладки — пилюля `{colors.fill-strong}`. Использует ли нативное iOS-приложение Т-Банка такой таб-бар, не установлено.

### Быстрые действия `quick-action`
- Ряд круглых кнопок под счетами: «Пополнить», «Сканировать», «Перевести», «Между счетами»; можно добавить до пяти своих [S15][V1].
- Круг **56px**, фон `{colors.surface}` с тенью `0 5px 20px 0 #0000001A` (`--tui-shadow-small` [S1]), иконка 24px `{colors.ink}`, подпись `{typography.ui-s}` под кругом через 8px. Размер, фон и тень — оценка по скриншоту [V1]; отступ 8px — [S12].
- В версии 2024 действия были прямоугольными плитками с синей круглой иконкой [V2]. В [S1] для этого есть токен `--tui-background-button-vertical` (`#428BF914` / `#428BF929`).

### Шторка `bottom-sheet`
- Верхние углы **24px** (без «ручки»), 12px с ручкой [S5]. Фон `{colors.surface}`, затемнение `{colors.backdrop}` `#00000080` [S1].

### Плашка-статус и тост
- Плашка L: радиус 12px, min-height 56px, padding `16px 54px 16px 16px` (справа место под крестик) [S8]. Фон — бледная подложка статуса: `info-pale`, `negative-pale`, `warning-pale` или `positive-pale` [S8][S1].
- Тост: фон `{colors.surface-top}`, радиус 16px, тень `0 8px 28px 0 rgba(0,0,0,.16)`, в тёмной теме рамка `#FFFFFF1A` [S8].
- Плавающая синяя пилюля «Знакомьтесь — новая версия» — оценка по скриншоту [V1].

### Бейдж суммы / статуса
- Пилюля: фон `{colors.positive-pale}`, текст `{colors.positive-text}` (пример «+4 444 ₽»). Оценка по скриншоту [V4]; цвета по [S1].

## Типичные экраны (что видно на реальных скриншотах)

- **Главная, версия 2026, «компактная»** [V1] (Android). Белый экран. Шапка: аватар, поиск-пилюля, круглая кнопка-подарок. Сетка 2×2 плиток счетов, в том числе счета других банков (мультибанкинг), под ней точки карусели. Ряд из четырёх круглых быстрых действий. Ниже карточки «Операции» и сферы. Нижняя панель на 5 вкладок. Сторис нет [S15][S14].
- **Главная, версия 2024** [V2]. Шапка с аватаром и «Имя ›». Поиск. Ряд сторис: квадраты со скруглением и синим кольцом у непросмотренных. Две плитки «Все операции» (траты за месяц и цветная полоса по категориям) и «Кэшбэк и бонусы». Карточки счетов: синий круг с ₽, сумма, бейдж кэшбэка, миниатюры карт. В 2026 сторис с главной убрали [S15], **в макет их не берём**.
- **Платежи** [V3]. Крупный заголовок «Платежи», поиск, промо-баннер, карточка «Переводы» с плитками («По номеру карты», «По номеру договора»), карточка «Платежи» со ссылкой «Все» и плитками категорий с синими круглыми иконками.
- **Вход по ПИН-коду** [V6]. Белый экран, приветствие «Здравствуйте, Имя!» по центру, 4 точки, крупная цифровая клавиатура из голых цифр без кругов, «Выход» и стереть.
- **Экран сферы или продукта** [V4]. Маленький заголовок «Главная» в навбаре, крупный заголовок 30/36, карточки-фото с радиусом около 24, жёлтая кнопка во всю ширину («В путешествие»), круглые логотипы партнёров. Экран авто сделан на тёмном фоне со светлыми карточками.
- **История операций и форма перевода в версии 2026**: реальных скриншотов не найдено (см. «Что не установлено»).

## Делать / не делать

### Делать
- Белый экран `{colors.canvas}` и белые карточки `{component.card}` с радиусом 24px и мягкой тенью; в тёмной теме `#000000` и `#1C1C1E`.
- На экран одна жёлтая кнопка `{component.button-primary}` 56/16 с тёмным текстом `#333333`.
- Остальные действия синие: вторичная кнопка (синий текст на серой подложке), ссылки «Все ›», активная вкладка.
- SF Pro для текста, SF Pro Rounded 700 для всех сумм.
- Статусы бледной подложкой и насыщенным текстом из `{colors.*-pale}` / `{colors.*-text}`.
- Отступы экрана 16px, карточки 20px, шаг строки 56px.
- Обе темы из одного набора токенов: у каждого токена пара значений, см. таблицы выше.

### Не делать
- Не ставить белый текст на жёлтый и не красить жёлтым текст, иконки и вкладки: в [S1] у жёлтого нет текстовой роли.
- Не делать вторую жёлтую кнопку на экране. Для второго сильного действия есть `button-accent` или `button-opposite`.
- Не брать цвета из открытой Taiga UI (`#526ed3`, `#ff7043`, Manrope): это не фирменная тема [S12].
- Не использовать щит с «Т», слово «Т-Банк», цвета подбрендов (`--tui-brand-*`) и градиенты карт.
- Не возвращать сторис и рекламу на главную: в версии 2026 их убрали [S15].
- Не обводить карточки рамкой в светлой теме [S5].
- Не набирать суммы обычным SF Pro Text, если доступен Rounded.

## Адаптив

### Ширины iPhone
| Ширина | Изменения | Источник |
|---|---|---|
| < 428px (до Pro Max) | Шапка Taiga: верхний отступ 16px вместо 20, кнопки шапки компактнее | [S12] `@tui-mobile-small: (max-width: 427.4px)` |
| ≥ 428px | Верхний отступ шапки 20px | [S12] |
| Любая | Поля экрана 16px, плитки счетов 2 колонки, лишние в карусель | [S10]; [S15] |

### Dynamic Type
- Каждый размер шрифта задан как `calc(var(--tui-font-offset) + base)`, межстрочный растёт пропорционально [S1].
- Высота полей ввода растёт с коэффициентом шрифта до ×2 [S5]. Кнопки задают **минимальную** высоту (`min-height`), поэтому вырастают вместе с текстом [S4].

### Касания
- Минимальная цель касания 44px (кнопка M, поле M, поиск, кнопки шапки); основная кнопка 56px [S4][S9].
- Строка списка 56px [S5].

### Тёмная тема
Используем только пары из таблиц выше. Тени в тёмной теме не работают. Уровни
различаются заливкой (`#1C1C1E` → `#2C2C2E` → `#4D4D4D`), у плавающих элементов
добавляется рамка `#FFFFFF1A` [S1][S8]. Реальных скриншотов тёмной темы
приложения не найдено.

## Как переносить на экраны рассрочки

- **Главная покупателя** = «компактная» главная [V1]: шапка (аватар, поиск), сетка 2×2 плиток-рассрочек (остаток долга `numbers-m`, магазин `ui-l`), ряд быстрых действий («Оплатить», «Сканировать QR», «График»), ниже карточка «Ближайшие платежи» строками `list-row`.
- **Карточка рассрочки**: крупный заголовок 30/36, карточка с остатком `numbers-xl`, прогресс выплат (подложка `{colors.fill}`), график платежей строками; внизу жёлтая `button-primary` «Внести платёж». Просрочка показывается плашкой `negative-pale`, оплачено — бейджем `positive-pale`.
- **Оплата**: как экран «Платежи» [V3]. Поле суммы 56px, сегменты M для выбора способа, жёлтая кнопка внизу.
- **Бизнес-экраны** (магазин): те же карточки 24px и строки 56px; таб-бар на 4–5 вкладок без фирменного щита.
- **Тексты**: в экранах Т-Банка встречаются «Кредитка», «Кредиты», «ставка». У нас по CLAUDE.md запрещены «кредит», «заём», «процент», «ставка», «переплата», «пеня». Пишем «рассрочка», «платёж», «остаток».
- **Конфликт акцентов**: в CLAUDE.md проекта акцент `#0071E3` (стиль xtrud). В стиле Т-Банка ту же роль играет `#428BF9`, а главная кнопка жёлтая. Какой акцент брать в итоговом макете, решает владелец.

## Порядок работы

1. Собирать по одному компоненту, ссылаясь на токены (`{colors.brand-yellow}`, `{rounded.xl}`), а не пересказывая значения.
2. Сначала светлая тема, сразу же проверить тёмную по парам `-dark`.
3. Всё, что помечено «оценка», можно менять. Значения из [S1]/[S4]–[S10] без причины не менять.
4. После правок прогнать `npx @google/design.md lint DESIGN.md`, если инструмент доступен.

## Что не установлено / оценено

**Не установлено:**
- Как устроен фирменный шрифт **T-Sans**: автор, лицензия, начертания. Есть ли открытая версия. Название известно только из [S2].
- Точное происхождение **TinkoffSans**: связь с работой ONY 2019 [S19] вероятна, но не подтверждена.
- Какой шрифт у **заголовков нативного** iOS-приложения. Токены [S1] относятся к веб-экранам на iOS и задают SF Pro. Совпадение с нативными экранами проверено только косвенно: по скриншотам видны синий активный таб, белые карточки и жёлтая главная кнопка.
- Как нативное iOS-приложение версии 8.x выглядит на **iOS 26 / Liquid Glass**. Токены `--tui-background-ios-liquid-glass*` есть [S1], но скриншотов нет.
- **Тёмная тема** только по токенам [S1], скриншотов нет.
- Реальные экраны **истории операций, карточки счёта и формы перевода** в версии 2026. Картинки статьи банка [S15] лежат на CDN `cdn-ec-img.vp.t-pulse.ru`, который с этого сервера не открывается (ошибка TLS на стороне CDN).
- Кириллица у **Open Runde**.
- Есть ли актуальный публичный Figma Community файл Т-Банка или Taiga: не искали подробно, не нашли.
- Агентство-автор ребрендинга 2024 года (щит с «Т»). В [S20][S21] автор не назван.

**Оценено по скриншотам** (каждое место отмечено в тексте):
- Промежутки между карточками и секциями 20px; размеры шапки главной (аватар, поиск, кнопка 44px); быстрые действия (круг 56px, белый фон) [V1].
- Поиск-пилюля 44px [V1].
- Крупный заголовок слева 30/36 с полем 16px, раскладка строки списка, отсутствие разделителей [V2][V3][V4].
- Где применять стили шкалы (колонка «Где применять» в типографике).
- Цвет плейсхолдера и шрифт текста в поле ввода.
- Что заголовки промо-картинок RuStore набраны T-Sans [V5].

**Расхождения в источниках:**
- Кнопка L: Т-Банк задаёт 17px вес 400 [S4], Taiga addon-mobile — body-l bold [S12]. Берём [S4].
- Тёмный фон: на tinkoff.ru 2023 `--tds-color-base-01: #121212` [S11], в текущих iOS-токенах `--tui-background-base: #000000` [S1]. Берём [S1].
- Основной текст: `--tui-text-primary: #333333` против устаревших `rgba(0,0,0,.8)` / `#000000CC` в том же файле [S1]. Берём `--tui-*`.
- Скриншоты [V2][V3][V6] взяты из статьи про **веб-версию**, которую по тексту статьи адаптировали из мобильного приложения [S13]. Это не нативное приложение.

## Источники

Скачано и проверено 2026-11-02. Текстовые выдержки лежат в `sources/` рядом
с этим файлом. Картинки в проект не сохранялись: скриншоты открывались только
для просмотра через WebFetch, служебные копии лежат вне проекта.

**Токены и CSS Т-Банка** (домен `tbank-online.com` — инфраструктура Т-Банка:
`www.tbank-online.com` резолвится в тот же IP 178.130.128.27, что
`www.tbank.ru`; `cdn.tbank-online.com` — в тот же CDN, что `cdn.tbank.ru` и
`acdn.tinkoff.ru`; в подвале страницы «© 2006—2026, АО «ТБанк», лицензия ЦБ РФ
№ 2673». `tbank.ru` отсюда не открывается: его сертификат выдан российским
УЦ, которого нет в системном хранилище, а ослаблять TLS мы не стали.)

- **[S1]** https://cdn.tbank-online.com/tui-css-variables/variables/latest/ios.min.css — все цвета светлой и тёмной темы, семейства шрифтов iOS, шкала типографики, отступы, тени, длительности и кривые анимации, токены таб-бара iOS и Liquid Glass. Выдержка: `sources/tbank-ios-css-variables.txt`.
- **[S2]** https://cdn.tbank-online.com/tui-css-variables/variables/latest/desktop.min.css — шрифты десктопа: `T-Sans` (display), `Neue Haas Unica W1G` (text).
- **[S3]** https://cdn.tbank-online.com/tui-css-variables/variables/latest/android.min.css — шрифты Android: Roboto и `Open Runde` для цифр.
- **[S4]** https://cdn.tbank-online.com/s3aas/boxy/mm/independent-mobile-button/8.90.3/independent-mobile-button.css — кнопки: размеры L/M/S, радиусы, padding, шрифты, цвета appearance (primary, accent, secondary, flat, grayscale, disabled).
- **[S5]** https://cdn.tbank-online.com/s3aas/boxy/mm/mobile-navigation/0.183.0/mobile-navigation.css — surface (elevated/flat/plain, радиус 24), шторка (24/12), ячейка списка (40px, padding 8/20), поле ввода (радиус 12, фон neutral-1, рост с Dynamic Type).
- **[S6]** https://cdn.tbank-online.com/s3aas/boxy/mm/mobile-tabs-container/13.132.2/mobile-tabs-container.css — сегменты: высоты 56/44/32, радиусы 16/12/10, бегунок elevation-3 + shadow-small.
- **[S7]** https://cdn.tbank-online.com/s3aas/boxy/mm/mobile-icon-list-panel/0.100.3/mobile-icon-list-panel.css — панели с радиусом 24px, padding 20px 24px.
- **[S8]** https://cdn.tbank-online.com/s3aas/apps/pwaplatform/prod/compiled/platform.ab3c617a8cabf81c.css — плашка-статус (12/8, min-height 56/44/32), тост (радиус 16, тень, рамка в тёмной теме).
- **[S9]** https://cdn.tbank-online.com/s3aas/forms/pwa-debit-microblocks/mm/form-debit-card/1.113.5/form-debit-card.css — высоты поля ввода L/M/S = 56/44/32.
- **[S10]** https://cdn.tbank-online.com/s3aas/boxy/mm/mobile-container/7.80.2/mobile-container.css — поля мобильного контейнера `padding: 10px 16px`.
- Выдержка по [S4]–[S10]: `sources/tbank-mobile-web-components-css.txt`.
- **[S11]** https://github.com/S2-group/mobilesoft-2024-css-prefixes-rep-pkg/tree/main/Websites/Finance/tinkoff/www.tinkoff.ru — сохранённая копия tinkoff.ru из репликационного пакета статьи MOBILESoft 2024 (push 2024-01-23, до ребрендинга): `manifest.webmanifest` с `theme_color: #ffdd2d`, токены TDS светлой и тёмной темы, `@font-face` TinkoffSans и Neue Haas Unica W1G. Выдержка: `sources/tinkoff-ru-2023-tds-tokens.txt`.

**Taiga UI (открытая библиотека Т-Банка)**
- **[S12]** https://github.com/taiga-family/taiga-ui, ветка `main` @ `0f89460538a5d87a6ce771be45b8949aba100b23`. Файлы: `projects/styles/mixins/theme/palette.less` и `variables.less` (нейтральная тема по умолчанию, Manrope, радиусы, высоты); `projects/styles/taiga-ui-fonts.less` (Manrope из Google Fonts); `projects/styles/components/card-large.less` (радиус 24/16); `projects/addon-mobile/styles/common/{button,card-large}.less`; `projects/addon-mobile/components/tab-bar/*.less` (классический таб-бар 56px, подпись 10/12, активный = text-action); `projects/addon-mobile/styles/ios/{tab-bar,app-bar}.less` (Liquid Glass: 54px, пункт 94px, отступ снизу, шапка 20/16); `projects/layout/components/app-bar/app-bar.style.less` (44px). Выдержка: `sources/taiga-ui-excerpts.txt`.

**Описания приложения от банка и СМИ**
- **[S13]** https://habr.com/ru/articles/853498/ — блог Т-Банка на Хабре, 29.10.2024, «Дизайн в условиях кризиса…»: веб-банк адаптировали из мобильного приложения; приложение на белом фоне; в мобильном вебе ввели таббар.
- **[S14]** https://www.vbr.ru/novosti/banki/2026/10/08/tbank-novoe-prilojenie/ — 08.10.2026: новое приложение для iOS и Android, «фокусный» и «компактный» вид главной, сторис нет, мультибанкинг, поиск вверху.
- **[S15]** https://www.tbank.ru/finance/blog/app-for-life/ (прочитано через зеркало https://www.tbank-online.com/finance/blog/app-for-life/, опубликовано 2026-10-06) — версия 8.2+: с главной убраны истории и реклама; фокусный и компактный вид (до четырёх счетов, остальные в карусели); быстрые действия «Пополнить / Сканировать / Перевести» плюс до пяти; «Витрина»; сферы «Накопления / Кредиты / Бизнес».
- **[S16]** https://www.tbank.ru/finance/blog/new-app-features/ и https://www.tbank.ru/finance/blog/new-services/ (через зеркало tbank-online.com) — популярные действия и камера на главной; сферы «Дом / Авто / Путешествия» в версии 7.0.
- **[S17]** https://kod.ru/t-bank-new-app-2024 — 26.11.2024, концепция приложения со сферами.
- **[S18]** https://www.rustore.ru/catalog/app/com.idamob.tinkoff.android — «Т-Банк: карты, вклады, кредиты», АО «ТБанк», версия 8.4.2 от 2026-10-06. Скриншоты в карточке — маркетинговые 3D-иллюстрации, а не интерфейс.

**Бренд**
- **[S19]** https://www.sostav.ru/publication/grotesknyj-shrift-i-fine-tuning-ony-obnovilo-firmennyj-stil-tinkoff-40775.html — 04.12.2019: ONY обновило стиль «Тинькофф», два новых шрифта (названия не указаны), фирменный жёлтый.
- **[S20]** https://www.iphones.ru/iNotes/tinkoff-bank-predstavil-novyy-logotip-eto-bukva-t-na-zhyoltom-shchite-02-15-2024 — 15.02.2024: логотип «Т» на жёлтом щите; автор не указан.
- **[S21]** https://www.sostav.ru/publication/rebrending-tinkof-68134.html — 05.06.2024: переименование в «Т-Банк»; жёлтый сохранён; агентство не указано.

**Шрифты**
- **[S22]** Google Fonts CSS API (`https://fonts.googleapis.com/css2?family=Inter…`, `…family=Manrope…`) — у Inter и Manrope есть наборы `cyrillic` и `cyrillic-ext`.
- **[S23]** https://github.com/lauridskern/open-runde — Open Runde: скруглённый вариант Inter, лицензия OFL-1.1.

**Скриншоты** (только просмотр, в проект не скачивались)
- **[V1]** https://cdn.viberu.ru/pic/content/media/2026/10/68cdf4d5ef6442faac9edfe8d9a44a6e.jpg — новое приложение 2026, Android, «компактная» главная (из [S14]).
- **[V2]** https://habrastorage.org/r/w1560/getpro/habr/upload_files/d64/f78/546/d64f785462ce2d67f81257ace15b8e3a.png и https://habrastorage.org/r/w1560/getpro/habr/upload_files/c20/105/272/c2010527260703f097ee682793886ab3.png — главная 2024 (мобильный веб по образцу приложения), сторис, карточки счетов, таб-бар (из [S13]).
- **[V3]** https://habrastorage.org/r/w1560/getpro/habr/upload_files/9c6/e06/884/9c6e0688475488336af657f034a08de6.png — экран «Платежи» (из [S13]).
- **[V4]** https://cdn.kod.ru/rs:fill/w:850/q:85/plain/https%3A%2F%2Fapi.kod.ru%2Fcontent%2Fimages%2F2024%2F11%2FFrame-34897-------6--2-.png@webp — iOS, экраны сфер «Путешествия», «Шопинг», «Авто» (из [S17]).
- **[V5]** https://static.rustore.ru/2025/9/30/af/apk/220863/content/SCREENSHOT/2811bcf2-5e0e-4cd6-a7d5-a27cdd351f33.png — промо-картинка RuStore (заголовочный гротеск, жёлтый фон) (из [S18]).
- **[V6]** https://habrastorage.org/r/w1560/getpro/habr/upload_files/8ce/234/00e/8ce23400ec9aa149682e64fab53b166b.png — вход по ПИН-коду (из [S13]).
