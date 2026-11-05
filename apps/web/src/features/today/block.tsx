// Блок «Сегодня»: заголовок с числом, подсказка и список строк на поверхности.
import type { ReactNode } from "react";
import { useId } from "react";

export function Block({
  title,
  count,
  hint,
  footer,
  children,
}: {
  title: string;
  count?: number;
  /** Одна строка под заголовком: почему такой порядок, что значат суммы. */
  hint?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-md">
      <div className="flex flex-col gap-xxs">
        <h2 id={id} className="text-heading">
          {title}
          {count === undefined ? null : <span className="text-mute tabular"> · {count}</span>}
        </h2>
        {hint ? <p className="text-small text-mute">{hint}</p> : null}
      </div>
      <ul className="flex flex-col overflow-hidden rounded-lg bg-surface">{children}</ul>
      {footer}
    </section>
  );
}
