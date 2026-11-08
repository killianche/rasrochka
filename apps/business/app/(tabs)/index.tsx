// «Сегодня» у прилавка (E2.1): те же очереди «С кого начинать» и «Ждём
// сегодня», что в кабинете (тот же ответ /v1/org/today, порядок — сервер по
// COLLECTIONS.priority, сколько видно сразу — TODAY_QUEUES). Без сети —
// сохранённое на телефоне с плашкой «Нет сети — показываем сохранённое,
// обновлено в 14:05». Касание строки — «Принять» (одно главное действие). У
// строки — пилюля «ждёт отправки» или «не отправлено», пока платёж в очереди.
import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import type { DeviceRow, DeviceToday } from "@rasrochka/offline";
import { type ClientLetter, COLLECTIONS, clockSkewTooBig, LISTS } from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  ClientMark,
  EmptyState,
  icons,
  LinkButton,
  ListRow,
  NoticePlate,
  Screen,
  ScreenHeader,
  StatusPill,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState, useSyncExternalStore } from "react";
import { View } from "react-native";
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

function Queues({ data }: { data: DeviceToday }) {
  if (data.overdue.length + data.dueToday.length === 0) {
    return (
      <EmptyState
        icon={icons.CalendarClock}
        art="calendar"
        title={t.business.today.emptyTitle}
        message={t.business.today.emptyText}
      />
    );
  }
  return (
    <View style={{ gap: space.xl }}>
      {data.overdue.length > 0 ? (
        <Queue
          title={T.queue.title}
          hint={T.queue.why[COLLECTIONS.priority]}
          rows={data.overdue}
          limit={COLLECTIONS.queueSize}
          overdue
        />
      ) : null}
      {data.dueToday.length > 0 ? (
        <Queue title={T.dueToday} rows={data.dueToday} limit={LISTS.previewRows} overdue={false} />
      ) : null}
      <AppText variant="small" tone="mute" numeric>
        {`${T.dayTotal}: ${formatRub(BigInt(data.total.amountKop))} · ${t.cash.payments(data.total.count)}`}
      </AppText>
    </View>
  );
}

function Queue({
  title,
  hint,
  rows,
  limit,
  overdue,
}: {
  title: string;
  hint?: string;
  rows: readonly DeviceRow[];
  limit: number;
  overdue: boolean;
}) {
  const [open, setOpen] = useState(false);
  const visible = open ? rows : rows.slice(0, limit);
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="heading" role="heading">{`${title} · ${rows.length}`}</AppText>
      {hint ? (
        <AppText variant="small" tone="mute">
          {hint}
        </AppText>
      ) : null}
      <View>
        {visible.map((r) => (
          <Row key={r.contractId} row={r} overdue={overdue} />
        ))}
      </View>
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

function Row({ row, overdue }: { row: DeviceRow; overdue: boolean }) {
  const router = useRouter();
  const canAccept = useCan("payments.accept");
  const { entries } = useOutbox();
  const mine = entries.filter((e) => e.contractId === row.contractId);
  const waiting = mine.some((e) => e.status === "queued" || e.status === "sending");
  const failed = mine.find((e) => e.status === "failed");
  const amount = formatRub(BigInt(row.dueKop));
  return (
    <ListRow
      title={shortName(row.client)}
      {...(row.client.mark
        ? {
            leading: (
              <ClientMark
                letter={row.client.mark.letter as ClientLetter}
                stop={row.client.mark.stop}
                size="sm"
              />
            ),
          }
        : {})}
      subtitle={
        <View
          style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs, alignItems: "center" }}
        >
          {failed ? (
            <StatusPill
              kind="payment"
              status="rejected"
              label={t.network.failed(failed.reason?.message ?? "")}
            />
          ) : waiting ? (
            <StatusPill kind="payment" status="pending" label={t.network.pending} />
          ) : overdue ? (
            <StatusPill
              kind="installment"
              status="overdue"
              label={T.overduePill(row.overdueDays)}
            />
          ) : null}
          <AppText variant="small" tone="mute" numeric>
            {row.number}
          </AppText>
        </View>
      }
      trailing={amount}
      trailingLabel={amount}
      {...(canAccept
        ? {
            onPress: () => router.push(`/accept/${row.contractId}`),
            accessibilityHint: T.acceptLabel(shortName(row.client), amount),
          }
        : {})}
    />
  );
}
