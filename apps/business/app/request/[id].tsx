// Заявка покупателя в приложении магазина (D-131): сюда ведёт push «Новая
// заявка». Товар или «с витрины», кто (имя — только клиента магазина, D-111),
// позвонить и WhatsApp, срок и взнос, комментарий, статус «связались /
// оформили / отказ» — те же переходы, что в кабинете (REQUEST_STATUS_NEXT).
// Push из другого магазина сотрудника (?org) — сначала переключаемся на него.
// Данные — только с сетью (QueryView).

import { setOrgProductRequestStatus, unwrap } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { REQUEST_STATUS_NEXT, type RequestStatus } from "@rasrochka/rules";
import { formatDateTime, formatPhoneE164, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  ContactButtons,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatusPill,
} from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { BusinessGate, useCan, useMe } from "@/gate";
import { chooseStore, keys, type OrgRequest, PendingStorePayments, requestQuery } from "@/queries";

const R = t.requests.cabinet;
const W = t.requests.wish;
const A = t.requests.app;

/** Следующий шаг главной кнопкой: новая → «Связались», связались → «Оформили». */
const PRIMARY: Partial<Record<RequestStatus, RequestStatus>> = {
  new: "contacted",
  contacted: "converted",
};

/** «12 мес · без взноса», «срок обсудим · внесу 10 000 ₽» — как в кабинете. */
function wishText(r: OrgRequest): string {
  const term = r.termMonths === null ? W.noTerm : W.term(r.termMonths);
  const down =
    r.downKind === "none"
      ? W.none
      : r.downKop === null
        ? W.part
        : W.partAmount(formatRub(BigInt(r.downKop)));
  return W.join(term, down);
}

export default function RequestRoute() {
  return (
    <BusinessGate>
      <RequestScreen />
    </BusinessGate>
  );
}

function RequestScreen() {
  const { id, org } = useLocalSearchParams<{ id: string; org?: string }>();
  const me = useMe();
  const router = useRouter();
  const client = useQueryClient();
  // Push пришёл из другого своего магазина — переключаемся на него, потом читаем заявку.
  const switching =
    typeof org === "string" && org !== me.org?.id && me.orgs.some((o) => o.id === org);
  const swap = useMutation({ mutationFn: (to: string) => chooseStore(client, to) });
  const { mutate: swapTo, isIdle: swapIdle } = swap;
  useEffect(() => {
    if (switching && swapIdle) swapTo(org);
  }, [switching, swapIdle, swapTo, org]);
  const query = useQuery({ ...requestQuery(me, id), enabled: !switching });
  return (
    <Screen testID="biz-request">
      <ScreenHeader variant="detail" title={A.title} onBack={() => router.back()} />
      {switching && swap.isError ? (
        <View style={{ gap: space.md, marginTop: space.sm }}>
          <AppText tone="dangerInk" role="alert">
            {swap.error instanceof PendingStorePayments ? swap.error.message : A.switchError}
          </AppText>
          <Button title={t.common.retry} variant="soft" onPress={() => swap.mutate(org)} />
        </View>
      ) : switching ? (
        <View style={{ gap: space.md, marginTop: space.sm }}>
          <AppText tone="mute">{A.switching}</AppText>
          <SkeletonList rows={3} />
        </View>
      ) : (
        <QueryView query={query}>{(r) => <RequestBody r={r} />}</QueryView>
      )}
    </Screen>
  );
}

function RequestBody({ r }: { r: OrgRequest }) {
  const me = useMe();
  const client = useQueryClient();
  const canHandle = useCan("requests.handle");
  const change = useMutation({
    mutationFn: (status: RequestStatus) =>
      unwrap(
        setOrgProductRequestStatus({
          path: { id: r.id },
          body: { status, reason: null },
          throwOnError: false,
        }),
      ),
    onSuccess: (next) => {
      client.setQueryData(keys.request(me.org?.id ?? "none", r.id), next);
      void client.invalidateQueries({ queryKey: ["business", me.org?.id, "requests"] });
    },
  });
  const title = r.title ?? R.storeLevel;
  const who = r.buyerName ?? R.noName;
  const phone = r.phone ? formatPhoneE164(r.phone) : null;
  const cancelled = r.cancelledAt !== null;
  const primary = PRIMARY[r.status];
  const rest = (REQUEST_STATUS_NEXT[r.status] as readonly RequestStatus[]).filter(
    (s) => s !== primary,
  );
  const editable = canHandle && !cancelled;
  return (
    <View style={{ gap: space.lg, marginTop: space.sm }}>
      <Card>
        <View style={{ gap: space.sm }}>
          <AppText variant="bodyStrong">{title}</AppText>
          {r.priceKop != null && (
            <Fact label="Цена в объявлении" value={formatRub(BigInt(r.priceKop))} />
          )}
          <AppText tone="mute">{phone ? `${who} · ${phone}` : `${who} · ${R.phoneErased}`}</AppText>
          <View style={{ flexDirection: "row" }}>
            {cancelled ? (
              <AppText tone="dangerInk">{R.cancelled}</AppText>
            ) : (
              <StatusPill kind="request" status={r.status} />
            )}
          </View>
        </View>
      </Card>
      {r.phone && !cancelled ? (
        <View style={{ flexDirection: "row", gap: space.md }}>
          <ContactButtons
            phone={r.phone}
            whatsapp={r.phone}
            callLabel={R.call(phone ?? "")}
            whatsappLabel={R.whatsappLabel(phone ?? "")}
            order="whatsapp-first"
          />
        </View>
      ) : null}
      <Card>
        <View style={{ gap: space.md }}>
          <Fact label={A.wish} value={wishText(r)} />
          {r.comment ? <Fact label={A.comment} value={`«${r.comment}»`} /> : null}
          {r.declineReason && !cancelled ? (
            <Fact label={R.to.declined} value={R.reason(r.declineReason)} />
          ) : null}
          <Fact label={A.createdAt} value={formatDateTime(r.createdAt)} />
        </View>
      </Card>
      {change.isError ? (
        <AppText tone="dangerInk" role="alert">
          {R.statusError}
        </AppText>
      ) : null}
      {editable ? (
        <View style={{ gap: space.sm }}>
          {primary ? (
            <Button
              title={R.to[primary]}
              loading={change.isPending && change.variables === primary}
              disabled={change.isPending}
              onPress={() => change.mutate(primary)}
            />
          ) : null}
          {rest.map((s) => (
            <Button
              key={s}
              title={R.to[s]}
              variant="soft"
              loading={change.isPending && change.variables === s}
              disabled={change.isPending}
              onPress={() => change.mutate(s)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: space.xxs }}>
      <AppText variant="small" tone="mute">
        {label}
      </AppText>
      <AppText>{value}</AppText>
    </View>
  );
}
