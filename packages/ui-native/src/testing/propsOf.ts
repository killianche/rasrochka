// Свойства, которые компонент передал в View/Text/TextInput React Native.
// react-native-web не переносит в DOM `accessible`, `accessibilityHint`,
// `accessibilityActions`, `adjustsFontSizeToFit` — а на iOS и Android именно
// они решают, что услышит читалка. Поэтому тест идёт от DOM-узла вверх по
// дереву React и берёт свойства ближайшего компонента, у которого они есть.

type Fiber = {
  memoizedProps?: Record<string, unknown>;
  return?: Fiber | null;
  alternate?: Fiber | null;
};

/**
 * Текущий узел дерева React для DOM-узла. У React две копии каждого узла;
 * ссылка на DOM-узле может указывать на устаревшую — её выдают свойства,
 * не совпадающие с текущими `__reactProps$`.
 */
function fiberOf(node: Element): Fiber | undefined {
  const record = node as unknown as Record<string, unknown>;
  const fiberKey = Object.keys(node).find((k) => k.startsWith("__reactFiber$"));
  const propsKey = Object.keys(node).find((k) => k.startsWith("__reactProps$"));
  const fiber = fiberKey ? (record[fiberKey] as Fiber | undefined) : undefined;
  if (!fiber || !propsKey) return fiber;
  return fiber.memoizedProps === record[propsKey] ? fiber : (fiber.alternate ?? fiber);
}

/** Значение свойства `name` у ближайшего предка-компонента, где оно задано. */
export function propOf(node: Element, name: string): unknown {
  let fiber = fiberOf(node);
  while (fiber) {
    const props = fiber.memoizedProps;
    if (props && typeof props === "object" && name in props) return props[name];
    fiber = fiber.return ?? undefined;
  }
  return undefined;
}
