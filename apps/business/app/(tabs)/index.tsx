import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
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
  Icon,
  Initials,
  icons,
  LinkButton,
  ListRow,
  Money,
  NoticePlate,
  Screen,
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

import { loadSaved, todayQuery } from "@/queries";
import { useSeedFromDevice } from "@/saved";

const T = t.today;
type TodayBlock = BlockIdOf<typeof BUSINESS_SCREENS.today>;
const shortName = (c: DeviceRow["client"]) => `${c.firstName} ${c.lastName.slice(0, 1)}.`;

export default function TodayScreen() {
  const me = useMe();
  const router = useRouter();
  const options = todayQuery(me);
  useSeedFromDevice(options.queryKey, () => loadSaved(me).then((s) => s.today));
  // Поток событий подключён — опрос редкий; нет — раз в минуту.
  const query = useQuery({ ...options, refetchInterval: useLivePollMs() });
  const skew = useSyncExternalStore(clock.subscribe, clock.skewMs, clock.skewMs);
  const minutes = Math.round(Math.abs(skew) / 60_000);
  return (
    <Screen testID="merchant-overview">
      <View
        style={{
          flexDirection: "row",
          alignItems: "baseline",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: space.xs,
        }}
      >
        <AppText variant="title" role="heading">
          Обзор
        </AppText>
        {query.data ? (
          <AppText variant="small" tone="mute">
            {new Intl.DateTimeFormat("ru-RU", { weekday: "short", timeZone: "UTC" })
              .format(new Date(query.data.date))
              .replace(/^./, (v) => v.toUpperCase())}
            , {formatDayMonth(query.data.date)}
          </AppText>
        ) : null}
      </View>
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
      <LinkButton title="Все сервисы" onPress={() => router.navigate(businessHref("more"))} />
    </Screen>
  );
}

/** Строк со ступенькой не больше этого: экран успокаивается за 1,2 с (09 §6). */
const STAGGER_ROWS = 8;
/** Ступенька строк в шагах Appear (motion.step): строки идут чаще блоков (motion.rowStep). */
const ROW_STEP = motion.rowStep / motion.step;
const [e1, e2, e3, e4] = motion.ease;
const SETTLE = LinearTransition.duration(motion.rise).easing(Easing.bezier(e1, e2, e3, e4));
const MELT = FadeOut.duration(motion.rise / 2);

/** Блоки «Сегодня» — порядок и наличие в реестре окон (business.ts, today.blocks). */
export const TODAY_BLOCKS: BlockImpls<TodayBlock, DeviceToday, ReactNode> = {
  hero: {
    rises: true,
    render: (data, { step }) => (
      <Appear index={step}>
        <MerchantOverview data={data} />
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
          title="Просроченные платежи"
          hint={T.queue.why[COLLECTIONS.priority]}
          rows={data.overdue}
          limit={COLLECTIONS.queueSize}
          overdue
          first={step}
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
          first={step}
        />
      ) : null,
  },
};

function Queues({ data }: { data: DeviceToday }) {
  return (
    <View style={{ gap: space.lg }}>
      {renderBlocks(BUSINESS_SCREENS.today.blocks, TODAY_BLOCKS, data, (id, node: ReactNode) => (
        <Fragment key={id}>{node}</Fragment>
      ))}
    </View>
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
}) {
  const { reduceMotion } = useTheme();
  const [open, setOpen] = useState(false);
  const visible = open ? rows : rows.slice(0, limit);
  return (
    <View style={{ gap: space.md }}>
      <Appear index={first}>
        {/* Почему такой порядок — для диктора; глазами порядок понятен и так. */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
          }}
        >
          <SectionTitle title={title} live={live} accessibilityHint={hint} />
          <Money
            kop={rows.reduce((sum, row) => sum + BigInt(overdue ? row.overdueKop : row.dueKop), 0n)}
            variant="smallStrong"
          />
        </View>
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
              <Row row={r} overdue={overdue} separator={i > 0} />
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
}: {
  row: DeviceRow;
  overdue: boolean;
  separator: boolean;
  /** Залитая «Принять» — у одной строки на экране. */
}) {
  const router = useRouter();
  const canAccept = useCan("payments.accept");
  const { entries } = useOutbox();
  const mine = entries.filter((e) => e.contractId === row.contractId);
  const waiting = mine.some((e) => e.status === "queued" || e.status === "sending");
  const failed = mine.find((e) => e.status === "failed");
  const name = shortName(row.client);
  const due = BigInt(overdue ? row.overdueKop : row.dueKop);
  const amount = formatRub(due);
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
        mark ? (
          <Initials
            name={name}
            small
            {...(letter ? { letter } : {})}
            {...(mark?.stop ? { stop: true } : {})}
          />
        ) : undefined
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
          <AppText variant="small" tone="mute">
            {row.number}
          </AppText>
        )
      }
      trailing={<Money kop={due} variant="strong" />}
      trailingLabel={amount}
      {...(canAccept
        ? {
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
