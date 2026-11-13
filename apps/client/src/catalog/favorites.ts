// Избранное (D-113): сердечко на товаре в сетке и в карточке, список — экран
// «Избранное» из «Профиля». Пока запрос идёт, сердечко показывает задуманное
// (последнее нажатие); запрос закончился — правда с сервера. Ошибка — сердечко
// возвращается как было.

import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { favoritesQuery, setFavorite } from "@/api/queries";

const KEY = ["favorite"] as const;

type Toggle = { id: string; on: boolean };

export function useFavorites() {
  const qc = useQueryClient();
  const list = useQuery({ ...favoritesQuery(), retry: false });
  const pending = useMutationState({
    filters: { mutationKey: KEY, status: "pending" },
    select: (m) => m.state.variables as Toggle,
  });
  const mutation = useMutation({
    mutationKey: KEY,
    mutationFn: ({ id, on }: Toggle) => setFavorite(id, on),
    // Ждём свежий список — иначе сердечко мигнёт старым состоянием.
    onSettled: () => qc.invalidateQueries({ queryKey: favoritesQuery().queryKey }),
  });
  const isOn = (id: string): boolean => {
    const last = pending.findLast((x) => x.id === id);
    if (last) return last.on;
    return list.data?.items.some((x) => x.id === id) ?? false;
  };
  return {
    isOn,
    toggle: (id: string) => mutation.mutate({ id, on: !isOn(id) }),
    count: list.data?.items.length ?? 0,
  };
}
