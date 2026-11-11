// Договор у прилавка (11.11.2026, голос владельца: «нажать на человека и
// посмотреть: что за товар, когда первый платёж, второй, где задержки»).
// Открывается из шапки «Принять» (касание по клиенту), а у кого нет приёма
// денег — из строк «Сегодня» и «Найти». Сверху клиент (буква в углу аватара,
// слово метки под именем, звонок), герой «Осталось» с просрочкой, полосой и
// фактами «Следующий / Последний платёж», одна главная кнопка «Принять» (если
// есть payments.accept). Ниже — товары, график строками (опоздания: «с
// опозданием 5 дн.», «Просрочка 12 дн.») и принятые платежи.
//
// Только то, что даёт contracts.view всем ролям: паспорта, документов, PDF,
// поручителей и журнала здесь нет — они в кабинете (clients.passportReveal,
// contracts.documents). Данные — только с сетью: на телефон карточка не
// сохраняется; без сети — обычное «Нет сети» (QueryView).
import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { businessToday, type ClientLetter } from "@rasrochka/rules";
import { formatDateNear, formatPhoneE164, t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  HeroChip,
  HeroFact,
  HeroFacts,
  IconButton,
  IconTile,
  Initials,
  icons,
  ListRow,
  type LucideIcon,
  MoneyHero,
  ScheduleList,
  Screen,
  ScreenHeader,
  SectionTitle,
  StatusPill,
  StatusText,
  scheduleItemsFrom,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Linking, View } from "react-native";
import { BusinessGate, useCan, useMe } from "@/gate";
import { type Contract, contractQuery } from "@/queries";

const K = t.contracts.card;
const P = t.payments;
const rub = (kop: number) => formatRub(BigInt(kop));

const METHOD_ICON: Record<string, LucideIcon> = {
  cash: icons.Banknote,
  card_transfer: icons.ArrowLeftRight,
  bank_transfer: icons.Landmark,
  terminal: icons.CreditCard,
};

export default function ContractRoute() {
  return (
    <BusinessGate>
      <ContractScreen />
    </BusinessGate>
  );
}

function ContractScreen() {
  // from=accept — открыли из «Принять»: «Принять» здесь возвращает назад, а не
  // кладёт в стек второй такой же экран.
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const me = useMe();
  const router = useRouter();
  const query = useQuery(contractQuery(me, id));
  return (
    <Screen testID="biz-contract">
      <ScreenHeader
        variant="detail"
        title={t.business.contract.title}
        onBack={() => router.back()}
        {...(query.data ? { meta: query.data.number } : {})}
      />
      <QueryView query={query}>
        {(c) => <ContractCard c={c} fromAccept={from === "accept"} />}
      </QueryView>
    </Screen>
  );
}

/** Ближайший платёж с сегодняшнего дня и последний принятый — под «Осталось». */
function heroFacts(c: Contract, today: string) {
  const next = c.schedule.find((r) => r.openKop > 0 && r.dueDate >= today) ?? null;
  let last: Contract["payments"][number] | null = null;
  for (const p of c.payments) {
    if (p.status !== "confirmed") continue;
    // В один день с первым взносом последним считаем обычный платёж: взнос — всегда первый.
    const later =
      !last ||
      p.paidOn > last.paidOn ||
      (p.paidOn === last.paidOn && last.kind === "down_payment" && p.kind !== "down_payment");
    if (later) last = p;
  }
  return { next, last };
}

function ContractCard({ c, fromAccept }: { c: Contract; fromAccept: boolean }) {
  const router = useRouter();
  const canAccept = useCan("payments.accept");
  const today = businessToday();
  const year = today.slice(0, 4);
  const name = `${c.client.lastName} ${c.client.firstName}`;
  const mark = c.client.mark;
  const letter = mark.letter as ClientLetter;
  const active = c.status === "active";
  const overdue = active && c.overdueKop > 0;
  const facts = heroFacts(c, today);
  // Полоса — закрытая часть графика: оплачено и списано магазином (как у покупателя).
  const totalKop = c.schedule.reduce((s, r) => s + r.amountKop, 0);
  const paidKop = c.schedule.reduce((s, r) => s + r.paidKop, 0);
  const waivedKop = c.schedule.reduce((s, r) => s + r.waivedKop, 0);
  const phone = c.client.phone;
  return (
    <View style={{ gap: space.lg, marginTop: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Initials name={name} letter={letter} {...(mark.stop ? { stop: true } : {})} />
        <View style={{ flex: 1, gap: space.xxs / 2 }}>
          <AppText variant="heading" role="heading">
            {name}
          </AppText>
          <AppText variant="small" tone="mute">
            {mark.stop ? t.clientMark.stop.spoken : t.clientMark.short[letter]}
          </AppText>
          {active ? null : <StatusPill kind="contract" status={c.status} />}
        </View>
        {phone ? (
          <IconButton
            tone="brand"
            icon={icons.Phone}
            label={t.today.callLabel(`${name} ${formatPhoneE164(phone)}`)}
            onPress={() => void Linking.openURL(`tel:${phone}`)}
          />
        ) : null}
      </View>

      {active ? (
        <MoneyHero
          label={K.heroRemaining}
          kop={BigInt(c.remainingKop)}
          {...(overdue
            ? {
                chip: (
                  <HeroChip
                    tone="danger"
                    icon={icons.TriangleAlert}
                    label={K.overduePill(rub(c.overdueKop))}
                    accessibilityLabel={`${K.overduePill(rub(c.overdueKop))}, ${t.today.overduePill(c.delinquency.overdueDays)}`}
                  />
                ),
              }
            : {})}
          {...(totalKop > 0
            ? { progress: { paidKop: BigInt(paidKop + waivedKop), totalKop: BigInt(totalKop) } }
            : {})}
          sub={
            <AppText variant="small" tone="onMaterialSecondary" numeric>
              {K.heroPaid(rub(paidKop), rub(totalKop - waivedKop))}
            </AppText>
          }
          footer={
            <HeroFacts>
              <HeroFact
                label={K.heroNext}
                amount={facts.next ? rub(facts.next.openKop) : null}
                date={facts.next ? formatDateNear(facts.next.dueDate, year) : null}
              />
              <HeroFact
                label={K.heroLast}
                amount={facts.last ? rub(facts.last.amountKop) : null}
                date={facts.last ? formatDateNear(facts.last.paidOn, year) : K.heroNoPayments}
              />
            </HeroFacts>
          }
        />
      ) : null}

      {canAccept && active && c.remainingKop > 0 ? (
        <Button
          title={P.accept.open}
          icon={icons.Wallet}
          onPress={() => (fromAccept ? router.back() : router.push(`/accept/${c.id}`))}
        />
      ) : null}

      {c.items.length > 0 ? (
        <View style={{ gap: space.md }}>
          <SectionTitle title={K.goods} count={c.items.length} />
          <Card variant="list">
            {c.items.map((item, i) => (
              <ListRow
                key={item.id}
                title={item.qty > 1 ? `${item.name} × ${item.qty}` : item.name}
                {...(item.serial ? { subtitle: item.serial } : {})}
                trailing={rub(item.amountKop)}
                separator={i > 0}
              />
            ))}
          </Card>
        </View>
      ) : null}

      {c.status === "cancelled" || c.schedule.length === 0 ? null : (
        <View style={{ gap: space.md }}>
          <SectionTitle title={t.native.schedule.title} count={c.schedule.length} />
          <ScheduleList items={scheduleItemsFrom(c.schedule, { late: { today } })} />
        </View>
      )}

      <View style={{ gap: space.md }}>
        <SectionTitle title={K.payments} count={c.payments.length} />
        {c.payments.length === 0 ? (
          <AppText tone="mute" style={{ paddingHorizontal: space.xxs }}>
            {K.noPaymentsYet}
          </AppText>
        ) : (
          <Card variant="list">
            {c.payments.map((p, i) => (
              <PaymentRow key={p.id} p={p} year={year} separator={i > 0} />
            ))}
          </Card>
        )}
      </View>
    </View>
  );
}

/** Платёж: сумма, способ и дата; не «Принят» — статусом справа (сторно, отклонён). */
function PaymentRow({
  p,
  year,
  separator,
}: {
  p: Contract["payments"][number];
  year: string;
  separator: boolean;
}) {
  const method =
    p.kind === "down_payment"
      ? P.kind.down_payment
      : (P.method[p.method as keyof typeof P.method] ?? p.method);
  const date = formatDateNear(p.paidOn, year);
  const confirmed = p.status === "confirmed";
  const status = P.status[p.status as keyof typeof P.status] ?? p.status;
  return (
    <ListRow
      title={rub(p.amountKop)}
      titleVariant="bodyStrong"
      subtitle={`${method} · ${date}`}
      leading={
        <IconTile
          icon={p.status === "reversed" ? icons.Undo2 : (METHOD_ICON[p.method] ?? icons.Wallet)}
        />
      }
      leadingWidth={size.avatar}
      {...(confirmed
        ? {}
        : {
            trailing: <StatusText kind="payment" status={p.status as "reversed"} label={status} />,
          })}
      accessibilityLabel={[rub(p.amountKop), method, date, confirmed ? null : status]
        .filter(Boolean)
        .join(", ")}
      separator={separator}
    />
  );
}
