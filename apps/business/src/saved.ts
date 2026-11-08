// Сохранённое на телефоне — в кэш react-query, пока сеть не ответила (E2.1):
// экран открывается сразу на том, что есть, со временем сохранения; ответ
// сервера потом заменит его. Свежие данные не затираются.
import { type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

export function useSeedFromDevice<T>(
  key: QueryKey,
  load: () => Promise<{ data: T; savedAt: number } | null>,
): void {
  const client = useQueryClient();
  const id = JSON.stringify(key);
  // biome-ignore lint/correctness/useExhaustiveDependencies: загрузка — один раз на ключ
  useEffect(() => {
    let alive = true;
    void load().then((saved) => {
      if (!alive || saved === null) return;
      const state = client.getQueryState(key);
      if (state?.data !== undefined && state.dataUpdatedAt >= saved.savedAt) return;
      client.setQueryData(key, saved.data, { updatedAt: saved.savedAt });
    });
    return () => {
      alive = false;
    };
  }, [id]);
}
