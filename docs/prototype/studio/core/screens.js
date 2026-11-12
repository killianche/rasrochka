// Список экранов и концептов студии. Новый экран или концепт — одна строка здесь.
window.STUDIO = {
  concepts: [
    { id: "premium", name: "Премиум (сейчас)", note: "Текущий вид из кода: Inter, сине-голубой, мягкие тени" },
    { id: "myagkiy", name: "Мягкий", note: "Тёплый фон, пастельные плитки, крупные скругления, заголовки Unbounded" },
    { id: "strogiy", name: "Строгий", note: "Выбран владельцем 12.11. Банковский: тонкие линии вместо теней, малые скругления, шрифт Inter" },
  ],
  // Стили иллюстраций (core/ill.js + kit.css): один рисунок в трёх видах.
  ills: [
    { id: "line", name: "Линия", note: "Тонкий контур и одно пятно фирменного цвета" },
    { id: "flat", name: "Плоские", note: "Заливки оттенками синего, без контура" },
    { id: "soft", name: "Объём", note: "Градиенты и мягкая тень" },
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
