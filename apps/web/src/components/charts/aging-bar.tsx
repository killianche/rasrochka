// «Возраст долга» одной полосой (цикл 11): части 1–7 / 8–30 / 31–90 / больше
// 90 дней, цвет нарастает по месту группы (packages/core agingBar), пустых
// частей нет; суммы — рядом строками легенды, цвет не единственный носитель
// смысла (у строки есть название группы).
import { type AgingBucket, agingBar, formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { cn } from "@/lib/utils";

/**
 * Ступени по нарастанию: свежая просрочка — жёлтая, дальше красная, тёмно-красная,
 * давняя — чёрная (в тёмной теме — белая). Знаки — не светлые подложки: части
 * полосы различимы и на surface (3:1, WCAG 1.4.11).
 */
const LEVEL = ["bg-tone-warning", "bg-tone-danger", "bg-tone-danger-ink", "bg-tone-stop"];

export function AgingBar({ buckets }: { buckets: readonly AgingBucket[] }) {
  const A = t.today.aging;
  const a = agingBar(buckets);
  if (a.empty) return <p className="text-body-strong text-tone-good-ink">{A.empty}</p>;
  const parts = a.segments.map((s) =>
    A.part(
      A.bucket(s.fromDays, s.toDays),
      formatRub(BigInt(s.amountKop)),
      A.contracts(s.contracts),
    ),
  );
  return (
    <div className="flex flex-col gap-md">
      {/* Полоса — для глаз; диктор читает легенду ниже (группа, сумма, договоры). */}
      <div aria-hidden="true" className="flex h-aging-bar gap-xxs overflow-hidden rounded-full">
        {a.segments.map((s) => (
          <span
            key={s.fromDays}
            className={cn("fill-grow h-full origin-left", LEVEL[s.level] ?? LEVEL.at(-1))}
            style={{ flexGrow: s.fraction, flexBasis: 0 }}
          />
        ))}
      </div>
      <dl
        className="flex flex-col"
        aria-label={t.visual.aging.label(formatRub(BigInt(a.totalKop)), parts)}
      >
        {a.segments.map((s) => (
          // Строка переносится целиком (подпись — сверху, сумма — под ней), когда текст
          // крупный: на 200 % экран не уезжает вбок (разбор цикла 12, Б-1).
          <div
            key={s.fromDays}
            className="flex min-h-touch flex-wrap items-center justify-between gap-x-md"
          >
            <dt className="flex items-center gap-sm whitespace-nowrap text-body">
              <span className={cn("size-dot-legend shrink-0 rounded-full", LEVEL[s.level])} />
              {A.bucket(s.fromDays, s.toDays)}
            </dt>
            {/* Сумма и «· 3 договора» не рвутся внутри: не хватает места — количество
                целиком переходит строкой ниже, справа (снимки цикла 11). */}
            <dd className="ml-auto flex flex-wrap items-baseline justify-end gap-x-xs text-right text-body tabular">
              <span className="whitespace-nowrap">{formatRub(BigInt(s.amountKop))}</span>
              <span className="whitespace-nowrap text-small text-mute">
                · {A.contracts(s.contracts)}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
