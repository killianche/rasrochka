// Карточка (редизайн 10.11.2026, §2.3, §4): белая на сером холсте с мягкой
// тенью, в тёмной — край 1 px. Вложенных карточек нет. CardHead — иконка-плитка
// 36 на surface-2, заголовок, одна тихая строка и «›», если вся шапка — ссылка
// (карточка узнаётся без чтения: «Касса за день», «Придёт по графику»).
import { t } from "@rasrochka/texts";
import { Link } from "@tanstack/react-router";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ChevronRight, type LucideIcon } from "./icons";

export function Card({
  as: Tag = "section",
  pad = true,
  className,
  ...props
}: ComponentProps<"section"> & { as?: "section" | "div" | "ul" | "li"; pad?: boolean }) {
  const Comp = Tag as "section";
  return <Comp className={cn("card min-w-0", pad && "p-lg", className)} {...props} />;
}

export function CardHead({
  icon: Glyph,
  title,
  sub,
  to,
  search,
  titleId,
  tone = "neutral",
  after,
}: {
  icon?: LucideIcon;
  title: ReactNode;
  sub?: ReactNode;
  /** Вся шапка — ссылка на подробности. */
  to?: string;
  search?: Record<string, unknown>;
  titleId?: string;
  tone?: "neutral" | "danger";
  /** Справа перед «›»: чип, счётчик. */
  after?: ReactNode;
}) {
  const body = (
    <>
      {Glyph ? (
        <span
          className={cn(
            "grid size-icon-button max-w-avatar-cap max-h-avatar-cap shrink-0 place-items-center",
            tone === "danger"
              ? "rounded-full bg-danger-soft text-danger"
              : "rounded-md bg-surface-2 text-ink",
          )}
        >
          <Glyph className="size-icon-md" aria-hidden="true" />
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <h2 id={titleId} className="min-w-0 text-heading wrap-break-word">
          {title}
        </h2>
        {sub ? <span className="text-small text-mute tabular">{sub}</span> : null}
      </span>
      {after}
      {to ? (
        <>
          <span className="sr-only">{t.common.details}</span>
          <ChevronRight className="size-icon-md shrink-0 text-mute" aria-hidden="true" />
        </>
      ) : null}
    </>
  );
  const className = "flex min-w-0 flex-wrap items-center gap-x-md gap-y-xs";
  return to ? (
    <Link
      to={to}
      {...(search ? { search: search as never } : {})}
      className={cn(
        className,
        "-m-xs rounded-md p-xs outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand",
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** Заголовок раздела над карточкой: 28 сверху, 12 снизу; счётчик бейджем. */
export function SectionTitle({
  id,
  children,
  count,
  live = false,
  after,
}: {
  id?: string;
  children: ReactNode;
  count?: ReactNode;
  /** «Живой» раздел (Ждём сегодня): пульсирующая точка бренда. */
  live?: boolean;
  after?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-sm gap-y-xxs px-xxs">
      {live ? (
        <span
          aria-hidden="true"
          className="live-dot size-dot-legend shrink-0 rounded-full bg-brand"
        />
      ) : null}
      <h2 id={id} className="min-w-0 text-heading wrap-break-word">
        {children}
      </h2>
      {count}
      {after ? <span className="ml-auto flex items-center">{after}</span> : null}
    </div>
  );
}
