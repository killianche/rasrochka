// Экранная клавиатура телефона (цикл 10, «Поля и формы»): visualViewport
// меньше окна — клавиатура открыта. Пишем её высоту в --keyboard-inset (низ
// формы встаёт над ней, components/ui/field.tsx FormFooter) и говорим, открыта
// ли она (нижнее меню прячется, чтобы не висеть над клавиатурой).
// На ПК visualViewport не меняется — всё 0. На iPhone — UNKNOWN до проверки
// на устройстве (Chromium на сервере клавиатуру не показывает).
import { useEffect, useState } from "react";

/** Меньше — это адресная строка или масштаб, а не клавиатура. */
const KEYBOARD_MIN = 120;

export function useKeyboardInset(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement.style;
    const write = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      const isOpen = inset >= KEYBOARD_MIN;
      root.setProperty("--keyboard-inset", `${isOpen ? inset : 0}px`);
      setOpen(isOpen);
    };
    write();
    vv.addEventListener("resize", write);
    vv.addEventListener("scroll", write);
    return () => {
      vv.removeEventListener("resize", write);
      vv.removeEventListener("scroll", write);
      root.removeProperty("--keyboard-inset");
    };
  }, []);
  return open;
}
