// Флаг витрины «Товары» (E3.11, D-130): выключена в окружении —
// маршруты витрины отвечают 404 «marketplace.off», как будто их нет.
import { t } from "@rasrochka/texts";
import type { onRequestHookHandler } from "fastify";
import { ApiError } from "./errors";

export const marketplaceOff = () =>
  new ApiError(404, "marketplace.off", t.api.catalog.marketplaceOff);

/** Хук: витрина выключена — 404 до входа и чтения базы. */
export function requireMarketplace(enabled: boolean): onRequestHookHandler {
  return async () => {
    if (!enabled) throw marketplaceOff();
  };
}
