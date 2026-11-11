# Шрифт Inter для веб-версии приложения покупателя

Статические начертания 400 / 500 / 600 / 700 (700 — главная сумма, `display`, редизайн 10.11.2026) из переменного Inter
(`@fontsource-variable/inter`, лицензия SIL OFL 1.1): латиница, кириллица,
«Ӏ» (U+04C0, U+04CF), знак ₽ и типографские знаки — по ~22 КБ.
Телефон берёт TTF из `@expo-google-fonts/inter` (они внутри сборки).

Пересобрать (fontTools 4.46+): `python3 apps/client/scripts/build-web-fonts.py`.
