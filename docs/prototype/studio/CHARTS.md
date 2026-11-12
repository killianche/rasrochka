# Графики в «Рассрочке»: какой график для чего (12.11.2026)

Правила собраны по просьбе владельца: раньше длина полосы иногда показывала дни просрочки, и это
читалось неверно. Основа — скил `dataviz`, стандарт деловой графики IBCS и то, как устроены
дашборды взыскания и экраны рассрочки в банках и BNPL-сервисах (источники внизу).

## Главное правило

**Длина или высота фигуры = величина, которую можно сложить: рубли или число платежей.** Дни,
даты и статусы полосой не рисуем. Срок — это время, его показывают текстом («40 дн.», «до 12
декабря») и цветом метки, а не длиной.

## Что чем показываем

| Что показываем | Чем | Пример в студии |
|---|---|---|
| Одно число дня (выручка, долг, в месяц) | Крупная цифра, без графика | «Пришло сегодня», «В месяц» |
| Сколько готово к цели (факт и план) | Полоса готовности от 0 до цели, рядом «ещё N ₽» | «Пришло сегодня» → план |
| Платежи по договору | Лента: один отрезок = один платёж, слева направо по времени. Внесён — заливка, просрочен — красный, ближайший — рамка | «Договор», «Мои рассрочки» |
| Долг по срокам просрочки | Одна полоса = весь долг, отрезки = рубли в группах «до 7 / 8–30 / от 31 дн.», одна шкала красного от светлого к тёмному + легенда с суммами | «Сегодня» → «Долг» |
| Кому звонить первым | Список: имя, сумма в рублях, метка «40 дн.». Сортировка — по сроку, без полос | «С кого начинать» |
| Деньги по неделям / месяцам | Столбцы: время слева направо, высота — сумма от нуля; подпись только у выделенного столбца | «Придёт · 4 нед.» |
| Накопленная сумма за период | Линия или площадь от нуля (только для накопления) | — |
| Деление между людьми / магазинами | Горизонтальные полосы одного цвета или просто строки с суммами | «Касса» |

## Чего не делаем

- Полоса, длина которой — дни, проценты наценки или рейтинг.
- Кольцо (бублик) для «план и факт» — полоса короче и показывает остаток. Кольцо — максимум для
  одной доли, и то лучше полосой.
- Площадной график для отдельных сумм по неделям: площадь означает, что сумма непрерывно
  накапливается.
- Две оси Y на одном графике. Подпись на каждом столбце или точке.
- Красный цвет для того, что не долг и не ошибка. Цвет метки срока всегда вместе с текстом.
- Пустая лента платежей там, где ещё ничего не платили (калькулятор): она ничего не сообщает.

## Цвета графиков

- Деньги и платежи — фирменный сине-голубой (`--color-brand`), «не главное» — он же, бледнее.
- Сроки просрочки — одна шкала красного: `--studio-age-1..3`. Проверено
  `dataviz/scripts/validate_palette.js --ordinal` в обеих темах: светлая `#EE8E8A #D93A40 #8E1A1F`,
  тёмная `#8A3A3E #E5484D #FFA3A3`.
- Время всегда по горизонтали слева направо, список и структура — по вертикали (IBCS).

## Источники

- IBCS: время по горизонтали, структура по вертикали — [Zebra BI](https://zebrabi.com/designing-financial-reports-dashboards-and-business-presentations/), [SAP: IBCS](https://www.sap.com/design-system/sac-dashboard-design-best-practices/ibcs).
- Долг по срокам просрочки, полоса с группами — [Infor](https://docs.infor.com/lna/2022.x/en-us/lnanalyticsuseradminlib_cloud/lnafndug/pages/accountsreceivable-accountsreceivableagingoverview.html), [Deltek](https://dsm.deltek.com/product/Analytics/7.1.6/Costpoint/ARDSO_Trending_AR_Chart.htm), [Resolve](https://resolvepay.com/blog/collections-dashboard).
- Список «кому звонить» по сумме и сроку, метка срока — [Kolleno](https://www.kolleno.com/the-best-accounts-receivable-dashboards-for-finance-teams-in-2026/), [Access Group](https://help-collect.theaccessgroup.com/en/articles/15656427-collections-dashboard), [Refine](https://refine.dev/use-cases/finance/collections-dashboard/).
- Столбцы для сумм по периодам, площадь для накопления — [Certinia](https://help.certinia.com/main/2025.1/Content/FinancialAnalytics/Features/CashFlowForecastingDashboard/UsingTheCashFlowForecastingDashboard.htm), [ChartGen](https://chartgen.ai/resources/blog/financial-data-visualization-complete-guide).
- Полоса к цели вместо кольца и спидометра — [PatternFly: bullet chart](https://www.patternfly.org/charts/bullet-chart/design-guidelines), [ThoughtSpot](https://www.thoughtspot.com/data-trends/data-visualization/bullet-chart-guide).
- Экран рассрочки: «внесено / осталось», ближайшая дата и сумма, отметка о внесённых платежах — [Mastercard Installments](https://developer.mastercard.com/unified-installments/documentation/experience-design-guide/pre-approved-offers-in-lender-app/moments-that-matter/), [Т-Банк](https://www.tbank.ru/bank/help/loans/educate/main-points/regular-payment/).
