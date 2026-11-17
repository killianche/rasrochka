// Строка рассрочки (11.11.2026): одна на «Рассрочки» и карточку клиента —
// правка здесь меняет обе; что в ней показать — storeContractRow (@rasrochka/views).
// Товар и отрезки по платежам — components/ui/contract-brief.

import { goodsArt } from "@rasrochka/illustrations";
import { webPath } from "@rasrochka/rules";
import { storeContractRow } from "@rasrochka/views";
import type { ContractListItem } from "@/api/adapter";
import { Illustration } from "@/components/illustration";
import { GoodsLine, PaySegments } from "@/components/ui/contract-brief";
import { ICON_BY_NAME } from "@/components/ui/icons";
import { Fact, ListRow } from "@/components/ui/list-row";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/utils";

/**
 * Квадрат с картинкой товара (11.11.2026): строка рассрочки начинается с вещи,
 * а не с человека — «Рассрочки» и «Клиенты» больше не путаются (у клиента —
 * круглый аватар с инициалами). Плитка всегда спокойная (владелец 17.11.2026:
 * красная рамка вокруг чёрного рисунка некрасива); просрочка — красная точка в
 * углу, сама просрочка словами — строкой ниже имени.
 */
function GoodsThumb({ goods, overdue }: { goods: string | undefined; overdue: boolean }) {
  return (
    <span className="relative grid size-avatar-ring shrink-0 place-items-center rounded-lg bg-surface-2">
      <Illustration name={goodsArt(goods)} size="sm" />
      {overdue ? (
        <span
          aria-hidden="true"
          className="absolute -top-xxs -right-xxs size-dot-sm rounded-full bg-danger ring-2 ring-surface"
        />
      ) : null}
    </span>
  );
}

/** Тон состояния платежа — постоянные классы (Tailwind не видит собранные на лету). */
const STATE_TONE = {
  danger: "text-small-strong text-danger-ink",
  warning: "text-small-strong text-tone-warning-ink",
  ink: "text-small-strong text-ink",
  mute: "text-small text-mute",
} as const;

/**
 * Строка рассрочки (16.11.2026, разбор финансиста): картинка товара (красная при
 * просрочке), имя, товар, под ним — ближайший платёж («Просрочка 10 дн. · 6 000 ₽»,
 * «Сегодня», «Платёж 6 дек.»), отрезки по платежам и остаток справа. В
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
  const v = storeContractRow(c, { withClient, today });
  const state = v.state;
  return (
    <ListRow
      step={step}
      link={{ to: webPath("contract"), params: { contractId: c.id } }}
      leading={<GoodsThumb goods={c.goods?.name} overdue={v.thumbDanger} />}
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
      meter={v.segments ? <PaySegments segments={v.segments} closed={!v.active} /> : null}
      fact={
        state ? (
          // Ближайший платёж: «Просрочка 10 дн. · 6 000 ₽», «Сегодня · …», «Платёж 6 дек. · …».
          <span
            data-money
            className={cn(
              "tabular",
              STATE_TONE[state.tone],
              // Узко (телефон) — переносится между днями и суммой, а не наезжает на остаток.
              state.severe && "box-decoration-clone rounded-sm bg-danger px-xs text-on-brand",
            )}
          >
            <span className="whitespace-nowrap">{state.label} ·</span>{" "}
            <span className="whitespace-nowrap">{state.amount}</span>
          </span>
        ) : v.fact ? (
          <Fact tone={v.fact.tone} icon={ICON_BY_NAME[v.fact.icon as keyof typeof ICON_BY_NAME]}>
            {v.fact.label}
          </Fact>
        ) : null
      }
      amount={
        // Сумма с подписью «осталось» / «итого»: голая цифра непонятна (владелец 17.11.2026).
        <span className="flex flex-col items-end">
          <span>{v.amount}</span>
          <span className="text-caption text-mute font-normal">{v.amountLabel}</span>
        </span>
      }
      amountMute={v.amountMute}
    />
  );
}
