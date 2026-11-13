// Строка рассрочки (11.11.2026): одна на «Рассрочки» и карточку клиента —
// правка здесь меняет обе; что в ней показать — storeContractRow (@rasrochka/views).
// Товар и шкала оплаты — components/ui/contract-brief.

import { goodsArt } from "@rasrochka/illustrations";
import { webPath } from "@rasrochka/rules";
import { storeContractRow } from "@rasrochka/views";
import type { ContractListItem } from "@/api/adapter";
import { Illustration } from "@/components/illustration";
import { GoodsLine, PayMeter } from "@/components/ui/contract-brief";
import { ICON_BY_NAME } from "@/components/ui/icons";
import { Fact, ListRow } from "@/components/ui/list-row";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/utils";

/**
 * Квадрат с картинкой товара (11.11.2026): строка рассрочки начинается с вещи,
 * а не с человека — «Рассрочки» и «Клиенты» больше не путаются (у клиента —
 * круглый аватар с инициалами). Просрочка — красная подложка и край; доля
 * оплаты — шкалой в строке (PayMeter) и для диктора.
 */
function GoodsThumb({ goods, overdue }: { goods: string | undefined; overdue: boolean }) {
  return (
    <span
      className={cn(
        "grid size-avatar-ring shrink-0 place-items-center rounded-lg",
        overdue ? "bg-danger-soft ring-1 ring-danger ring-inset" : "bg-surface-2",
      )}
    >
      <Illustration name={goodsArt(goods)} size="sm" />
    </span>
  );
}

/**
 * Строка рассрочки: картинка товара (красная при просрочке), имя, товар, шкала
 * «был платёж → следующий» и остаток справа. Доля оплаты — для диктора. В
 * карточке клиента (`withClient={false}`) имя не нужно: заголовок — товар, под
 * ним — номер договора.
 */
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
  // Какие сведения в строке (имя, товар, доля оплаты, факт, сумма) — storeContractRow
  // (@rasrochka/views): добавить или убрать сведение — правка там.
  const v = storeContractRow(c, { withClient });
  const active = v.active;
  return (
    <ListRow
      step={step}
      link={{ to: webPath("contract"), params: { contractId: c.id } }}
      leading={
        <span
          className="contents"
          {...(active
            ? {
                role: "progressbar",
                "aria-label": v.paidSpoken,
                "aria-valuemin": 0,
                "aria-valuemax": 100,
                "aria-valuenow": v.pct,
              }
            : {})}
        >
          <GoodsThumb goods={c.goods?.name} overdue={v.thumbDanger} />
        </span>
      }
      title={v.title}
      sub={
        v.tag ? (
          <span className="flex min-w-0 items-center gap-xs">
            <GoodsLine goods={v.goods} className="shrink" />
            <span title={v.tag.hint} className="shrink-0">
              <Tag tone="mute">{v.tag.label}</Tag>
              <span className="sr-only">. {v.tag.hint}</span>
            </span>
          </span>
        ) : withClient || v.goods ? (
          <GoodsLine goods={v.goods} />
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
        v.fact?.kind === "overdue" ? (
          // Просрочка: знак, слово и сумма; дни — подсказкой и для диктора.
          <span title={v.fact.spoken}>
            <Fact tone="danger">
              <span aria-hidden="true">{v.fact.label}</span>
              <span className="sr-only">{v.fact.spoken}</span>
            </Fact>
          </span>
        ) : v.fact?.kind === "status" ? (
          <Fact tone={v.fact.tone} icon={ICON_BY_NAME[v.fact.icon as keyof typeof ICON_BY_NAME]}>
            {v.fact.label}
          </Fact>
        ) : null
      }
      amount={
        <>
          <span className="sr-only">{v.amountLabel} </span>
          {v.amount}
        </>
      }
      amountMute={v.amountMute}
    />
  );
}
