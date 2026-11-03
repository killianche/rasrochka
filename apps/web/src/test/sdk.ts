// Ответы SDK Hey API для моков: успех, ошибка сервера, обрыв сети.
// Тип Promise<never> подходит любой функции SDK в mockReturnValue.

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

export function sdkOk(data: unknown, status = 200): Promise<never> {
  return Promise.resolve({
    data,
    error: undefined,
    response: json(data, status),
  }) as Promise<never>;
}

export function sdkFail(
  status: number,
  code: string,
  message: string,
  extra: { details?: unknown; headers?: Record<string, string> } = {},
): Promise<never> {
  const error = {
    error: { code, message, ...(extra.details === undefined ? {} : { details: extra.details }) },
  };
  return Promise.resolve({
    data: undefined,
    error,
    response: json(error, status, extra.headers),
  }) as Promise<never>;
}

/** fetch не дошёл до сервера: Hey API кладёт TypeError в error, response нет. */
export function sdkOffline(): Promise<never> {
  return Promise.resolve({
    data: undefined,
    error: new TypeError("Failed to fetch"),
    response: undefined,
  }) as Promise<never>;
}

/** Ответ прокси без тела (сервер API не запущен): 502/504. */
export function sdkProxyDown(status = 502): Promise<never> {
  return Promise.resolve({
    data: undefined,
    error: {},
    response: new Response("", { status }),
  }) as Promise<never>;
}
