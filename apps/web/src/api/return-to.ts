// Куда вернуться после входа (разбор цикла 6, В-11). Сессия кончилась посреди
// работы — например, в мастере договора, где всё введённое до черновика живёт
// в адресе: страница за входом запоминает свой адрес, вход возвращает на него.
// Хранилище вкладки (sessionStorage): другая вкладка и другой человек на
// другом компьютере этот адрес не получат. Только свой путь («/…», не «//…»).

const KEY = "rasrochka.returnTo";

function tab(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

const safe = (href: string) =>
  href.startsWith("/") &&
  !href.startsWith("//") &&
  !href.includes("\\") &&
  !href.startsWith("/login");

export function rememberReturnTo(href: string): void {
  if (safe(href) && href !== "/") tab()?.setItem(KEY, href);
}

/** Забыть адрес: человек сам нажал «Выйти» — следующий вход начнётся с главной. */
export function forgetReturnTo(): void {
  tab()?.removeItem(KEY);
}

/** Адрес и забыть его: вход возвращает один раз. */
export function takeReturnTo(): string | null {
  const s = tab();
  const href = s?.getItem(KEY) ?? null;
  s?.removeItem(KEY);
  return href !== null && safe(href) ? href : null;
}
