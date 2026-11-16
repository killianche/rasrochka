// Строка списка (редизайн 10.11.2026, §2.1, §4): аватар · имя · товар · один факт
// («⚠ 40 дней», «Платёж 10 декабря») · сумма справа · одно круглое действие.
// Высота одна (72), две строки текста максимум; разделитель начинается после
// аватара (List). С крупным шрифтом строка переносится: сумма и действие уходят
// под имя, вбок экран не едет. Строки поднимаются ступенькой 40 мс (row-rise).
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CircleCheck, type LucideIcon, TriangleAlert } from "./icons";

/** Карточка-список: строки с разделителем после аватара (inset — с кольцом шире). */
export function List({
  id,
  className,
  inset = "avatar",
  children,
}: {
  id?: string;
  className?: string;
  inset?: "avatar" | "ring" | "none";
  children: ReactNode;
}) {
  return (
    <ul
      id={id}
      className={cn(
        "card list-rows flex min-w-0 flex-col overflow-hidden",
        inset === "ring" && "[--row-inset:var(--size-avatar-ring)]",
        inset === "none" && "[--row-left:0]",
        className,
      )}
    >
      {children}
    </ul>
  );
}

type LinkTarget = { to: string; params?: Record<string, string>; search?: Record<string, unknown> };

export function ListRow({
  link,
  onClick,
  leading,
  title,
  sub,
  fact,
  meter,
  amount,
  amountMute = false,
  action,
  step = 0,
  label,
  className,
}: {
  /** Вся строка, кроме действия, — ссылка. */
  link?: LinkTarget;
  /** …или кнопка (выбор в листе). */
  onClick?: () => void;
  leading?: ReactNode;
  title: ReactNode;
  /** Тихая строка под именем — товар договора (components/ui/contract-brief). */
  sub?: ReactNode;
  /** Один факт второй строкой. */
  fact?: ReactNode;
  /** Отрезки по платежам: на ПК — колонкой перед суммой, на телефоне — снизу. */
  meter?: ReactNode;
  amount?: ReactNode;
  /** Сумма тише (закрытый договор). */
  amountMute?: boolean;
  /** Одно круглое действие справа (вне ссылки). */
  action?: ReactNode;
  /** Номер строки — для ступеньки появления. */
  step?: number;
  /** Подпись ссылки для диктора, если видимого текста мало. */
  label?: string;
  className?: string;
}) {
  const body = (
    <>
      {leading}
      <span className="flex min-w-0 grow basis-20 flex-col">
        <span className="text-body-strong wrap-anywhere">{title}</span>
        {sub}
        {fact ? (
          <span className="flex min-w-0 flex-wrap items-center gap-x-sm gap-y-xxs text-small text-mute">
            {fact}
          </span>
        ) : null}
      </span>
      {meter ? (
        <span className="order-last min-w-0 basis-full pl-[calc(var(--row-inset)+var(--space-md))] sm:order-none sm:w-48 sm:flex-none sm:basis-auto sm:pl-0">
          {meter}
        </span>
      ) : null}
      {amount !== undefined ? (
        <span
          className={cn(
            "ml-auto whitespace-nowrap text-right tabular",
            // Со шкалой — колонка суммы одной ширины: отрезки стоят ровно при любой сумме.
            meter && "sm:min-w-32",
            amountMute ? "text-body text-mute" : "text-body-strong",
          )}
        >
          {amount}
        </span>
      ) : null}
    </>
  );
  const inner =
    "flex min-w-0 grow basis-40 flex-wrap items-center gap-x-md gap-y-xs rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand";
  return (
    <li
      className={cn(
        "row-rise relative flex min-h-row-lg flex-wrap items-center gap-x-md gap-y-xs px-lg py-md",
        (link || onClick) && "has-[a:hover]:bg-surface-2 has-[button.row-main:hover]:bg-surface-2",
        className,
      )}
      style={{ ["--row" as string]: Math.min(step, 10) }}
    >
      {link ? (
        <Link
          to={link.to}
          {...(link.params ? { params: link.params as never } : {})}
          {...(link.search ? { search: link.search as never } : {})}
          {...(label ? { "aria-label": label } : {})}
          className={inner}
        >
          {body}
        </Link>
      ) : onClick ? (
        <button
          type="button"
          onClick={onClick}
          {...(label ? { "aria-label": label } : {})}
          className={cn("row-main cursor-pointer text-left", inner)}
        >
          {body}
        </button>
      ) : (
        <span className={inner}>{body}</span>
      )}
      {action ? <span className="ml-auto flex shrink-0 items-center gap-xs">{action}</span> : null}
    </li>
  );
}

/** Факт строки со знаком: «⚠ 40 дней» (danger), «✓ Погашена» (good), «🔔 напомнили» (mute). */
export function Fact({
  tone = "mute",
  icon,
  children,
}: {
  tone?: "danger" | "good" | "mute" | "warning";
  icon?: LucideIcon | null;
  children: ReactNode;
}) {
  const Glyph =
    icon === null
      ? null
      : (icon ?? (tone === "danger" ? TriangleAlert : tone === "good" ? CircleCheck : null));
  const toneClass = cn(
    tone === "danger" && "text-small-strong text-danger-ink",
    tone === "good" && "text-small-strong text-tone-good-ink",
    tone === "warning" && "text-small-strong text-tone-warning-ink",
    tone === "mute" && "text-small text-mute",
  );
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-xxs tabular", toneClass)}>
      {Glyph ? (
        <Glyph
          className={cn(
            "size-icon-sm shrink-0",
            tone === "danger" && "text-danger",
            tone === "good" && "text-tone-good",
          )}
          aria-hidden="true"
        />
      ) : null}
      <span className={cn("min-w-0", toneClass)}>{children}</span>
    </span>
  );
}
