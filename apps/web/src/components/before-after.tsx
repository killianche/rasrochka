// «Было / станет» (операции над договором, E1.9): две колонки, когда самому блоку
// хватает ширины (контейнерный запрос — в узкой колонке ПК тоже одна под другой),
// иначе одна под другой; итог одной фразой крупно под ними (Verdict). Цвет
// «успех» — только когда долг уменьшился или не изменился: это и есть итог.

import type * as React from "react";
import { CheckCircle2 } from "@/components/ui/icons";

export function BeforeAfter({
  beforeTitle,
  afterTitle,
  before,
  after,
}: {
  beforeTitle: string;
  afterTitle: string;
  before: React.ReactNode;
  after: React.ReactNode;
}) {
  return (
    <div className="@container">
      <div className="grid gap-md @xl:grid-cols-2">
        <section className="flex min-w-0 flex-col gap-sm rounded-lg bg-surface p-lg">
          <h3 className="text-body-strong text-mute">{beforeTitle}</h3>
          {before}
        </section>
        <section className="flex min-w-0 flex-col gap-sm rounded-lg bg-surface p-lg ring-1 ring-brand">
          <h3 className="text-body-strong">{afterTitle}</h3>
          {after}
        </section>
      </div>
    </div>
  );
}

/** Итог крупно: «Сумма долга не изменилась: 25 268 ₽» / «Долг уменьшится на 2 000 ₽». */
export function Verdict({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <div role="status" className="flex items-start gap-md rounded-lg bg-brand-soft p-lg">
      <CheckCircle2 className="mt-xxs size-icon-lg shrink-0 text-brand" aria-hidden="true" />
      <div className="flex flex-col gap-xxs">
        <p className="text-heading tabular text-brand-soft-ink">{children}</p>
        {note ? <p className="text-small text-brand-soft-ink">{note}</p> : null}
      </div>
    </div>
  );
}
