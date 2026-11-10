// «Сегодня» у прилавка (E2.1, вид цикла 13): сверху одна цифра — сколько
// принято сегодня — со счётом и полосой «принято / ждём ещё». Ниже те же
// очереди «С кого начинать» и «Ждём сегодня», что в кабинете (тот же ответ
// /v1/org/today, порядок — сервер по COLLECTIONS.priority). Строки — одной
// карточкой через линию («Группа»): инициалы цветом метки, имя и сумма, под
// ними метка словом (на обычном шрифте — в одну строку) и справа короткая
// пилюля просрочки «40 дн.» (StatusPill, как в кабинете; читалке — «Просрочка ·
// 40 дней»). Две линии на строку. Касание строки — «Принять» (одно главное
// действие). Пока платёж в очереди отправки — вместо пилюли «ждёт отправки»
// или «не отправлено».
//
// Движение (09 §6): блоки и строки поднимаются ступенькой один раз; принятая
// строка тает, остальные плавно встают на её место. При уменьшении движения —
// сразу итог.
import { QueryView } from "@rasrochka/app-shell";
import { formatRub, LETTER_TONE, rubAccessibilityLabel } from "@rasrochka/core";
import type { DeviceRow, DeviceToday } from "@rasrochka/offline";
import { type ClientLetter, COLLECTIONS, clockSkewTooBig, LISTS } from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
import { fontFamily, motion, size, space } from "@rasrochka/tokens";
import {
  Appear,
  AppText,
  Card,
  ClientMark,
  CountUpMoney,
  EmptyState,
  Icon,
  Initials,
  icons,
  LinkButton,
  ListRow,
  Money,
  NoticePlate,
  ProgressLine,
  Screen,
  ScreenHeader,
  StatusPill,
  useLargeTextLayout,
  useTheme,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState, useSyncExternalStore } from "react";
import { View } from "react-native";
import Animated, { Easing, FadeOut, LinearTransition } from "react-native-reanimated";
import { clock } from "@/device";
import { useCan, useMe } from "@/gate";
import { useOutbox } from "@/outbox";
import { OutboxSummary } from "@/outbox-summary";
import { loadSaved, todayQuery } from "@/queries";
import { useSeedFromDevice } from "@/saved";

const T = t.today;
const shortName = (c: DeviceRow["client"]) => `${c.firstName} ${c.lastName.slice(0, 1)}.`;

export default function TodayScreen() {
  const me = useMe();
  const options = todayQuery(me);
  useSeedFromDevice(options.queryKey, () => loadSaved(me).then((s) => s.today));
  const query = useQuery(options);
  const skew = useSyncExternalStore(clock.subscribe, clock.skewMs, clock.skewMs);
  const minutes = Math.round(Math.abs(skew) / 60_000);
  return (
    <Screen testID="biz-today">
      <ScreenHeader
        title={query.data ? T.heading(formatDayMonth(query.data.date)) : T.title}
        meta={me.orgs.find((o) => o.id === me.org?.id)?.name}
      />
      <View style={{ gap: space.lg }}>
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
const [e1, e2, e3, e4] = motion.ease;
const SETTLE = LinearTransition.duration(motion.rise).easing(Easing.bezier(e1, e2, e3, e4));
const MELT = FadeOut.duration(motion.rise / 2);

function Queues({ data }: { data: DeviceToday }) {
  const rows = data.overdue.length + data.dueToday.length;
  return (
    <View style={{ gap: space.xl }}>
      <Appear index={0}>
        <DayHero data={data} />
      </Appear>
      {rows === 0 ? (
        <EmptyState
          icon={icons.CalendarClock}
          art="calendar"
          title={t.business.today.emptyTitle}
          message={t.business.today.emptyText}
        />
      ) : null}
      {data.overdue.length > 0 ? (
        <Queue
          title={T.queue.title}
          hint={T.queue.why[COLLECTIONS.priority]}
          rows={data.overdue}
          limit={COLLECTIONS.queueSize}
          overdue
          first={1}
        />
      ) : null}
      {data.dueToday.length > 0 ? (
        <Queue
          title={T.dueToday}
          rows={data.dueToday}
          limit={LISTS.previewRows}
          overdue={false}
          first={2 + Math.min(data.overdue.length, COLLECTIONS.queueSize)}
        />
      ) : null}
    </View>
  );
}

/**
 * Главная цифра дня: «Принято сегодня» крупно со счётом, полоса — какая часть
 * дня уже пришла, под ней — сколько ещё ждём и от скольких клиентов.
 */
function DayHero({ data }: { data: DeviceToday }) {
  const accepted = BigInt(data.total.amountKop);
  const queue = [...data.overdue, ...data.dueToday];
  const waiting = queue.reduce((sum, r) => sum + BigInt(r.dueKop), 0n);
  const sub =
    queue.length > 0
      ? T.hero.waiting(formatRub(waiting), queue.length)
      : data.total.count > 0
        ? T.hero.done(data.total.count)
        : null;
  return (
    <Card>
      <View style={{ gap: space.xs }}>
        <AppText variant="small" tone="mute">
          {T.hero.label}
        </AppText>
        {/* Главная цифра дня — жирная (Inter 700), а не обычная `display`. */}
        <CountUpMoney
          kop={accepted}
          delay={motion.step}
          style={{ fontFamily: fontFamily["700"] }}
        />
      </View>
      {accepted + waiting > 0n ? (
        <ProgressLine
          paidKop={accepted}
          totalKop={accepted + waiting}
          delay={motion.step + motion.count}
          style={{ marginTop: space.lg }}
        />
      ) : null}
      {sub ? (
        <AppText
          variant="small"
          tone="mute"
          numeric
          aria-label={
            queue.length > 0
              ? T.hero.waiting(rubAccessibilityLabel(waiting), queue.length)
              : undefined
          }
          style={{ marginTop: space.sm }}
        >
          {sub}
        </AppText>
      ) : null}
    </Card>
  );
}

function Queue({
  title,
  hint,
  rows,
  limit,
  overdue,
  first,
}: {
  title: string;
  hint?: string;
  rows: readonly DeviceRow[];
  limit: number;
  overdue: boolean;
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
        <AppText variant="heading" role="heading" accessibilityHint={hint}>
          {title}
          <AppText variant="heading" tone="mute" numeric>{`  ${rows.length}`}</AppText>
        </AppText>
      </Appear>
      <Card variant="list">
        {visible.map((r, i) => (
          <Animated.View
            key={r.contractId}
            layout={reduceMotion ? undefined : SETTLE}
            exiting={reduceMotion ? undefined : MELT}
          >
            {/* Строки, раскрытые «Показать все», поднимаются своей ступенькой с нуля. */}
            <Appear index={i < limit ? Math.min(first + 1 + i, STAGGER_ROWS) : i - limit}>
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
}) {
  const router = useRouter();
  const canAccept = useCan("payments.accept");
  const { entries } = useOutbox();
  const large = useLargeTextLayout();
  const mine = entries.filter((e) => e.contractId === row.contractId);
  const waiting = mine.some((e) => e.status === "queued" || e.status === "sending");
  const failed = mine.find((e) => e.status === "failed");
  const name = shortName(row.client);
  const amount = formatRub(BigInt(row.dueKop));
  const mark = row.client.mark;
  const letter = mark?.letter as ClientLetter | undefined;
  // Пока платёж в очереди — вместо пилюли «ждёт отправки» / «не отправлено» справа.
  const pill = overdue && row.overdueDays > 0 && !failed && !waiting;
  const status = failed
    ? t.network.failed(failed.reason?.message ?? "")
    : waiting
      ? t.network.pending
      : overdue
        ? T.overduePill(row.overdueDays)
        : null;
  // Подпись собрана целиком: метка, дни и номер договора — для диктора; номер
  // глазами не нужен, он есть на экране приёма.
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
      leading={<Initials name={name} small tone={letter ? LETTER_TONE[letter] : "neutral"} />}
      leadingWidth={size.initialsRow}
      subtitle={
        letter ? (
          // Обычный шрифт — метка в одну строку (рядом пилюля), крупный — переносится.
          <ClientMark
            letter={letter}
            stop={mark?.stop}
            plain
            {...(large ? {} : { numberOfLines: 1 })}
          />
        ) : undefined
      }
      trailing={<Money kop={BigInt(row.dueKop)} variant="strong" />}
      trailingLabel={amount}
      trailingSub={
        failed || waiting ? (
          <RowStatus failed={failed} />
        ) : pill ? (
          // Просрочка — пилюлей, как в кабинете, но короткой: «40 дн.»; читалке — полностью.
          <StatusPill
            kind="installment"
            status="overdue"
            label={T.overdueShort(row.overdueDays)}
            accessibilityLabel={T.overduePill(row.overdueDays)}
          />
        ) : undefined
      }
      {...(canAccept
        ? {
            onPress: () => router.push(`/accept/${row.contractId}`),
            accessibilityHint: T.acceptLabel(name, amount),
          }
        : {})}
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
