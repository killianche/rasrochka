// Ошибки обращения к API в одном виде для экранов: экран ветвится по `kind`,
// показывает `message` (его пишет сервер для человека, docs/12 §1) или свой
// текст для сети и недоступного сервера.

export type FailureKind =
  /** Запрос не дошёл: нет сети. */
  | "offline"
  /** Сервер не отвечает или отвечает 5xx. */
  | "unavailable"
  /** 429: слишком часто, `retryAfterSec` — через сколько можно снова. */
  | "rate_limited"
  /** 401: нужен вход заново. */
  | "unauthorized"
  /** 4xx с кодом и сообщением сервера: неверный код, нет прав и т. п. */
  | "rejected"
  /** Функции на сервере ещё нет (например, проверка TOTP в фазе 0). */
  | "unsupported";

export interface FailureInit {
  kind: FailureKind;
  message: string;
  status?: number;
  code?: string;
  details?: unknown;
  retryAfterSec?: number | null;
}

export class ApiFailure extends Error {
  override name = "ApiFailure";
  readonly kind: FailureKind;
  readonly status: number | null;
  readonly code: string | null;
  readonly details: unknown;
  readonly retryAfterSec: number | null;

  constructor(init: FailureInit) {
    super(init.message);
    this.kind = init.kind;
    this.status = init.status ?? null;
    this.code = init.code ?? null;
    this.details = init.details;
    this.retryAfterSec = init.retryAfterSec ?? null;
  }
}

export const OFFLINE_MESSAGE = "Нет связи. Проверьте интернет и повторите";
export const UNAVAILABLE_MESSAGE = "Сервер недоступен. Попробуйте через минуту";
const FALLBACK_MESSAGE = "Запрос не выполнен. Повторите";

/** Retry-After: секунды или дата HTTP. Секунды до повтора (≥ 1) или null. */
export function parseRetryAfter(header: string | null, now: number = Date.now()): number | null {
  if (header === null) return null;
  const value = header.trim();
  if (/^\d+$/.test(value)) return Number(value);
  const at = Date.parse(value);
  if (Number.isNaN(at)) return null;
  return Math.max(1, Math.ceil((at - now) / 1000));
}

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

function isErrorBody(body: unknown): body is ErrorBody {
  if (typeof body !== "object" || body === null || !("error" in body)) return false;
  const error = (body as { error: unknown }).error;
  return (
    typeof error === "object" &&
    error !== null &&
    typeof (error as { code?: unknown }).code === "string" &&
    typeof (error as { message?: unknown }).message === "string"
  );
}

/** Неуспешный ответ сервера (или прокси перед ним) → ApiFailure. */
export function failureFromResponse(response: Response, body: unknown): ApiFailure {
  const status = response.status;
  const parsed = isErrorBody(body) ? body.error : null;
  const common = {
    status,
    ...(parsed ? { code: parsed.code, details: parsed.details } : {}),
  };
  if (status >= 500) {
    return new ApiFailure({ ...common, kind: "unavailable", message: UNAVAILABLE_MESSAGE });
  }
  const message = parsed?.message ?? FALLBACK_MESSAGE;
  if (status === 429) {
    return new ApiFailure({
      ...common,
      kind: "rate_limited",
      message,
      retryAfterSec: parseRetryAfter(response.headers.get("retry-after")),
    });
  }
  if (status === 401) return new ApiFailure({ ...common, kind: "unauthorized", message });
  return new ApiFailure({ ...common, kind: "rejected", message });
}

/** Исключение из fetch или из нашего кода → ApiFailure. */
export function failureFromThrown(error: unknown): ApiFailure {
  if (error instanceof ApiFailure) return error;
  // fetch бросает TypeError, когда запрос не ушёл: нет сети, DNS, обрыв.
  if (error instanceof TypeError)
    return new ApiFailure({ kind: "offline", message: OFFLINE_MESSAGE });
  // Клиент проверил запрос по схеме API и не отправил его: это не «сервер
  // недоступен» — так человек ждал бы впустую.
  if (error instanceof Error && error.name === "ZodError") {
    return new ApiFailure({
      kind: "rejected",
      message: "Данные не подошли. Проверьте введённое и повторите",
    });
  }
  return new ApiFailure({ kind: "unavailable", message: UNAVAILABLE_MESSAGE });
}
