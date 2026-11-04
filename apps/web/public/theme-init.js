// Тема до первой отрисовки, чтобы не мигала: выбор человека или система.
// Отдельным файлом, а не в index.html: строгий CSP (script-src 'self')
// не пускает встроенные скрипты.
try {
  const theme = localStorage.getItem("rasrochka.theme");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch {
  // Хранилище запрещено настройками браузера — тема как в системе.
}
