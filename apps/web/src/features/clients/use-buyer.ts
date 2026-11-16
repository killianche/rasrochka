// История покупателя в этом магазине для решения «давать ли ещё товар» — одна
// загрузка для карточки покупателя и заявки (этапы 6 и 8 «Сейфа»): карточка
// (буква, точки истории) и все его договоры (все страницы списка, их немного).
import { businessToday } from "@rasrochka/rules";
import { type BuyerView, buyerView } from "@rasrochka/views";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import {
  type ClientCard,
  type ContractListItem,
  clientQueryOptions,
  contractsQueryOptions,
} from "@/api/adapter";

export interface Buyer {
  client: ClientCard | undefined;
  contracts: ContractListItem[] | undefined;
  /** Готово, когда загружены карточка и все страницы договоров. */
  view: BuyerView | null;
  error: unknown;
  isError: boolean;
  isFetching: boolean;
  refetch: () => void;
}

/** personId = null — не загружать (покупатель не клиент магазина или нет прав). */
export function useBuyer(personId: string | null): Buyer {
  const enabled = personId !== null;
  const client = useQuery({ ...clientQueryOptions(personId ?? ""), enabled });
  const list = useInfiniteQuery({
    ...contractsQueryOptions({ personId: personId ?? "" }),
    enabled,
  });
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = list;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  const contracts = useMemo(() => list.data?.pages.flatMap((p) => p.items), [list.data]);
  const c = client.data;
  const today = businessToday();
  const view = useMemo(
    () =>
      c === undefined || contracts === undefined || hasNextPage
        ? null
        : buyerView({
            today,
            letter: c.mark.letter,
            history: c.history,
            contracts: contracts.map((k) => ({
              id: k.id,
              status: k.status,
              goodsName: k.goods?.name ?? null,
              totalKop: k.totalKop,
              remainingKop: k.remainingKop,
              overdueKop: k.overdueKop,
              overdueDays: k.overdueDays,
              monthlyKop: k.monthlyKop,
              dueNowKop: k.dueNowKop,
              todayKop: k.todayKop,
              after: k.after,
              lastPaidOn: k.lastPaidOn,
              lastPaidKop: k.lastPaidKop,
              onTime: k.onTime,
            })),
          }),
    [c, contracts, hasNextPage, today],
  );
  return {
    client: c,
    contracts,
    view,
    error: client.error ?? list.error,
    isError: client.isError || list.isError,
    isFetching: client.isFetching || list.isFetching,
    refetch: () => {
      void client.refetch();
      void list.refetch();
    },
  };
}
