import { useEffect, useState } from "react";

/** Значение, которое перестало меняться на delay мс: поиск и счётчики — не на каждую букву. */
export function useSettled<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  const key = JSON.stringify(value);
  // biome-ignore lint/correctness/useExhaustiveDependencies: сравниваем по содержимому, не по ссылке
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [key, delay]);
  return settled;
}
