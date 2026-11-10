// «Принять» у прилавка (E2.2, D-076, раскадровка разбора «Нет сети»): кто и
// какой договор — крупно; сумма — к оплате сейчас (acceptDefaultKop, как в
// кабинете), способ — наличные по умолчанию; одна главная кнопка «Принять
// 7 100 ₽». Любой приём — через очередь отправки: сначала запись на телефон с
// ключом платежа, затем отправка; с сетью — «Платёж принят», без сети —
// «Принято на этом телефоне. Отправим, когда появится связь». Без сети — только
// наличные и лимиты OFFLINE. Необычная сумма — «Проверьте сумму», как в кабинете.
// Двойное нажатие не создаёт второй записи (кнопка занята, ключ один).
// Защита на одном телефоне (E2.4, вариант А): если по договору на этом телефоне
// уже принят платёж (ждёт отправки или недавно отправлен) — спокойная строка
// «уже принято …», остаток — за вычетом того, чего кэш договора не видел
// (contractOnPhone, правило и компромисс — packages/offline/src/pending.ts), и
// «Принять» просит одно подтверждение (вместе с «Проверьте сумму», если сумма
// необычная). Сервер решает сам, как и раньше.
import { useOnline } from "@rasrochka/app-shell";
import { formatRub, parseRubInput, rubInputText } from "@rasrochka/core";
import { contractOnPhone, type DeviceContract, type DeviceRow } from "@rasrochka/offline";
import {
  acceptDefaultKop,
  OFFLINE,
  PAYMENTS,
  type PaymentMethod,
  unusualPaymentTimes,
} from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Chip,
  EmptyState,
  Input,
  icons,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SuccessScreen,
} from "@rasrochka/ui-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";
import { clock } from "@/device";
import { BusinessGate, useMe } from "@/gate";
import { useOutbox } from "@/outbox";
import { contractsQuery, todayQuery } from "@/queries";

const A = t.payments.accept;
const B = t.business.accept;

interface Target {
  contractId: string;
  number: string;
  clientName: string;
  dueKop: number;
  remainingKop: number;
}

const fromRow = (r: DeviceRow): Target => ({
  contractId: r.contractId,
  number: r.number,
  clientName: `${r.client.lastName} ${r.client.firstName}`,
  dueKop: r.dueKop,
  remainingKop: r.remainingKop,
});
const fromContract = (c: DeviceContract): Target => ({
  contractId: c.id,
  number: c.number,
  clientName: `${c.lastName} ${c.firstName}`,
  dueKop: c.dueKop,
  remainingKop: c.remainingKop,
});

export default function AcceptRoute() {
  return (
    <BusinessGate>
      <AcceptScreen />
    </BusinessGate>
  );
}

function AcceptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const router = useRouter();
  // Договор — из того, что уже есть: «Сегодня» или список для поиска (и без сети).
  const today = useQuery({ ...todayQuery(me), enabled: false });
  const contracts = useQuery({ ...contractsQuery(me), enabled: false });
  const row =
    today.data?.overdue.find((r) => r.contractId === id) ??
    today.data?.dueToday.find((r) => r.contractId === id);
  const contract = contracts.data?.find((c) => c.id === id);
  const target = row ? fromRow(row) : contract ? fromContract(contract) : null;
  // Когда кэш договора получен или сохранён (по часам телефона) — сверка с очередью.
  const cachedAt = row ? today.dataUpdatedAt : contracts.dataUpdatedAt;
  return (
    <Screen testID="biz-accept">
      <ScreenHeader variant="detail" title={A.title} onBack={() => router.back()} />
      {target ? (
        <AcceptForm target={target} cachedAt={cachedAt} onDone={() => router.back()} />
      ) : (
        <EmptyState
          icon={icons.Search}
          title={t.business.find.nothing}
          message={t.business.find.nothingText}
        />
      )}
    </Screen>
  );
}

type Done = { online: boolean; amountKop: number };

function AcceptForm({
  target: cached,
  cachedAt,
  onDone,
}: {
  target: Target;
  cachedAt: number;
  onDone: () => void;
}) {
  const { box, entries } = useOutbox();
  const online = useOnline();
  const client = useQueryClient();
  // Принятое на этом телефоне, которого кэш договора не видел, — за вычетом.
  const here = contractOnPhone(entries, cached.contractId, cached.remainingKop, cachedAt);
  const repeat = here.waitingKop + here.sentKop > 0;
  const target: Target = { ...cached, remainingKop: here.remainingKop };
  const [text, setText] = useState(
    rubInputText(BigInt(acceptDefaultKop(target.dueKop, target.remainingKop))),
  );
  const [method, setMethod] = useState<PaymentMethod>(PAYMENTS.defaultMethod);
  const [checking, setChecking] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const lock = useRef(false);

  const parsed = parseRubInput(text);
  const amount = parsed === null ? null : Number(parsed);
  const times = amount === null ? null : unusualPaymentTimes(amount, target.dueKop);
  // Одно подтверждение и для необычной суммы, и для второго приёма по договору.
  const needsCheck = times !== null || repeat;
  const confirmed = checking !== null && checking === amount;
  const methods = online ? PAYMENTS.methods : OFFLINE.methods;
  const offlineRefusal =
    amount === null ? null : box.check({ ...target, amountKop: amount, method }, { online });
  const fieldError =
    amount === null
      ? A.amountRequired
      : amount > target.remainingKop
        ? A.amountTooBig(formatRub(BigInt(target.remainingKop)))
        : offlineRefusal === "too_big"
          ? B.offlineTooBig(formatRub(BigInt(OFFLINE.maxPaymentKop)))
          : offlineRefusal === "pending_full"
            ? B.offlineFull
            : null;

  if (done) {
    return (
      <SuccessScreen
        art="receipt"
        title={done.online ? A.doneHeading : B.savedTitle}
        message={
          done.online
            ? formatRub(BigInt(done.amountKop))
            : `${formatRub(BigInt(done.amountKop))} · ${B.savedText}`
        }
        doneTitle={A.done}
        onDone={onDone}
      />
    );
  }

  const submit = async () => {
    if (lock.current || amount === null || fieldError !== null) return;
    if (needsCheck && !confirmed) {
      setChecking(amount);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const entry = await box.add(
        {
          contractId: target.contractId,
          number: target.number,
          clientName: target.clientName,
          amountKop: amount,
          method: online ? method : "cash",
          ...(confirmed && times !== null ? { confirmUnusual: true } : {}),
        },
        { skewMs: clock.skewMs() },
      );
      if (online) await box.flush();
      const now = box.get(entry.key);
      if (now?.status === "failed") {
        // Сервер отказал сразу (сумма, договор закрыт) — ничего не принято: исправить здесь же.
        await box.dismiss(entry.key);
        setError(now.reason?.message ?? t.common.somethingWrongRetry);
        return;
      }
      void client.invalidateQueries({ queryKey: ["business"] });
      setDone({ online: now?.status === "sent", amountKop: amount });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const label = amount === null ? "" : formatRub(BigInt(amount));
  const confirmTitle = repeat ? B.pendingConfirm(label) : A.unusualConfirm(label);
  return (
    <View style={{ gap: space.lg }}>
      <View style={{ gap: space.xxs }}>
        <AppText variant="heading" role="heading">
          {target.clientName}
        </AppText>
        <AppText variant="small" tone="mute" numeric>
          {[
            target.number,
            A.next(formatRub(BigInt(target.dueKop))),
            A.left(formatRub(BigInt(target.remainingKop))),
          ].join(" · ")}
        </AppText>
        {here.waitingKop > 0 ? (
          <AppText variant="small" tone="mute" numeric testID="biz-accept-pending">
            {B.pendingHere(formatRub(BigInt(here.waitingKop)))}
          </AppText>
        ) : null}
        {here.sentKop > 0 ? (
          <AppText variant="small" tone="mute" numeric testID="biz-accept-sent">
            {B.sentHere(formatRub(BigInt(here.sentKop)))}
          </AppText>
        ) : null}
      </View>
      <Input
        label={A.amount}
        value={text}
        onChangeText={(v) => {
          setText(v);
          setChecking(null);
        }}
        keyboardType="decimal-pad"
        numeric
        {...(fieldError && text !== "" ? { error: fieldError } : {})}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {target.dueKop > 0 && target.dueKop < target.remainingKop ? (
          <Chip
            label={A.quickDue(formatRub(BigInt(target.dueKop)))}
            selected={amount === target.dueKop}
            onPress={() => setText(rubInputText(BigInt(target.dueKop)))}
          />
        ) : null}
        {target.remainingKop > 0 ? (
          <Chip
            label={A.quickAll(formatRub(BigInt(target.remainingKop)))}
            selected={amount === target.remainingKop}
            onPress={() => setText(rubInputText(BigInt(target.remainingKop)))}
          />
        ) : null}
      </View>
      <SegmentedControl
        label={A.method}
        items={methods.map((m) => ({ value: m, label: t.payments.method[m] }))}
        value={online ? method : "cash"}
        onChange={setMethod}
      />
      {!online ? (
        <AppText variant="small" tone="mute">
          {B.offlineMethods}
        </AppText>
      ) : null}
      {confirmed && times !== null ? (
        <AppText tone="dangerInk" role="alert">
          {A.unusual(label, times, formatRub(BigInt(target.dueKop)))}
        </AppText>
      ) : null}
      {confirmed && repeat ? (
        <AppText tone="dangerInk" role="alert">
          {B.pendingRepeat(label, A.fixAmount)}
        </AppText>
      ) : null}
      {error ? (
        <AppText tone="dangerInk" role="alert">
          {error}
        </AppText>
      ) : null}
      <Button
        title={busy ? B.sending : confirmed ? confirmTitle : A.submit(label)}
        loading={busy}
        disabled={busy || fieldError !== null}
        icon={icons.Wallet}
        onPress={() => void submit()}
      />
      {confirmed ? (
        <Button title={A.fixAmount} variant="soft" onPress={() => setChecking(null)} />
      ) : null}
    </View>
  );
}
