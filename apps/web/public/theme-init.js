// Тема до первой отрисовки, чтобы не мигала: «Тетрадь», если её выбрали; иначе «Небо» (D-104).
// Отдельным файлом, а не в index.html: строгий CSP (script-src 'self')
// не пускает встроенные скрипты.
try {
  if (localStorage.getItem("rasrochka.theme") === "tetrad") {
    document.documentElement.dataset.theme = "tetrad";
  }
} catch {
  // Хранилище запрещено настройками браузера — «Небо».
}
