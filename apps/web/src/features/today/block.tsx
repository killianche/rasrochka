// Блок «Сегодня»: заголовок с числом, подсказка и список строк на поверхности.
// limit — первые строки и «Показать все · N» на месте (components/show-more.tsx).
import type { ReactNode } from "react";
import { Children, useId } from "react";
import { ShowMoreButton, useShowMore } from "@/components/show-more";

export function Block({
  title,
  count,
  hint,
  footer,
  limit,
  children,
}: {
  title: string;
  count?: number;
  /** Одна строка под заголовком: почему такой порядок, что значат суммы. */
  hint?: string;
  footer?: ReactNode;
  /** Сколько строк видно сразу; без предела — все. */
  limit?: number;
  children: ReactNode;
}) {
  const id = useId();
  const rows = Children.toArray(children);
  const more = useShowMore(rows, limit ?? rows.length);
  return (
    <section aria-labelledby={id} className="flex flex-col gap-md">
      <div className="flex flex-col gap-xxs">
        <h2 id={id} className="text-heading">
          {title}
          {count === undefined ? null : <span className="text-mute tabular"> · {count}</span>}
        </h2>
        {hint ? <p className="text-small text-mute">{hint}</p> : null}
      </div>
      <ul id={`${id}-list`} className="flex flex-col overflow-hidden rounded-lg bg-surface">
        {more.visible}
      </ul>
      {more.hidden > 0 ? (
        <ShowMoreButton
          open={more.open}
          total={rows.length}
          controls={`${id}-list`}
          onToggle={more.toggle}
          className="-mt-xs"
        />
      ) : null}
      {footer}
    </section>
  );
}
