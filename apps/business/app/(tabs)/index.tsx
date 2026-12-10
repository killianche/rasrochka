// «Сегодня» у прилавка (E2.1; редизайн 10.11.2026, макет app-today-390): сверху
// заголовок «Сегодня 10 ноября» (дата тоном mute) и герой на материальной
// карточке — «Принято сегодня» крупно со счётом, голубая полоса «принято / ждём»,
// строка «Ждём ещё 67 500 ₽» и чип «6 клиентов». Ниже те же очереди «С кого
// начинать» и «Ждём сегодня», что в кабинете (тот же ответ /v1/org/today,
// порядок — сервер по COLLECTIONS.priority). Строка — одной высоты: аватар с
// буквой клиента в углу (полное слово метки — в подписи для диктора), имя, один
// факт «⚠ 40 дн.», сумма и знак действия; касание строки — «Принять» (одно
// главное действие; без права приёма — карточка договора). Пока платёж в очереди отправки — вместо дней «ждёт
// отправки» или «не отправлено».
//
// Блоки (итог дня, пусто, очереди) и их порядок — реестр окон
// packages/rules/src/screens/business.ts, today.blocks; код — TODAY_BLOCKS.
//
// Движение (§2.7): блоки поднимаются ступенькой, строки — своей ступенькой
// motion.rowStep; у «Ждём сегодня» пульсирует точка; принятая строка тает,
// остальные плавно встают на её место. При уменьшении движения — сразу итог.

import { QueryView } from "@rasrochka/app-shell";
import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import type { DeviceRow, DeviceToday } from "@rasrochka/offline";
import {
  type BlockIdOf,
  type BlockImpls,
  BUSINESS_SCREENS,
  businessHref,
  type ClientLetter,
  COLLECTIONS,
  clockSkewTooBig,
  LISTS,
  renderBlocks,
} from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
import { motion, size, space } from "@rasrochka/tokens";
import {
  Appear,
  AppText,
  Card,
  EmptyState,
  HeroChip,
  Icon,
  IconBadge,
  Initials,
  icons,
  LinkButton,
  ListRow,
  Money,
  MoneyHero,
  NoticePlate,
  Screen,
  ScreenHeader,
  SectionTitle,
  StatusText,
  useTheme,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Fragment, type ReactNode, useState, useSyncExternalStore } from "react";
import { View } from "react-native";
import Animated, { Easing, FadeOut, LinearTransition } from "react-native-reanimated";
import { clock } from "@/device";
import { useCan, useMe } from "@/gate";
import { useLivePollMs } from "@/live";
import { MerchantOverview } from "@/merchant-overview";
import { useOutbox } from "@/outbox";
import { OutboxSummary } from "@/outbox-summary";
import { accountPreviewEnabled } from "@/preview-settings";
import { loadSaved, todayQuery } from "@/queries";
import { useSeedFromDevice } from "@/saved";

const T = t.today;
type TodayBlock = BlockIdOf<typeof BUSINESS_SCREENS.today>;
const shortName = (c: DeviceRow["client"]) => `${c.firstName} ${c.lastName.slice(0, 1)}.`;

export default function TodayScreen() {
  return accountPreviewEnabled ? <MerchantOverview /> : <CounterScreen />;
}

function CounterScreen() {
  const me = useMe();
  const options = todayQuery(me);
  useSeedFromDevice(options.queryKey, () => loadSaved(me).then((s) => s.today));
  // Поток событий подключён — опрос редкий; нет — раз в минуту.
  const query = useQuery({ ...options, refetchInterval: useLivePollMs() });
  const skew = useSyncExternalStore(clock.subscribe, clock.skewMs, clock.skewMs);
  const minutes = Math.round(Math.abs(skew) / 60_000);
  return (
    <Screen testID="biz-today">
      <ScreenHeader
        title={T.title}
        {...(query.data ? { titleMute: formatDayMonth(query.data.date) } : {})}
      />
      <View style={{ gap: space.md, marginTop: space.sm }}>
        {clockSkewTooBig(skew) ? (
          <NoticePlate
            tone="danger"
            title={skew < 0 ? t.business.clock.ahead(minutes) : t.business.clock.behind(minutes)}
          />
        ) : null}
        <OutboxSummary />
        <QueryView query={query}>{(data) => <Queues data={data} />}</QueryView>
      </View>
    </Screen>
  );
}

/** Строк со ступенькой не больше этого: экран успокаивается за 1,2 с (09 §6). */
const STAGGER_ROWS = 8;
/** Ступенька строк в шагах Appear (motion.step): строки идут чаще блоков (motion.rowStep). */
const ROW_STEP = motion.rowStep / motion.step;
const B = t.business.today;
const [e1, e2, e3, e4] = motion.ease;
const SETTLE = LinearTransition.duration(motion.rise).easing(Easing.bezier(e1, e2, e3, e4));
const MELT = FadeOut.duration(motion.rise / 2);

/** Блоки «Сегодня» — порядок и наличие в реестре окон (business.ts, today.blocks). */
export const TODAY_BLOCKS: BlockImpls<TodayBlock, DeviceToday, ReactNode> = {
  hero: {
    rises: true,
    render: (data, { step }) => (
      <Appear index={step}>
        <DayHero data={data} />
      </Appear>
    ),
  },
  empty: {
    render: (data) =>
      data.overdue.length + data.dueToday.length === 0 ? (
        <EmptyState
          icon={icons.CalendarClock}
          art="calendar"
          title={t.business.today.emptyTitle}
          message={t.business.today.emptyText}
        />
      ) : null,
  },
  overdue: {
    rises: true,
    render: (data, { step }) =>
      data.overdue.length > 0 ? (
        <Queue
          title={T.queue.title}
          hint={T.queue.why[COLLECTIONS.priority]}
          rows={data.overdue}
          limit={COLLECTIONS.queueSize}
          overdue
          first={step}
          firstAccept={data.dueToday.length === 0}
        />
      ) : null,
  },
  "due-today": {
    rises: true,
    render: (data, { step }) =>
      data.dueToday.length > 0 ? (
        <Queue
          title={T.dueToday}
          rows={data.dueToday}
          limit={LISTS.previewRows}
          overdue={false}
          live
          first={step}
          firstAccept
        />
      ) : null,
  },
};

function Queues({ data }: { data: DeviceToday }) {
  return (
    <View style={{ gap: space.xxl - space.xxs }}>
      {renderBlocks(BUSINESS_SCREENS.today.blocks, TODAY_BLOCKS, data, (id, node: ReactNode) => (
        <Fragment key={id}>{node}</Fragment>
      ))}
    </View>
  );
}

/**
 * Главная цифра дня: «Принято сегодня» крупно со счётом на материальной
 * карточке, голубая полоса — какая часть дня уже пришла, под ней — сколько ещё
 * ждём, справа — от скольких клиентов.
 */
function DayHero({ data }: { data: DeviceToday }) {
  const accepted = BigInt(data.total.amountKop);
  const queue = [...data.overdue, ...data.dueToday];
  const waiting = queue.reduce((sum, r) => sum + BigInt(r.dueKop), 0n);
  const waitingText = formatRub(waiting);
  const spoken =
    queue.length > 0
      ? T.hero.waiting(rubAccessibilityLabel(waiting), queue.length)
      : data.total.count > 0
        ? T.hero.done(data.total.count)
        : undefined;
  return (
    <MoneyHero
      label={T.hero.label}
      kop={accepted}
      delay={motion.step}
      {...(accepted + waiting > 0n
        ? { progress: { paidKop: accepted, totalKop: accepted + waiting } }
        : {})}
      sub={
        queue.length > 0 ? (
          <AppText variant="small" tone="onMaterialSecondary" numeric aria-label={spoken}>
            {`${B.heroWaiting} `}
            <AppText variant="smallStrong" tone="onMaterial" numeric>
              {waitingText}
            </AppText>
          </AppText>
        ) : data.total.count > 0 ? (
          <AppText variant="small" tone="onMaterialSecondary" aria-label={spoken}>
            {B.heroNoOneLeft}
          </AppText>
        ) : undefined
      }
      subEnd={
        queue.length > 0 ? (
          <HeroChip label={B.heroClients(queue.length)} />
        ) : data.total.count > 0 ? (
          <HeroChip label={B.heroPayments(data.total.count)} />
        ) : undefined
      }
    />
  );
}

function Queue({
  title,
  hint,
  rows,
  limit,
  overdue,
  live = false,
  first,
  firstAccept = false,
}: {
  title: string;
  hint?: string;
  rows: readonly DeviceRow[];
  limit: number;
  overdue: boolean;
  /** «Живой» раздел — пульсирующая точка у заголовка. */
  live?: boolean;
  /** Номер блока на экране — с него начинается ступенька строк. */
  first: number;
  /** У первой строки — залитая «Принять» (одна на экран), у остальных — знак. */
  firstAccept?: boolean;
}) {
  const { reduceMotion } = useTheme();
  const [open, setOpen] = useState(false);
  const visible = open ? rows : rows.slice(0, limit);
  return (
    <View style={{ gap: space.md }}>
      <Appear index={first}>
        {/* Почему такой порядок — для диктора; глазами порядок понятен и так. */}
        <SectionTitle title={title} count={rows.length} live={live} accessibilityHint={hint} />
      </Appear>
      <Card variant="list">
        {visible.map((r, i) => (
          <Animated.View
            key={r.contractId}
            layout={reduceMotion ? undefined : SETTLE}
            exiting={reduceMotion ? undefined : MELT}
          >
            {/* Строки, раскрытые «Показать все», поднимаются своей ступенькой с нуля. */}
            <Appear
              index={
                i < limit
                  ? first + 1 + Math.min(i, STAGGER_ROWS) * ROW_STEP
                  : (i - limit) * ROW_STEP
              }
            >
              <Row row={r} overdue={overdue} separator={i > 0} primary={firstAccept && i === 0} />
            </Appear>
          </Animated.View>
        ))}
      </Card>
      {rows.length > limit ? (
        <LinkButton
          title={open ? t.common.collapse : t.common.showAll(rows.length)}
          expanded={open}
          onPress={() => setOpen((v) => !v)}
        />
      ) : null}
    </View>
  );
}

function Row({
  row,
  overdue,
  separator,
  primary,
}: {
  row: DeviceRow;
  overdue: boolean;
  separator: boolean;
  /** Залитая «Принять» — у одной строки на экране. */
  primary: boolean;
}) {
  const router = useRouter();
  const canAccept = useCan("payments.accept");
  const { entries } = useOutbox();
  const mine = entries.filter((e) => e.contractId === row.contractId);
  const waiting = mine.some((e) => e.status === "queued" || e.status === "sending");
  const failed = mine.find((e) => e.status === "failed");
  const name = shortName(row.client);
  const amount = formatRub(BigInt(row.dueKop));
  const mark = row.client.mark;
  const letter = mark?.letter as ClientLetter | undefined;
  // Пока платёж в очереди — вместо дней «ждёт отправки» / «не отправлено».
  const days = overdue && row.overdueDays > 0 && !failed && !waiting;
  const status = failed
    ? t.network.failed(failed.reason?.message ?? "")
    : waiting
      ? t.network.pending
      : overdue
        ? T.overduePill(row.overdueDays)
        : null;
  // Подпись собрана целиком: метка словом (на экране — буква в углу аватара),
  // дни и номер договора — для диктора; номер глазами не нужен, он есть на
  // экране приёма.
  const spoken = [
    name,
    letter ? t.clientMark.short[letter] : null,
    mark?.stop ? t.clientMark.stop.spoken : null,
    status,
    row.number,
    amount,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <ListRow
      title={name}
      titleVariant="bodyStrong"
      accessibilityLabel={spoken}
      separator={separator}
      leading={
        <Initials
          name={name}
          small
          {...(letter ? { letter } : {})}
          {...(mark?.stop ? { stop: true } : {})}
        />
      }
      leadingWidth={size.avatar}
      subtitle={
        failed || waiting ? (
          <RowStatus failed={failed} />
        ) : days ? (
          // Просрочка — значком и днями, как в макете: «⚠ 40 дн.»; читалке — полностью.
          <StatusText
            kind="installment"
            status="overdue"
            label={T.overdueShort(row.overdueDays)}
            accessibilityLabel={T.overduePill(row.overdueDays)}
          />
        ) : overdue ? undefined : (
          <Money kop={BigInt(row.dueKop)} variant="small" tone="mute" />
        )
      }
      {...(overdue ? { trailing: <Money kop={BigInt(row.dueKop)} variant="strong" /> } : {})}
      trailingLabel={amount}
      {...(canAccept
        ? {
            // Одна залитая «Принять» на экран; остальные строки нажимаются целиком,
            // без одинаковых значков в каждой (владелец: «чисто, без лишнего»).
            ...(primary
              ? { action: <IconBadge icon={icons.Wallet} label={t.payments.accept.open} /> }
              : {}),
            onPress: () => router.push(businessHref("accept", { id: row.contractId })),
            accessibilityHint: T.acceptLabel(name, amount),
          }
        : {
            onPress: () => router.push(businessHref("contract", { id: row.contractId })),
            accessibilityHint: t.business.contract.openHint,
          })}
    />
  );
}

/** Справа под суммой — одно слово об очереди: не отправлено или ждёт отправки. */
function RowStatus({ failed }: { failed: { reason?: { message?: string } | null } | undefined }) {
  const look = failed
    ? {
        icon: icons.CircleAlert,
        tone: "dangerInk",
        text: t.network.failed(failed.reason?.message ?? ""),
      }
    : { icon: icons.Clock, tone: "mute", text: t.network.pending };
  const tone = look.tone as "dangerInk" | "mute";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.xxs }}>
      <Icon icon={look.icon} tone={tone} size={size.iconSmall} />
      <AppText variant="small" tone={tone} numeric>
        {look.text}
      </AppText>
    </View>
  );
}
