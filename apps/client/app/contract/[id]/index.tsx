// Договор покупателя (08 §1.2): осталось и прогресс, «Как оплатить» —
// главное действие, магазин (позвонить, адрес), ближайшие платежи и весь
// график, платежи (сторно — «Отменён» с причиной), PDF договора.

import { formatDateTime, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  icons,
  LinkButton,
  ListRow,
  NoticePlate,
  OverduePlate,
  ProgressLine,
  Screen,
  ScreenHeader,
  StatusPill,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { contractQuery, documentLink, type MyContract } from "@/api/queries";
import { apiBaseUrl } from "@/api/session";
import { rub } from "@/format";
import { PaymentRow } from "@/ui/payment-row";
import { QueryView } from "@/ui/query-view";

const C = t.buyer.contract;

export default function ContractScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(contractQuery(id));
  return (
    <Screen testID="contract">
      <ScreenHeader variant="detail" backLabel={t.buyer.home.title} onBack={() => router.back()} />
      <QueryView query={query}>{(c) => <Contract c={c} />}</QueryView>
    </Screen>
  );
}

function Contract({ c }: { c: MyContract }) {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const pdf = c.documents[0];
  const openPdf = async () => {
    if (!pdf) return;
    setOpening(true);
    try {
      const link = await documentLink(c.id, pdf.id);
      await Linking.openURL(`${apiBaseUrl()}${link.url}`);
    } finally {
      setOpening(false);
    }
  };
  return (
    <View style={{ gap: space.xl, marginTop: space.sm }}>
      <View style={{ gap: space.xs }}>
        <AppText variant="title" role="heading">
          {c.title ?? c.number}
        </AppText>
        <AppText tone="mute">{`${c.store.name} · ${c.number} · ${t.contracts.status[c.status]}`}</AppText>
      </View>

      {/* У отменённого долга нет — «Осталось» не показываем (разбор цикла 7, М-1). */}
      {c.status === "cancelled" ? null : (
        <Card>
          <AppText variant="bodyStrong" numeric>
            {C.remainingOf(rub(c.remainingKop), rub(c.installmentsTotalKop))}
          </AppText>
          <ProgressLine
            paidKop={BigInt(c.paidKop)}
            totalKop={BigInt(c.installmentsTotalKop)}
            style={{ marginTop: space.md }}
          />
          <AppText variant="small" tone="mute" style={{ marginTop: space.sm }}>
            {t.buyer.home.progress(c.installmentsPaid, c.installmentsCount)}
          </AppText>
        </Card>
      )}

      <History c={c} />

      {c.terms.confirmation.isBuyer &&
      c.status === "awaiting_signature" &&
      !c.terms.confirmation.confirmed ? (
        c.terms.confirmation.disputedAt !== null ? (
          <NoticePlate
            tone="danger"
            title={t.buyer.confirm.disputedTitle}
            text={t.buyer.confirm.disputedText}
          />
        ) : (
          <NoticePlate
            title={t.buyer.confirm.awaitingTitle}
            text={t.buyer.confirm.awaitingText(c.store.name)}
          >
            <Button
              title={t.buyer.confirm.open}
              onPress={() => router.push(`/contract/${c.id}/confirm`)}
            />
          </NoticePlate>
        )
      ) : null}

      {c.overdueKop > 0 ? (
        <OverduePlate
          title={t.buyer.overdue.title(rub(c.overdueKop), t.buyer.overdue.days(c.overdueDays))}
          calm={t.buyer.overdue.calm}
          text={t.buyer.overdue.text}
        />
      ) : null}

      {c.status === "active" ? (
        <Button title={t.buyer.pay.title} onPress={() => router.push(`/contract/${c.id}/pay`)} />
      ) : null}

      <View style={{ gap: space.sm }}>
        <AppText variant="heading" role="heading">
          {C.store}
        </AppText>
        <AppText variant="bodyStrong">{c.store.name}</AppText>
        {c.store.address ? <AppText tone="mute">{c.store.address}</AppText> : null}
        {c.store.phone ? (
          <Button
            title={C.call}
            variant="soft"
            icon={icons.Phone}
            accessibilityHint={C.callLabel(c.store.name)}
            onPress={() => void Linking.openURL(`tel:${c.store.phone}`)}
            style={{ alignSelf: "flex-start" }}
          />
        ) : null}
      </View>

      <View style={{ gap: space.sm }}>
        <AppText variant="heading" role="heading">
          {t.native.schedule.title}
        </AppText>
        <LinkButton
          tone="brand"
          title={t.native.schedule.paidOf(rub(c.paidKop), rub(c.installmentsTotalKop))}
          onPress={() => router.push(`/contract/${c.id}/schedule`)}
        />
      </View>

      <View>
        <AppText variant="heading" role="heading" style={{ marginBottom: space.sm }}>
          {C.payments}
        </AppText>
        {c.payments.length === 0 ? (
          <AppText tone="mute">{C.paymentsEmpty}</AppText>
        ) : (
          c.payments.map((p, i) => <PaymentRow key={p.id} p={p} separator={i > 0} />)
        )}
      </View>

      <View>
        <AppText variant="heading" role="heading" style={{ marginBottom: space.sm }}>
          {C.items}
        </AppText>
        {c.items.map((item, i) => (
          <ListRow
            key={`${item.name}-${i}`}
            title={item.name}
            subtitle={C.itemQty(item.qty)}
            trailing={rub(item.amountKop)}
            separator={i > 0}
          />
        ))}
        <ListRow title={C.cashPrice} trailing={rub(c.prices.cashPriceKop)} separator />
        <ListRow title={C.downPayment} trailing={rub(c.prices.downPaymentKop)} separator />
        <ListRow title={C.markup} trailing={rub(c.prices.markupKop)} separator />
        <ListRow title={C.totalPrice} trailing={rub(c.prices.totalPriceKop)} separator />
        <ListRow title={C.termLabel} trailing={C.term(c.prices.termMonths)} separator />
      </View>

      {pdf ? (
        <View>
          <AppText variant="heading" role="heading" style={{ marginBottom: space.sm }}>
            {C.documents}
          </AppText>
          <Button
            title={opening ? C.pdfOpening : C.pdf}
            variant="outline"
            icon={icons.FileText}
            loading={opening}
            onPress={() => void openPdf()}
          />
        </View>
      ) : null}
      <StatusLegend c={c} />
    </View>
  );
}

/**
 * Что магазин сделал с договором после подписи (E1.9): «Магазин перенёс
 * платежи. Сумма долга не изменилась», «Магазин уменьшил долг на …»,
 * «Товар возвращён», «Договор отменён» — те же слова, что в SMS и кабинете.
 */
function History({ c }: { c: MyContract }) {
  const H = t.operations.history;
  const lines = c.operations.map((op) => ({
    id: op.id,
    at: op.createdAt,
    text:
      op.kind === "early_payoff"
        ? H.early_payoff(op.amountKop > 0 ? rub(op.amountKop) : null)
        : op.kind === "restructure"
          ? H.restructure
          : op.kind === "forgive"
            ? H.forgive(rub(op.amountKop))
            : op.kind === "return_partial"
              ? H.return_partial(rub(op.amountKop))
              : H.return_full(rub(op.refundKop ?? 0)),
  }));
  if (c.status === "cancelled")
    lines.push({ id: "cancelled", at: c.closedAt ?? "", text: H.cancelled });
  if (lines.length === 0) return null;
  return (
    <View>
      <AppText variant="heading" role="heading" style={{ marginBottom: space.sm }}>
        {H.title}
      </AppText>
      {lines.map((l, i) => (
        <ListRow
          key={l.id}
          title={l.text}
          subtitle={l.at ? formatDateTime(l.at) : undefined}
          separator={i > 0}
        />
      ))}
    </View>
  );
}

/** Ничего на экране не сказано про «на проверке» — подсказка, если такие есть. */
function StatusLegend({ c }: { c: MyContract }) {
  if (c.pendingKop === 0) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
      <StatusPill status="pending" label={t.buyer.paymentStatus.pending} />
      <AppText variant="small" tone="mute" numeric>
        {rub(c.pendingKop)}
      </AppText>
    </View>
  );
}
