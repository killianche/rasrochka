// Онлайн-оплата взноса (фаза 4, п. 1, D-135; частично заменяет D-097 п. 3):
// «Оплатить» — только если магазин сам подключил ЮKassa. Сумма — очередной
// платёж (по умолчанию), весь остаток или своя, не больше остатка. Деньги
// уходят магазину на странице ЮKassa (карта, СБП); вернувшись, покупатель
// видит «Платёж проходит» → «Оплачено». Комиссии для покупателя нет.
import { formatRub, parseRubInput } from "@rasrochka/core";
import { ONLINE_PAY } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, Button, Chip, Input, icons, NoticePlate, Sheet } from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Linking, Platform, View } from "react-native";
import { keys, type MyContract, onlinePaymentQuery, startPayment } from "@/api/queries";

const B = t.onlinePay.buyer;

/** Сколько предложить: просрочка, иначе очередной платёж; не больше остатка. */
export function suggestedKop(c: Pick<MyContract, "overdueKop" | "nextDueKop" | "remainingKop">) {
  const due = c.overdueKop > 0 ? c.overdueKop : (c.nextDueKop ?? c.remainingKop);
  return Math.min(due, c.remainingKop);
}

/** Страница оплаты: в вебе — в этой же вкладке (вернёт сюда же), в приложении — браузер. */
function openPage(url: string) {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.location.assign(url);
    return;
  }
  void Linking.openURL(url);
}

type Choice = "next" | "all" | "other";

export function PayOnline({ c }: { c: MyContract }) {
  const [open, setOpen] = useState(false);
  if (!c.onlinePay.available || c.status !== "active" || c.remainingKop <= 0) return null;
  const next = suggestedKop(c);
  return (
    <View style={{ gap: space.xs }}>
      <Button
        title={B.payAmount(formatRub(BigInt(next)))}
        icon={icons.CreditCard}
        onPress={() => setOpen(true)}
        accessibilityHint={B.via}
      />
      <AppText variant="small" tone="mute" style={{ paddingHorizontal: space.xxs }}>
        {B.noFee}
      </AppText>
      <Sheet visible={open} onClose={() => setOpen(false)} title={B.sheetTitle}>
        <PaySheet c={c} next={next} />
      </Sheet>
    </View>
  );
}

function PaySheet({ c, next }: { c: MyContract; next: number }) {
  const [choice, setChoice] = useState<Choice>("next");
  const [text, setText] = useState("");
  // Один ключ на нажатие: повтор после обрыва связи — та же попытка, не вторая.
  const [key, setKey] = useState(() => globalThis.crypto.randomUUID());
  const min = Math.max(c.onlinePay.minKop, ONLINE_PAY.minKop);
  const other = parseRubInput(text);
  const amount =
    choice === "next"
      ? next
      : choice === "all"
        ? c.remainingKop
        : other === null
          ? 0
          : Number(other);
  const invalid = amount < min || amount > c.remainingKop;
  const pay = useMutation({
    mutationFn: () => startPayment(c.id, amount, key),
    onSuccess: (r) => {
      if (r.confirmationUrl) openPage(r.confirmationUrl);
    },
  });
  const pick = (k: Choice) => {
    setChoice(k);
    setKey(globalThis.crypto.randomUUID());
  };
  return (
    <View style={{ gap: space.lg }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <Chip
          label={B.next(formatRub(BigInt(next)))}
          selected={choice === "next"}
          onPress={() => pick("next")}
        />
        {c.remainingKop !== next ? (
          <Chip
            label={B.all(formatRub(BigInt(c.remainingKop)))}
            selected={choice === "all"}
            onPress={() => pick("all")}
          />
        ) : null}
        <Chip label={B.other} selected={choice === "other"} onPress={() => pick("other")} />
      </View>
      {choice === "other" ? (
        <Input
          label={B.amount}
          numeric
          keyboardType="decimal-pad"
          value={text}
          onChangeText={(v) => {
            setText(v);
            setKey(globalThis.crypto.randomUUID());
          }}
          hint={B.amountHint(formatRub(BigInt(min)), formatRub(BigInt(c.remainingKop)))}
          {...(text !== "" && invalid
            ? { error: B.amountHint(formatRub(BigInt(min)), formatRub(BigInt(c.remainingKop))) }
            : {})}
        />
      ) : null}
      <AppText variant="small" tone="mute">
        {B.via}
      </AppText>
      {pay.isError ? (
        <AppText variant="small" tone="dangerInk" accessibilityLiveRegion="polite">
          {pay.error instanceof Error ? pay.error.message : B.canceledText}
        </AppText>
      ) : null}
      <Button
        title={amount > 0 ? B.payAmount(formatRub(BigInt(amount))) : B.pay}
        disabled={invalid || pay.isPending}
        loading={pay.isPending}
        onPress={() => pay.mutate()}
      />
    </View>
  );
}

/**
 * Вернулись со страницы оплаты (`?pay=<id>`): спрашиваем статус, пока платёж
 * проходит; оплачено — обновляем договор (график, «Оплачено», история).
 */
export function PaymentReturn({
  attemptId,
  contractId,
}: {
  attemptId: string;
  contractId: string;
}) {
  const queryClient = useQueryClient();
  const [tries, setTries] = useState(0);
  const query = useQuery({
    ...onlinePaymentQuery(attemptId),
    refetchInterval: (q) =>
      q.state.data?.status === "pending" && tries < ONLINE_PAY.pollTimes
        ? ONLINE_PAY.pollSeconds * 1000
        : false,
  });
  const status = query.data?.status;
  const dataAt = query.dataUpdatedAt;
  useEffect(() => {
    if (dataAt > 0) setTries((n) => n + 1);
  }, [dataAt]);
  useEffect(() => {
    if (status === "succeeded") {
      void queryClient.invalidateQueries({ queryKey: keys.contract(contractId) });
      void queryClient.invalidateQueries({ queryKey: keys.contracts });
      void queryClient.invalidateQueries({ queryKey: keys.payments });
    }
  }, [status, contractId, queryClient]);
  if (query.data === undefined) {
    return query.isError ? null : <NoticePlate title={B.pending} text={B.pendingText} />;
  }
  const p = query.data;
  if (p.status === "succeeded" && p.problem === null) {
    return (
      <NoticePlate
        icon={icons.CircleCheck}
        title={B.paid}
        text={B.paidText(formatRub(BigInt(p.amountKop)))}
      />
    );
  }
  if (p.status === "succeeded") return <NoticePlate title={B.problem} text={B.problemText} />;
  if (p.status === "canceled" || p.status === "failed") {
    return <NoticePlate tone="danger" title={B.canceled} text={B.canceledText} />;
  }
  return (
    <NoticePlate title={B.pending} text={tries >= ONLINE_PAY.pollTimes ? B.later : B.pendingText} />
  );
}
