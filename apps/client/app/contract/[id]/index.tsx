// Договор покупателя (08 §1.2): осталось и прогресс, магазин (позвонить,
// адрес), ближайшие платежи и весь график, принятые магазином платежи (сторно —
// «Отменён» с причиной), PDF договора. Оплат в приложении нет (D-097): платёж
// отмечает магазин, он появляется здесь сам.
//
// Цикл 12 (разбор А-1): статус — пилюлей под названием; при просрочке сверху
// «К оплате сейчас» с пилюлей (как на главной); товары, цены, документы — в
// «Подробнее»: не пропали, а не мозолят глаз; что делал магазин — на виду.

import { QueryView } from "@rasrochka/app-shell";
import { type ContractVisualState, paymentDots } from "@rasrochka/core";
import { goodsArt } from "@rasrochka/illustrations";
import { PAYOFF_CERTIFICATE } from "@rasrochka/rules";
import { formatDateTime, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Details,
  DueNowCard,
  Illustration,
  icons,
  LinkButton,
  ListRow,
  NoticePlate,
  PaymentRibbon,
  ProgressLine,
  Screen,
  ScreenHeader,
  StatusPill,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { contractQuery, documentLink, type MyContract, payoffCertificate } from "@/api/queries";
import { apiBaseUrl } from "@/api/session";
import { day, rub } from "@/format";
import { PaymentRow } from "@/ui/payment-row";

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
        <Illustration name={goodsArt(c.title)} float />
        <AppText variant="title" role="heading">
          {c.title ?? c.number}
        </AppText>
        <AppText tone="mute">{`${c.store.name} · ${c.number}`}</AppText>
        <StatusPill
          kind="contract"
          status={c.status}
          {...(c.status === "awaiting_signature" && !c.awaitsMe
            ? { label: t.buyer.contract.awaitingStore }
            : {})}
        />
      </View>

      {c.status === "active" && c.overdueKop > 0 ? (
        <DueNowCard
          label={t.buyer.home.dueNow}
          amountKop={BigInt(c.overdueKop)}
          pill={
            <StatusPill
              status="overdue"
              label={t.buyer.overdue.pill(t.buyer.overdue.days(c.overdueDays))}
            />
          }
          calm={t.buyer.overdue.calmLine}
        />
      ) : null}

      {/* У отменённого долга нет — «Осталось» не показываем (разбор цикла 7, М-1). */}
      {c.status === "cancelled" ? null : (
        <Card>
          <AppText variant="bodyStrong" numeric>
            {C.remainingOf(rub(c.remainingKop), rub(c.installmentsTotalKop))}
          </AppText>
          {/* Полоса — закрытая часть графика: оплачено и списано магазином. */}
          <ProgressLine
            paidKop={BigInt(c.paidKop) + BigInt(c.waivedKop)}
            totalKop={BigInt(c.installmentsTotalKop)}
            style={{ marginTop: space.md }}
          />
          {c.waivedKop > 0 ? (
            <AppText variant="small" tone="mute" numeric style={{ marginTop: space.sm }}>
              {C.waived(rub(c.waivedKop))}
            </AppText>
          ) : null}
          <AppText variant="small" tone="mute" style={{ marginTop: space.sm }}>
            {t.buyer.home.progress(c.installmentsPaid, c.installmentsCount)}
          </AppText>
          {/* Платежи точками (цикл 10): оплачен, просрочен, сейчас, впереди — по касанию график. */}
          <View style={{ marginTop: space.md }}>
            <PaymentRibbon dots={paymentDots(c.schedule, c.status as ContractVisualState)} />
          </View>
        </Card>
      )}

      {/* Что магазин сделал с договором — на виду: показывается, только если было. */}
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

      <DelinquencyNotice c={c} />

      {/* Просрочка не по действующему договору (вернули, простили) — плашкой нет: долга
          к оплате нет; при действующем она — в «К оплате сейчас» сверху. */}

      {PAYOFF_CERTIFICATE.contractStatuses.includes(c.status) ? <PayoffCertificate c={c} /> : null}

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

      {/* У отменённого графика нет — «Оплачено 0 ₽ из …» не показываем (разбор цикла 9). */}
      {c.status === "cancelled" ? null : (
        <View style={{ gap: space.sm }}>
          <AppText variant="heading" role="heading">
            {t.native.schedule.title}
          </AppText>
          <LinkButton
            tone="brand"
            title={t.native.schedule.paidOf(
              rub(c.paidKop),
              // Списанное магазином платить не нужно — как в кабинете: оплачено + остаток.
              rub(c.installmentsTotalKop - c.waivedKop),
            )}
            onPress={() => router.push(`/contract/${c.id}/schedule`)}
          />
        </View>
      )}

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

      {/* Подробнее (цикл 12): товары и цены договора, документы. */}
      <Details hint={C.detailsHint}>
        <View>
          <AppText variant="bodyStrong" role="heading" style={{ marginBottom: space.sm }}>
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
            <AppText variant="bodyStrong" role="heading" style={{ marginBottom: space.sm }}>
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
      </Details>
    </View>
  );
}

/**
 * Что магазин сделал с договором после подписи (E1.9): «Магазин уменьшил долг на …»,
 * старые «Магазин перенёс платежи» (до D-097),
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
  lines.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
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

/**
 * «Злостная просрочка» (D-047): сообщение сразу, пока нет push и SMS, — что
 * отмечено, что пока это видит только магазин, «Связаться с магазином».
 * «Оспорить» — фаза 2 (вместе с видимостью другим магазинам).
 */
function DelinquencyNotice({ c }: { c: MyContract }) {
  const N = t.delinquency.buyerNotice;
  // Только у действующего договора: оплаченный — без «злостной» (ревью цикла 8).
  if (c.delinquency.status !== "procrastinator" || c.status !== "active") return null;
  return (
    <NoticePlate
      tone="danger"
      title={N.title(c.store.name)}
      text={`${N.body} ${c.delinquency.setAt ? N.since(day(c.delinquency.setAt)) : ""}`.trim()}
    >
      {c.store.phone ? (
        <Button
          title={N.contact}
          icon={icons.Phone}
          accessibilityHint={t.buyer.contract.callLabel(c.store.name)}
          onPress={() => void Linking.openURL(`tel:${c.store.phone}`)}
        />
      ) : null}
    </NoticePlate>
  );
}

/**
 * Справка «Долга нет» (цикл 11): договор закрыт — справку человек скачивает
 * сам, как у лучших (её показывают в другом магазине или банке).
 */
function PayoffCertificate({ c }: { c: MyContract }) {
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const P = t.contracts.payoff;
  const open = async () => {
    setOpening(true);
    setFailed(false);
    try {
      const r = await payoffCertificate(c.id);
      await Linking.openURL(`${apiBaseUrl()}${r.url}`);
    } catch {
      setFailed(true);
    } finally {
      setOpening(false);
    }
  };
  return (
    <NoticePlate title={P.open} text={P.hint} icon={icons.BadgeCheck}>
      <Button
        title={opening ? t.common.loading : P.download}
        variant="soft"
        icon={icons.BadgeCheck}
        accessibilityHint={P.openLabel(c.number)}
        disabled={opening}
        onPress={() => void open()}
      />
      {failed ? (
        <AppText variant="small" tone="danger">
          {t.common.somethingWrongRetry}
        </AppText>
      ) : null}
    </NoticePlate>
  );
}
