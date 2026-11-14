// Куда ведёт касание push (D-131): заявка своего вида — /request/:id и
// ?org — магазин заявки; утренняя сводка (D-134) — «Сегодня»; любые другие
// данные push никуда не ведут.
import { businessHref } from "@rasrochka/rules";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function pushHref(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return null;
  const { type, requestId, orgId } = data as Record<string, unknown>;
  if (type === "digest.daily") return businessHref("today");
  if (type !== "application.new" || typeof requestId !== "string" || !UUID.test(requestId)) {
    return null;
  }
  const org = typeof orgId === "string" && UUID.test(orgId) ? `?org=${orgId}` : "";
  return `${businessHref("request", { id: requestId })}${org}`;
}
