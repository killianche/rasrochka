// Договор покупателя (08 §1.2): осталось и прогресс, магазин (позвонить,
// адрес), ближайшие платежи и весь график, принятые магазином платежи (сторно —
// «Отменён» с причиной), PDF договора. Оплат в приложении нет (D-097): платёж
// отмечает магазин, он появляется здесь сам.
//
// Цикл 12 (разбор А-1): статус — пилюлей под названием; при просрочке сверху
// «К оплате сейчас» с пилюлей (как на главной); товары, цены, документы — в
// «Подробнее»: не пропали, а не мозолят глаз; что делал магазин — на виду.
//
// Редизайн 10.11.2026 (§5.3): шапка — картинка товара 88, название, магазин и
// пилюля статуса, номер договора — тихо справа вверху. Герой (голос владельца
// 10.11.2026 «непонятно, когда последний раз платил, сколько осталось»): крупно
// «Осталось», при просрочке — чип «Просрочка 15 000 ₽», под суммой два факта:
// «Следующий платёж» и «Последний платёж» (если был платёж по графику) —
// как в кабинете. 11.11.2026: первый взнос — в «Оплачено» и строкой графика.
// 12.11.2026 (голос владельца): полоса — частями по платежам; «Платёж в месяц»
// отдельным фактом, у «Следующего платежа» — дата, сумма — только если к
// оплате не столько, сколько в месяц, или строка уже частично оплачена.
// График — строками без легенды кружков; «Позвонить» — одно, в карточке
// магазина; условия — в «Подробнее».

import { QueryView } from "@rasrochka/app-shell";
import { dueState, PAYOFF_CERTIFICATE, whatsappUrl } from "@rasrochka/rules";
import { formatDateNear, formatDateTime, t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Details,
  dueStatus,
  HeroChip,
  HeroFact,
  HeroFacts,
  IconButton,
  IconTile,
  icons,
  ListRow,
  MoneyHero,
  NoticePlate,
  PaidProgress,
  Screen,
  ScreenHeader,
  SectionTitle,
  StatusPill,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { contractQuery, documentLink, type MyContract, payoffCertificate } from "@/api/queries";
import { apiBaseUrl } from "@/api/session";
import { businessToday, day, rub } from "@/format";
import { GoodsPicture } from "@/ui/goods-picture";
import { PaymentRow, ScheduleRows } from "@/ui/payment-row";
import { downPaid, heroFacts, paymentSegments } from "@/ui/schedule";

const C = t.buyer.contract;
const K = t.contracts.card;

export default function ContractScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(contractQuery(id));
  return (
    <Screen testID="contract">
      <ScreenHeader
        variant="detail"
        backLabel={t.buyer.home.title}
        onBack={() => router.back()}
        {...(query.data ? { meta: query.data.number } : {})}
      />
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
  const overdueNow = c.status === "active" && c.overdueKop > 0;
  const days = t.buyer.overdue.days(c.overdueDays);
  const call = c.store.phone ? () => void Linking.openURL(`tel:${c.store.phone}`) : null;
  const whatsapp = c.store.whatsapp;
  const today = businessToday();
  const year = today.slice(0, 4);
  const facts = heroFacts(c, today);
  // Первый взнос — в «Оплачено» и полосе героя и первой строкой графика (11.11.2026).
  const down = downPaid(c);
  const downKop = down?.amountKop ?? 0;
  // Закрытый договор: последний платёж, а если по графику не платили (всё списано) — взнос.
  const lastPaid = facts.last ?? down;
  return (
    <View style={{ gap: space.lg, marginTop: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.lg }}>
        <GoodsPicture title={c.title} photoUrl={c.photoUrl} size="header" />
        <View style={{ flex: 1, gap: space.xs }}>
          <AppText variant="heading" role="heading">
            {c.title ?? c.number}
          </AppText>
          <AppText variant="small" tone="mute">
            {c.store.name}
          </AppText>
          <StatusPill
            kind="contract"
            status={c.status}
            {...(c.status === "awaiting_signature" && !c.awaitsMe
              ? { label: t.buyer.contract.awaitingStore }
              : {})}
          />
        </View>
      </View>

      {/* У отменённого долга нет — «Осталось» не показываем (разбор цикла 7, М-1).
          Закрытый — без героя: справка ниже и строка «Последний платёж». */}
      {c.status === "active" || c.status === "awaiting_signature" ? (
        <MoneyHero
          label={t.buyer.home.remaining}
          kop={BigInt(c.remainingKop)}
          {...(overdueNow
            ? {
                chip: (
                  <HeroChip
                    tone="danger"
                    icon={icons.TriangleAlert}
                    label={K.overduePill(rub(c.overdueKop))}
                    accessibilityLabel={`${K.overduePill(rub(c.overdueKop))}, ${t.buyer.overdue.pill(days)}`}
                  />
                ),
              }
            : facts.next && c.status === "active"
              ? // Срок ближайшего — тем же словом, что на «Рассрочках» и в «Платежах».
                {
                  chip: (
                    <HeroChip
                      icon={icons.Clock}
                      label={dueStatus(dueState(facts.next.dueDate, today)).label}
                    />
                  ),
                }
              : {})}
          // Полоса оплаты — тот же PaidProgress, что на «Рассрочках», но со взносом: внесённый
          // взнос и закрытая часть графика (оплачено и списано магазином). Под ней одна
          // строка «Оплачено 7 499 ₽ из 83 089 ₽» — со взносом, как в кабинете; списанное
          // платить не нужно — в «из» не входит. Остальное — в графике ниже
          // (11.11.2026, «слишком много текста»).
          sub={
            <PaidProgress
              tone="material"
              paidKop={BigInt(c.paidKop + c.waivedKop)}
              downKop={BigInt(downKop)}
              totalKop={BigInt(downKop + c.installmentsTotalKop)}
              segments={paymentSegments(c, downKop)}
              delay={300}
              style={{ flex: 1, marginTop: space.sm }}
              label={
                <View style={{ gap: space.xxs / 2, flexShrink: 1 }}>
                  <AppText variant="small" tone="onMaterialSecondary" numeric>
                    {t.native.schedule.paidOf(
                      rub(downKop + c.paidKop),
                      rub(downKop + c.installmentsTotalKop - c.waivedKop),
                    )}
                  </AppText>
                  {c.waivedKop > 0 ? (
                    <AppText variant="small" tone="onMaterialSecondary" numeric>
                      {C.waived(rub(c.waivedKop))}
                    </AppText>
                  ) : null}
                </View>
              }
            />
          }
          footer={
            // Когда платить — сразу под суммой (голос владельца 10.11.2026); когда платили —
            // только если был платёж по графику: взнос уже виден в «Оплачено».
            <HeroFacts>
              {facts.monthlyKop !== null ? (
                <HeroFact label={K.heroMonthly} value={rub(facts.monthlyKop)} />
              ) : null}
              <HeroFact
                label={K.heroNext}
                value={facts.next ? formatDateNear(facts.next.dueDate, year) : null}
                note={
                  // Строка не такая, как в месяц, или часть уже внесена — сумма видна.
                  facts.next &&
                  (facts.next.openKop !== facts.monthlyKop ||
                    facts.next.rowKop !== facts.monthlyKop)
                    ? K.heroNextDue(rub(facts.next.openKop))
                    : null
                }
              />
              {facts.last ? (
                <HeroFact
                  label={K.heroLast}
                  value={rub(facts.last.amountKop)}
                  note={formatDateNear(facts.last.paidOn, year)}
                />
              ) : null}
            </HeroFacts>
          }
        />
      ) : c.status === "cancelled" ? null : (
        <AppText variant="small" tone="mute" numeric style={{ paddingHorizontal: space.xxs }}>
          {lastPaid
            ? K.lastPaidLine(formatDateNear(lastPaid.paidOn, year), rub(lastPaid.amountKop))
            : K.noPaymentsYet}
        </AppText>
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

      {/* У отменённого графика нет (разбор цикла 9). Лента кружков с легендой
          убрана (владелец не понял её, 10.11.2026) — график строками: дата, сумма, знак. */}
      {c.status === "cancelled" || c.schedule.length === 0 ? null : (
        <View style={{ gap: space.md, marginTop: space.sm }}>
          <SectionTitle
            title={t.native.schedule.title}
            count={c.installmentsCount + (down ? 1 : 0)}
          />
          <ScheduleRows c={c} today={today} down={down} />
        </View>
      )}

      <View style={{ gap: space.md, marginTop: space.sm }}>
        <SectionTitle title={C.payments} count={c.payments.length} />
        {c.payments.length === 0 ? (
          <AppText tone="mute" style={{ paddingHorizontal: space.xxs }}>
            {C.paymentsEmpty}
          </AppText>
        ) : (
          <Card variant="list">
            {c.payments.map((p, i) => (
              <PaymentRow key={p.id} p={p} separator={i > 0} />
            ))}
          </Card>
        )}
      </View>

      <View style={{ gap: space.md, marginTop: space.sm }}>
        <SectionTitle title={C.store} />
        <Card variant="list">
          <ListRow
            title={c.store.name}
            titleVariant="bodyStrong"
            {...(c.store.address ? { subtitle: c.store.address } : {})}
            leading={<IconTile icon={icons.Store} />}
            leadingWidth={size.avatar}
            {...(call || whatsapp
              ? {
                  action: (
                    <View style={{ flexDirection: "row", gap: space.xs }}>
                      {call ? (
                        <IconButton
                          tone="brand"
                          icon={icons.Phone}
                          label={C.callLabel(c.store.name)}
                          onPress={call}
                        />
                      ) : null}
                      {whatsapp ? (
                        <IconButton
                          tone="brand"
                          icon={icons.MessageCircle}
                          label={C.whatsappLabel(c.store.name)}
                          onPress={() => void Linking.openURL(whatsappUrl(whatsapp))}
                        />
                      ) : null}
                    </View>
                  ),
                }
              : {})}
          />
        </Card>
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
          <ListRow title={C.downPayment} down trailing={rub(c.prices.downPaymentKop)} separator />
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
