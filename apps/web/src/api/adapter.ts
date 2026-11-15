// Единственный модуль веба, который знает про сгенерированный клиент
// @rasrochka/api-client (Hey API). Экраны зовут функции отсюда и получают
// предметные типы и ApiFailure; ручных fetch к нашему API в вебе нет.
//
// SDK вызывается с throwOnError: false: так в ответе остаётся Response, и
// ошибку можно разобрать по статусу и Retry-After (generated queryOptions
// бросают только тело ошибки). Ключи кэша — сгенерированные (getMeQueryKey).
import {
  type AcceptPaymentResponse,
  type ActivateContractData,
  type AdminAuditResponse,
  type AdminGetOrgResponse,
  type AdminGetPersonResponse,
  type AdminListOrgsData,
  type AdminModerationQueueResponse,
  type AdminNotificationsData,
  type AdminNotificationsResponse,
  type AdminOverviewResponse,
  type AdminReviewOrgData,
  type AdminSmsUsageResponse,
  type ApplyImportData,
  acceptInvite,
  acceptPayment,
  activateContract,
  addClientDocument,
  addProductPhoto,
  adminAudit,
  adminGetOrg,
  adminGetOrgQueryKey,
  adminGetPerson,
  adminListOrgs,
  adminModerateLogo,
  adminModerateProduct,
  adminModerationQueue,
  adminNotifications,
  adminOverview,
  adminPeopleSearch,
  adminReviewOrg,
  adminSetOrgShowcase,
  adminSmsUsage,
  applyImport,
  archiveProduct,
  type BulkProductsData,
  bulkProducts,
  type CheckClientImportData,
  type CheckClientImportResponse,
  type CheckPayoffCertificateResponse,
  type CreateClientData,
  type CreateContractDraftData,
  cancelContract,
  checkClientImport,
  checkPayoffCertificate,
  clearClientStop,
  clientImportTemplate,
  configureApiClient,
  createClient,
  createContractDraft,
  createPhotoLink,
  createProduct,
  createSessionController,
  createTariff,
  type DemoLoginData,
  declineInvite,
  deleteClientDocument,
  deleteOrgLogo,
  deleteProductPhoto,
  demoLogin,
  disableOrgOnlinePay,
  disableStaff,
  type EarlyPayoffContractData,
  earlyPayoffContract,
  exportCashMonth,
  exportProducts,
  type ForgiveContractDebtData,
  type ForgiveContractDebtResponse,
  forgiveContractDebt,
  type GetCashDayResponse,
  type GetClientHistoryStateResponse,
  type GetClientHistorySummaryResponse,
  type GetClientResponse,
  type GetCollectionsResponse,
  type GetContractResponse,
  type GetForecastRowsResponse,
  type GetImportResponse,
  type GetMeResponse,
  type GetOrgContactsResponse,
  type GetOrgOnlinePayResponse,
  type GetOrgReminderSmsResponse,
  type GetOrgShowcaseResponse,
  type GetProductResponse,
  type GetReportsResponse,
  type GetTariffResponse,
  type GetTodayResponse,
  getCashDay,
  getClient,
  getClientHistoryState,
  getClientHistoryStateQueryKey,
  getClientHistorySummary,
  getClientHistorySummaryQueryKey,
  getClientQueryKey,
  getCollections,
  getContract,
  getContractDocumentLink,
  getContractQueryKey,
  getContractReminder,
  getForecastRows,
  getImport,
  getImportQueryKey,
  getMe,
  getMeQueryKey,
  getOrgContacts,
  getOrgContactsQueryKey,
  getOrgOnlinePay,
  getOrgProductRequestsSummary,
  getOrgReminderSms,
  getOrgShowcase,
  getOrgShowcaseQueryKey,
  getProduct,
  getProductQueryKey,
  getReports,
  getTariff,
  getTariffQueryKey,
  getToday,
  type InviteStaffData,
  importErrorsFile,
  inviteStaff,
  issuePayoffCertificate,
  type ListClientDocumentsResponse,
  type ListClientImportsResponse,
  type ListClientsData,
  type ListClientsResponse,
  type ListContractPaymentsResponse,
  type ListContractsData,
  type ListContractsResponse,
  type ListMyInvitesResponse,
  type ListOrgProductRequestsResponse,
  type ListProductCategoriesResponse,
  type ListProductsData,
  type ListStaffResponse,
  type LookupPersonResponse,
  linkClient,
  listClientDocuments,
  listClientImports,
  listClientImportsQueryKey,
  listClients,
  listContractPayments,
  listContracts,
  listImports,
  listImportsQueryKey,
  listMyInvites,
  listOrgMembers,
  listOrgProductRequests,
  listProductCategories,
  listProductCategoriesQueryKey,
  listProducts,
  listStaff,
  listTariffProducts,
  listTariffs,
  listTariffsQueryKey,
  logContractReminder,
  logout,
  lookupPerson,
  lookupProducts,
  type MapImportData,
  mapImport,
  markContractGoodsInspected,
  orderProductPhotos,
  type PreviewContractOperationData,
  type PreviewContractOperationResponse,
  photoLinkInfo,
  photoLinkUpload,
  previewContractOperation,
  productsTemplate,
  type RegisterOrgData,
  type RequestClientHistoryResponse,
  type RequestContractConfirmResponse,
  type ReturnContractGoodsData,
  type RevealClientPassportResponse,
  type ReversePaymentData,
  refreshSession,
  registerOrg,
  removeContractGuarantor,
  requestClientHistory,
  requestContractConfirm,
  resolvePaymentRejection,
  resolveSimilarPayment,
  restoreProduct,
  returnContractGoods,
  revealClientPassport,
  reversePayment,
  revokePhotoLink,
  revokeStaffInvite,
  runClientImport,
  type SetClientStopData,
  type SetStaffRoleData,
  type StartContractConfirmResponse,
  type StartOtpResponse,
  scanClientQr as scanClientQrSdk,
  secondStepDemoCode,
  setClientStop,
  setClientWhatsapp,
  setContractDelinquency,
  setContractGuarantor,
  setOrgCity,
  setOrgLogo,
  setOrgOnlinePay,
  setOrgProductRequestStatus,
  setOrgReminderSms,
  setOrgWhatsapp,
  setStaffRole,
  setTariffProducts,
  signContractOnPaper,
  startContractConfirm,
  startContractSigning,
  startOtp,
  switchOrg,
  type UpdateProductData,
  type UpdateTariffData,
  undoImport,
  updateClientNote,
  updateContractDraft,
  updateProduct,
  updateTariff,
  uploadImport,
  verifyContractConfirm,
  verifyOtp,
  verifySecondStep,
  viewClientDocument,
} from "@rasrochka/api-client";
import { LISTS, MARKETPLACE } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import {
  type InfiniteData,
  infiniteQueryOptions,
  type QueryClient,
  queryOptions,
} from "@tanstack/react-query";
import {
  type ActiveOrg,
  type OrgRole,
  PLATFORM_ROLES,
  type PlatformRole,
  type Viewer,
} from "@/access/sections";
import { ApiFailure, failureFromResponse, failureFromThrown } from "./errors";
import { forgetReturnTo } from "./return-to";
import { session } from "./session";

/** Веб-кабинет входит как бизнес-поверхность: API знает только client | business. */
const APP = "business" as const;

type SdkResult<T> = { data?: T; error?: unknown; response?: Response };

/** Ответ SDK → данные или ApiFailure (нет сети, 5xx, 429 с Retry-After, 4xx с кодом). */
async function unwrap<T>(call: Promise<SdkResult<T>>): Promise<T> {
  let result: SdkResult<T>;
  try {
    result = await call;
  } catch (error) {
    throw failureFromThrown(error);
  }
  if (result.error === undefined && result.response?.ok !== false) return result.data as T;
  throw result.response
    ? failureFromResponse(result.response, result.error)
    : failureFromThrown(result.error);
}

// ------------------------------------------------------------------ настройка

/** Магазин из токена закрыт: заблокирован (Б-1) или человек там больше не работает. */
const LOST_ORG = new Set(["auth.org_blocked", "auth.org_forbidden"]);
/** Почему пришлось забыть магазин при обновлении токена — покажет выбор магазина. */
let lostOrgCode: string | null = null;

/**
 * Одно обновление сессии на все вкладки (D-078): замок браузера (Web Locks),
 * внутри — свежий refresh из общего хранилища: если другая вкладка только что
 * его сменила, берём новый, а не повторяем старый (повтор сервер считает
 * кражей). Без Web Locks (старый браузер) — без замка: страхует окно
 * повторного приёма на сервере.
 */
function withRefreshLock<T>(run: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request(REFRESH_LOCK, run) : run();
}
const REFRESH_LOCK = "rasrochka.refresh";

/** Обменять этот refresh на пару токенов (с магазином вкладки, если он ещё открыт). */
async function exchange(refreshToken: string) {
  const refresh = (orgId: string | null) =>
    unwrap(
      refreshSession({
        body: { refreshToken, ...(orgId === null ? {} : { orgId }) },
        throwOnError: false,
      }),
    );
  try {
    return await refresh(session.orgId());
  } catch (error) {
    // Магазин из прошлого входа закрыт (заблокирован или человека убрали):
    // сессия цела — refresh не обменян, берём access без магазина, кабинет
    // покажет выбор с пометкой, а не выкинет на вход.
    if (
      !(error instanceof ApiFailure) ||
      !LOST_ORG.has(error.code ?? "") ||
      session.orgId() === null
    ) {
      throw error;
    }
    session.setOrg(null);
    lostOrgCode = error.code;
    return refresh(null);
  }
}

/**
 * Обновление сессии и выход — общая логика пакета (@rasrochka/api-client,
 * session.ts; та же в приложении покупателя): одно обновление на все вкладки
 * под замком, выход только по отказу сервера, «нет сети» — не выход.
 */
const controller = createSessionController({
  store: session,
  exchange,
  revoke,
  failureOf: failureFromThrown,
  lock: withRefreshLock,
  // В хранилище вход другого человека, а эта вкладка не узнала (была
  // заморожена): его токен не трогаем — открываем вкладку заново.
  onSwitchedElsewhere: () => globalThis.location?.reload(),
});

/** Обновить access по refresh. null — сессии нет или она отозвана (тогда выходим). */
export const refreshAccess = (): Promise<string | null> => controller.refreshAccess();

/**
 * Access для запроса с Bearer. После перезагрузки вкладки access в памяти нет —
 * сначала обновляем его по refresh, а не ждём 401 на первом запросе.
 */
export const accessTokenForRequest = (): Promise<string | null> =>
  controller.accessTokenForRequest();

let apiBase = "";

/** Полный адрес маршрута API — для запросов мимо клиента (поток событий). */
export const apiUrl = (path: string): string => `${apiBase || location.origin}${path}`;

/** Адрес API: VITE_API_URL или тот же источник (в разработке /v1 проксирует Vite). */
export function setupApiClient(baseUrl: string = import.meta.env.VITE_API_URL ?? location.origin) {
  apiBase = baseUrl.replace(/\/+$/, "");
  configureApiClient({
    baseUrl,
    getAccessToken: accessTokenForRequest,
    refreshAccessToken: refreshAccess,
  });
  // Забытые входы (прошлая версия кабинета, долгое бездействие) — отозвать.
  for (const orphan of session.takeOrphans()) void revoke(orphan);
}

// ------------------------------------------------------------------ вход

export type LoginChallenge = StartOtpResponse;

/** Отправить код (или выдать номер для обратного звонка). phone — +79XXXXXXXXX. */
export function startLogin(phone: string): Promise<LoginChallenge> {
  return unwrap(startOtp({ body: { phone }, throwOnError: false }));
}

export type ConfirmResult = { status: "signed_in" } | { status: "waiting"; retryInSec: number };

/** Код → токены. Для обратного звонка кода нет: 202 «звонка ещё не было». */
export async function confirmLogin(otpId: string, code?: string): Promise<ConfirmResult> {
  const body = await unwrap(
    verifyOtp({
      body: { otpId, app: APP, ...(code === undefined ? {} : { code }) },
      throwOnError: false,
    }),
  );
  if ("status" in body) return { status: "waiting", retryInSec: body.retryInSec };
  session.signIn(body);
  return { status: "signed_in" };
}

/** Второй шаг входа админа (TOTP, docs/10 §4.2): код из приложения-аутентификатора. */
export async function confirmTotp(code: string): Promise<void> {
  await unwrap(verifySecondStep({ body: { code }, throwOnError: false }));
}

/**
 * Только демо: текущий код второго шага своего номера (как код SMS на экране
 * входа). В рабочем режиме адреса нет — null.
 */
export async function demoTotpCode(): Promise<{ code: string; expiresInSec: number } | null> {
  try {
    return await unwrap(secondStepDemoCode({ throwOnError: false }));
  } catch (error) {
    if (error instanceof ApiFailure && (error.status === 404 || error.status === 403)) return null;
    throw error;
  }
}

/**
 * Только демо: войти за выдуманного человека по ссылке /demo/<кто>. Прежний
 * вход этой вкладки закрывается. Возвращает, куда открыть кабинет.
 */
/** Вход по демо-ссылке; `to` — путь после входа, проверяет и дополняет сервер (цикл 10). */
export async function demoSignIn(
  who: DemoLoginData["body"]["who"],
  to?: string,
): Promise<{ next: "home" | "register"; to: string | null }> {
  await signOut();
  const result = await unwrap(
    demoLogin({ body: { who, ...(to ? { to } : {}) }, throwOnError: false }),
  );
  // Ссылка покупателя: его вход — в приложении покупателя, не в кабинете.
  if (result.next === "client") {
    await revoke(result.refreshToken);
    throw new ApiFailure({ kind: "rejected", status: 400, message: t.auth.demoLink.failedTitle });
  }
  session.signIn(result);
  session.setOrg(result.orgId);
  return { next: result.next, to: result.to };
}

/** Отозвать refresh на сервере; без сети — молча (сессия истечёт сама). */
async function revoke(refreshToken: string): Promise<void> {
  await unwrap(logout({ body: { refreshToken }, throwOnError: false })).catch(() => undefined);
}

/**
 * Выйти. Под тем же замком, что обновление сессии: если другая вкладка как раз
 * меняет токен, ждём и отзываем уже новый — иначе её ответ впустил бы обратно
 * (ревью угла 1, п. 1).
 */
/** «Выйти» сам: после входа — на главную, не на прежнюю страницу (ревью цикла 6, п. 9). */
export const signOut = async (options: { keepReturnTo?: boolean } = {}): Promise<void> => {
  await controller.signOut();
  if (!options.keepReturnTo) forgetReturnTo();
};

/** Выбрать магазин: новый access с магазином и ролью; магазин запоминается для refresh. */
export async function selectOrg(orgId: string): Promise<void> {
  const result = await unwrap(switchOrg({ body: { orgId }, throwOnError: false }));
  session.setAccess(result.accessToken);
  session.setOrg(result.org.id);
}

// ------------------------------------------------------------------ магазин

export type StoreRegistration = RegisterOrgData["body"];

/**
 * Зарегистрировать магазин (статус «на проверке», вы — владелец) и сразу
 * открыть его в кабинете. Возвращает id магазина.
 */
export async function registerStore(input: StoreRegistration): Promise<string> {
  const { org } = await unwrap(registerOrg({ body: input, throwOnError: false }));
  // Магазин уже создан: сбой выбора не должен звать к повторной отправке —
  // повтор создал бы второй магазин. Кабинет выберет его сам (OrgGate).
  await selectOrg(org.id).catch(() => undefined);
  return org.id;
}

// ------------------------------------------------------------------ профиль

export type OrgStatus = GetMeResponse["orgs"][number]["status"];

export interface OrgMembership {
  orgId: string;
  name: string;
  role: OrgRole;
  status: OrgStatus;
  /** Причина отказа или блокировки — сервер присылает только владельцу. */
  reviewNote: string | null;
}

export interface Me extends Viewer {
  /** Магазин из прошлого входа закрыт — почему (код ответа API); иначе нет поля. */
  lostOrg?: string | null;
  userId: string;
  phone: string;
  displayName: string | null;
  orgs: OrgMembership[];
  /** Нужен второй шаг (TOTP): без него роль платформы не действует. */
  totpRequired: boolean;
  /** Роль платформы есть, а код второго шага ещё не выпущен на сервере. */
  totpNotEnrolled: boolean;
}

function platformRoleOf(raw: unknown): PlatformRole | null {
  return PLATFORM_ROLES.find((role) => role === raw) ?? null;
}

/** Ответ /v1/me → профиль. Роль платформы действует только после второго шага. */
export function toMe(data: GetMeResponse): Me {
  const orgs: OrgMembership[] = data.orgs.map((org) => ({
    orgId: org.id,
    name: org.name,
    role: org.role,
    status: org.status,
    reviewNote: org.reviewNote,
  }));
  const current = data.org;
  const activeOrg: ActiveOrg | null = current
    ? {
        orgId: current.id,
        role: current.role,
        name: orgs.find((org) => org.orgId === current.id)?.name ?? t.domain.orgKind.store,
      }
    : null;
  return {
    userId: data.user.id,
    phone: data.user.phone,
    displayName: data.user.displayName,
    platformRole:
      data.platform?.secondStep === "verified" ? platformRoleOf(data.platform.role) : null,
    totpRequired: data.platform?.secondStep === "required",
    totpNotEnrolled: data.platform?.secondStep === "not_enrolled",
    orgs,
    activeOrg,
  };
}

export function meQueryOptions() {
  return queryOptions({
    queryKey: getMeQueryKey(),
    // Решение админки по магазину (проверка, блокировка) доходит до открытого
    // кабинета без перезагрузки: раз в 5 минут и при возврате во вкладку (М-1).
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
    queryFn: async ({ signal }) => {
      try {
        const me = toMe(await unwrap(getMe({ signal, throwOnError: false })));
        if (lostOrgCode === null) return me;
        const lost = lostOrgCode;
        lostOrgCode = null;
        return { ...me, lostOrg: lost };
      } catch (error) {
        if (!(error instanceof ApiFailure) || !LOST_ORG.has(error.code ?? "")) throw error;
        // Забываем магазин и берём access без него: кабинет покажет выбор
        // магазина, где закрытый помечен, а не тупик «Нет доступа».
        session.setOrg(null);
        session.setAccess(null);
        return {
          ...toMe(await unwrap(getMe({ signal, throwOnError: false }))),
          lostOrg: error.code,
        };
      }
    },
  });
}

// ------------------------------------------------------------------ админка платформы

export type AdminOverview = AdminOverviewResponse;
export type AdminOrg = AdminGetOrgResponse;
export type AdminOrgFilter = NonNullable<NonNullable<AdminListOrgsData["query"]>["filter"]>;
export type AdminReviewAction = AdminReviewOrgData["body"]["action"];
export type AdminAuditPage = AdminAuditResponse;

export function adminOverviewOptions() {
  return queryOptions({
    queryKey: ["admin", "overview"],
    queryFn: ({ signal }) => unwrap(adminOverview({ signal, throwOnError: false })),
  });
}

export function adminOrgsOptions(filter: AdminOrgFilter, q: string) {
  return queryOptions({
    queryKey: ["admin", "orgs", filter, q],
    queryFn: async ({ signal }) =>
      (
        await unwrap(
          adminListOrgs({
            query: { filter, ...(q === "" ? {} : { q }) },
            signal,
            throwOnError: false,
          }),
        )
      ).items,
  });
}

export function adminOrgOptions(id: string) {
  return queryOptions({
    queryKey: adminGetOrgQueryKey({ path: { id } }),
    queryFn: ({ signal }) => unwrap(adminGetOrg({ path: { id }, signal, throwOnError: false })),
  });
}

export function reviewOrg(
  id: string,
  action: AdminReviewAction,
  reason?: string,
): Promise<AdminOrg> {
  return unwrap(
    adminReviewOrg({
      path: { id },
      body: { action, ...(reason === undefined ? {} : { reason }) },
      throwOnError: false,
    }),
  );
}

// ------------------------------------------------------------------ проверка витрины (E3.3, D-129)

export type ModerationQueue = AdminModerationQueueResponse;
export type ModerationDecision = "approve" | "reject";

export function adminModerationOptions() {
  return queryOptions({
    queryKey: ["admin", "moderation"],
    queryFn: ({ signal }) => unwrap(adminModerationQueue({ signal, throwOnError: false })),
  });
}

/** Решение по товару — о той версии, что в очереди (seenAt = updatedAt; иначе 409). */
export function moderateProduct(
  id: string,
  seenAt: string,
  decision: ModerationDecision,
  reason?: string,
) {
  return unwrap(
    adminModerateProduct({
      path: { id },
      body: { decision, seenAt, ...(reason === undefined ? {} : { reason }) },
      throwOnError: false,
    }),
  );
}

/** Решение по логотипу — о том файле, что в очереди (иначе 409). */
export function moderateLogo(
  orgId: string,
  fileId: string,
  decision: ModerationDecision,
  reason?: string,
) {
  return unwrap(
    adminModerateLogo({
      path: { id: orgId },
      body: { decision, fileId, ...(reason === undefined ? {} : { reason }) },
      throwOnError: false,
    }),
  );
}

/** Флаг витрины магазина (D-130). */
export function setOrgShowcase(orgId: string, listed: boolean) {
  return unwrap(
    adminSetOrgShowcase({ path: { id: orgId }, body: { listed }, throwOnError: false }),
  );
}

export function adminAuditOptions(orgId: string | null, action: string | null = null) {
  return infiniteQueryOptions({
    queryKey: ["admin", "audit", orgId, action],
    initialPageParam: null as number | null,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        adminAudit({
          query: {
            ...(orgId === null ? {} : { orgId }),
            ...(action === null ? {} : { action }),
            ...(pageParam === null ? {} : { before: pageParam }),
          },
          signal,
          throwOnError: false,
        }),
      ),
    getNextPageParam: (last: AdminAuditPage) => last.nextBefore,
  });
}

// ------------------------------------------------------------------ «Люди» (03 1.20, цикл 8)

export type AdminPerson = AdminGetPersonResponse;

/** Поиск по номеру или ФИО; каждый запрос пишется в аудит на сервере. */
export function adminPeopleOptions(q: string) {
  return queryOptions({
    queryKey: ["admin", "people", q],
    queryFn: ({ signal }) =>
      unwrap(adminPeopleSearch({ query: { q }, signal, throwOnError: false })),
    enabled: q.length >= 2,
    staleTime: 30_000,
  });
}

export function adminPersonOptions(id: string) {
  return queryOptions({
    queryKey: ["admin", "person", id],
    queryFn: ({ signal }) => unwrap(adminGetPerson({ path: { id }, signal, throwOnError: false })),
  });
}

// ------------------------------------------------------------------ условия рассрочки

export type TariffDto = GetTariffResponse;
/** Все поля условий: форма отправляет их целиком и при создании, и при замене. */
export type TariffBody = UpdateTariffData["body"];

export function tariffsQueryOptions() {
  return queryOptions({
    queryKey: listTariffsQueryKey(),
    queryFn: async ({ signal }) =>
      (await unwrap(listTariffs({ signal, throwOnError: false }))).items,
  });
}

export function tariffQueryOptions(id: string) {
  return queryOptions({
    queryKey: getTariffQueryKey({ path: { id } }),
    queryFn: ({ signal }) => unwrap(getTariff({ path: { id }, signal, throwOnError: false })),
  });
}

/** Создать или изменить условия; id нет — создать. */
export function saveTariff(input: { id?: string; body: TariffBody }): Promise<TariffDto> {
  return input.id === undefined
    ? unwrap(createTariff({ body: input.body, throwOnError: false }))
    : unwrap(updateTariff({ path: { id: input.id }, body: input.body, throwOnError: false }));
}

// ------------------------------------------------------------------ товары

export type ProductDto = GetProductResponse;
/** Все поля товара — форма отправляет их целиком и при создании, и при замене. */
export type ProductBody = UpdateProductData["body"];
export type ProductFilter = NonNullable<NonNullable<ListProductsData["query"]>["filter"]>;
export type BulkAction = BulkProductsData["body"]["action"];

/** Ключ кэша списка: все страницы одного поиска и фильтра. */
export const productsKey = (q: string, filter: ProductFilter) =>
  ["products", { q, filter }] as const;

export function productsQueryOptions(q: string, filter: ProductFilter) {
  return infiniteQueryOptions({
    queryKey: productsKey(q, filter),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        listProducts({
          query: {
            filter,
            limit: 50,
            ...(q ? { q } : {}),
            ...(pageParam ? { cursor: pageParam } : {}),
          },
          signal,
          throwOnError: false,
        }),
      ),
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** Разделы витрины для карточки товара (D-110); дерево меняется миграцией — держим долго. */
export type ProductCategory = ListProductCategoriesResponse["items"][number];

export function productCategoriesQueryOptions() {
  return queryOptions({
    queryKey: listProductCategoriesQueryKey(),
    queryFn: async ({ signal }) =>
      (await unwrap(listProductCategories({ signal, throwOnError: false }))).items,
    staleTime: MARKETPLACE.categoriesCacheMs,
  });
}

export function productQueryOptions(id: string) {
  return queryOptions({
    queryKey: getProductQueryKey({ path: { id } }),
    queryFn: ({ signal }) => unwrap(getProduct({ path: { id }, signal, throwOnError: false })),
  });
}

export function saveProduct(input: { id?: string; body: ProductBody }): Promise<ProductDto> {
  return input.id === undefined
    ? unwrap(createProduct({ body: input.body, throwOnError: false }))
    : unwrap(updateProduct({ path: { id: input.id }, body: input.body, throwOnError: false }));
}

export function setProductArchived(id: string, archived: boolean): Promise<ProductDto> {
  const call = archived ? archiveProduct : restoreProduct;
  return unwrap(call({ path: { id }, throwOnError: false }));
}

/** Сервер берёт за раз до 500 товаров; больше — по частям, итог суммируется. */
export const BULK_CHUNK = 500;

/** Сколько изменено и у скольких цена упёрлась в границу (1 ₽ или 1 млрд ₽). */
export async function bulkUpdateProducts(
  ids: string[],
  action: BulkAction,
): Promise<{ updated: number; clamped: number }> {
  const total = { updated: 0, clamped: 0 };
  for (let i = 0; i < ids.length; i += BULK_CHUNK) {
    const part = await unwrap(
      bulkProducts({ body: { ids: ids.slice(i, i + BULK_CHUNK), action }, throwOnError: false }),
    );
    total.updated += part.updated;
    total.clamped += part.clamped;
  }
  return total;
}

/**
 * Цена одного товара — только цена (не замена всех полей): правка в строке не
 * вернёт в продажу товар, который только что скрыли.
 */
export async function setProductPrice(id: string, priceKop: number): Promise<void> {
  await unwrap(
    bulkProducts({
      body: { ids: [id], action: { kind: "price_set", priceKop } },
      throwOnError: false,
    }),
  );
}

type ProductPages = InfiniteData<{ items: ProductDto[]; nextCursor: string | null }>;

/** Поправить товар во всех загруженных списках на месте — строка не прыгает. */
export function patchProductInLists(
  queryClient: QueryClient,
  id: string,
  patch: Partial<ProductDto>,
): void {
  queryClient.setQueriesData<ProductPages>({ queryKey: ["products"] }, (data) =>
    data === undefined
      ? data
      : {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
          })),
        },
  );
}

/** Карточки товаров устарели (ключ getProduct не под префиксом ["products"]). */
export function invalidateProductCards(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: (query) =>
      (query.queryKey[0] as { _id?: unknown } | undefined)?._id === "getProduct",
  });
}

/** Списки и карточки товаров устарели: следующий показ возьмёт свежие с сервера. */
export async function invalidateProducts(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["products"] }),
    invalidateProductCards(queryClient),
  ]);
}

/** Карточка товара в кэше — та, что вернул сервер после изменения. */
export function rememberProduct(queryClient: QueryClient, product: ProductDto): void {
  queryClient.setQueryData(productQueryOptions(product.id).queryKey, product);
}

export function uploadProductPhoto(
  id: string,
  photo: { image: string; thumb: string },
): Promise<ProductDto> {
  return unwrap(addProductPhoto({ path: { id }, body: photo, throwOnError: false }));
}

export function removeProductPhoto(id: string, fileId: string): Promise<ProductDto> {
  return unwrap(deleteProductPhoto({ path: { id, fileId }, throwOnError: false }));
}

export function reorderProductPhotos(id: string, fileIds: string[]): Promise<ProductDto> {
  return unwrap(orderProductPhotos({ path: { id }, body: { fileIds }, throwOnError: false }));
}

/** Ссылка на файл от API («/v1/files/…?sig») — тем же адресом, что и API. */
export function fileUrl(path: string): string {
  const base = import.meta.env.VITE_API_URL ?? "";
  return `${base}${path}`;
}

// ------------------------------------------------------------------ загрузка из Excel

export type ImportDto = GetImportResponse;
/** Файл загрузки не больше 20 МБ — как в API (IMPORT_FILE_MAX_BYTES в contracts). */
export const IMPORT_FILE_MAX_BYTES = 20 * 1024 * 1024;
export type ImportField = NonNullable<MapImportData["body"]["columns"][number]["field"]>;
export type ImportApplyOptions = NonNullable<ApplyImportData["body"]>;

export function importQueryOptions(id: string) {
  return queryOptions({
    queryKey: getImportQueryKey({ path: { id } }),
    queryFn: ({ signal }) => unwrap(getImport({ path: { id }, signal, throwOnError: false })),
  });
}

/** Последние загрузки магазина (только владелец): плашка «Загружено · Отменить». */
export function importsQueryOptions() {
  return queryOptions({
    queryKey: listImportsQueryKey(),
    queryFn: ({ signal }) =>
      unwrap(listImports({ signal, throwOnError: false })).then((r) => r.items),
  });
}

/** Файл с компьютера → base64 без «data:…,» (файл до 20 МБ). */
export async function fileToBase64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export async function uploadProductsFile(file: File): Promise<ImportDto> {
  return unwrap(
    uploadImport({
      body: { fileName: file.name, contentBase64: await fileToBase64(file) },
      throwOnError: false,
    }),
  );
}

export function saveImportMapping(
  id: string,
  columns: Array<{ index: number; field: ImportField | null }>,
): Promise<ImportDto> {
  return unwrap(mapImport({ path: { id }, body: { columns }, throwOnError: false }));
}

export function runImport(id: string, options: ImportApplyOptions): Promise<ImportDto> {
  return unwrap(applyImport({ path: { id }, body: options, throwOnError: false }));
}

export function cancelImport(id: string): Promise<ImportDto> {
  return unwrap(undoImport({ path: { id }, throwOnError: false }));
}

/** Скачать файл, который вернул API (base64): шаблон, выгрузку, строки с ошибками. */
export function saveDownload(file: { fileName: string; contentBase64: string }): void {
  const binary = atob(file.contentBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const url = URL.createObjectURL(
    new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = file.fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const downloadTemplate = () =>
  unwrap(productsTemplate({ throwOnError: false })).then(saveDownload);
export const downloadExport = () =>
  unwrap(exportProducts({ throwOnError: false })).then(saveDownload);
export const downloadImportErrors = (id: string) =>
  unwrap(importErrorsFile({ path: { id }, throwOnError: false })).then(saveDownload);

// ------------------------------------------------------------------ перенос из тетради (E2.5)

/** Файл переноса клиентов — до 5 МБ (CLIENT_IMPORT_FILE_MAX_BYTES в contracts). */
export const CLIENT_IMPORT_FILE_MAX_BYTES = 5 * 1024 * 1024;
export type ClientImportReport = CheckClientImportResponse;
export type ClientImportField = NonNullable<ClientImportReport["columns"][number]["field"]>;
export type ClientImportColumns = NonNullable<CheckClientImportData["body"]["columns"]>;
export type ClientImportHistory = ListClientImportsResponse["items"];

/** Проверка файла — ничего не пишет; колонки — если человек их поправил. */
export async function checkClientFile(
  fileName: string,
  contentBase64: string,
  columns?: ClientImportColumns,
): Promise<ClientImportReport> {
  return unwrap(
    checkClientImport({
      body: { fileName, contentBase64, ...(columns ? { columns } : {}) },
      throwOnError: false,
    }),
  );
}

/** Загрузка: тот же файл ещё раз (сервер его не хранит — в нём паспорта). */
export function runClientFile(
  fileName: string,
  contentBase64: string,
  columns: ClientImportColumns,
): Promise<ClientImportReport> {
  return unwrap(
    runClientImport({ body: { fileName, contentBase64, columns }, throwOnError: false }),
  );
}

export const downloadClientTemplate = () =>
  unwrap(clientImportTemplate({ throwOnError: false })).then(saveDownload);

export function clientImportsQueryOptions() {
  return queryOptions({
    queryKey: listClientImportsQueryKey(),
    queryFn: ({ signal }) =>
      unwrap(listClientImports({ signal, throwOnError: false })).then((r) => r.items),
  });
}

/** Товары по артикулам (фото архивом или папкой). */
export function findProductsBySku(
  skus: string[],
): Promise<Array<{ sku: string; id: string; photos: number }>> {
  return unwrap(lookupProducts({ body: { skus }, throwOnError: false })).then((r) => r.items);
}

// ------------------------------------------------------------------ снять телефоном

export function startPhotoLink(
  productId: string,
): Promise<{ token: string; expiresAt: string; expiresInSec: number }> {
  return unwrap(createPhotoLink({ path: { id: productId }, throwOnError: false }));
}

/**
 * Скан QR покупателя (E2.8, D-123): свой клиент → personId (карточка), иначе
 * not_client без сведений. Код одноразовый — повтор того же кода даёт 404.
 */
export function scanClientQr(
  code: string,
): Promise<{ result: "client"; personId: string } | { result: "not_client" }> {
  return unwrap(scanClientQrSdk({ body: { code }, throwOnError: false }));
}

/** Отозвать именно эту ссылку (окно закрыли и сразу открыли — новый QR живёт). */
export async function stopPhotoLink(productId: string, token: string): Promise<void> {
  await unwrap(
    revokePhotoLink({
      path: { id: productId },
      headers: { "x-photo-link": token },
      throwOnError: false,
    }),
  );
}

/** Телефон: секрет — заголовком (в адресе и журналах его нет). */
export function phonePhotoInfo(token: string) {
  return unwrap(photoLinkInfo({ headers: { "x-photo-link": token }, throwOnError: false }));
}

export function phonePhotoUpload(
  token: string,
  photo: { image: string; thumb: string },
): Promise<{ photosLeft: number }> {
  return unwrap(
    photoLinkUpload({ headers: { "x-photo-link": token }, body: photo, throwOnError: false }),
  );
}

// ------------------------------------------------------------------ особые условия

export type TariffProduct = { id: string; title: string; sku: string; priceKop: number };

export function tariffProductsOptions(tariffId: string) {
  return queryOptions({
    queryKey: ["tariff-products", tariffId] as const,
    queryFn: ({ signal }) =>
      unwrap(listTariffProducts({ path: { id: tariffId }, signal, throwOnError: false })).then(
        (r) => r.items,
      ),
  });
}

export function saveTariffProducts(tariffId: string, productIds: string[]): Promise<TariffDto> {
  return unwrap(
    setTariffProducts({ path: { id: tariffId }, body: { productIds }, throwOnError: false }),
  );
}

// ------------------------------------------------------------------ клиенты (E1.3)

export type ClientListItem = ListClientsResponse["items"][number];
export type ClientCard = GetClientResponse;
export type ClientCreateBody = CreateClientData["body"];
export type PersonLookup = LookupPersonResponse;
export type PassportFull = RevealClientPassportResponse;

export type ClientMark = ClientListItem["mark"];
export type ClientLetterFilter = NonNullable<NonNullable<ListClientsData["query"]>["letter"]>;
export type ClientStopBody = SetClientStopData["body"];

/** Фильтр и порядок списка клиентов по букве (цикл 10). */
export interface ClientListView {
  letter?: ClientLetterFilter | undefined;
  sort?: "letter" | undefined;
}

export const clientsKey = (q: string, v: ClientListView = {}) =>
  ["clients", "list", q, v.letter ?? null, v.sort ?? null] as const;

/** Список клиентов магазина страницами по CLIENTS.pageSize; поиск — на сервере. */
export function clientsQueryOptions(q: string, v: ClientListView = {}) {
  return infiniteQueryOptions({
    queryKey: clientsKey(q, v),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        listClients({
          query: {
            offset: pageParam,
            ...(q === "" ? {} : { q }),
            ...(v.letter ? { letter: v.letter } : {}),
            ...(v.sort ? { sort: v.sort } : {}),
          },
          signal,
          throwOnError: false,
        }),
      ),
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
  });
}

export function clientQueryOptions(id: string) {
  return queryOptions({
    queryKey: getClientQueryKey({ path: { personId: id } }),
    queryFn: ({ signal }) =>
      unwrap(getClient({ path: { personId: id }, signal, throwOnError: false })),
  });
}

export function lookupPersonByPhone(phone: string): Promise<PersonLookup> {
  return unwrap(lookupPerson({ body: { phone }, throwOnError: false }));
}

export async function createNewClient(body: ClientCreateBody): Promise<ClientCard> {
  return (await unwrap(createClient({ body, throwOnError: false }))).client;
}

export async function linkExistingClient(
  phone: string,
  lastName: string,
  passport: { series: string; number: string },
): Promise<ClientCard> {
  return (await unwrap(linkClient({ body: { phone, lastName, passport }, throwOnError: false })))
    .client;
}

export function revealPassport(id: string): Promise<PassportFull> {
  return unwrap(revealClientPassport({ path: { personId: id }, throwOnError: false }));
}

// ------------------------------------------------------------------ история с согласия (E2.1, D-116, D-119)

export type HistoryState = GetClientHistoryStateResponse;
export type HistorySummary = GetClientHistorySummaryResponse;

export function historyStateQueryOptions(personId: string) {
  return queryOptions({
    queryKey: getClientHistoryStateQueryKey({ path: { personId } }),
    queryFn: ({ signal }) =>
      unwrap(getClientHistoryState({ path: { personId }, signal, throwOnError: false })),
  });
}

/** Сводка — каждый новый просмотр записывается: без повторов на фокусе окна. */
export function historySummaryQueryOptions(personId: string) {
  return queryOptions({
    queryKey: getClientHistorySummaryQueryKey({ path: { personId } }),
    queryFn: ({ signal }) =>
      unwrap(getClientHistorySummary({ path: { personId }, signal, throwOnError: false })),
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });
}

/** Спросить клиента снова «это вы дали паспорт?» (вопрос истёк или согласие кончилось). */
export function requestHistory(personId: string): Promise<RequestClientHistoryResponse> {
  return unwrap(requestClientHistory({ path: { personId }, throwOnError: false }));
}

// ------------------------------------------------------------------ фото документов (E1.3б, D-049)

export type ClientDocuments = ListClientDocumentsResponse;

export function clientDocumentsQueryOptions(personId: string) {
  return queryOptions({
    queryKey: ["clients", "documents", personId] as const,
    queryFn: ({ signal }) =>
      unwrap(listClientDocuments({ path: { personId }, signal, throwOnError: false })),
  });
}

export function addClientDocumentPhoto(personId: string, image: string): Promise<ClientDocuments> {
  return unwrap(addClientDocument({ path: { personId }, body: { image }, throwOnError: false }));
}

export function removeClientDocument(
  personId: string,
  documentId: string,
): Promise<ClientDocuments> {
  return unwrap(deleteClientDocument({ path: { personId, documentId }, throwOnError: false }));
}

/**
 * Снимок целиком (с водяным знаком, просмотр — в журнал): адрес blob только на
 * время показа, закрыли окно — URL.revokeObjectURL. Постоянного адреса нет.
 */
export async function viewClientDocumentUrl(personId: string, documentId: string): Promise<string> {
  const blob = await unwrap<Blob>(
    viewClientDocument({
      path: { personId, documentId },
      parseAs: "blob",
      throwOnError: false,
    }) as Promise<SdkResult<Blob>>,
  );
  return URL.createObjectURL(blob);
}

/** «Не оформлять» (D-091): поставить с причиной и снять — только владелец. */
export function setStop(id: string, body: ClientStopBody): Promise<ClientCard> {
  return unwrap(setClientStop({ path: { personId: id }, body, throwOnError: false }));
}

export function clearStop(id: string): Promise<ClientCard> {
  return unwrap(clearClientStop({ path: { personId: id }, throwOnError: false }));
}

export function saveClientNote(id: string, note: string | null): Promise<ClientCard> {
  return unwrap(updateClientNote({ path: { personId: id }, body: { note }, throwOnError: false }));
}

/** WhatsApp клиента (D-101): E.164 или null — убрать. */
export function saveClientWhatsapp(id: string, whatsapp: string | null): Promise<ClientCard> {
  return unwrap(
    setClientWhatsapp({ path: { personId: id }, body: { whatsapp }, throwOnError: false }),
  );
}

// ------------------------------------------------------------------ контакты магазина (D-101)

export type OrgContacts = GetOrgContactsResponse;

export function orgContactsQueryOptions() {
  return queryOptions({
    queryKey: getOrgContactsQueryKey(),
    queryFn: ({ signal }) => unwrap(getOrgContacts({ signal, throwOnError: false })),
  });
}

export function saveOrgWhatsapp(whatsapp: string | null) {
  return unwrap(setOrgWhatsapp({ body: { whatsapp }, throwOnError: false }));
}

/** Город магазина (D-125) — фильтр «Город» на витрине. */
export function saveOrgCity(cityId: number | null) {
  return unwrap(setOrgCity({ body: { cityId }, throwOnError: false }));
}

// ------------------------------------------------------------------ витрина магазина (E3.1, D-128)

export type OrgShowcase = GetOrgShowcaseResponse;

export function orgShowcaseQueryOptions() {
  return queryOptions({
    queryKey: getOrgShowcaseQueryKey(),
    queryFn: ({ signal }) => unwrap(getOrgShowcase({ signal, throwOnError: false })),
  });
}

/** Логотип — base64 квадрата (resizeLogo). */
export function uploadOrgLogo(image: string) {
  return unwrap(setOrgLogo({ body: { image }, throwOnError: false }));
}

export function removeOrgLogo() {
  return unwrap(deleteOrgLogo({ throwOnError: false }));
}

// ------------------------------------------------------------------ договоры (E1.4, D-075)

export type ContractCard = GetContractResponse;
export type ContractListItem = ListContractsResponse["items"][number];
export type ContractStatus = ContractCard["status"];
export type ContractDraftBody = CreateContractDraftData["body"];
export type ContractStatusFilter = NonNullable<NonNullable<ListContractsData["query"]>["status"]>;
export type ContractConfirmStart = StartContractConfirmResponse;
export type DownPaymentMethod = NonNullable<ActivateContractData["body"]["downPaymentMethod"]>;

/** Фильтры списка договоров — те же, что в адресе страницы (E1.5). */
export interface ContractFilters {
  q?: string;
  status?: ContractStatusFilter | null;
  personId?: string;
  /** Только с просрочкой. */
  overdue?: boolean;
  /** Оформил этот сотрудник. */
  seller?: string;
  from?: string;
  to?: string;
}

export const contractsKey = (f: ContractFilters) =>
  [
    "contracts",
    "list",
    f.q ?? "",
    f.status ?? null,
    f.personId ?? null,
    f.overdue ?? false,
    f.seller ?? null,
    f.from ?? null,
    f.to ?? null,
  ] as const;

/** Договоры магазина страницами; поиск и фильтры — на сервере. */
export function contractsQueryOptions(f: ContractFilters) {
  return infiniteQueryOptions({
    queryKey: contractsKey(f),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        listContracts({
          query: {
            offset: pageParam,
            ...(f.q ? { q: f.q } : {}),
            ...(f.status ? { status: f.status } : {}),
            ...(f.personId ? { personId: f.personId } : {}),
            ...(f.overdue ? { overdue: "1" as const } : {}),
            ...(f.seller ? { seller: f.seller } : {}),
            ...(f.from ? { from: f.from } : {}),
            ...(f.to ? { to: f.to } : {}),
          },
          signal,
          throwOnError: false,
        }),
      ),
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
  });
}

/**
 * «Покупатели» стопками (этап 5 «Сейфа», D-144): все договоры в графике, ждущие
 * подписи и закрытые — страницами сервера, не больше LISTS.peopleBoardPages на
 * состояние. Ключ — под «договорами»: приём платежа и подпись обновляют и его.
 */
export const PEOPLE_BOARD_STATUSES = ["active", "awaiting_signature", "completed"] as const;

export function peopleBoardQueryOptions() {
  return queryOptions({
    queryKey: ["contracts", "people-board"] as const,
    queryFn: async ({ signal }) => {
      const items: ContractListItem[] = [];
      let truncated = false;
      for (const status of PEOPLE_BOARD_STATUSES) {
        for (let page = 0; ; page++) {
          if (page >= LISTS.peopleBoardPages) {
            truncated = true;
            break;
          }
          const res = await unwrap(
            listContracts({
              query: { status, offset: items.filter((c) => c.status === status).length },
              signal,
              throwOnError: false,
            }),
          );
          items.push(...res.items);
          if (
            res.items.length === 0 ||
            items.filter((c) => c.status === status).length >= res.total
          )
            break;
        }
      }
      return { items, truncated };
    },
  });
}

export const contractKey = (id: string) => getContractQueryKey({ path: { id } });

export function contractQueryOptions(id: string) {
  return queryOptions({
    queryKey: contractKey(id),
    queryFn: ({ signal }) => unwrap(getContract({ path: { id }, signal, throwOnError: false })),
  });
}

/** Черновик: новый (без id) или правка. Цену и график считает сервер ядром. */
export function saveContractDraft(
  id: string | null,
  body: ContractDraftBody,
): Promise<ContractCard> {
  return id === null
    ? unwrap(createContractDraft({ body, throwOnError: false }))
    : unwrap(updateContractDraft({ path: { id }, body, throwOnError: false }));
}

export function setGuarantor(id: string, personId: string, relation: string | null) {
  return unwrap(
    setContractGuarantor({ path: { id, personId }, body: { relation }, throwOnError: false }),
  );
}

export function removeGuarantor(id: string, personId: string) {
  return unwrap(removeContractGuarantor({ path: { id, personId }, throwOnError: false }));
}

export function markGoodsInspected(id: string) {
  return unwrap(markContractGoodsInspected({ path: { id }, throwOnError: false }));
}

/** Зафиксировать условия: сервер делает PDF, после этого черновик не правится. */
export function startSigning(id: string) {
  return unwrap(startContractSigning({ path: { id }, throwOnError: false }));
}

export function startConfirm(id: string): Promise<ContractConfirmStart> {
  return unwrap(startContractConfirm({ path: { id }, throwOnError: false }));
}

/**
 * «Отправить запрос ещё раз» (D-142): push в приложение покупателя. Итог —
 * sent, recent (только что), no_app (подтвердить при клиенте), confirmed.
 */
export type ContractConfirmRequestResult = RequestContractConfirmResponse["result"];

export function requestConfirm(id: string): Promise<ContractConfirmRequestResult> {
  return unwrap(requestContractConfirm({ path: { id }, throwOnError: false })).then(
    (r) => r.result,
  );
}

export type ContractConfirmResult =
  | { status: "confirmed"; contract: ContractCard }
  | { status: "waiting"; retryInSec: number };

/** Звонок клиента прошёл? 202 — ещё нет. У провайдера dev — код. */
export async function verifyConfirm(
  id: string,
  otpId: string,
  code?: string,
): Promise<ContractConfirmResult> {
  const body = await unwrap(
    verifyContractConfirm({
      path: { id },
      body: { otpId, ...(code === undefined ? {} : { code }) },
      throwOnError: false,
    }),
  );
  if ("status" in body && body.status === "waiting") {
    return { status: "waiting", retryInSec: body.retryInSec };
  }
  return { status: "confirmed", contract: body as ContractCard };
}

/** Фото подписанной бумаги — base64 уже уменьшенного снимка (resizePhoto). */
export function signOnPaper(id: string, imageBase64: string): Promise<ContractCard> {
  return unwrap(
    signContractOnPaper({ path: { id }, body: { image: imageBase64 }, throwOnError: false }),
  );
}

/** Ключ повтора взноса — один на договор, переживает перезагрузку вкладки. */
export function downPaymentKey(id: string): string {
  const name = `rasrochka:down:${id}`;
  const saved = sessionStorage.getItem(name);
  if (saved) return saved;
  const key = crypto.randomUUID();
  sessionStorage.setItem(name, key);
  return key;
}

export function activate(id: string, method: DownPaymentMethod | null): Promise<ContractCard> {
  return unwrap(
    activateContract({
      path: { id },
      headers: { "idempotency-key": downPaymentKey(id) },
      body: { downPaymentMethod: method },
      throwOnError: false,
    }),
  );
}

export function cancelContractWithReason(id: string, reason: string): Promise<ContractCard> {
  return unwrap(cancelContract({ path: { id }, body: { reason }, throwOnError: false }));
}

/** Ссылка на документ на 5 минут; открываем сразу, без сохранения. */
/** Выгрузка для бухгалтера (цикл 11): Excel за месяц «YYYY-MM» — сразу в «Загрузки». */
export const downloadCashMonth = (month: string) =>
  unwrap(exportCashMonth({ query: { month }, throwOnError: false })).then(saveDownload);

/**
 * Справка «Долга нет» (цикл 11): выдать (одна на договор) и открыть PDF в новой
 * вкладке — вкладку открываем сразу, до ответа, иначе браузер её заблокирует.
 */
export async function openPayoffCertificate(contractId: string): Promise<void> {
  const tab = window.open("", "_blank");
  try {
    const { url } = await unwrap(
      issuePayoffCertificate({ path: { id: contractId }, throwOnError: false }),
    );
    if (tab) {
      tab.opener = null;
      tab.location.href = fileUrl(url);
    } else window.location.href = fileUrl(url);
  } catch (error) {
    tab?.close();
    throw error;
  }
}

export type PayoffCheck = CheckPayoffCertificateResponse;

/**
 * Проверка справки по коду (открытая страница): нет такой — null; справка была,
 * но долг вернулся или договор закрыт заново — "revoked".
 */
export async function checkCertificate(code: string): Promise<PayoffCheck | "revoked" | null> {
  const res = await checkPayoffCertificate({ path: { code }, throwOnError: false });
  if (res.response?.status === 404) return null;
  if (res.response?.status === 410) return "revoked";
  return unwrap(Promise.resolve(res));
}

export async function contractDocumentUrl(id: string, docId: string): Promise<string> {
  const { url } = await unwrap(
    getContractDocumentLink({ path: { id, docId }, throwOnError: false }),
  );
  return fileUrl(url);
}

// ------------------------------------------------------------------ операции над договором (E1.9)

export type OperationRequest = PreviewContractOperationData["body"];
export type OperationKind = OperationRequest["kind"];
export type OperationPreview = PreviewContractOperationResponse;
export type OperationApplied = ForgiveContractDebtResponse;

/** «Было / станет»: считает сервер ядром, ничего не пишет. */
export function previewOperation(
  contractId: string,
  body: OperationRequest,
  signal?: AbortSignal,
): Promise<OperationPreview> {
  return unwrap(
    previewContractOperation({ path: { id: contractId }, body, signal, throwOnError: false }),
  );
}

/**
 * Применить операцию. key — один на открытый экран операции: второе нажатие и
 * повтор после обрыва связи отвечают тем же результатом (вторая скидка не
 * ставится). expectedRemainingKop — остаток из предпросмотра.
 */
export function applyOperation(
  contractId: string,
  key: string,
  body: OperationRequest & { expectedRemainingKop: number },
): Promise<OperationApplied> {
  const options = {
    path: { id: contractId },
    headers: { "idempotency-key": key },
    throwOnError: false as const,
  };
  switch (body.kind) {
    case "early_payoff":
      return unwrap(
        earlyPayoffContract({ ...options, body: body as EarlyPayoffContractData["body"] }),
      );
    case "forgive":
      return unwrap(
        forgiveContractDebt({ ...options, body: body as ForgiveContractDebtData["body"] }),
      );
    case "return_partial":
    case "return_full":
      return unwrap(
        returnContractGoods({ ...options, body: body as ReturnContractGoodsData["body"] }),
      );
  }
}

// ------------------------------------------------------------------ платежи и касса (E1.5)

export type Today = GetTodayResponse;
export type TodayRow = Today["overdue"][number];
export type TodayCheck = Today["checks"][number];
export type CashDay = GetCashDayResponse;
export type Payment = ListContractPaymentsResponse["items"][number];
export type PaymentResult = AcceptPaymentResponse;
export type ReverseReason = ReversePaymentData["body"]["reason"];
export type PaymentMethod = Payment["method"];

export function todayQueryOptions() {
  return queryOptions({
    queryKey: ["today"] as const,
    queryFn: ({ signal }) => unwrap(getToday({ signal, throwOnError: false })),
  });
}

// ------------------------------------------------------------------ отметка просрочки (E1.10)

/** Поставить или снять (none) отметку просрочки — с причиной; key — один на окно. */
export function setDelinquency(
  contractId: string,
  key: string,
  body: { status: "none" | "hardship" | "force_majeure" | "procrastinator"; reason: string },
) {
  return unwrap(
    setContractDelinquency({
      path: { id: contractId },
      headers: { "idempotency-key": key },
      body,
      throwOnError: false,
    }),
  );
}

// ------------------------------------------------------------------ «Напомнить со своего телефона» (E1.11)

export function contractReminder(contractId: string) {
  return unwrap(getContractReminder({ path: { id: contractId }, throwOnError: false }));
}

/** «Напомнили»: способ отправки; key — один на открытое окно. */
export function logReminder(
  contractId: string,
  key: string,
  channel: "share" | "copy" | "whatsapp" | "sms",
) {
  return unwrap(
    logContractReminder({
      path: { id: contractId },
      headers: { "idempotency-key": key },
      body: { channel },
      throwOnError: false,
    }),
  );
}

export type Collections = GetCollectionsResponse;

/** Прогноз по графикам и возраст долга (E1.9б) — тем, у кого «today.forecast». */
export function collectionsQueryOptions() {
  return queryOptions({
    queryKey: ["today", "collections"] as const,
    queryFn: ({ signal }) => unwrap(getCollections({ signal, throwOnError: false })),
  });
}

/** «Отчёты» (11.11.2026): портфель, месяцы, вовремя, сотрудники, возраст долга. */
export function reportsQueryOptions() {
  return queryOptions({
    queryKey: ["reports"] as const,
    queryFn: ({ signal }) => unwrap(getReports({ signal, throwOnError: false })),
  });
}

export type Reports = GetReportsResponse;

export type ForecastRows = GetForecastRowsResponse;

/** Платежи периода под столбиком прогноза (цикл 11) — та же выборка, что сумма столбика. */
export function forecastRowsQueryOptions(from: string, to: string) {
  return queryOptions({
    queryKey: ["today", "collections", "rows", from, to] as const,
    queryFn: ({ signal }) =>
      unwrap(getForecastRows({ query: { from, to }, signal, throwOnError: false })),
  });
}

export function cashQueryOptions(date: string | null) {
  return queryOptions({
    queryKey: ["cash", date] as const,
    queryFn: ({ signal }) =>
      unwrap(getCashDay({ query: date ? { date } : {}, signal, throwOnError: false })),
  });
}

export const paymentsKey = (contractId: string) => ["payments", contractId] as const;

export function paymentsQueryOptions(contractId: string) {
  return queryOptions({
    queryKey: paymentsKey(contractId),
    queryFn: ({ signal }) =>
      unwrap(listContractPayments({ path: { id: contractId }, signal, throwOnError: false })),
  });
}

/**
 * Принять платёж. key — один на открытый лист «Принять»: повторное нажатие
 * (или повтор после обрыва связи) с тем же ключом не создаст второй платёж.
 */
export function acceptContractPayment(
  contractId: string,
  key: string,
  body: { amountKop: number; method: string; comment?: string | null; confirmUnusual?: boolean },
): Promise<PaymentResult> {
  return unwrap(
    acceptPayment({
      path: { id: contractId },
      headers: { "idempotency-key": key },
      body: body as never,
      throwOnError: false,
    }),
  );
}

export function reverseContractPayment(
  paymentId: string,
  reason: ReverseReason,
  text: string | null,
): Promise<PaymentResult> {
  return unwrap(
    reversePayment({ path: { paymentId }, body: { reason, text }, throwOnError: false }),
  );
}

/** «Это разные платежи» (D-092): похожий приём — настоящий, причина — в журнал договора. */
export function resolveSimilar(paymentId: string, note: string): Promise<unknown> {
  return unwrap(
    resolveSimilarPayment({ path: { paymentId }, body: { note }, throwOnError: false }),
  );
}

/** «Разобрался» (D-092): приём без сети, который сервер не принял. */
export function resolveRejection(id: string, note: string): Promise<unknown> {
  return unwrap(resolvePaymentRejection({ path: { id }, body: { note }, throwOnError: false }));
}

export function orgMembersQueryOptions() {
  return queryOptions({
    queryKey: ["org", "members"] as const,
    queryFn: ({ signal }) => unwrap(listOrgMembers({ signal, throwOnError: false })),
    staleTime: 5 * 60_000,
  });
}

// ------------------------------------------------------------------ сотрудники (E1.8)

export type Staff = ListStaffResponse;
export type StaffMember = Staff["members"][number];
export type StaffInvite = Staff["invites"][number];
export type StaffRole = SetStaffRoleData["body"]["role"];
export type MyInvite = ListMyInvitesResponse["items"][number];

export const staffKey = ["org", "staff"] as const;
export const myInvitesKey = ["me", "invites"] as const;

export function staffQueryOptions() {
  return queryOptions({
    queryKey: staffKey,
    queryFn: ({ signal }) => unwrap(listStaff({ signal, throwOnError: false })),
  });
}

export function sendStaffInvite(body: InviteStaffData["body"]) {
  return unwrap(inviteStaff({ body, throwOnError: false }));
}

export function revokeInvite(id: string) {
  return unwrap(revokeStaffInvite({ path: { id }, throwOnError: false }));
}

export function changeStaffRole(userId: string, role: StaffRole) {
  return unwrap(setStaffRole({ path: { userId }, body: { role }, throwOnError: false }));
}

export function disableStaffMember(userId: string) {
  return unwrap(disableStaff({ path: { userId }, throwOnError: false }));
}

export function myInvitesQueryOptions() {
  return queryOptions({
    queryKey: myInvitesKey,
    queryFn: ({ signal }) => unwrap(listMyInvites({ signal, throwOnError: false })),
  });
}

export function answerInvite(id: string, accept: boolean) {
  return unwrap(
    accept
      ? acceptInvite({ path: { id }, throwOnError: false })
      : declineInvite({ path: { id }, throwOnError: false }),
  );
}

// ---------------------------------------------------------------- заявки покупателей (D-105, D-122, D-124)

export type OrgRequests = ListOrgProductRequestsResponse;
export type OrgRequest = OrgRequests["items"][number];
export type RequestsFilter = "new" | "all";
export type RequestStatus = OrgRequest["status"];

/** Ключи «Заявок»: живой поток магазина (0048) перечитывает их сам. */
export const requestsKey = ["requests"] as const;

/** Входящие страницами (курсор сервера): «Показать ещё» догружает следующую. */
export function requestsQueryOptions(filter: RequestsFilter) {
  return infiniteQueryOptions({
    queryKey: [...requestsKey, "list", filter] as const,
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      unwrap(
        listOrgProductRequests({
          query: { filter, ...(pageParam ? { cursor: pageParam } : {}) },
          signal,
          throwOnError: false,
        }),
      ),
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** Счётчик новых — у пункта меню «Заявки». */
export function requestsSummaryQueryOptions() {
  return queryOptions({
    queryKey: [...requestsKey, "summary"] as const,
    queryFn: ({ signal }) => unwrap(getOrgProductRequestsSummary({ signal, throwOnError: false })),
  });
}

/** Статус заявки; причина — только у отказа. Повтор того же — тот же ответ (идемпотентно). */
export function setRequestStatus(id: string, status: RequestStatus, reason: string | null = null) {
  return unwrap(
    setOrgProductRequestStatus({ path: { id }, body: { status, reason }, throwOnError: false }),
  );
}

// ------------------------------------------------------------------ SMS-напоминания магазина (E1.7, D-134)

export type OrgReminderSms = GetOrgReminderSmsResponse;

export function orgReminderSmsQueryOptions() {
  return queryOptions({
    queryKey: ["org", "reminder-sms"] as const,
    queryFn: ({ signal }) => unwrap(getOrgReminderSms({ signal, throwOnError: false })),
  });
}

export function saveOrgReminderSms(enabled: boolean) {
  return unwrap(setOrgReminderSms({ body: { enabled }, throwOnError: false }));
}

// ------------------------------------------------------------------ админка: журнал отправок (D-134)

export type AdminNotificationsList = AdminNotificationsResponse;
export type AdminNotificationsFilter = NonNullable<AdminNotificationsData["query"]>;
export type AdminSmsUsage = AdminSmsUsageResponse;

export function adminNotificationsOptions(filter: Omit<AdminNotificationsFilter, "before">) {
  return infiniteQueryOptions({
    queryKey: ["admin", "notifications", filter],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        adminNotifications({
          query: { ...filter, ...(pageParam === null ? {} : { before: pageParam }) },
          signal,
          throwOnError: false,
        }),
      ),
    getNextPageParam: (last: AdminNotificationsList) => last.nextBefore,
  });
}

export function adminSmsUsageOptions(month: string | null) {
  return queryOptions({
    queryKey: ["admin", "sms-usage", month],
    queryFn: ({ signal }) =>
      unwrap(
        adminSmsUsage({ query: month === null ? {} : { month }, signal, throwOnError: false }),
      ),
  });
}

// ------------------------------------------------------------------ Онлайн-оплата (фаза 4, п. 1, D-135)

export type OrgOnlinePay = GetOrgOnlinePayResponse;

export function orgOnlinePayQueryOptions() {
  return queryOptions({
    queryKey: ["org", "online-pay"] as const,
    queryFn: ({ signal }) => unwrap(getOrgOnlinePay({ signal, throwOnError: false })),
  });
}

export function connectOrgOnlinePay(body: {
  provider: "yookassa" | "fake";
  shopId: string;
  secret?: string;
}) {
  return unwrap(setOrgOnlinePay({ body, throwOnError: false }));
}

export function disconnectOrgOnlinePay() {
  return unwrap(disableOrgOnlinePay({ throwOnError: false }));
}
