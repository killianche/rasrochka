// Строка рассрочки (11.11.2026): одна на «Рассрочки» и карточку клиента —
// правка здесь меняет обе. Товар и шкала оплаты — components/ui/contract-brief.
import { formatRub } from "@rasrochka/core";
import { goodsArt } from "@rasrochka/illustrations";
import { statusLook } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import type { ContractListItem } from "@/api/adapter";
import { Illustration } from "@/components/illustration";
import { GoodsLine, PayMeter } from "@/components/ui/contract-brief";
import { ICON_BY_NAME } from "@/components/ui/icons";
import { Fact, ListRow } from "@/components/ui/list-row";
import { cn } from "@/lib/utils";

const L = t.contracts.list;

/**
 * Строка рассрочки: кольцо оплаты вокруг аватара с буквой (красное при просрочке,
 * полное — погашена), имя, товар, шкала «был платёж → следующий» и остаток
 * справа. Доля — для кольца и диктора. В карточке клиента (`withClient={false}`)
 * имя не нужно: заголовок — товар, под ним — номер договора.
 */
/**
 * Квадрат с картинкой товара и полоской оплаты внизу (11.11.2026): строка
 * рассрочки начинается с вещи, а не с человека — «Рассрочки» и «Клиенты» больше
 * не путаются (у клиента — круглый аватар с инициалами). Полоска: доля
 * оплаченного, красная при просрочке.
 */
function GoodsThumb({
  goods,
  ring,
}: {
  goods: string | undefined;
  ring: { pct: number; tone: "good" | "danger" | "neutral" };
}) {
  return (
    <span className="relative grid size-avatar-ring shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-2">
      <Illustration name={goodsArt(goods)} size="sm" />
      {ring.tone === "neutral" ? null : (
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-xxs bg-hairline">
          <span
            className={cn(
              "bar-fill block h-full",
              ring.tone === "danger" ? "bg-danger" : "bg-brand",
            )}
            style={{ width: `${Math.max(ring.pct, ring.tone === "danger" ? 100 : 4)}%` }}
          />
        </span>
      )}
    </span>
  );
}

export function ContractRow({
  c,
  today,
  step,
  withClient = true,
}: {
  c: ContractListItem;
  today: string;
  step: number;
  withClient?: boolean;
}) {
  const total = BigInt(c.totalKop);
  const active = c.status === "active";
  const overdue = c.overdueKop > 0;
  // Как полоса в карточке договора (paymentProgress): доля графика без первого
  // взноса и без списанного магазином — иначе в списке «Оплачено 9 %», а в
  // карточке «0 ₽ из 13 094 ₽», и прощённый долг выглядит оплаченным.
  const plan = total - BigInt(c.downKop) - BigInt(c.waivedKop);
  const paid = plan - BigInt(c.remainingKop);
  // Доля — только для рисунка и подписи; деньги — копейками, без float.
  const pct = plan > 0n ? Number((paid * 100n) / plan) : 100;
  // Без отчества (редизайн §5.1): полное ФИО — в карточке договора и клиента.
  const name = `${c.client.lastName} ${c.client.firstName}`;
  const look = statusLook("contract", c.status);
  const ring = active
    ? { pct, tone: overdue ? ("danger" as const) : ("good" as const) }
    : c.status === "completed"
      ? { pct: 100, tone: "good" as const }
      : { pct: 0, tone: "neutral" as const };
  return (
    <ListRow
      step={step}
      link={{ to: "/contracts/$contractId", params: { contractId: c.id } }}
      leading={
        <span
          className="contents"
          {...(active
            ? {
                role: "progressbar",
                "aria-label": L.paidSpoken(pct, formatRub(paid), formatRub(plan)),
                "aria-valuemin": 0,
                "aria-valuemax": 100,
                "aria-valuenow": pct,
              }
            : {})}
        >
          <GoodsThumb goods={c.goods?.name} ring={ring} />
        </span>
      }
      title={withClient ? name : (c.goods?.name ?? c.number)}
      sub={
        withClient ? (
          <GoodsLine goods={c.goods} />
        ) : c.goods ? (
          <GoodsLine goods={{ name: c.number, count: c.goods.count }} />
        ) : null
      }
      meter={
        active ? (
          <PayMeter
            lastPaidOn={c.lastPaidOn}
            nextDueDate={c.nextDueDate}
            startedOn={c.createdAt.slice(0, 10)}
            today={today}
          />
        ) : null
      }
      fact={
        overdue ? (
          // Просрочка: знак, слово и сумма; дни — подсказкой и для диктора.
          <span title={L.overdueLine(c.overdueDays, formatRub(BigInt(c.overdueKop)))}>
            <Fact tone="danger">
              <span aria-hidden="true">{L.overdueFact(formatRub(BigInt(c.overdueKop)))}</span>
              <span className="sr-only">
                {L.overdueLine(c.overdueDays, formatRub(BigInt(c.overdueKop)))}
              </span>
            </Fact>
          </span>
        ) : active ? null : (
          <Fact
            tone={look.tone === "good" ? "good" : look.tone === "danger" ? "danger" : "mute"}
            icon={ICON_BY_NAME[look.icon as keyof typeof ICON_BY_NAME]}
          >
            {t.contracts.status[c.status]}
          </Fact>
        )
      }
      amount={
        <>
          <span className="sr-only">{active ? L.leftLabel : L.totalLabel} </span>
          {formatRub(active ? BigInt(c.remainingKop) : total)}
        </>
      }
      amountMute={!active}
    />
  );
}
