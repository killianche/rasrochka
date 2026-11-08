// Плитка с мини-графиком (цикл 11, обзор админки — как Stripe Home): число
// крупно, изменение к прошлой неделе, мини-график всего ряда. Логика —
// packages/core statTile; мало данных — текст той же высоты, а не график из
// нулей (ошибка Khyro). Касание — ссылка на список с фильтром, если она есть.
import { statTile } from "@rasrochka/core";
import type { IconName } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { ChevronRight } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { changeText } from "./sparkline";

const W = 100;
const H = 24;

export function StatTile({
  title,
  series,
  format,
  to,
  search,
  note,
  icon,
}: {
  title: string;
  /** По неделям, последняя — текущая. */
  series: readonly number[];
  format: (value: number) => string;
  /** Куда ведёт касание: список с фильтром. */
  to?: string;
  search?: Record<string, string>;
  /** Строка под числом вместо изменения (например, «из 12 наступивших»). */
  note?: ReactNode;
  /** Знак у заголовка (цикл 13) — из общей карты ADMIN_TILE_ICON. */
  icon?: IconName;
}) {
  const tile = statTile(series, W, H);
  const change = changeText(tile.change, "week");
  const body = (
    <>
      <div className="flex items-center justify-between gap-sm">
        <h3 className="flex min-w-0 items-center gap-sm text-small-strong text-mute">
          {icon ? (
            <span className="grid size-touch shrink-0 place-items-center rounded-full bg-canvas text-brand">
              <Icon name={icon} size="md" />
            </span>
          ) : null}
          {title}
        </h3>
        {to ? (
          <ChevronRight className="size-icon-md shrink-0 text-mute" aria-hidden="true" />
        ) : null}
      </div>
      <p className="text-title tabular">{format(tile.value)}</p>
      <p
        className={cn(
          "min-h-(--line-height-small) text-small tabular",
          tile.change.kind === "up" ? "text-tone-good-ink" : "text-mute",
        )}
      >
        {note ?? change ?? " "}
      </p>
      {tile.enoughData ? (
        <svg
          viewBox={`-2 -2 ${W + 4} ${H + 4}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className="h-tile-spark w-full overflow-visible"
        >
          <path
            d={tile.spark.path}
            className="spark-draw fill-none stroke-tone-good"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <p className="flex h-tile-spark items-center text-caption text-mute">
          {t.visual.tile.fewData}
        </p>
      )}
    </>
  );
  const className = "flex min-w-0 flex-col gap-xxs rounded-lg bg-surface p-lg";
  const label = t.visual.tile.label(title, format(tile.value), change ?? "");
  return to ? (
    <Link
      to={to}
      search={search}
      aria-label={label}
      className={cn(
        className,
        "transition-colors hover:bg-surface-pressed focus-visible:ring-2 focus-visible:ring-brand outline-none",
      )}
    >
      {body}
    </Link>
  ) : (
    <section aria-label={label} className={className}>
      {body}
    </section>
  );
}
