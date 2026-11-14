// Тема до первой отрисовки, чтобы не мигала: тёмная, если её выбрали; иначе светлая («Строгий»).
// Отдельным файлом, а не в index.html: строгий CSP (script-src 'self')
// не пускает встроенные скрипты.
try {
  if (localStorage.getItem("rasrochka.theme") === "dark") {
    document.documentElement.dataset.theme = "dark";
  }
} catch {
  // Хранилище запрещено настройками браузера — светлая.
}
