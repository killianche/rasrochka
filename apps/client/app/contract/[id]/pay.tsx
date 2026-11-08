// «Как оплатить» (08 §1.2, 03 п. 1.16): к оплате, реквизиты магазина —
// перевод по номеру (СБП), на карту, наличными в магазине — с «Скопировать»,
// комментарий к переводу «А-000001, Фамилия». Главное — «Я оплатил».

import { QueryView } from "@rasrochka/app-shell";
import { formatPhoneE164, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, Button, Card, CopyField, Screen, ScreenHeader } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import { contractQuery, type MyContract } from "@/api/queries";
import { day, rub } from "@/format";

const P = t.buyer.pay;

const copy = async (value: string) => {
  await Clipboard.setStringAsync(value).catch(() => undefined);
};

export default function PayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(contractQuery(id));
  return (
    <Screen testID="pay">
      <ScreenHeader variant="detail" title={P.title} onBack={() => router.back()} />
      <QueryView query={query}>{(c) => <Pay c={c} />}</QueryView>
    </Screen>
  );
}

function Pay({ c }: { c: MyContract }) {
  const router = useRouter();
  const pay = c.store.payment;
  const field = (label: string, value: string, hint?: string) => (
    <CopyField
      label={label}
      value={value}
      {...(hint ? { hint } : {})}
      copyTitle={P.copy}
      copiedTitle={P.copied}
      copyAccessibilityLabel={P.copyLabel(label)}
      onCopy={copy}
    />
  );
  const due =
    c.overdueKop > 0
      ? P.overdueDue(rub(c.overdueKop))
      : c.nextDueDate && c.nextDueKop !== null
        ? P.due(rub(c.nextDueKop), day(c.nextDueDate))
        : P.nothingDue;
  return (
    <View style={{ gap: space.lg, marginTop: space.lg }}>
      <AppText variant="heading" role="heading" numeric>
        {due}
      </AppText>
      {pay === null ? (
        <Card>
          <AppText>{P.noDetails}</AppText>
        </Card>
      ) : (
        <>
          {pay.sbpPhone ? (
            <Card>
              {field(
                P.sbp,
                formatPhoneE164(pay.sbpPhone),
                [pay.sbpBank, pay.recipient].filter(Boolean).join(" · "),
              )}
            </Card>
          ) : null}
          {pay.cardNumber ? (
            <Card>{field(P.card, pay.cardNumber.replace(/(\d{4})(?=\d)/g, "$1 "))}</Card>
          ) : null}
          <Card>
            {field(P.comment, P.commentValue(c.number, c.buyerLastName), pay.note ?? undefined)}
          </Card>
          {pay.cashAddress ? (
            <Card>
              <AppText variant="small" tone="mute">
                {P.cash}
              </AppText>
              <AppText variant="bodyStrong">{pay.cashAddress}</AppText>
              {pay.cashHours ? <AppText tone="mute">{pay.cashHours}</AppText> : null}
            </Card>
          ) : null}
        </>
      )}
      {c.status === "active" ? (
        <>
          <Button title={P.claim} onPress={() => router.push(`/contract/${c.id}/claim`)} />
          <AppText variant="small" tone="mute">
            {P.claimHint}
          </AppText>
        </>
      ) : null}
    </View>
  );
}
