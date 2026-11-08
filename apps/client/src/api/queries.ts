// Данные приложения покупателя — только сгенерированный клиент API и
// react-query. Суммы и даты считает сервер (выводимые поля договора) — здесь
// их не пересчитываем.
import {
  acceptMyLegal,
  claimPayment,
  confirmMyContract,
  deleteMyAccount,
  disputeMyContract,
  type GetIdentityResponse,
  type GetMyContractResponse,
  getAccountDeletion,
  getIdentity,
  getMyContract,
  getMyContractDocumentLink,
  getMyLegal,
  issueMyPayoffCertificate,
  type ListMyContractsResponse,
  type ListMyPaymentsResponse,
  listMyContracts,
  listMyMarks,
  listMyPayments,
  requestMyHardship,
  startAccountDeletion,
  unwrap,
  verifyIdentity,
} from "@rasrochka/api-client";
import { QueryClient, queryOptions } from "@tanstack/react-query";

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

export interface ClaimInput {
  contractId: string;
  /** Один на открытый экран «Сообщить об оплате»: повтор не создаст второе сообщение. */
  key: string;
  amountKop: number;
  method: "card_transfer" | "bank_transfer";
  paidOn: string;
  comment: string | null;
  screenshot: string | null;
}

export function sendClaim(input: ClaimInput) {
  return unwrap(
    claimPayment({
      path: { id: input.contractId },
      headers: { "idempotency-key": input.key },
      body: {
        amountKop: input.amountKop,
        method: input.method,
        paidOn: input.paidOn,
        comment: input.comment,
        screenshot: input.screenshot,
      },
      throwOnError: false,
    }),
  );
}

export type HardshipReason = MyContract["hardship"]["requests"][number]["reasonCode"];
export type MyHardship = MyContract["hardship"]["requests"][number];

/** «Мне сейчас трудно платить» (E1.10): ключ — один на открытый экран. */
export function sendHardship(input: {
  contractId: string;
  key: string;
  reasonCode: HardshipReason;
  message: string | null;
}) {
  return unwrap(
    requestMyHardship({
      path: { id: input.contractId },
      headers: { "idempotency-key": input.key },
      body: { reasonCode: input.reasonCode, message: input.message },
      throwOnError: false,
    }),
  );
}

/** После «я оплатил» и решения магазина — всё покупателя заново с сервера. */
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
        retry: (count, error) => count < 2 && (error as { kind?: string }).kind === "unavailable",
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
