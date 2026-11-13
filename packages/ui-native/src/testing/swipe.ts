// Тесты: протянуть палец по элементу (события касания, как в браузере телефона) —
// так открывается SwipeRow в jsdom. Для тестов кита и приложений (`@rasrochka/ui-native/testing/swipe`).

import { createEvent, fireEvent } from "@testing-library/react";

/** Каждое касание — свой номер, как у настоящего пальца. */
let finger = 0;
/**
 * Время событий: PanResponder пропускает шаг с тем же временем, что прошлый, а
 * jsdom ставит почти одинаковое — идём своими часами по кадру (16 мс).
 */
let clock = 1_000_000;

export function drag(el: Element, dx: number, dy = 0): void {
  const identifier = finger++;
  const at = (x: number, y: number) => {
    const touch = { identifier, target: el, pageX: x, pageY: y, clientX: x, clientY: y };
    return { touches: [touch], changedTouches: [touch], targetTouches: [touch] };
  };
  const send = (make: typeof createEvent.touchMove, init: object) => {
    const event = make(el, init);
    clock += 16;
    Object.defineProperty(event, "timeStamp", { value: clock });
    fireEvent(el, event);
  };
  const steps = 8;
  send(createEvent.touchStart, at(300, 100));
  for (let i = 1; i <= steps; i++) {
    send(createEvent.touchMove, at(300 + (dx * i) / steps, 100 + (dy * i) / steps));
  }
  send(createEvent.touchEnd, { ...at(300 + dx, 100 + dy), touches: [], targetTouches: [] });
}
