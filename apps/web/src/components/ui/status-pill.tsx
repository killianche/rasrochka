// Пилюля статуса (цикл 12): цвет + иконка + слово, никогда не только цвет.
// Тон и иконка — одна таблица STATUS_LOOK (packages/rules), подпись — t.status
// (packages/texts), цвета — общие тона ленты платежей и букв клиента: оплачен
// = А, частично = Б, просрочен = В. Тот же вид в приложениях — ui-native
// StatusPill. При смене статуса пилюля проявляется за 180 мс (pill-in), при
// уменьшении движения — сразу.
import { type StatusKind, type StatusOf, type StatusTone, statusLook } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { Icon } from "./icon";
import type { ICON_BY_NAME } from "./icons";

const TONE: Record<StatusTone, { pill: string; mark: string }> = {
  good: { pill: "bg-tone-good-soft text-tone-good-ink", mark: "text-tone-good" },
  warning: { pill: "bg-tone-warning-soft text-tone-warning-ink", mark: "text-tone-warning" },
  danger: { pill: "bg-tone-danger-soft text-tone-danger-ink", mark: "text-tone-danger" },
  neutral: { pill: "bg-tone-neutral-soft text-tone-neutral-ink", mark: "text-tone-neutral" },
  pending: { pill: "bg-tone-pending-soft text-tone-pending-ink", mark: "text-tone-pending" },
  down: { pill: "bg-tone-down-soft text-tone-down-ink", mark: "text-tone-down" },
};

const LABELS: { [K in StatusKind]: Record<StatusOf<K>, string> } = {
  contract: t.status.contract,
  installment: t.status.installment,
  payment: t.status.payment,
  org: t.status.org,
  schedule: t.status.schedule,
  guarantor: t.status.guarantor,
  request: t.status.request,
};

/** Подпись статуса из каталога — для строк, где пилюля не нужна (диктор, выгрузка). */
export function statusLabel<K extends StatusKind>(kind: K, status: StatusOf<K>): string {
  return (LABELS[kind] as Record<string, string>)[status] as string;
}

export function StatusPill<K extends StatusKind>({
  kind,
  status,
  label,
  className,
}: {
  kind: K;
  status: StatusOf<K>;
  /** Точнее статуса: «Просрочка 15 000 ₽ · 40 дней». */
  label?: string;
  className?: string;
}) {
  const look = statusLook(kind, status);
  const tone = TONE[look.tone];
  // Проявление — только при смене статуса, не при первом показе экрана.
  const first = useRef(`${kind}:${status}`);
  const changed = first.current !== `${kind}:${status}`;
  return (
    <span
      key={`${kind}:${status}`}
      data-status={status}
      className={cn(
        "inline-flex max-w-full items-center gap-xxs rounded-full py-xxs pr-md pl-sm text-caption",
        tone.pill,
        changed && "pill-in",
        className,
      )}
    >
      <Icon name={look.icon as keyof typeof ICON_BY_NAME} size="sm" className={tone.mark} />
      <span className="min-w-0">{label ?? statusLabel(kind, status)}</span>
    </span>
  );
}
