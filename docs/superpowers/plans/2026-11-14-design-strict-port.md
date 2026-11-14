# Перенос дизайна «Строгий» в приложение покупателя и кабинет (14.11.2026)

Владелец 14.11.2026: «плохой дизайн» → «Перенести „Строгий“» на все окна. Выбор в студии
(12.11.2026): концепт «Строгий» со шрифтом Inter из «Премиума», главная плашка — графит в
светлой и тёмно-серая в тёмной, графики по `docs/prototype/studio/CHARTS.md`, рисунки
«Рисунок». Ветка `design-strict` от `main` 99cc36d. Решение — D-127 в `docs/decisions.md`.

## Карта токенов: студия → код

| Студия (`concepts/strogiy.css`, `core/kit.css`) | Код (`packages/tokens`) |
|---|---|
| `--color-*` светлая / `[data-theme="dark"]` | `colors.light` / `colors.dark` (тем «Небо»/«Тетрадь» больше нет) |
| `--material-bg` `#2B3542` / `#1C2129` | `materialFrom = materialTo`, `materialGlow` прозрачный, `material.depth` без тени |
| `--studio-card-edge` (волосок), `--shadow-card: none` | `edge` = 1 (контур `line` = hairline), `depth.card` пуст |
| кнопки без контура | новый `controlEdge` = 0 (кнопки, сегменты) |
| `--studio-card-radius` 10, `--radius-hero` 12, `--radius-md` 8, `--radius-sm` 4 | `radius.lg` 10, `hero` 12, `md` 8, `sm` 4, `xl` 16 |
| `--studio-btn-radius` 8, `--studio-chip-radius` 6, `--studio-avatar-radius` 8 | новые `radius.control`, `radius.chip`, `radius.avatar` |
| `--studio-num-xl/l`, `--studio-title-size` 24 | `display` 44/48, `stat` 24/28, `title` 24/30 700 |
| `--studio-label-*` 11 px капитель 0,08 em | `label` 13/16 600 +1,04, `textTransform: "uppercase"` (13 — нижний предел) |
| `.sec h2` капитель mute | заголовок раздела (`SectionTitle`) — `label` mute |
| `.chip.on` brand | чип и фильтр: выбранный — заливка `brand` |
| `.tabbar` ровная полоса с волоском | `TabBar` веб-версии приложений: без таблетки и тени |

## Компоненты

- ui-native: `Button`, `Chip`, `SearchField`, `CatalogButton`, `SegmentedControl`, `Initials`,
  `SectionTitle`, `TabBar`, `AppText` (капитель), `PaidProgress` (лента платежей).
- веб: `button`, `card` (`SectionTitle`), `pill-filter`, `choice-chips`, `segmented`, `avatar`,
  `icon-button`, боковое меню, `app.css` (`rounded-control/chip/avatar`, капитель `text-label`).
- Переключатель темы: «Светлая / Тёмная» в профиле покупателя, «Ещё» магазина, меню кабинета.

## Графики (CHARTS.md)

- «Сегодня» кабинета: кольцо → полоса к плану и «ещё N ₽»; долг — одна полоса рублей + легенда
  сумм; очередь — метка «40 дн.» вместо полосы дней; прогноз — столбцы по неделям.
- Карточка рассрочки покупателя: лента «отрезок = платёж» (взнос своим цветом, ближайший — рамкой).

## Порядок

1. Токены и `docs/09` (таблица цветов, плашка, типографика, форма) — перекрашивают всё.
2. Базовые компоненты веба и приложений.
3. Окна: покупатель — Главная, Рассрочки и Заявки, Каталог, Товар, Профиль; кабинет — Сегодня,
   Клиенты, Рассрочки, Заявки, Договор.
4. Снимки до/после (`docs/shots/2026-11-14-design-strict/shots.mjs`, листы в `/tmp/design-port/`).
5. `pnpm check`.

## Не перенесено

- Приложение магазина (Expo) получает токены и общие компоненты, но окна отдельно не проверялись.
- Кольцо «Сегодня» в приложении магазина осталось (кольцо вокруг аватара заменено полосой под ним, метки и статусы — прямоугольные с радиусом 4).
- Профиль покупателя: буквы оценки «А/Н» — круги.
