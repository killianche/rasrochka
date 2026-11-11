// Блок «Сегодня»: заголовок раздела со счётчиком-бейджем, подсказка и список
// строк в карточке (редизайн 10.11.2026: List, разделитель после аватара).
// limit — первые строки и «Показать все · N» на месте (components/show-more.tsx).
import type { ReactNode } from "react";
import { Children, useId } from "react";
import { ShowMoreButton, useShowMore } from "@/components/show-more";
import { SectionTitle } from "@/components/ui/card";
import { Count } from "@/components/ui/count";
import { List } from "@/components/ui/list-row";

export function Block({
  title,
  count,
  countTone = "neutral",
  hint,
  after,
  live = false,
  footer,
  limit,
  children,
}: {
  title: string;
  count?: number;
  countTone?: "neutral" | "danger";
  /** Одна строка под заголовком: что делать (проверки). */
  hint?: string;
  /** Справа в строке заголовка: сортировка. */
  after?: ReactNode;
  /** «Живой» раздел — пульсирующая точка (Ждём сегодня). */
  live?: boolean;
  footer?: ReactNode;
  /** Сколько строк видно сразу; без предела — все. */
  limit?: number;
  children: ReactNode;
}) {
  const id = useId();
  const rows = Children.toArray(children);
  const more = useShowMore(rows, limit ?? rows.length);
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-md">
      <div className="flex flex-col gap-xxs">
        <SectionTitle
          id={id}
          live={live}
          after={after}
          count={
            count === undefined ? null : (
              <span aria-hidden="true">
                <Count value={count} tone={countTone} />
              </span>
            )
          }
        >
          {title}
          {/* Диктор слышит «С кого начинать · 5», как раньше; глазу — бейдж. */}
          {count === undefined ? null : <span className="sr-only"> · {count}</span>}
        </SectionTitle>
        {hint ? <p className="px-xxs text-small text-mute">{hint}</p> : null}
      </div>
      <List id={`${id}-list`}>{more.visible}</List>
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
