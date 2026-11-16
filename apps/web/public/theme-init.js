// Тема до первой отрисовки, чтобы не мигала (09 §10). Выбор человека — из хранилища;
// не выбирал — кабинет магазина «Сейф» (D-144), админка и открытые страницы — «Небо».
// Правило то же, что defaultTheme в src/lib/theme.ts (их сверяет theme.test.ts).
// Отдельным файлом, а не в index.html: строгий CSP (script-src 'self')
// не пускает встроенные скрипты.
(() => {
  let theme = null;
  try {
    theme = localStorage.getItem("rasrochka.theme");
  } catch {
    // Хранилище запрещено настройками браузера — тема по адресу.
  }
  if (theme !== "seyf" && theme !== "seyfDay" && theme !== "nebo" && theme !== "tetrad") {
    const path = location.pathname;
    const light = ["/admin", "/photo", "/proverka"].some(
      (p) => path === p || path.startsWith(`${p}/`),
    );
    theme = light ? "nebo" : "seyf";
  }
  if (theme !== "nebo") document.documentElement.dataset.theme = theme;
})();
