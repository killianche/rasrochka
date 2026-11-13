// «Вы поручитель» (E2.4, D-120; 05 §6): условия одного договора — магазин,
// покупатель, что куплено, сколько, график и что будет при просрочке.
// «Я поручитель» отправляет хэш PDF этих условий (подпись поручителя), «Не
// согласен» — тихо, можно передумать, пока договор на подписи. После согласия
// — остаток, просрочка и ближайший платёж. Текст согласия (черновик, ждёт
// юриста) — в «Подробнее». Вход — плашка на «Главной» или «Я поручитель».

import { QueryView } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Details,
  LinkButton,
  ListRow,
  MoneyHero,
  NoticePlate,
  Screen,
  ScreenHeader,
  SectionTitle,
  StatusPill,
} from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { answerGuarantee, guaranteeQuery, keys, type MyGuarantee } from "@/api/queries";
import { day, rub } from "@/format";

const G = t.guarantees.buyer;
const C = t.legal.guarantorConsent;

export default function GuaranteeScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(guaranteeQuery(id));
  return (
    <Screen testID="guarantee">
      <ScreenHeader
        variant="detail"
        title={t.screens.client.guarantee}
        backLabel={t.buyer.home.title}
        onBack={() => router.back()}
      />
      <QueryView query={query}>{(g) => <Guarantee g={g} />}</QueryView>
    </Screen>
  );
}

function Guarantee({ g }: { g: MyGuarantee }) {
  const queryClient = useQueryClient();
  const answer = useMutation({
    mutationFn: (allow: boolean) =>
      answerGuarantee(g.contractId, allow ? (g.documentSha256 as string) : null),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.guarantees }),
  });
  const canAnswer = g.documentSha256 !== null;
  const confirmed = g.status === "confirmed";
  return (
    <View style={{ gap: space.xl, marginTop: space.sm }}>
      <View style={{ gap: space.sm }}>
        <AppText variant="title" role="heading">
          {confirmed ? G.confirmed : G.lead(g.buyer, g.store)}
        </AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
          <StatusPill kind="guarantor" status={g.status} />
          {g.relation ? (
            <AppText variant="small" tone="mute">
              {G.relation(g.relation)}
            </AppText>
          ) : null}
        </View>
      </View>

      {g.alert ? (
        <NoticePlate tone="danger" title={G.alert(g.overdueDays)} text={G.alertText(g.store)} />
      ) : null}

      <MoneyHero label={G.toPay} kop={BigInt(g.installmentsTotalKop)} />

      <Section title={G.goods}>
        {g.items.map((item, i) => (
          <ListRow
            key={`${item.name}-${i}`}
            title={item.name}
            subtitle={t.buyer.contract.itemQty(item.qty)}
            separator={i > 0}
          />
        ))}
        <ListRow title={g.store} subtitle={g.number} separator />
      </Section>

      <Section title={t.buyer.confirm.howMuch}>
        <ListRow title={G.total} trailing={rub(g.totalPriceKop)} />
        <ListRow title={G.down} down trailing={rub(g.downKop)} separator />
        <ListRow title={G.termLabel} trailing={G.term(g.termMonths)} separator />
        {confirmed && g.remainingKop !== null ? (
          <ListRow title={G.remaining} trailing={rub(g.remainingKop)} separator />
        ) : null}
        {confirmed && g.overdueKop > 0 ? (
          <ListRow
            title={G.overdue}
            trailing={G.overdueValue(rub(g.overdueKop), g.overdueDays)}
            separator
          />
        ) : null}
        {confirmed && g.nextDueDate && g.nextDueKop !== null ? (
          <ListRow
            title={G.nextDue}
            subtitle={day(g.nextDueDate)}
            trailing={rub(g.nextDueKop)}
            separator
          />
        ) : null}
      </Section>

      <Section title={G.schedule}>
        {g.schedule.map((row, i) => (
          <ListRow
            key={`${row.dueDate}-${i}`}
            title={day(row.dueDate)}
            trailing={rub(row.amountKop)}
            separator={i > 0}
          />
        ))}
      </Section>

      <Card style={{ gap: space.xs }}>
        <AppText variant="bodyStrong">{G.ifLate}</AppText>
        <AppText variant="small" tone="mute">
          {G.ifLateText}
        </AppText>
        <AppText variant="small" tone="mute">
          {G.notify}
        </AppText>
        <AppText variant="small" tone="mute">
          {G.privacy}
        </AppText>
      </Card>

      {canAnswer ? (
        <View style={{ gap: space.md }}>
          <Details summary={G.consent}>
            <View style={{ gap: space.sm }}>
              <AppText variant="bodyStrong">{C.title}</AppText>
              <AppText variant="small">{C.lead}</AppText>
              {C.sections.map((s) => (
                <View key={s.heading} style={{ gap: space.xxs }}>
                  <AppText variant="small" tone="mute">
                    {s.heading}
                  </AppText>
                  {s.paragraphs.map((p) => (
                    <AppText key={p} variant="small">
                      {p}
                    </AppText>
                  ))}
                </View>
              ))}
              <AppText variant="small" tone="mute">
                {t.legal.versionLine(C.version, C.date, C.draft)}
              </AppText>
            </View>
          </Details>
          {g.status === "declined" ? (
            <AppText variant="small" tone="mute" style={{ textAlign: "center" }}>
              {G.declined}
            </AppText>
          ) : null}
          {answer.isError ? (
            <AppText tone="dangerInk" role="alert">
              {answer.error.message}
            </AppText>
          ) : null}
          <Button
            title={answer.isPending && answer.variables ? G.confirming : G.confirm}
            loading={answer.isPending && answer.variables === true}
            disabled={answer.isPending}
            onPress={() => answer.mutate(true)}
          />
          {g.status === "invited" ? (
            <LinkButton
              title={G.decline}
              onPress={() => {
                if (!answer.isPending) answer.mutate(false);
              }}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Раздел: заголовок и строки в карточке. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <SectionTitle title={title} />
      <Card variant="list">{children}</Card>
    </View>
  );
}
