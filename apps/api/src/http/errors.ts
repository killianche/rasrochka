// Ошибки API в одном формате (docs/12-api.md §1):
//   { error: { code: 'payment.exceeds_remaining', message: 'Сумма больше остатка', details } }
// code стабилен — по нему ветвятся клиенты; message — для показа человеку.
// Наружу не уходят ни стек, ни текст исключения, ни ошибки базы.
import { type ErrorResponse, errorResponseSchema } from "@rasrochka/contracts";
import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";

export { type ErrorResponse, errorResponseSchema };

/** Ожидаемая ошибка предметной области: маршрут бросает её, клиент получает как есть. */
export class ApiError extends Error {
  override name = "ApiError";
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    /** Заголовки ответа, например Retry-After у 429. */
    readonly headers?: Record<string, string>,
  ) {
    super(message);
  }
}

function body(code: string, message: string, details?: unknown): ErrorResponse {
  return { error: details === undefined ? { code, message } : { code, message, details } };
}

/** Встроенные отказы Fastify (тело, формат, размер) — в наши коды. */
const CLIENT_ERRORS: Record<number, [code: string, message: string]> = {
  400: ["request.invalid", "Неверные данные запроса"],
  413: ["request.too_large", "Слишком большой запрос"],
  415: ["request.unsupported_media_type", "Неподдерживаемый формат запроса"],
  429: ["request.rate_limited", "Слишком много запросов, попробуйте позже"],
};

export function errorHandler(error: FastifyError, request: FastifyRequest, reply: FastifyReply) {
  // `throw null`, `throw "текст"` — не Error: без этой проверки обработчик падал бы сам,
  // а Fastify отдал бы свой формат с внутренним текстом.
  if (!((error as unknown) instanceof Error)) {
    request.log.error({ err: error }, "брошено не Error");
    return reply.code(500).send(body("internal", "Внутренняя ошибка сервера"));
  }
  if (error instanceof ApiError) {
    if (error.statusCode >= 500) request.log.warn({ err: error }, "ошибка API");
    if (error.headers) reply.headers(error.headers);
    return reply.code(error.statusCode).send(body(error.code, error.message, error.details));
  }
  if (error.validation) {
    const context = error.validationContext ?? "request";
    const details = error.validation.map((issue) => ({
      field: [context, ...issue.instancePath.split("/").filter(Boolean)].join("."),
      message: issue.message ?? "неверное значение",
    }));
    return reply.code(400).send(body("request.invalid", "Неверные данные запроса", details));
  }
  const status = error.statusCode ?? 500;
  if (status >= 400 && status < 500) {
    const [code, message] = CLIENT_ERRORS[status] ?? ["request.rejected", "Запрос отклонён"];
    return reply.code(status).send(body(code, message));
  }
  request.log.error({ err: error }, "необработанная ошибка");
  return reply.code(500).send(body("internal", "Внутренняя ошибка сервера"));
}

export function notFoundHandler(_request: FastifyRequest, reply: FastifyReply) {
  return reply.code(404).send(body("route.not_found", "Такого адреса в API нет"));
}
