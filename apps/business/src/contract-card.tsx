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
import { downPaid as downPaidOf, formatRub } from "@rasrochka/core";
import { businessToday, type ClientLetter } from "@rasrochka/rules";
import { formatDateNear, formatDayMonth, formatPhoneE164, t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  ContactButtons,
  HeroNextDue,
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
import { contractHero, paymentView } from "@rasrochka/views";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useCan } from "@/gate";
import type { Contract } from "@/queries";
import { ContractCalendar, DueFlag } from "./contract-calendar";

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
  onClient,
}: {
  name: string;
  c?: Contract | undefined;
  sub?: string;
  onClient?: () => void;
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
      <Pressable
        style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space.sm }}
        disabled={!onClient}
        {...(onClient
          ? {
              onPress: onClient,
              accessibilityRole: "button",
              accessibilityLabel: `Клиент · ${name}`,
            }
          : {})}
      >
        <Initials
          name={name}
          {...(letter ? { letter } : {})}
          {...(mark?.stop ? { stop: true } : {})}
        />
        <View style={{ flex: 1, gap: space.xxs / 2 }}>
          <AppText variant={onClient ? "bodyStrong" : "heading"} role="heading">
            {name}
          </AppText>
          {onClient && phone ? (
            <AppText variant="small" tone="mute">
              {formatPhoneE164(phone)}
            </AppText>
          ) : null}
          {word ? (
            <AppText variant="small" tone="mute">
              {word}
            </AppText>
          ) : null}
          {c && c.status !== "active" ? <StatusPill kind="contract" status={c.status} /> : null}
        </View>
      </Pressable>
      <ContactButtons
        phone={phone}
        whatsapp={whatsapp}
        callLabel={phone ? t.today.callLabel(`${name} ${formatPhoneE164(phone)}`) : ""}
        whatsappLabel={t.today.whatsappLabel(name)}
      />
    </View>
  );
}

/** Принятый первый взнос (D-103): сумма и день — своей частью полосы и строкой графика. */
function downPaid(c: Contract) {
  return downPaidOf(c.payments);
}

/** Тело договора без шапки клиента; `onAccept` — что делает «Принять». */
export function ContractBody({ c, onAccept }: { c: Contract; onAccept: () => void }) {
  const canAccept = useCan("payments.accept");
  const { colors } = useTheme();
  const sections = ["Финансы", "Товар", "История", "Клиент"] as const;
  const [section, setSection] = useState<(typeof sections)[number]>("Финансы");
  const fullName = [c.client.lastName, c.client.firstName, c.client.middleName]
    .filter(Boolean)
    .join(" ");
  return (
    <View style={{ gap: space.md }}>
      <ClientHead
        name={`${c.client.firstName} ${c.client.lastName}`}
        c={c}
        onClient={() => setSection("Клиент")}
      />
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          borderBottomWidth: 1,
          borderColor: colors.hairline,
        }}
      >
        {sections.map((label) => (
          <Pressable
            key={label}
            accessibilityRole="tab"
            aria-selected={section === label}
            onPress={() => setSection(label)}
            style={{
              minHeight: size.touch,
              justifyContent: "center",
              borderBottomWidth: 2,
              borderBottomColor: section === label ? colors.ink : "transparent",
            }}
          >
            <AppText variant="smallStrong" tone={section === label ? "ink" : "mute"}>
              {label}
            </AppText>
          </Pressable>
        ))}
      </View>
      {section === "Финансы" ? (
        <>
          {c.status === "active" ? (
            <FinanceSummary c={c} {...(canAccept ? { onAccept } : {})} />
          ) : null}
          {c.status !== "active" ? (
            <Card>
              <AppText>
                {K.heroRemaining} · {formatRub(BigInt(c.remainingKop))}
              </AppText>
            </Card>
          ) : null}
          <ContractHistory c={c} section="schedule" />
        </>
      ) : section === "Товар" ? (
        c.items.length ? (
          <ContractGoods c={c} />
        ) : (
          <AppText tone="mute">Товар не указан</AppText>
        )
      ) : section === "История" ? (
        <ContractHistory c={c} section="history" />
      ) : (
        <Card variant="list">
          <ListRow
            title={fullName}
            subtitle={c.client.phone ? formatPhoneE164(c.client.phone) : "Телефон не указан"}
          />
          <ListRow separator title="Договор" trailing={c.number} />
        </Card>
      )}
    </View>
  );
}

/** Линейная сводка из утверждённого варианта summary-balance-action. */
function FinanceSummary({ c, onAccept }: { c: Contract; onAccept?: () => void }) {
  const { colors } = useTheme();
  const hero = contractHero(
    { status: c.status, schedule: c.schedule, overdueKop: c.overdueKop, down: downPaid(c) },
    { today: businessToday(), audience: "store" },
  );
  const late = c.schedule.filter((r) => r.status === "overdue").length;
  const progress = hero.dueKop > 0 ? Math.min(100, (100 * hero.paidKop) / hero.dueKop) : 0;
  const action =
    onAccept && c.remainingKop > 0 ? <Button title={P.accept.open} onPress={onAccept} /> : null;
  const line = { borderTopWidth: 1, borderColor: colors.hairline, paddingTop: space.md };
  return (
    <Card
      style={{
        borderWidth: 1,
        borderColor: colors.hairline,
        borderRadius: 16,
        padding: space.md,
        shadowOpacity: 0,
        gap: space.md,
      }}
    >
      <View style={{ gap: space.xs }}>
        <AppText variant="bodyStrong">Остаток по договору</AppText>
        <AppText variant="stat" numeric>
          {formatRub(BigInt(c.remainingKop))}
        </AppText>
        <View style={{ backgroundColor: colors.hairline, height: 4, borderRadius: 2 }}>
          <View
            style={{
              width: `${progress}%`,
              height: 4,
              borderRadius: 2,
              backgroundColor: colors.good,
            }}
          />
        </View>
        <AppText variant="small" tone="mute">
          {hero.paidLine}
        </AppText>
      </View>
      {hero.overdue ? (
        <View testID="contract-overdue" style={{ ...line, gap: space.xs }}>
          <AppText variant="bodyStrong">Просроченные платежи · {late}</AppText>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: space.xs,
            }}
          >
            <AppText variant="stat" numeric tone="dangerInk">
              {hero.overdue.amount}
            </AppText>
            {action}
          </View>
          <AppText variant="small" tone="mute">
            {hero.overdue.title} · {hero.overdue.since}
          </AppText>
        </View>
      ) : null}
      {hero.next ? (
        <View
          style={{
            ...line,
            flexDirection: "row",
            alignItems: "center",
            gap: space.xs,
            flexWrap: "wrap",
          }}
        >
          <DueFlag />
          <View style={{ flexGrow: 1 }}>
            <AppText variant="small" tone="mute">
              Следующий платёж
            </AppText>
            <AppText variant="bodyStrong">{hero.next.when}</AppText>
          </View>
          <AppText variant="bodyStrong" numeric>
            {hero.next.amount}
          </AppText>
        </View>
      ) : null}
      {!hero.overdue ? action : null}
    </Card>
  );
}

export function ContractHero({ c, onAccept }: { c: Contract; onAccept?: () => void }) {
  const { colors } = useTheme();
  if (c.status !== "active") return null;
  // Что в герое (просрочка, оплачено из, лента, следующий платёж) — одна функция
  // с покупателем и кабинетом (@rasrochka/views). Взнос — своей частью ленты и в
  // «Оплачено» (D-103).
  const hero = contractHero(
    { status: c.status, schedule: c.schedule, overdueKop: c.overdueKop, down: downPaid(c) },
    { today: businessToday(), audience: "store" },
  );
  const overdue = hero.overdue;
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
            aria-label={[overdue.title, overdue.since, overdue.amount].join(", ")}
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
                {overdue.title}
              </AppText>
              <AppText variant="body" tone="dangerInk" numeric>
                {overdue.since}
              </AppText>
            </View>
            <AppText variant="stat" tone="dangerInk" numeric>
              {overdue.amount}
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
            {hero.paidOf}
          </AppText>
        }
        // Под суммой — лента месяцев: по части на взнос и платёж, следующий выделен
        // (12.11.2026, голос владельца) — как у покупателя и в кабинете.
        sub={
          hero.scheduleKop > 0 ? (
            <View style={{ flex: 1 }}>
              <MonthRibbon parts={hero.ribbon} accessibilityLabel={hero.ribbonLabel} delay={300} />
            </View>
          ) : undefined
        }
        footer={
          // Когда платить (голос владельца 10.11.2026): дата слева, сумма справа;
          // не как в месяц — под суммой «в месяц …».
          hero.next ? (
            <HeroNextDue value={hero.next.when} amount={hero.next.amount} note={hero.next.note} />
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
export function ContractHistory({ c, section }: { c: Contract; section?: "history" | "schedule" }) {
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
      {section === "history" || c.status === "cancelled" || items.length === 0 ? null : section ===
        "schedule" ? (
        <ContractCalendar items={items} />
      ) : (
        <View style={{ gap: space.md }}>
          <SectionTitle title={t.native.schedule.title} count={items.length} />
          <ScheduleList items={items} />
        </View>
      )}

      {section !== "schedule" ? (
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
      ) : null}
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
  // Способ (у взноса — «Первый взнос»), вид взноса и статус — @rasrochka/views.
  const v = paymentView(p, "store");
  const method = v.method;
  const date = formatDateNear(p.paidOn, year);
  const confirmed = v.confirmed;
  const down = v.down;
  const status = v.status;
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
