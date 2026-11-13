// Платежи покупателя — на «Главной» (D-107; раньше — вкладка «Платежи», 08 §1.2):
// по всем магазинам — неоплаченные строки графика и история платежей, которые
// принял магазин (принятые и отменённые). Оплат в приложении нет (D-097):
// строка графика ведёт в договор.
//
// 11.11.2026: календарь — сегмент «Ближайшие / История», внутри — месяцы с
// итогом справа. Строка — общая PaymentLine: плитка даты, товар и магазин,
// сумма и срок словом. В истории — чем и как внесено.

import { sumKop } from "@rasrochka/core";
import { clientHref } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  EmptyState,
  groupByMonth,
  icons,
  MonthGroup,
  monthTitle,
  SectionTitle,
  SegmentedControl,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { contractsQuery, type MyPayments } from "@/api/queries";
import { businessToday } from "@/format";
import { DueRow, monthDueTotal, monthPaidTotal, PaymentRow } from "@/ui/payment-row";

const F = t.buyer.feed;

export function PaymentsFeed({ data }: { data: MyPayments }) {
  if (data.due.length === 0 && data.history.length === 0) {
    return (
      <View style={{ marginTop: space.xl }}>
        <EmptyState icon={icons.Receipt} art="receipt" title={F.emptyTitle} message={F.emptyText} />
      </View>
    );
  }
  return <Calendar data={data} />;
}

function Calendar({ data }: { data: MyPayments }) {
  const router = useRouter();
  const today = businessToday();
  // Товар — из списка рассрочек (он уже в кэше с главной); нет названия — магазин и номер.
  const contracts = useQuery(contractsQuery());
  const titles = new Map(
    (contracts.data?.contracts ?? []).flatMap((c) => (c.title ? [[c.id, c.title] as const] : [])),
  );
  const [tab, setTab] = useState<"due" | "history">(data.due.length > 0 ? "due" : "history");
  // API отдаёт историю по времени записи; календарь — по дню оплаты, новые сверху.
  const history = [...data.history].sort((a, b) =>
    a.paidOn < b.paidOn ? 1 : a.paidOn > b.paidOn ? -1 : 0,
  );
  return (
    <View style={{ gap: space.xl, marginTop: space.sm }}>
      {data.due.length > 0 && data.history.length > 0 ? (
        <SegmentedControl
          label={F.title}
          items={[
            { value: "due", label: F.soon, count: data.due.length },
            { value: "history", label: F.history, count: data.history.length },
          ]}
          value={tab}
          onChange={setTab}
        />
      ) : (
        <SectionTitle
          title={data.due.length > 0 ? F.soon : F.history}
          count={data.due.length > 0 ? data.due.length : data.history.length}
        />
      )}
      {tab === "due"
        ? groupByMonth(data.due, (r) => r.dueDate).map((g, i) => (
            <MonthGroup
              key={g.month}
              index={i}
              title={monthTitle(g.month, today)}
              total={monthDueTotal(sumKop(g.items.map((r) => r.amountKop)))}
            >
              {g.items.map((r, j) => (
                <DueRow
                  key={`${r.contractId}-${r.seq}`}
                  r={r}
                  title={titles.get(r.contractId) ?? null}
                  today={today}
                  separator={j > 0}
                  onPress={() => router.push(clientHref("contract", { id: r.contractId }))}
                />
              ))}
            </MonthGroup>
          ))
        : groupByMonth(history, (p) => p.paidOn).map((g, i) => (
            <MonthGroup
              key={g.month}
              index={i}
              title={monthTitle(g.month, today)}
              // Итог месяца — только принятые: отменённый платёж денег не принёс.
              total={monthPaidTotal(
                sumKop(g.items.filter((p) => p.status === "confirmed").map((p) => p.amountKop)),
              )}
            >
              {g.items.map((p, j) => {
                const title = titles.get(p.contractId);
                return (
                  <PaymentRow
                    key={p.id}
                    p={p}
                    separator={j > 0}
                    {...(title
                      ? { where: title, store: p.store }
                      : { where: F.where(p.store, p.number) })}
                  />
                );
              })}
            </MonthGroup>
          ))}
    </View>
  );
}
