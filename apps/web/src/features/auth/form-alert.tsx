// Сообщение формы входа: знак + текст (не только цвет, 09 §1), спокойный тон.
import { t } from "@rasrochka/texts";
import type { ReactNode } from "react";
import { ApiFailure } from "@/api/errors";
import { CircleAlert, Info } from "@/components/ui/icons";
import { formatWait } from "@/lib/countdown";
import { cn } from "@/lib/utils";

export function FormAlert({
  children,
  tone = "danger",
  live = true,
}: {
  children: ReactNode;
  tone?: "danger" | "info";
  /**
   * Объявлять ли сразу (role alert/status). Ошибка у поля — нет: её читают
   * вместе с полем через aria-describedby, а фокус переходит к полю.
   */
  live?: boolean;
}) {
  const Icon = tone === "danger" ? CircleAlert : Info;
  const role = tone === "danger" ? "alert" : "status";
  return (
    <div
      {...(live ? { role } : {})}
      className={cn(
        "flex items-start gap-sm text-small",
        tone === "danger" ? "text-danger-ink" : "text-mute",
      )}
    >
      <span className="flex h-(--line-height-small) shrink-0 items-center">
        <Icon
          className={cn("size-icon-sm", tone === "danger" ? "text-danger" : "text-mute")}
          aria-hidden="true"
        />
      </span>
      <span>{children}</span>
    </div>
  );
}

function attemptsLeft(details: unknown): number | null {
  if (typeof details !== "object" || details === null) return null;
  const value = (details as { attemptsLeft?: unknown }).attemptsLeft;
  return typeof value === "number" ? value : null;
}

/**
 * Текст ошибки входа. 429 — отсчёт до повтора (пока он идёт); неверный код —
 * сообщение сервера и сколько попыток осталось; остальное — как сказал сервер.
 */
export function failureText(error: unknown, secondsLeft: number): string | null {
  if (!(error instanceof ApiFailure)) return error ? t.common.somethingWrongRetry : null;
  if (error.kind === "rate_limited") {
    return secondsLeft > 0 ? t.auth.failure.tooMany(formatWait(secondsLeft)) : null;
  }
  const left = error.code === "auth.code_invalid" ? attemptsLeft(error.details) : null;
  return left === null ? error.message : t.auth.failure.attemptsLeft(error.message, left);
}
