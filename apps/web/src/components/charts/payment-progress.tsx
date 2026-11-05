// Полоса оплаты (цикл 10): «Оплачено 4 из 6 платежей · 32 000 из 48 000 ₽».
// Логика — packages/core paymentProgress (деньги как в сверке Р-14…Р-16), здесь
// только рисунок: полоса заполняется при открытии (--duration-fill), при
// уменьшении движения — сразу конечный вид (app.css).
import type { PaymentProgress as Progress } from "@rasrochka/core";
import { cn } from "@/lib/utils";

export function PaymentProgress({
  progress,
  className,
}: {
  progress: Progress;
  className?: string;
}) {
  const pct = Math.round(progress.fraction * 1000) / 10;
  return (
    <div className={cn("flex flex-col gap-sm", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-md gap-y-xxs">
        <p className="text-body-strong">{progress.countText}</p>
        <p className="text-small text-mute tabular">{progress.moneyText}</p>
      </div>
      <div
        role="progressbar"
        aria-label={`${progress.countText}. ${progress.moneyText}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-progress-bar overflow-hidden rounded-full bg-hairline"
      >
        <div
          className="fill-grow h-full origin-left rounded-full bg-tone-good"
          style={{ transform: `scaleX(${progress.fraction})` }}
        />
      </div>
    </div>
  );
}
