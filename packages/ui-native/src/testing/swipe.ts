// Тесты: протянуть палец по элементу (события касания, как в браузере телефона) —
// так открывается SwipeRow в jsdom. Для тестов кита и приложений (`@rasrochka/ui-native/testing/swipe`).

import { fireEvent } from "@testing-library/react";

export function drag(el: Element, dx: number, dy = 0): void {
  const at = (x: number, y: number) => {
    const touch = { identifier: 0, target: el, pageX: x, pageY: y, clientX: x, clientY: y };
    return { touches: [touch], changedTouches: [touch], targetTouches: [touch] };
  };
  const steps = 8;
  fireEvent.touchStart(el, at(300, 100));
  for (let i = 1; i <= steps; i++) {
    fireEvent.touchMove(el, at(300 + (dx * i) / steps, 100 + (dy * i) / steps));
  }
  fireEvent.touchEnd(el, { ...at(300 + dx, 100 + dy), touches: [], targetTouches: [] });
}
