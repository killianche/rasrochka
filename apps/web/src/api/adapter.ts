// Единственный модуль веба, который знает про сгенерированный клиент
// @rasrochka/api-client (Hey API). Экраны зовут функции отсюда и получают
// предметные типы и ApiFailure; ручных fetch к нашему API в вебе нет.
//
// SDK вызывается с throwOnError: false: так в ответе остаётся Response, и
// ошибку можно разобрать по статусу и Retry-After (generated queryOptions
// бросают только тело ошибки). Ключи кэша — сгенерированные (getMeQueryKey).
import {
  configureApiClient,
  createTariff,
  type GetMeResponse,
  type GetTariffResponse,
  getMe,
  getMeQueryKey,
  getTariff,
  getTariffQueryKey,
  listTariffs,
  listTariffsQueryKey,
  logout,
  type RegisterOrgData,
  refreshSession,
  registerOrg,
  type StartOtpResponse,
  startOtp,
  switchOrg,
  type UpdateTariffData,
  updateTariff,
  verifyOtp,
} from "@rasrochka/api-client";
import { queryOptions } from "@tanstack/react-query";
import {
  type ActiveOrg,
  type OrgRole,
  PLATFORM_ROLES,
  type PlatformRole,
  type Viewer,
} from "@/access/sections";
import { ApiFailure, failureFromResponse, failureFromThrown } from "./errors";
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

let refreshing: Promise<string | null> | null = null;

/** Обновить access по refresh. null — сессии нет или она отозвана (тогда выходим). */
export function refreshAccess(): Promise<string | null> {
  refreshing ??= (async () => {
    const refreshToken = session.refreshToken();
    if (refreshToken === null) return null;
    const orgId = session.orgId();
    try {
      const tokens = await unwrap(
        refreshSession({
          body: { refreshToken, ...(orgId === null ? {} : { orgId }) },
          throwOnError: false,
        }),
      );
      session.signIn(tokens);
      return tokens.accessToken;
    } catch (error) {
      // Без сети сессию не трогаем — вернётся связь, обновим снова.
      if (
        error instanceof ApiFailure &&
        (error.kind === "offline" || error.kind === "unavailable")
      ) {
        return null;
      }
      session.signOut();
      return null;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/**
 * Access для запроса с Bearer. После перезагрузки вкладки access в памяти нет —
 * сначала обновляем его по refresh, а не ждём 401 на первом запросе.
 */
export async function accessTokenForRequest(): Promise<string | null> {
  return session.accessToken() ?? (session.hasSession() ? refreshAccess() : null);
}

/** Адрес API: VITE_API_URL или тот же источник (в разработке /v1 проксирует Vite). */
export function setupApiClient(baseUrl: string = import.meta.env.VITE_API_URL ?? location.origin) {
  configureApiClient({
    baseUrl,
    getAccessToken: accessTokenForRequest,
    refreshAccessToken: refreshAccess,
  });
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

/**
 * Второй фактор админов (TOTP, docs/10 §4.2). Серверной части в фазе 0 нет:
 * экран есть и включается флагом из /v1/me, а проверка честно отвечает «пока нет».
 */
export async function confirmTotp(_code: string): Promise<never> {
  throw new ApiFailure({
    kind: "unsupported",
    message: "Проверка кода из приложения пока не подключена на сервере",
  });
}

export async function signOut(): Promise<void> {
  const refreshToken = session.refreshToken();
  session.signOut();
  if (refreshToken === null) return;
  // Выходим локально в любом случае; отзыв на сервере — по возможности.
  await unwrap(logout({ body: { refreshToken }, throwOnError: false })).catch(() => undefined);
}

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

export interface OrgMembership {
  orgId: string;
  name: string;
  role: OrgRole;
  status: "pending" | "active" | "suspended" | "blocked";
}

export interface Me extends Viewer {
  userId: string;
  phone: string;
  displayName: string | null;
  orgs: OrgMembership[];
  /**
   * Нужен второй фактор (TOTP). В схеме /v1/me фазы 0 поля нет — тогда шаг
   * пропускается; появится `totpRequired: true` — экран включится сам.
   */
  totpRequired: boolean;
}

function platformRoleOf(raw: unknown): PlatformRole | null {
  return PLATFORM_ROLES.find((role) => role === raw) ?? null;
}

/**
 * Ответ /v1/me → профиль. Роль платформы (users.platform_role) и флаг TOTP
 * схема пока не отдаёт: читаем их, если сервер начнёт присылать, иначе — нет.
 */
export function toMe(data: GetMeResponse): Me {
  const extra = data as GetMeResponse & {
    platformRole?: unknown;
    totpRequired?: unknown;
    user: { platformRole?: unknown };
  };
  const orgs: OrgMembership[] = data.orgs.map((org) => ({
    orgId: org.id,
    name: org.name,
    role: org.role,
    status: org.status,
  }));
  const current = data.org;
  const activeOrg: ActiveOrg | null = current
    ? {
        orgId: current.id,
        role: current.role,
        name: orgs.find((org) => org.orgId === current.id)?.name ?? "Магазин",
      }
    : null;
  return {
    userId: data.user.id,
    phone: data.user.phone,
    displayName: data.user.displayName,
    platformRole: platformRoleOf(extra.user.platformRole ?? extra.platformRole),
    totpRequired: extra.totpRequired === true,
    orgs,
    activeOrg,
  };
}

export function meQueryOptions() {
  return queryOptions({
    queryKey: getMeQueryKey(),
    queryFn: async ({ signal }) => toMe(await unwrap(getMe({ signal, throwOnError: false }))),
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
