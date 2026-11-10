// Куда вернуть фокус, когда окно закрыли (ревью цикла 15). Окно запоминает
// открывателя при показе — обычно это document.activeElement. Но если окно
// открыли пунктом меню «⋯» (RowMenu), пункт к этому времени уже удалён, а
// меню Radix не может вернуть фокус на «⋯» под модальным окном (inert). Поэтому
// меню перед действием запоминает свою кнопку здесь, а окно забирает её.
let pending: HTMLElement | null = null;

/** Меню строки: «окно, которое сейчас откроется, вернёт фокус сюда». */
export function rememberOpener(element: HTMLElement | null): void {
  pending = element;
}

/** Окно при показе: кнопка меню, если фокус потерян (body, удалённый пункт), иначе фокус. */
export function takeOpener(): HTMLElement | null {
  const remembered = pending;
  pending = null;
  const active = document.activeElement;
  const lost =
    !(active instanceof HTMLElement) ||
    active === document.body ||
    !active.isConnected ||
    active.closest("[role=menu]") !== null;
  if (lost) return remembered?.isConnected ? remembered : null;
  return active;
}

/** Окно закрыли: фокус — на открывателя, если он ещё на экране. */
export function returnFocus(element: HTMLElement | null): void {
  if (element?.isConnected) element.focus();
}
