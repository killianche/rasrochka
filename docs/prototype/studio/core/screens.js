// Список экранов и концептов студии. Новый экран или концепт — одна строка здесь.
window.STUDIO = {
  concepts: [
    { id: "premium", name: "Премиум", note: "Выбран владельцем 12.11 вместе с иллюстрациями «Рисунок». Inter, сине-голубой, мягкие тени — как сейчас в коде" },
    { id: "myagkiy", name: "Мягкий", note: "Тёплый фон, пастельные плитки, крупные скругления, заголовки Unbounded" },
    { id: "strogiy", name: "Строгий", note: "Банковский: тонкие линии вместо теней, малые скругления, графитовые плашки" },
  ],
  // Стили иллюстраций (core/ill.js + kit.css): один рисунок в нескольких видах.
  ills: [
    { id: "soft", name: "Объём", note: "Первый вариант: градиенты и мягкая тень" },
    { id: "clay", name: "Объём 2", note: "Толщина, блик и тень — как 3D у Сбера и Альфы" },
    { id: "glass", name: "Стекло", note: "Матовые полупрозрачные предметы на яркой подложке" },
    { id: "ink", name: "Рисунок", note: "Выбран владельцем 12.11. Линия от руки и сдвинутая заливка — как иллюстрации Claude" },
  ],
  screens: [
    { id: "today", file: "today.html", name: "Сегодня", group: "Магазин" },
    { id: "calc", file: "calc.html", name: "Калькулятор", group: "Магазин" },
    { id: "contract", file: "contract.html", name: "Договор", group: "Магазин" },
    { id: "contracts", file: "contracts.html", name: "Рассрочки", group: "Магазин" },
    { id: "client-home", file: "client-home.html", name: "Мои рассрочки", group: "Клиент" },
    { id: "client-pay", file: "client-pay.html", name: "Оплата", group: "Клиент" },
    { id: "client-done", file: "client-done.html", name: "Оплачено", group: "Клиент" },
    { id: "client-empty", file: "client-empty.html", name: "Пока пусто", group: "Клиент" },
    { id: "site", file: "site.html", name: "Сайт", group: "Сайт" },
    { id: "kit", file: "kit.html", name: "Компоненты", group: "Набор" },
    { id: "ill", file: "ill.html", name: "Иллюстрации", group: "Набор" },
  ],
};
