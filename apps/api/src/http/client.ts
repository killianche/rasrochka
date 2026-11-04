// Маршруты приложения покупателя (/v1/me/contracts…, E1.6): зовёт только
// вход из приложения покупателя (surface client). Сотрудник магазина и админ
// получают отказ до разбора тела — как матрица прав для /v1/org (permissions.ts).
// Чей договор — решают функции базы по app_person(): чужой и несуществующий
// отвечают одинаково 404 (разбор 2026-11-04-client-app-and-isolation, угол 1).

import { t } from "@rasrochka/texts";
import type { FastifyRequest } from "fastify";
import { authOf } from "../auth/authenticate";
import { ApiError } from "./errors";

/** Хук onRequest: после authenticate. */
export async function requireClient(request: FastifyRequest): Promise<void> {
  if (authOf(request).surface !== "client") {
    throw new ApiError(403, "auth.client_only", t.api.client.only);
  }
}

/**
 * Рассрочки и «я оплатил» — только после подтверждения личности на этом
 * входе (D-079): номер мог сменить владельца. Хук — после requireClient.
 */
export async function requireIdentity(request: FastifyRequest): Promise<void> {
  if (!authOf(request).identityVerified) {
    throw new ApiError(403, "client.identity_required", t.api.client.identityRequired);
  }
}

/** Чужой или несуществующий договор покупателя. */
export const clientContractNotFound = () =>
  new ApiError(404, "contract.not_found", t.api.client.contractNotFound);
