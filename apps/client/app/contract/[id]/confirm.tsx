// Подтверждение договора (E1.6г, 08 §1.2, D-081): раскрытие условий до
// подписи — что и где, сколько (цена, взнос, наценка в ₽, цена в рассрочку,
// платежи), график, поручители, дополнительные пункты простым языком, PDF.
// Слова — общие с кабинетом и PDF (t.domain.installment, t.contracts), суммы —
// поля договора из API, своих формул нет. «Подтверждаю» отправляет хэш PDF
// этих условий; «Это не я» — причина магазину, договор не подтверждается.
// Вид (редизайн 10.11.2026, §5.3): товар картинкой, цена в рассрочку и
// платежи — героем на материальной карточке; разделы — карточками со строками;
// весь юридический текст условий остаётся на экране.

import { isUnknownOutcome } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { formatShareBp } from "@rasrochka/core";
import { CLIENT, CONTRACTS, clientHref } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Chip,
  Input,
  icons,
  LinkButton,
  ListRow,
  MoneyHero,
  NoticePlate,
  Screen,
  ScreenHeader,
  SectionTitle,
  SuccessScreen,
} from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Linking, View } from "react-native";
import {
  confirmContract,
  contractQuery,
  type DisputeReason,
  disputeContract,
  documentLink,
  invalidateMine,
  type MyContract,
} from "@/api/queries";
import { apiBaseUrl } from "@/api/session";
import { businessToday, rub } from "@/format";
import { GoodsPicture } from "@/ui/goods-picture";
import { ScheduleRows } from "@/ui/payment-row";

const F = t.buyer.confirm;
const I = t.domain.installment;

export default function ConfirmScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(contractQuery(id));
  return (
    <Screen testID="confirm">
      {/* Заголовок — крупно в начале экрана, как у договора: в шапке он налезал на «Назад». */}
      <ScreenHeader variant="detail" backLabel={t.buyer.home.title} onBack={() => router.back()} />
      <QueryView query={query}>{(c) => <Confirm c={c} />}</QueryView>
    </Screen>
  );
}

function Confirm({ c }: { c: MyContract }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const k = c.terms.confirmation;
  const [disputing, setDisputing] = useState(false);
  // Второе нажатие до перерисовки — без второго запроса.
  const busy = useRef(false);
  const confirm = useMutation({
    mutationFn: () => confirmContract(c.id, k.documentSha256 ?? ""),
    onSettled: () => {
      busy.current = false;
    },
    onSuccess: () => invalidateMine(queryClient),
  });

  if (confirm.isSuccess || k.confirmed) {
    return (
      <SuccessScreen
        art="check"
        title={F.confirmedTitle}
        message={F.confirmedText}
        doneTitle={F.done}
        onDone={() => router.dismissTo(clientHref("home"))}
      />
    );
  }
  if (k.disputedAt !== null) {
    return (
      <NoticePlate
        tone="danger"
        title={F.disputedTitle}
        text={F.disputedText}
        style={{ marginTop: space.lg }}
      />
    );
  }
  const canAnswer = k.isBuyer && c.status === "awaiting_signature" && CONTRACTS.confirm.app;

  return (
    <View style={{ gap: space.xl, marginTop: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.lg }}>
        <GoodsPicture title={c.title} photoUrl={c.photoUrl} size="card" />
        <View style={{ flex: 1, gap: space.xxs }}>
          <AppText variant="heading" role="heading">
            {F.title}
          </AppText>
          <AppText variant="small" tone="mute">
            {c.title ?? c.number}
          </AppText>
        </View>
      </View>
      <AppText tone="mute" style={{ marginTop: -space.sm }}>
        {F.lead}
      </AppText>

      <MoneyHero
        label={I.totalPrice}
        kop={BigInt(c.prices.totalPriceKop)}
        footer={
          <AppText variant="small" tone="onMaterialSecondary">
            {t.contracts.summary.fixed}
          </AppText>
        }
      />

      <Section title={F.what}>
        {c.items.map((item, i) => (
          <ListRow
            key={`${item.name}-${i}`}
            title={item.name}
            subtitle={t.buyer.contract.itemQty(item.qty)}
            trailing={rub(item.amountKop)}
            separator={i > 0}
          />
        ))}
        <ListRow title={c.store.name} subtitle={c.store.address ?? undefined} separator />
      </Section>

      <Section title={F.howMuch}>
        <ListRow title={I.price} trailing={rub(c.prices.cashPriceKop)} />
        <ListRow title={I.downPayment} down trailing={rub(c.prices.downPaymentKop)} separator />
        <ListRow
          title={I.markupTotal}
          subtitle={
            c.terms.markupShareBp !== null
              ? t.contracts.summary.markupShare(formatShareBp(c.terms.markupShareBp))
              : undefined
          }
          trailing={rub(c.prices.markupKop)}
          separator
        />
        <ListRow
          title={I.remaining}
          subtitle={payments(c)}
          trailing={rub(c.installmentsTotalKop)}
          separator
        />
      </Section>

      <Section title={F.schedule} plain>
        <ScheduleRows c={c} today={businessToday()} />
      </Section>

      <Section title={F.guarantors}>
        {c.terms.guarantors.length === 0 ? (
          <ListRow title={F.noGuarantors} />
        ) : (
          c.terms.guarantors.map((g, i) => (
            <ListRow
              key={`${g.name}-${i}`}
              title={g.name}
              subtitle={g.relation ?? undefined}
              separator={i > 0}
            />
          ))
        )}
      </Section>

      <Section title={F.clauses} plain>
        {c.terms.clauses.length === 0 ? (
          <AppText tone="mute" style={{ paddingHorizontal: space.xxs }}>
            {F.noClauses}
          </AppText>
        ) : (
          c.terms.clauses.map((key) => {
            const clause = t.contracts.clauses[key as keyof typeof t.contracts.clauses];
            return clause ? (
              <Card key={key}>
                <AppText variant="bodyStrong">{clause.title}</AppText>
                <AppText variant="small" tone="mute" style={{ marginTop: space.xs }}>
                  {clause.text}
                </AppText>
              </Card>
            ) : null;
          })
        )}
      </Section>

      <PdfButton c={c} />

      {canAnswer && !disputing ? (
        <View style={{ gap: space.md }}>
          {confirm.isError ? (
            <AppText tone="dangerInk" role="alert">
              {isUnknownOutcome(confirm.error) ? F.unknownOutcome : confirm.error.message}
            </AppText>
          ) : null}
          <Button
            title={
              confirm.isPending
                ? F.submitting
                : isUnknownOutcome(confirm.error)
                  ? t.common.retry
                  : F.submit
            }
            loading={confirm.isPending}
            onPress={() => {
              if (busy.current) return;
              busy.current = true;
              confirm.mutate();
            }}
          />
          <LinkButton title={F.notMe} onPress={() => setDisputing(true)} />
        </View>
      ) : null}
      {canAnswer && disputing ? <Dispute c={c} onCancel={() => setDisputing(false)} /> : null}
    </View>
  );
}

/** Раздел: заголовок и строки в карточке; `plain` — содержимое без своей карточки. */
function Section({
  title,
  plain = false,
  children,
}: {
  title: string;
  plain?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={{ gap: space.md }}>
      <SectionTitle title={title} />
      {plain ? children : <Card variant="list">{children}</Card>}
    </View>
  );
}

/** «6 платежей — 5 по 6 650 ₽ и последний 6 389 ₽» — та же фраза, что в кабинете и PDF. */
function payments(c: MyContract): string {
  const rows = c.schedule;
  const regular = rows[0]?.amountKop ?? 0;
  const last = rows.at(-1)?.amountKop ?? 0;
  return I.paymentsPhrase(rows.length, rub(regular), rub(last));
}

function PdfButton({ c }: { c: MyContract }) {
  const [opening, setOpening] = useState(false);
  const pdf = c.documents[0];
  if (!pdf) return null;
  return (
    <Button
      title={opening ? t.buyer.contract.pdfOpening : F.pdf}
      variant="outline"
      icon={icons.FileText}
      loading={opening}
      onPress={async () => {
        setOpening(true);
        try {
          const link = await documentLink(c.id, pdf.id);
          await Linking.openURL(`${apiBaseUrl()}${link.url}`);
        } finally {
          setOpening(false);
        }
      }}
    />
  );
}

function Dispute({ c, onCancel }: { c: MyContract; onCancel: () => void }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState<DisputeReason>(CLIENT.disputeReasons[0]);
  const [comment, setComment] = useState("");
  const [touched, setTouched] = useState(false);
  const needsText = reason === "other" && comment.trim() === "";
  const send = useMutation({
    mutationFn: () => disputeContract(c.id, reason, comment.trim() === "" ? null : comment.trim()),
    onSuccess: () => invalidateMine(queryClient),
  });
  return (
    <Card>
      <AppText variant="heading" role="heading">
        {F.disputeTitle}
      </AppText>
      <AppText variant="small" tone="mute" style={{ marginTop: space.xs }}>
        {F.disputeLead}
      </AppText>
      <View style={{ gap: space.sm, marginTop: space.lg }}>
        {CLIENT.disputeReasons.map((r) => (
          <Chip
            key={r}
            label={F.reasons[r]}
            selected={reason === r}
            onPress={() => setReason(r)}
            variant="outline"
          />
        ))}
      </View>
      <Input
        label={F.comment}
        value={comment}
        onChangeText={setComment}
        maxLength={CLIENT.disputeCommentMax}
        error={touched && needsText ? F.commentRequired : undefined}
        style={{ marginTop: space.lg }}
      />
      {send.isError ? (
        <AppText tone="dangerInk" role="alert" style={{ marginTop: space.sm }}>
          {isUnknownOutcome(send.error) ? F.unknownOutcome : send.error.message}
        </AppText>
      ) : null}
      <View style={{ gap: space.sm, marginTop: space.lg }}>
        <Button
          title={send.isPending ? F.sending : F.send}
          variant="outline"
          loading={send.isPending}
          onPress={() => {
            setTouched(true);
            if (!needsText && !send.isPending) send.mutate();
          }}
        />
        <LinkButton title={t.common.cancel} onPress={onCancel} />
      </View>
    </Card>
  );
}
