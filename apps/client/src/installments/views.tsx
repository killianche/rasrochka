// Рассрочки покупателя (08 §1.2; D-107): вкладка «Рассрочки» — итог и
// карточки рассрочек. Суммы — из API (выводимые поля договора). Оплат в
// приложении нет (D-097): платит покупатель в магазине, отмечает магазин.
//
// 11.11.2026: рассрочки — каждая своей карточкой InstallmentCard (товар,
// магазин, ближайший платёж, полоса оплаты). 12.11.2026 (этап 3 витрины,
// D-107): герой и плашки — на «Главной» (src/home/blocks.tsx, блоки по
// реестру окон), список — во вкладке.

import { CLIENT, clientHref } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  Appear,
  EmptyState,
  icons,
  LinkButton,
  SectionTitle,
  SummaryCard,
} from "@rasrochka/ui-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import type { MyContractRow, MyContracts } from "@/api/queries";
import { businessToday } from "@/format";
import { Installment } from "@/ui/installment";

const H = t.buyer.home;
const CLOSED: readonly string[] = CLIENT.closedStatuses;

export const NOTHING: MyContracts = {
  summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, next: null },
  contracts: [],
};

/** Рассрочек нет (и «Главная», и вкладка): объяснение и «Как это работает». */
export function NoInstallments() {
  const [howOpen, setHowOpen] = useState(false);
  return (
    <View style={{ marginTop: space.xl }}>
      <EmptyState
        icon={icons.Inbox}
        art="box"
        title={H.emptyTitle}
        message={howOpen ? H.howItWorksText : H.emptyText}
        {...(howOpen ? {} : { action: { title: H.howItWorks, onPress: () => setHowOpen(true) } })}
      />
    </View>
  );
}

/**
 * Вкладка «Рассрочки» (D-107): итог «Осталось» и рассрочки карточками,
 * закрытые — свёрнутым разделом. Блоки «Главной» — src/home/blocks.tsx.
 */
export function Installments({ data }: { data: MyContracts }) {
  const router = useRouter();
  const [showClosed, setShowClosed] = useState(false);
  const { summary, contracts } = data;
  const today = businessToday();

  if (contracts.length === 0) return <NoInstallments />;

  const open = contracts.filter((c) => !CLOSED.includes(c.status));
  const closed = contracts.filter((c) => CLOSED.includes(c.status));
  // Хотя бы один договор подписан: до этого итога «Осталось» нет.
  const started = contracts.some((c) => c.status !== "awaiting_signature");
  const active = open.filter((c) => c.status === "active").length;
  return (
    <View style={{ marginTop: space.sm, gap: space.md }}>
      {started && open.length > 0 ? (
        <Appear index={0}>
          <SummaryCard
            label={H.remaining}
            remainingKop={BigInt(summary.remainingKop)}
            note={active > 0 ? H.activeCount(active) : H.allPaid}
          />
        </Appear>
      ) : null}
      {renderLists(open)}
    </View>
  );

  function renderLists(listed: MyContractRow[]) {
    return (
      <>
        {listed.length > 0 ? (
          <View style={{ marginTop: space.lg, gap: space.md }}>
            <Appear index={2}>
              <SectionTitle title={H.mine} count={listed.length} />
            </Appear>
            {/* Каждая рассрочка — карточкой (11.11.2026): товар, срок, полоса оплаты. */}
            {listed.map((c, i) => (
              <Installment
                key={c.id}
                c={c}
                today={today}
                index={3 + i}
                onPress={() =>
                  router.push(
                    clientHref(c.awaitsMe ? "contract-confirm" : "contract", { id: c.id }),
                  )
                }
              />
            ))}
          </View>
        ) : null}

        {closed.length > 0 ? (
          <View style={{ gap: space.sm }}>
            <LinkButton
              title={H.closed(closed.length)}
              onPress={() => setShowClosed((v) => !v)}
              expanded={showClosed}
            />
            {showClosed
              ? closed.map((c, i) => (
                  <Installment
                    key={c.id}
                    c={c}
                    today={today}
                    index={i}
                    onPress={() => router.push(clientHref("contract", { id: c.id }))}
                  />
                ))
              : null}
          </View>
        ) : null}
      </>
    );
  }
}
