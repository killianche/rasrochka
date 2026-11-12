// Список экранов и концептов студии. Новый экран или концепт — одна строка здесь.
window.STUDIO = {
  concepts: [
    { id: "premium", name: "Премиум", note: "Выбран владельцем 12.11 вместе с иллюстрациями «Рисунок». Inter, сине-голубой, мягкие тени — как сейчас в коде" },
    { id: "myagkiy", name: "Мягкий", note: "Тёплый фон, пастельные плитки, крупные скругления, заголовки Unbounded" },
    { id: "strogiy", name: "Строгий", note: "Банковский: тонкие линии вместо теней, малые скругления, графитовые плашки" },
    // Доработки «Премиума» (12.11): тот же Inter, бренд и «Рисунок», разные подачи.
    { id: "nebo", name: "П · Небо", note: "Как Revolut и Apple Wallet: яркая небесная плашка с рисунком, крупные суммы, плавающее меню-пилюля" },
    { id: "svetlyy", name: "П · Светлый", note: "Как Яндекс Сплит и Klarna: светлая голубая плашка, толстые отрезки платежей, мягкие терракотовые статусы" },
    { id: "tetrad", name: "П · Тетрадь", note: "Как Wise, Monzo и рисунки Claude: графитовый контур и сдвинутая тень, иконки от руки, жирные суммы" },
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
    { id: "client-welcome", file: "client-welcome.html", name: "Первый вход", group: "Клиент" },
    { id: "client-offline", file: "client-offline.html", name: "Нет связи", group: "Клиент" },
    // Витрина покупателя: 4 варианта на выбор (12.11.2026)
    // Итог витрины: «А» + поиск «Б», разделы за кнопкой «Каталог» (выбор владельца 12.11.2026)
    { id: "cat-x-main", file: "cat-x-main.html", name: "Итог · Главная (с платежами)", group: "Витрина" },
    { id: "cat-x-home", file: "cat-x-home.html", name: "Итог · Товары", group: "Витрина" },
    { id: "cat-x-open", file: "cat-x-open.html", name: "Итог · Каталог открыт", group: "Витрина" },
    { id: "cat-x-product", file: "cat-x-product.html", name: "Итог · Товар (без меню)", group: "Витрина" },
    { id: "cat-x-apply", file: "cat-x-apply.html", name: "Итог · Заявка", group: "Витрина" },
    { id: "cat-x-sent", file: "cat-x-sent.html", name: "Итог · Заявка отправлена", group: "Витрина" },
    { id: "cat-x-installs", file: "cat-x-installs.html", name: "Итог · Рассрочки", group: "Витрина" },
    { id: "cat-x-requests", file: "cat-x-requests.html", name: "Итог · Рассрочки → Заявки", group: "Витрина" },
    { id: "cat-x-archive", file: "cat-x-archive.html", name: "Итог · Архив заявок", group: "Витрина" },
    { id: "cat-a-tree", file: "cat-a-tree.html", name: "А · Каталог-дерево", group: "Витрина" },
    { id: "cat-a-list", file: "cat-a-list.html", name: "А · Выдача", group: "Витрина" },
    { id: "cat-filters", file: "cat-filters.html", name: "Фильтры (общие)", group: "Витрина" },
    { id: "cat-b-feed", file: "cat-b-feed.html", name: "Б · Лента", group: "Витрина" },
    { id: "cat-b-search", file: "cat-b-search.html", name: "Б · Поиск", group: "Витрина" },
    { id: "cat-c-pay", file: "cat-c-pay.html", name: "В · По платежу", group: "Витрина" },
    { id: "cat-c-list", file: "cat-c-list.html", name: "В · Выдача", group: "Витрина" },
    { id: "cat-d-shops", file: "cat-d-shops.html", name: "Г · Магазины", group: "Витрина" },
    { id: "cat-d-store", file: "cat-d-store.html", name: "Г · Витрина магазина", group: "Витрина" },
    { id: "site", file: "site.html", name: "Сайт", group: "Сайт" },
    { id: "kit", file: "kit.html", name: "Компоненты", group: "Набор" },
    { id: "ill", file: "ill.html", name: "Иллюстрации", group: "Набор" },
  ],
};
