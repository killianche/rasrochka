// Главная сумма (цикл 12): одна крупная цифра — ответ на вопрос экрана
// («К оплате сейчас», «Осталось»), над ней подпись, рядом пилюля. Цифра
// перетекает к новому значению по тем же правилам, что CountUpMoney кита
// (packages/ui-native): при первом показе — счёт от 0 за motion.count по
// кривой motion.ease, при смене суммы — от старой к новой; при уменьшении
// движения — сразу итог. Ширину задаёт невидимый итог — ничего не прыгает.
// Диктор сразу слышит итог словами, живые цифры от него скрыты.
// Редизайн 10.11.2026 (§2.2, §4): сумма — на материальной карточке с гильошем,
// знак ₽ — 0,58 размера; под суммой — мятная полоса и одна строка; справа
// сверху — один чип статуса; подвал через разделитель — второе число.
import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import { motion } from "@rasrochka/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { MaterialCard } from "./material-card";

const [x1, y1, x2, y2] = motion.ease;

/** Кубическая кривая ease-out токенов: доля времени → доля пути. */
function ease(p: number): number {
  // Ищем параметр кривой по x (Ньютон, пять шагов хватает для экрана).
  let u = p;
  for (let i = 0; i < 5; i++) {
    const x = 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u ** 2 * x2 + u ** 3 - p;
    const dx = 3 * (1 - u) ** 2 * x1 + 6 * (1 - u) * u * (x2 - x1) + 3 * u ** 2 * (1 - x2);
    if (Math.abs(dx) < 1e-6) break;
    u = Math.min(1, Math.max(0, u - x / dx));
  }
  return 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u ** 2 * y2 + u ** 3;
}

const reduced = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Рубли на экране сейчас: от прошлого значения к новому. */
function useFlow(kop: bigint): bigint {
  const target = Number(kop / 100n);
  const [shown, setShown] = useState(() => (reduced() ? target : 0));
  const from = useRef(reduced() ? target : 0);
  useEffect(() => {
    if (reduced()) {
      from.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / motion.count);
      const value = Math.round(origin + (target - origin) * ease(p));
      setShown(value);
      from.current = value;
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown === target ? kop : BigInt(shown) * 100n;
}

/** «158 995 ₽» → число и знак: знак набирается мельче (hero-unit). */
export function splitRub(text: string): [string, string] {
  const m = /^(.*?)[\s\u00a0\u202f]*₽$/.exec(text);
  return m ? [m[1] as string, "₽"] : [text, ""];
}

/** Сумма с малым ₽; ширину держит невидимый итог — ничего не прыгает при счёте. */
export function HeroAmount({
  kop,
  size = "display",
  className,
}: {
  kop: bigint;
  /** display — герой (56), stat — плитка (28). */
  size?: "display" | "stat";
  className?: string;
}) {
  const shown = useFlow(kop);
  const [num, unit] = splitRub(formatRub(kop));
  const [liveNum] = splitRub(formatRub(shown));
  return (
    <p
      className={cn(
        "relative whitespace-nowrap tabular",
        size === "display" ? "text-display" : "text-stat",
        className,
      )}
    >
      <span className="sr-only">{rubAccessibilityLabel(kop)}</span>
      <span aria-hidden="true" className="invisible">
        {num}
        <span className="hero-unit">{unit}</span>
      </span>
      <span aria-hidden="true" className="absolute inset-0">
        {liveNum}
        <span className="hero-unit">{unit}</span>
      </span>
    </p>
  );
}

/** Мятная полоса оплаты на герое: доля 0–100 (только рисунок; смысл — в строке рядом). */
export function HeroBar({ pct, className }: { pct: number; className?: string }) {
  const share = Math.max(0, Math.min(100, pct));
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block h-progress-bar overflow-hidden rounded-full bg-material-track",
        className,
      )}
    >
      <span
        className="bar-fill block h-full rounded-full bg-material-fill"
        style={{ width: `${share}%` }}
      />
    </span>
  );
}

/** Чип на герое: просрочка — danger-soft, остальное — стекло. */
export function HeroChip({
  tone = "glass",
  icon,
  children,
}: {
  tone?: "glass" | "danger";
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex min-h-touch max-w-full items-center gap-xs rounded-full px-md text-small-strong tabular",
        tone === "danger" ? "bg-danger-soft text-danger-ink" : "bg-material-chip text-material-ink",
      )}
    >
      {icon}
      <span className="min-w-0">{children}</span>
    </span>
  );
}

export function MoneyHero({
  label,
  kop,
  pill,
  sub,
  bar,
  footer,
  tone: _tone,
  className,
  labelId,
}: {
  label: string;
  kop: bigint;
  /** Чип справа сверху: «Просрочка 15 000 ₽». */
  pill?: ReactNode;
  /** Одна строка под суммой: «Ждём ещё 20 200 ₽». */
  sub?: ReactNode;
  /** Полоса под суммой: доля 0–100 или своя (сегменты графика). */
  bar?: number | ReactNode;
  /** Подвал через разделитель: второе число, мини-график, действие. */
  footer?: ReactNode;
  /** Прежний тон суммы — на материале сумма всегда белая (оставлено для совместимости). */
  tone?: "ink" | "danger";
  className?: string;
  labelId?: string;
}) {
  return (
    <MaterialCard className={className}>
      <div className="flex flex-col gap-md">
        <div className="flex flex-wrap items-start justify-between gap-x-md gap-y-xs">
          <p id={labelId} className="pt-xs text-label text-material-ink-2">
            {label}
          </p>
          {pill}
        </div>
        <HeroAmount kop={kop} />
        {typeof bar === "number" ? <HeroBar pct={bar} /> : bar}
        {sub ? <p className="text-body text-material-ink-2 tabular">{sub}</p> : null}
        {footer ? <div className="mt-xs border-t border-material-track pt-md">{footer}</div> : null}
      </div>
    </MaterialCard>
  );
}

/** Число в подвале героя: подпись, сумма, дата тише («Следующий платёж · 9 300 ₽ · 10 декабря»). */
export function HeroFact({
  label,
  amount,
  date,
}: {
  label: string;
  amount: string | null;
  date: string | null;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-xxs">
      <dt className="text-small text-material-ink-2">{label}</dt>
      <dd className="text-body-strong text-material-ink tabular">{amount ?? "—"}</dd>
      {date ? <dd className="text-small text-material-ink-2 tabular">{date}</dd> : null}
    </div>
  );
}
