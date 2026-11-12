// Договор у прилавка (11.11.2026, голос владельца: «нажать на человека и
// посмотреть: что за товар, когда первый платёж, второй, где задержки»).
// Две части: шапка клиента (буква в углу аватара, слово метки под именем,
// звонок) и тело договора — герой «Осталось» с просрочкой, полосой и фактами
// «Следующий / Последний платёж», одна главная кнопка «Принять» (если есть
// payments.accept), ниже товары, график строками (опоздания: «с опозданием
// 5 дн.», «Просрочка 12 дн.») и принятые платежи.
//
// Где показывается: частями сразу на экране «Принять» (apps/business/app/
// accept/[id].tsx: шапка, товар с датой покупки, «Осталось», форма, график —
// без вкладок) и целиком (ContractBody) на отдельном экране договора для тех,
// у кого нет приёма денег (apps/business/app/contract/[id].tsx).
//
// Только то, что даёт contracts.view всем ролям: паспорта, документов, PDF,
// поручителей и журнала здесь нет — они в кабинете (clients.passportReveal,
// contracts.documents).
import {
  downPaid as downPaidOf,
  formatRub,
  monthlyKop,
  nextDueRow,
  paymentRibbon,
} from "@rasrochka/core";
import { businessToday, type ClientLetter, daysBetween, whatsappUrl } from "@rasrochka/rules";
import { formatDateNear, formatDayMonth, formatPhoneE164, t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  HeroDue,
  IconButton,
  IconTile,
  Initials,
  icons,
  ListRow,
  type LucideIcon,
  MoneyHero,
  MonthRibbon,
  ScheduleList,
  SectionTitle,
  StatusPill,
  StatusText,
  scheduleItemsFrom,
  useTheme,
} from "@rasrochka/ui-native";
import { Linking, View } from "react-native";
import { useCan } from "@/gate";
import type { Contract } from "@/queries";

const K = t.contracts.card;
const P = t.payments;
const rub = (kop: number) => formatRub(BigInt(kop));

const METHOD_ICON: Record<string, LucideIcon> = {
  cash: icons.Banknote,
  card_transfer: icons.ArrowLeftRight,
  bank_transfer: icons.Landmark,
  terminal: icons.CreditCard,
};

/**
 * Клиент: аватар, имя, под именем — слово метки (или `sub`, пока договор не
 * загружен: номер договора), звонок. `c` — договор с сервера, если уже есть.
 */
export function ClientHead({
  name,
  c,
  sub,
}: {
  name: string;
  c?: Contract | undefined;
  sub?: string;
}) {
  const mark = c?.client.mark;
  const letter = mark?.letter as ClientLetter | undefined;
  const phone = c?.client.phone;
  const whatsapp = c?.client.whatsapp;
  const word = mark?.stop ? t.clientMark.stop.spoken : letter ? t.clientMark.short[letter] : sub;
  return (
    <View
      testID="biz-client-head"
      style={{ flexDirection: "row", alignItems: "center", gap: space.md }}
    >
      <Initials
        name={name}
        {...(letter ? { letter } : {})}
        {...(mark?.stop ? { stop: true } : {})}
      />
      <View style={{ flex: 1, gap: space.xxs / 2 }}>
        <AppText variant="heading" role="heading">
          {name}
        </AppText>
        {word ? (
          <AppText variant="small" tone="mute">
            {word}
          </AppText>
        ) : null}
        {c && c.status !== "active" ? <StatusPill kind="contract" status={c.status} /> : null}
      </View>
      {phone ? (
        <IconButton
          tone="brand"
          icon={icons.Phone}
          label={t.today.callLabel(`${name} ${formatPhoneE164(phone)}`)}
          onPress={() => void Linking.openURL(`tel:${phone}`)}
        />
      ) : null}
      {whatsapp ? (
        <IconButton
          tone="brand"
          icon={icons.MessageCircle}
          label={t.today.whatsappLabel(name)}
          onPress={() => void Linking.openURL(whatsappUrl(whatsapp))}
        />
      ) : null}
    </View>
  );
}

/** Принятый первый взнос (D-103): сумма и день — своей частью полосы и строкой графика. */
function downPaid(c: Contract) {
  return downPaidOf(c.payments);
}

/** Ближайший платёж с сегодняшнего дня и последний принятый — под «Осталось». */
function heroFacts(c: Contract, today: string) {
  const next = nextDueRow(c.schedule);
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
  // Просрочено — с самого раннего просроченного платежа (статус базы, после льготных дней).
  const firstOverdue =
    c.overdueKop > 0 ? c.schedule.find((r) => r.status === "overdue") : undefined;
  return { next, last, firstOverdue, monthlyKop: monthlyKop(c.schedule) };
}

/** Тело договора без шапки клиента; `onAccept` — что делает «Принять». */
export function ContractBody({ c, onAccept }: { c: Contract; onAccept: () => void }) {
  const canAccept = useCan("payments.accept");
  return (
    <View style={{ gap: space.lg }}>
      <ContractHero c={c} {...(canAccept ? { onAccept } : {})} />
      {canAccept && c.status === "active" && c.remainingKop > 0 && c.overdueKop === 0 ? (
        <Button title={P.accept.open} icon={icons.Wallet} onPress={onAccept} />
      ) : null}
      {c.items.length > 0 ? (
        <View style={{ gap: space.md }}>
          <SectionTitle title={K.goods} count={c.items.length} />
          <ContractGoods c={c} />
        </View>
      ) : null}
      <ContractHistory c={c} />
    </View>
  );
}

/**
 * Долг — красной карточкой над героем (макет «А1», выбор владельца 12.11.2026):
 * «Просрочено 20 дней», «с 23 октября», сумма справа; с `onAccept` — кнопка внутри.
 * Герой «Осталось»: «из …» справа, лента месяцев, следующий платёж. У закрытого — ничего.
 */
export function ContractHero({ c, onAccept }: { c: Contract; onAccept?: () => void }) {
  const { colors } = useTheme();
  if (c.status !== "active") return null;
  const today = businessToday();
  const year = today.slice(0, 4);
  const facts = heroFacts(c, today);
  // Полоса — закрытая часть графика: оплачено и списано магазином (как у покупателя).
  const totalKop = c.schedule.reduce((s, r) => s + r.amountKop, 0);
  const paidKop = c.schedule.reduce((s, r) => s + r.paidKop, 0);
  const waivedKop = c.schedule.reduce((s, r) => s + r.waivedKop, 0);
  // Взнос — своей частью ленты и в «Оплачено», как у покупателя и в кабинете (D-103).
  const down = downPaid(c);
  const downKop = down?.amountKop ?? 0;
  const dueAll = rub(downKop + totalKop - waivedKop);
  const paidLine = K.heroPaid(rub(downKop + paidKop), dueAll);
  const overdue = facts.firstOverdue;
  return (
    <View style={{ gap: space.lg }}>
      {overdue ? (
        <View
          testID="contract-overdue"
          style={{
            backgroundColor: colors.dangerSoft,
            borderRadius: radius.lg,
            borderCurve: "continuous",
            padding: space.lg,
            gap: space.md,
          }}
        >
          <View
            accessible
            aria-label={[
              K.overdueTitle(daysBetween(overdue.dueDate, today)),
              K.overdueSince(formatDateNear(overdue.dueDate, year)),
              rub(c.overdueKop),
            ].join(", ")}
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "flex-end",
              justifyContent: "space-between",
              gap: space.md,
            }}
          >
            <View style={{ flexShrink: 1, gap: space.xxs }}>
              <AppText variant="label" tone="dangerInk">
                {K.overdueTitle(daysBetween(overdue.dueDate, today))}
              </AppText>
              <AppText variant="body" tone="dangerInk" numeric>
                {K.overdueSince(formatDateNear(overdue.dueDate, year))}
              </AppText>
            </View>
            <AppText variant="stat" tone="dangerInk" numeric>
              {rub(c.overdueKop)}
            </AppText>
          </View>
          {onAccept && c.remainingKop > 0 ? (
            <Button title={P.accept.open} icon={icons.Wallet} variant="alert" onPress={onAccept} />
          ) : null}
        </View>
      ) : null}
      <MoneyHero
        label={K.heroRemaining}
        kop={BigInt(c.remainingKop)}
        chip={
          <AppText variant="body" tone="onMaterialSecondary" numeric>
            {K.heroPaidOf(dueAll)}
          </AppText>
        }
        // Под суммой — лента месяцев: по части на взнос и платёж, следующий выделен
        // (12.11.2026, голос владельца) — как у покупателя и в кабинете.
        sub={
          totalKop > 0 ? (
            <View style={{ flex: 1 }}>
              <MonthRibbon
                parts={paymentRibbon(c.schedule, down)}
                accessibilityLabel={[
                  paidLine,
                  facts.next ? `${K.heroNext} ${formatDateNear(facts.next.dueDate, year)}` : null,
                ]
                  .filter(Boolean)
                  .join(", ")}
                delay={300}
              />
            </View>
          ) : undefined
        }
        footer={
          // Когда платить (голос владельца 10.11.2026): дата слева, сумма справа;
          // не как в месяц — под суммой «в месяц …».
          facts.next ? (
            <HeroDue
              icon={icons.CalendarClock}
              label={K.heroNext}
              value={formatDateNear(facts.next.dueDate, year)}
              amount={rub(facts.next.openKop)}
              note={
                facts.monthlyKop !== null && facts.next.openKop !== facts.monthlyKop
                  ? K.heroNextMonthly(rub(facts.monthlyKop))
                  : null
              }
              testID="hero-next"
            />
          ) : undefined
        }
      />
    </View>
  );
}

/**
 * Что купил: строки товаров с ценой. `bought` — под первым товаром дата
 * покупки («Куплено 3 октября») и значок сумки (экран «Принять»).
 */
export function ContractGoods({ c, bought = false }: { c: Contract; bought?: boolean }) {
  const year = businessToday().slice(0, 4);
  const day = c.signedOn ?? (c.activatedAt ?? c.createdAt).slice(0, 10);
  if (c.items.length === 0) {
    // Договор без строк товара — хотя бы когда купил.
    return bought ? (
      <AppText variant="small" tone="mute">
        {t.business.accept.bought(formatDateNear(day, year))}
      </AppText>
    ) : null;
  }
  return (
    <Card variant="list" testID="biz-contract-goods">
      {c.items.map((item, i) => {
        const sub =
          bought && i === 0
            ? [t.business.accept.bought(formatDateNear(day, year)), item.serial]
                .filter(Boolean)
                .join(" · ")
            : item.serial;
        return (
          <ListRow
            key={item.id}
            title={item.qty > 1 ? `${item.name} × ${item.qty}` : item.name}
            {...(sub ? { subtitle: sub } : {})}
            {...(bought
              ? { leading: <IconTile icon={icons.ShoppingBag} />, leadingWidth: size.avatar }
              : {})}
            trailing={rub(item.amountKop)}
            separator={i > 0}
          />
        );
      })}
    </Card>
  );
}

/** График строками (опоздания, просрочка) и принятые платежи. */
export function ContractHistory({ c }: { c: Contract }) {
  const today = businessToday();
  const year = today.slice(0, 4);
  const down = downPaid(c);
  // Первый взнос — первой строкой графика своим видом (D-103).
  const items = [
    ...(down
      ? [
          {
            key: "down",
            date: formatDayMonth(down.paidOn),
            amountKop: BigInt(down.amountKop),
            status: "down" as const,
          },
        ]
      : []),
    ...scheduleItemsFrom(c.schedule, { late: { today } }),
  ];
  return (
    <View style={{ gap: space.lg }}>
      {c.status === "cancelled" || c.schedule.length === 0 ? null : (
        <View style={{ gap: space.md }}>
          <SectionTitle title={t.native.schedule.title} count={items.length} />
          <ScheduleList items={items} />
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
  const down = confirmed && p.kind === "down_payment";
  const status = P.status[p.status as keyof typeof P.status] ?? p.status;
  return (
    <ListRow
      title={rub(p.amountKop)}
      titleVariant="bodyStrong"
      subtitle={`${method} · ${date}`}
      leading={
        // Принятый взнос — сиреневым кошельком (D-103).
        down ? (
          <IconTile icon={icons.Wallet} tone="down" />
        ) : (
          <IconTile
            icon={p.status === "reversed" ? icons.Undo2 : (METHOD_ICON[p.method] ?? icons.Wallet)}
          />
        )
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
