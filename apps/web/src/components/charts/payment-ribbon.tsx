// Лента платежей точками (цикл 10): оплачен ✓, с опозданием ✓ жёлтым, частично,
// просрочен !, сейчас (контур), впереди (серый контур), прощён, отменён;
// перенесён — пунктирный контур. Цвет — тон packages/tokens, тот же, что у
// буквы клиента; смысл — не только цветом (знак в точке и подпись). Логика
// точек — packages/core paymentDots, подпись ленты — dotsSummary.
import { dotsSummary, type PaymentDot } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { AlertCircle, Check, Minus, X } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

const V = t.visual;

const DOT_CLASS: Record<PaymentDot["kind"], string> = {
  paid: "bg-tone-good text-on-brand",
  paidLate: "bg-tone-warning text-canvas",
  partial: "bg-tone-warning-soft text-tone-warning-ink ring-2 ring-inset ring-tone-warning",
  overdue: "bg-tone-danger text-canvas",
  today: "bg-tone-pending-soft text-tone-pending-ink ring-2 ring-inset ring-tone-pending",
  upcoming: "bg-surface ring-1 ring-inset ring-tone-neutral",
  forgiven: "bg-tone-neutral-soft text-tone-neutral-ink ring-1 ring-inset ring-tone-neutral",
  cancelled: "bg-surface text-mute",
};

function Glyph({ kind }: { kind: PaymentDot["kind"] }) {
  const c = "size-dot-icon";
  if (kind === "paid" || kind === "paidLate")
    return <Check className={c} strokeWidth={3} aria-hidden="true" />;
  if (kind === "overdue") return <AlertCircle className={c} strokeWidth={3} aria-hidden="true" />;
  if (kind === "forgiven" || kind === "partial")
    return <Minus className={c} strokeWidth={3} aria-hidden="true" />;
  if (kind === "cancelled") return <X className={c} strokeWidth={3} aria-hidden="true" />;
  return null;
}

export function PaymentRibbon({
  dots,
  size = "md",
  legend = false,
  className,
}: {
  dots: readonly PaymentDot[];
  /** sm — мини-лента «было / станет»; md — договор. */
  size?: "sm" | "md";
  legend?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-sm", className)}>
      {/* Картинка с итогом для диктора: точки внутри — не пункты списка (axe listitem, Б-4). */}
      <div role="img" aria-label={dotsSummary(dots)} className="flex flex-wrap items-center gap-xs">
        {dots.map((d, i) => (
          <span
            key={d.seq}
            title={d.label}
            style={{ ["--rise-step" as string]: Math.min(i, 12) / 3 }}
            className={cn(
              "dot-in inline-flex shrink-0 items-center justify-center rounded-full",
              size === "sm" ? "size-dot-sm" : "size-dot",
              DOT_CLASS[d.kind],
              // Перенесён — пунктирный край внутри точки (не наезжает на соседние).
              d.moved && "border-2 border-dashed border-tone-pending",
            )}
          >
            {size === "md" ? <Glyph kind={d.kind} /> : null}
          </span>
        ))}
      </div>
      {legend ? <RibbonLegend dots={dots} /> : null}
    </div>
  );
}

/** Легенда — только для видов, которые есть на ленте. */
function RibbonLegend({ dots }: { dots: readonly PaymentDot[] }) {
  const has = (k: PaymentDot["kind"]) => dots.some((d) => d.kind === k);
  const items: [boolean, string, string][] = [
    [has("paid"), DOT_CLASS.paid, V.legend.paid],
    [has("paidLate"), DOT_CLASS.paidLate, V.legend.late],
    // Частично оплаченный — свой знак: срок мог ещё не наступить, это не «с опозданием».
    [has("partial"), DOT_CLASS.partial, V.legend.partial],
    [has("overdue"), DOT_CLASS.overdue, V.legend.overdue],
    [has("today"), DOT_CLASS.today, V.legend.today],
    [has("upcoming"), DOT_CLASS.upcoming, V.legend.upcoming],
    [has("forgiven"), DOT_CLASS.forgiven, V.legend.forgiven],
  ];
  const moved = dots.some((d) => d.moved);
  return (
    <ul aria-hidden="true" className="flex flex-wrap gap-x-md gap-y-xxs text-caption text-mute">
      {items
        .filter(([on]) => on)
        .map(([, cls, label]) => (
          <li key={label} className="inline-flex items-center gap-xxs">
            <span className={cn("inline-block size-dot-legend rounded-full", cls)} />
            {label}
          </li>
        ))}
      {moved ? (
        <li className="inline-flex items-center gap-xxs">
          <span className="inline-block size-dot-legend rounded-full border-2 border-dashed border-tone-pending" />
          {V.legend.moved}
        </li>
      ) : null}
    </ul>
  );
}
