// Данные приложения покупателя — только сгенерированный клиент API и
// react-query. Суммы и даты считает сервер (выводимые поля договора) — здесь
// их не пересчитываем.
import {
  acceptMyLegal,
  approveMyLookup,
  type CreateMyQrResponse,
  type CreateProductRequestData,
  cancelMyProductRequest,
  confirmMyContract,
  confirmMyGuarantee,
  createMyQr,
  createProductRequest,
  declineMyGuarantee,
  deleteMyAccount,
  deleteMyProductRequest,
  denyMyLookup,
  disputeMyContract,
  type GetCatalogFacetsResponse,
  type GetCatalogProductResponse,
  type GetCatalogStoreResponse,
  type GetIdentityResponse,
  type GetMyContractResponse,
  type GetMyGuaranteeResponse,
  getAccountDeletion,
  getCatalogFacets,
  getCatalogProduct,
  getCatalogStore,
  getIdentity,
  getMe,
  getMyContract,
  getMyContractDocumentLink,
  getMyGuarantee,
  getMyLegal,
  getMyOnlinePayment,
  getMyQr,
  getNotificationPrefs,
  isQuickRetryable,
  issueMyPayoffCertificate,
  type ListCatalogCategoriesResponse,
  type ListCatalogData,
  type ListCatalogResponse,
  type ListMyContractsResponse,
  type ListMyGuaranteesResponse,
  type ListMyLookupsResponse,
  type ListMyPaymentsResponse,
  type ListMyProductRequestsResponse,
  listCatalog,
  listCatalogCategories,
  listFavorites,
  listMyContracts,
  listMyGuarantees,
  listMyLookups,
  listMyMarks,
  listMyPayments,
  listMyProductRequests,
  setFavorite as putFavorite,
  reopenMyLookup,
  revokeMyLookup,
  setMyProductRequestArchived,
  startAccountDeletion,
  startOnlinePayment,
  unwrap,
  verifyIdentity,
} from "@rasrochka/api-client";
import { CLIENT_QR, MARKETPLACE } from "@rasrochka/rules";
import { infiniteQueryOptions, QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { useSignedIn } from "@/auth";

export type Identity = GetIdentityResponse;
export type MyContracts = ListMyContractsResponse;
export type MyContractRow = MyContracts["contracts"][number];
export type MyContract = GetMyContractResponse;
export type MyPayments = ListMyPaymentsResponse;
export type MyPayment = MyContract["payments"][number];

export const keys = {
  identity: ["me", "identity"] as const,
  contracts: ["me", "contracts"] as const,
  contract: (id: string) => ["me", "contracts", id] as const,
  payments: ["me", "payments"] as const,
  marks: ["me", "marks"] as const,
  lookups: ["me", "lookups"] as const,
  guarantees: ["me", "guarantees"] as const,
  guarantee: (id: string) => ["me", "guarantees", id] as const,
  qr: (id: string) => ["me", "qr", id] as const,
  onlinePayment: (id: string) => ["me", "online-payments", id] as const,
  notificationPrefs: ["me", "notification-prefs"] as const,
};

export const identityQuery = () =>
  queryOptions({
    queryKey: keys.identity,
    queryFn: ({ signal }) => unwrap(getIdentity({ signal, throwOnError: false })),
  });

export const contractsQuery = () =>
  queryOptions({
    queryKey: keys.contracts,
    queryFn: ({ signal }) => unwrap(listMyContracts({ signal, throwOnError: false })),
  });

export const contractQuery = (id: string) =>
  queryOptions({
    queryKey: keys.contract(id),
    queryFn: ({ signal }) => unwrap(getMyContract({ path: { id }, signal, throwOnError: false })),
  });

/** Запросы истории, которые ждут ответа, и «Кто смотрел» (E2.1, D-116). */
export const lookupsQuery = () =>
  queryOptions({
    queryKey: keys.lookups,
    queryFn: ({ signal }) => unwrap(listMyLookups({ signal, throwOnError: false })),
  });

export type MyLookups = ListMyLookupsResponse;

/** «Разрешить» / «Отказать» на запрос истории. */
export const answerLookup = (id: string, allow: boolean) =>
  unwrap(
    allow
      ? approveMyLookup({ path: { id }, throwOnError: false })
      : denyMyLookup({ path: { id }, throwOnError: false }),
  );

/** «Закрыть доступ» (D-119): магазин сразу перестаёт видеть историю. */
export const revokeLookup = (id: string) =>
  unwrap(revokeMyLookup({ path: { id }, throwOnError: false }));

/** «Открыть доступ снова» (D-119, 13.11.2026): только сам человек. */
export const reopenLookup = (id: string) =>
  unwrap(reopenMyLookup({ path: { id }, throwOnError: false }));

/** «Я поручитель» (E2.4, D-120): договоры, где человек поручитель, со статусом. */
/** Настройки напоминаний (E1.7): «Напоминать заранее», «Показывать суммы». */
export const notificationPrefsQuery = () =>
  queryOptions({
    queryKey: keys.notificationPrefs,
    queryFn: ({ signal }) => unwrap(getNotificationPrefs({ signal, throwOnError: false })),
  });

export const guaranteesQuery = () =>
  queryOptions({
    queryKey: keys.guarantees,
    queryFn: ({ signal }) => unwrap(listMyGuarantees({ signal, throwOnError: false })),
  });

export type MyGuarantees = ListMyGuaranteesResponse;
export type MyGuaranteeRow = MyGuarantees["items"][number];
export type MyGuarantee = GetMyGuaranteeResponse;

/** Окно «Вы поручитель»: условия, график, статус этого договора. */
export const guaranteeQuery = (id: string) =>
  queryOptions({
    queryKey: keys.guarantee(id),
    queryFn: ({ signal }) =>
      unwrap(getMyGuarantee({ path: { contractId: id }, signal, throwOnError: false })),
  });

/** «Я поручитель» — под хэшем PDF условий, которые человек видел; «Не согласен». */
export const answerGuarantee = (id: string, sha: string | null) =>
  unwrap(
    sha
      ? confirmMyGuarantee({
          path: { contractId: id },
          body: { documentSha256: sha },
          throwOnError: false,
        })
      : declineMyGuarantee({ path: { contractId: id }, throwOnError: false }),
  );

/** «Как вы платите» (цикл 10, 05 §4.1): своя буква по каждому магазину. */
export const marksQuery = () =>
  queryOptions({
    queryKey: keys.marks,
    queryFn: ({ signal }) => unwrap(listMyMarks({ signal, throwOnError: false })),
  });

export const paymentsQuery = () =>
  queryOptions({
    queryKey: keys.payments,
    queryFn: ({ signal }) => unwrap(listMyPayments({ signal, throwOnError: false })),
  });

// ---------------------------------------------------------------- витрина (фаза 3, docs/07)

export type CatalogPage = ListCatalogResponse;
export type CatalogItem = CatalogPage["items"][number];
export type CatalogProduct = GetCatalogProductResponse;
export type CatalogFacets = GetCatalogFacetsResponse;
export type CatalogStore = GetCatalogStoreResponse;
export type CatalogCategory = ListCatalogCategoriesResponse["items"][number];
export type CatalogSort = NonNullable<NonNullable<ListCatalogData["query"]>["sort"]>;

/** Фильтры ленты в виде экрана: флаги — булевы, цены — копейки. */
export interface CatalogFilter {
  q?: string;
  /** Раздел дерева (D-110): с потомками. */
  category?: number;
  store?: string;
  priceFrom?: number;
  priceTo?: number;
  inStock?: boolean;
  zeroDown?: boolean;
  /** Есть условия без поручителя (D-125). */
  noGuarantor?: boolean;
  /** Город магазина (cities). */
  city?: number;
  /** И товары без рассрочки — витрина магазина (D-055). */
  cashToo?: boolean;
  /** Характеристики раздела (D-114): имя → выбранные значения. */
  attrs?: CatalogAttrs;
  sort?: CatalogSort;
}

export type CatalogAttrs = Readonly<Record<string, readonly string[]>>;

/** Фильтры → строка запроса: пустое не отправляем, флаги — "true". */
function filterQuery(f: CatalogFilter) {
  return {
    ...(f.q ? { q: f.q } : {}),
    ...(f.category !== undefined ? { category: f.category } : {}),
    ...(f.store ? { store: f.store } : {}),
    ...(f.priceFrom !== undefined ? { priceFrom: f.priceFrom } : {}),
    ...(f.priceTo !== undefined ? { priceTo: f.priceTo } : {}),
    ...(f.inStock ? { inStock: "true" as const } : {}),
    ...(f.zeroDown ? { zeroDown: "true" as const } : {}),
    ...(f.noGuarantor ? { noGuarantor: "true" as const } : {}),
    ...(f.city !== undefined ? { city: f.city } : {}),
    ...(f.cashToo ? { cashToo: "true" as const } : {}),
    ...(f.attrs && Object.keys(f.attrs).length > 0 ? { attrs: JSON.stringify(f.attrs) } : {}),
  };
}

/** Лента витрины страницами (курсор сервера): фильтры и порядок — часть ключа. */
export const catalogQuery = (filter: CatalogFilter, limit?: number) =>
  infiniteQueryOptions({
    queryKey: ["catalog", "feed", filter, limit ?? null] as const,
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      unwrap(
        listCatalog({
          query: {
            ...filterQuery(filter),
            ...(filter.sort ? { sort: filter.sort } : {}),
            ...(limit ? { limit } : {}),
            ...(pageParam ? { cursor: pageParam } : {}),
          },
          signal,
          throwOnError: false,
        }),
      ),
    getNextPageParam: (last) => last.nextCursor,
  });

/** «Найдено N», цены, магазины и разделы с числами — для ряда фильтров и шторки. */
export const catalogFacetsQuery = (filter: CatalogFilter) =>
  queryOptions({
    queryKey: ["catalog", "facets", { ...filter, sort: undefined }] as const,
    queryFn: ({ signal }) =>
      unwrap(getCatalogFacets({ query: filterQuery(filter), signal, throwOnError: false })),
  });

/** Дерево разделов: меняется миграцией — держим долго (MARKETPLACE.categoriesCacheMs). */
export const catalogCategoriesQuery = () =>
  queryOptions({
    queryKey: ["catalog", "categories"] as const,
    queryFn: ({ signal }) =>
      unwrap(listCatalogCategories({ signal, throwOnError: false })).then((r) => r.items),
    staleTime: MARKETPLACE.categoriesCacheMs,
    gcTime: MARKETPLACE.categoriesCacheMs,
  });

export const catalogProductQuery = (id: string) =>
  queryOptions({
    queryKey: ["catalog", "product", id] as const,
    queryFn: ({ signal }) =>
      unwrap(getCatalogProduct({ path: { id }, signal, throwOnError: false })),
  });

export const catalogStoreQuery = (id: string) =>
  queryOptions({
    queryKey: ["catalog", "store", id] as const,
    queryFn: ({ signal }) => unwrap(getCatalogStore({ path: { id }, signal, throwOnError: false })),
  });

/** Избранное (D-113): товары с сердечком, которые сейчас на витрине. */
export const favoritesQuery = () =>
  queryOptions({
    queryKey: ["me", "favorites"] as const,
    queryFn: ({ signal }) => unwrap(listFavorites({ signal, throwOnError: false })),
  });

/** Сердечко: поставить или снять — по состоянию, повтор безопасен. */
export function setFavorite(id: string, favorite: boolean) {
  return unwrap(putFavorite({ path: { id }, body: { favorite }, throwOnError: false }));
}

// ---------------------------------------------------------------- заявки в магазин (D-105, D-107)

export type MyRequest = ListMyProductRequestsResponse["items"][number];
export type RequestBody = CreateProductRequestData["body"];

/** Профиль входа: номер — телефон для связи в заявке по умолчанию. */
export const profileQuery = () =>
  queryOptions({
    queryKey: ["me", "profile"] as const,
    queryFn: ({ signal }) => unwrap(getMe({ signal, throwOnError: false })),
  });

/** Витрина «Товары» включена в окружении (D-130); пока не знаем — включена. */
export function useMarketplaceOn(): boolean {
  const me = useQuery({ ...profileQuery(), enabled: useSignedIn() });
  return me.data?.features.marketplace ?? true;
}

/** Свои заявки (без статуса — магазин звонит сам, D-107). */
export const myRequestsQuery = () =>
  queryOptions({
    queryKey: ["me", "requests"] as const,
    queryFn: ({ signal }) => unwrap(listMyProductRequests({ signal, throwOnError: false })),
  });

/** Заявка в магазин; ключ повтора — один на экран: обрыв связи не создаст вторую. */
export function sendRequest(key: string, body: RequestBody) {
  return unwrap(
    createProductRequest({ headers: { "idempotency-key": key }, body, throwOnError: false }),
  );
}

export type CancelReason = NonNullable<
  Parameters<typeof cancelMyProductRequest>[0]["body"]
>["reason"];

/** «Убрать в архив» / «Вернуть» (D-108): обратимо, по состоянию. */
export function archiveRequest(id: string, archived: boolean) {
  return unwrap(
    setMyProductRequestArchived({ path: { id }, body: { archived }, throwOnError: false }),
  );
}

/** «Отменить заявку» (D-109): магазин видит «отменена покупателем». */
export function cancelRequest(id: string, reason: CancelReason) {
  return unwrap(cancelMyProductRequest({ path: { id }, body: { reason }, throwOnError: false }));
}

/** «Удалить» — только из архива. */
export function deleteRequest(id: string) {
  return unwrap(deleteMyProductRequest({ path: { id }, throwOnError: false }));
}

export function confirmIdentity(body: { passportTail: string } | { birthDate: string }) {
  return unwrap(verifyIdentity({ body, throwOnError: false }));
}

/** «Подтверждаю» (D-081): хэш PDF условий, которые человек видел на экране. */
export function confirmContract(id: string, documentSha256: string) {
  return unwrap(confirmMyContract({ path: { id }, body: { documentSha256 }, throwOnError: false }));
}

export type DisputeReason = NonNullable<MyContract["terms"]["confirmation"]["disputeReason"]>;

/** «Это не я» (D-081): договор не подтверждается, причина — магазину. */
export function disputeContract(id: string, reason: DisputeReason, comment: string | null) {
  return unwrap(
    disputeMyContract({ path: { id }, body: { reason, comment }, throwOnError: false }),
  );
}

export function documentLink(id: string, docId: string) {
  return unwrap(getMyContractDocumentLink({ path: { id, docId }, throwOnError: false }));
}

/** Справка «Долга нет» по закрытому договору (цикл 11): та же, что выдаёт магазин. */
export function payoffCertificate(id: string) {
  return unwrap(issueMyPayoffCertificate({ path: { id }, throwOnError: false }));
}

/** После действия покупателя (подтверждение договора и т. п.) — всё покупателя заново с сервера. */
export function invalidateMine(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: ["me"] });
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      // networkMode "always" (как кабинет): без сети запрос сразу падает с «Нет сети»
      // и экран показывает это, а не вечный скелетон «на паузе» (разбор цикла 13).
      queries: {
        networkMode: "always",
        staleTime: 30_000,
        // Нет сети — не долбим сервер: экран покажет «Нет сети» и «Повторить».
        retry: (count, error) => count < 2 && isQuickRetryable(error),
      },
      mutations: { networkMode: "always", retry: false },
    },
  });
}

// ---------------------------------------------------------------- удаление аккаунта (1.22, D-089)

export type DeletionInfo = Awaited<ReturnType<typeof loadDeletion>>;
const loadDeletion = (signal: AbortSignal) =>
  unwrap(getAccountDeletion({ signal, throwOnError: false }));

export const deletionQuery = () => ({
  queryKey: ["me", "deletion"] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => loadDeletion(signal),
});

export function startDeletion() {
  return unwrap(startAccountDeletion({ throwOnError: false }));
}

/** Код (или звонок) → аккаунт удалён; ключ повтора — один на экран. */
export async function deleteAccount(input: { key: string; otpId: string; code?: string }) {
  const body = await unwrap(
    deleteMyAccount({
      headers: { "idempotency-key": input.key },
      body: { otpId: input.otpId, ...(input.code ? { code: input.code } : {}) },
      throwOnError: false,
    }),
  );
  return "status" in body ? ({ waiting: true } as const) : ({ waiting: false } as const);
}

// ---------------------------------------------------------------- правила и политика (цикл 9)

export const legalQuery = () =>
  queryOptions({
    queryKey: ["me", "legal"] as const,
    queryFn: ({ signal }) => unwrap(getMyLegal({ signal, throwOnError: false })),
    staleTime: Number.POSITIVE_INFINITY,
  });

export function acceptLegal(body: { terms: string; privacy: string }) {
  return unwrap(acceptMyLegal({ body, throwOnError: false }));
}

/** «Мой QR» (E2.8, D-123): новый код на CLIENT_QR.lifetimeSec; прежний гаснет. */
export type MyQr = CreateMyQrResponse;
export const issueMyQr = () => unwrap(createMyQr({ throwOnError: false }));

/** Отсканирован ли код и каким магазином: спрашиваем, пока код действует. */
export const myQrStatusQuery = (id: string) =>
  queryOptions({
    queryKey: keys.qr(id),
    queryFn: ({ signal }) => unwrap(getMyQr({ path: { id }, signal, throwOnError: false })),
    refetchInterval: (query) =>
      query.state.data === undefined || query.state.data.status === "active"
        ? CLIENT_QR.pollSec * 1000
        : false,
  });

// ------------------------------------------------------------------ Онлайн-оплата (фаза 4, п. 1, D-135)

/**
 * «Оплатить»: попытка оплаты своего договора; ответ — страница оплаты ЮKassa
 * (или демо). Ключ — один на нажатие: повтор после обрыва связи — та же попытка.
 */
export const startPayment = (contractId: string, amountKop: number, key: string) =>
  unwrap(
    startOnlinePayment({
      path: { id: contractId },
      body: { amountKop },
      headers: { "idempotency-key": key },
      throwOnError: false,
    }),
  );

/** Статус после возврата со страницы оплаты: сервер сам спросит провайдера. */
export const onlinePaymentQuery = (id: string) =>
  queryOptions({
    queryKey: keys.onlinePayment(id),
    queryFn: ({ signal }) =>
      unwrap(getMyOnlinePayment({ path: { id }, signal, throwOnError: false })),
  });
