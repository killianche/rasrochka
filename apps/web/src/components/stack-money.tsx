// Подписанные суммы карточек стопки (этапы 4–5 «Сейфа», D-144): слово из словаря
// FINANCE.md рядом с суммой — «просрочено 15 000 ₽», «следующий 6 000 ₽». Пара
// помечена data-money: проверка «у каждой суммы есть подпись» ищет её.
import { formatRub } from "@rasrochka/core";
import { HeroAmount } from "@/components/ui/money-hero";
import { cn } from "@/lib/utils";

const rub = (kop: number) => formatRub(BigInt(kop));

/** Сумма со словом-подписью рядом: «просрочено 15 000 ₽», «принято сегодня 3 000 ₽». */
export function Money({
  label,
  kop,
  tone = "ink",
  className,
}: {
  label: string;
  kop: number;
  tone?: "ink" | "danger";
  className?: string;
}) {
  return (
    <span
      data-money
      className={cn("inline-flex items-baseline gap-xs whitespace-nowrap", className)}
    >
      <span className="text-caption text-mute">{label}</span>
      <span
        className={cn(
          "text-body-strong tabular",
          tone === "danger" ? "text-danger-ink" : "text-ink",
        )}
      >
        {rub(kop)}
      </span>
    </span>
  );
}

/** Крупная сумма раскрытой карточки с подписью сверху: «Сегодня / 7 100 ₽». */
export function BigMoney({
  label,
  kop,
  late = false,
}: {
  label: string;
  kop: number;
  late?: boolean;
}) {
  return (
    <div data-money className="flex min-w-0 flex-col gap-xxs">
      <span className="text-small text-mute">{label}</span>
      <HeroAmount kop={BigInt(kop)} size="stat" className={late ? "text-danger-ink" : ""} />
    </div>
  );
}
