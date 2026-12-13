// Данные приложения магазина — только сгенерированный клиент API и react-query;
// суммы и очереди считает сервер (тот же /v1/org/today, что у кабинета). Для
// работы без сети «Сегодня» и договоры для поиска пишутся в кэш телефона
// (@rasrochka/offline: только нужные поля, на человека и магазин, 72 ч) и
// показываются из него, пока сеть не ответила, — со временем сохранения.
import {
  type GetCashDayResponse,
  type GetContractResponse,
  type GetMeResponse,
  type GetOrgProductRequestResponse,
  type GetTodayResponse,
  getCashDay,
  getContract,
  getMe,
  getNotificationPrefs,
  getOrgProductRequest,
  getToday,
  listContracts,
  switchOrg,
  unwrap,
} from "@rasrochka/api-client";
import { deviceStorage } from "@rasrochka/app-shell";
import {
  contractsForDevice,
  createDeviceCache,
  type DeviceContract,
  type DeviceToday,
  todayForDevice,
} from "@rasrochka/offline";
import { LIVE } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { QueryClient, queryOptions } from "@tanstack/react-query";
import { clearCache } from "./device";
import { outboxFor } from "./outbox";
import { app } from "./session";

export type Me = GetMeResponse;
export type Today = GetTodayResponse;
export type CashDay = GetCashDayResponse;
export type Contract = GetContractResponse;

export const keys = {
  me: ["business", "me"] as const,
  today: (org: string) => ["business", org, "today"] as const,
  contracts: (org: string) => ["business", org, "contracts"] as const,
  cash: (org: string) => ["business", org, "cash"] as const,
  contract: (org: string, id: string) => ["business", org, "contract", id] as const,
  request: (org: string, id: string) => ["business", org, "request", id] as const,
  notificationPrefs: ["business", "notification-prefs"] as const,
};

export const meQuery = () =>
  queryOptions({
    queryKey: keys.me,
    queryFn: ({ signal }) => unwrap(getMe({ signal, throwOnError: false })),
    staleTime: 60_000,
  });

/** Выбрать магазин: новый access с магазином, магазин — в сессии (переживёт обновление входа). */
export class PendingStorePayments extends Error {}

export async function chooseStore(client: QueryClient, orgId: string): Promise<void> {
  const me = client.getQueryData<Me>(keys.me);
  if (me?.org) {
    if (me.org.id === orgId) return;
    const box = outboxFor(me.user.id, me.org.id);
    await box.ready();
    if (!box.canSignOut())
      throw new PendingStorePayments(t.business.more.pendingBlocks(box.pending().length));
  }
  const result = await unwrap(switchOrg({ body: { orgId }, throwOnError: false }));
  await client.cancelQueries({ queryKey: ["business"] });
  app.store.setAccess(result.accessToken);
  app.setOrg(result.org.id);
  client.removeQueries({
    predicate: (q) => q.queryKey[0] === "business" && q.queryKey[1] !== "me",
  });
  client.setQueryData<Me>(keys.me, (current) => current && { ...current, org: result.org });
  if (me?.org) await clearCache();
  await client.invalidateQueries({ queryKey: keys.me });
}

const cacheFor = (me: Me) =>
  createDeviceCache(deviceStorage, { userId: me.user.id, orgId: me.org?.id ?? "none" });

/** Сохранённое на телефоне — для initialData: данные и время, когда их сохранили. */
export async function loadSaved(me: Me) {
  const cache = cacheFor(me);
  const [today, contracts] = await Promise.all([
    cache.load<DeviceToday>("today"),
    cache.load<DeviceContract[]>("contracts"),
  ]);
  return { today, contracts };
}

export const todayQuery = (me: Me) =>
  queryOptions({
    queryKey: keys.today(me.org?.id ?? "none"),
    queryFn: async ({ signal }): Promise<DeviceToday & { checks?: Today["checks"] }> => {
      const full = await unwrap(getToday({ signal, throwOnError: false }));
      const device = todayForDevice(full);
      await cacheFor(me).save("today", device);
      return device;
    },
    // Экран ставит свой шаг (useLivePollMs): с потоком событий — реже.
    refetchInterval: LIVE.appFallbackPollMs,
  });

/** Все действующие договоры магазина для поиска у прилавка (по страницам API). */
export const contractsQuery = (me: Me) =>
  queryOptions({
    queryKey: keys.contracts(me.org?.id ?? "none"),
    queryFn: async ({ signal }): Promise<DeviceContract[]> => {
      const items: Parameters<typeof contractsForDevice>[0][number][] = [];
      for (let offset = 0; ; ) {
        const page = await unwrap(
          listContracts({ query: { status: "active", offset }, signal, throwOnError: false }),
        );
        items.push(
          ...page.items.map((c) => ({
            id: c.id,
            number: c.number,
            status: c.status,
            client: {
              lastName: c.client.lastName,
              firstName: c.client.firstName,
              phone: c.client.phone,
            },
            remainingKop: c.remainingKop,
            overdueKop: c.overdueKop,
            overdueDays: c.overdueDays,
            nextDueDate: c.nextDueDate,
            nextDueKop: c.nextDueKop,
          })),
        );
        offset += page.items.length;
        if (page.items.length === 0 || offset >= page.total) break;
      }
      const device = contractsForDevice(items);
      await cacheFor(me).save("contracts", device);
      return device;
    },
    staleTime: 5 * 60_000,
  });

/**
 * Карточка договора у прилавка: товар, график, платежи. Только с сетью — на
 * телефон не сохраняется (там паспорт и полный график, кэш — только для приёма).
 */
export const contractQuery = (me: Me, id: string) =>
  queryOptions({
    queryKey: keys.contract(me.org?.id ?? "none", id),
    queryFn: ({ signal }) => unwrap(getContract({ path: { id }, signal, throwOnError: false })),
  });

export const cashQuery = (me: Me, date?: string) =>
  queryOptions({
    queryKey: [...keys.cash(me.org?.id ?? "none"), me.user.id, me.org?.role, date ?? "today"],
    queryFn: ({ signal }) =>
      unwrap(getCashDay({ query: date ? { date } : {}, signal, throwOnError: false })),
    refetchInterval: LIVE.appFallbackPollMs,
  });

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      // Как кабинет и покупатель: без сети — сразу «Нет сети», не скелетон «на паузе».
      queries: {
        networkMode: "always",
        staleTime: 30_000,
        retry: (count, error) =>
          count < 2 &&
          (error as { kind?: string; code?: string }).kind === "unavailable" &&
          (error as { code?: string }).code !== "timeout",
      },
      mutations: { networkMode: "always", retry: false },
    },
  });
}

export type OrgRequest = GetOrgProductRequestResponse;

/** Заявка магазина (экран заявки, D-131): только с сетью, на телефон не сохраняется. */
export const requestQuery = (me: Me, id: string) =>
  queryOptions({
    queryKey: keys.request(me.org?.id ?? "none", id),
    queryFn: ({ signal }) =>
      unwrap(getOrgProductRequest({ path: { id }, signal, throwOnError: false })),
  });

/** Настройки уведомлений сотрудника («Новые заявки» в «Ещё»). */
export const notificationPrefsQuery = () =>
  queryOptions({
    queryKey: keys.notificationPrefs,
    queryFn: ({ signal }) => unwrap(getNotificationPrefs({ signal, throwOnError: false })),
  });
