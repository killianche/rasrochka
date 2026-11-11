// Данные приложения покупателя — только сгенерированный клиент API и
// react-query. Суммы и даты считает сервер (выводимые поля договора) — здесь
// их не пересчитываем.
import {
  acceptMyLegal,
  confirmMyContract,
  deleteMyAccount,
  disputeMyContract,
  type GetCatalogProductResponse,
  type GetIdentityResponse,
  type GetMyContractResponse,
  getAccountDeletion,
  getCatalogProduct,
  getIdentity,
  getMyContract,
  getMyContractDocumentLink,
  getMyLegal,
  isQuickRetryable,
  issueMyPayoffCertificate,
  type ListCatalogData,
  type ListCatalogResponse,
  type ListMyContractsResponse,
  type ListMyPaymentsResponse,
  listCatalog,
  listMyContracts,
  listMyMarks,
  listMyPayments,
  startAccountDeletion,
  unwrap,
  verifyIdentity,
} from "@rasrochka/api-client";
import { infiniteQueryOptions, QueryClient, queryOptions } from "@tanstack/react-query";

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
export type CatalogFilter = Pick<NonNullable<ListCatalogData["query"]>, "q" | "section">;

/** Лента витрины страницами (курсор сервера): поиск и раздел — часть ключа. */
export const catalogQuery = (filter: CatalogFilter) =>
  infiniteQueryOptions({
    queryKey: ["catalog", filter] as const,
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      unwrap(
        listCatalog({
          query: { ...filter, ...(pageParam ? { cursor: pageParam } : {}) },
          signal,
          throwOnError: false,
        }),
      ),
    getNextPageParam: (last) => last.nextCursor,
  });

export const catalogProductQuery = (id: string) =>
  queryOptions({
    queryKey: ["catalog", "product", id] as const,
    queryFn: ({ signal }) =>
      unwrap(getCatalogProduct({ path: { id }, signal, throwOnError: false })),
  });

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
