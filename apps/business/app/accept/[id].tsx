// «Принять» у прилавка (E2.2, D-076, раскадровка разбора «Нет сети»): кто и
// какой договор — крупно; сумма — к оплате сейчас (acceptDefaultKop, как в
// кабинете), способ — наличные по умолчанию; одна главная кнопка «Принять
// 7 100 ₽». Любой приём — через очередь отправки: сначала запись на телефон с
// ключом платежа, затем отправка; с сетью — «Платёж принят», без сети —
// «Принято на этом телефоне. Отправим, когда появится связь». Без сети — только
// наличные и лимиты OFFLINE. Необычная сумма — «Проверьте сумму», как в кабинете.
// Двойное нажатие не создаёт второй записи (кнопка занята, ключ один).
// Вид (редизайн 10.11.2026, §5.4): клиент аватаром, номер договора тихо; два
// числа подписями («Очередной платёж», «Осталось») вместо строки «a · b · c»;
// быстрые суммы — сегментом, способ — плитками с иконкой и коротким словом
// (полное название — под плитками и для диктора).
// Защита на одном телефоне (E2.4, вариант А): если по договору на этом телефоне
// уже принят платёж (ждёт отправки или недавно отправлен) — спокойная строка
// «уже принято …», остаток — за вычетом того, чего кэш договора не видел
// (contractOnPhone, правило и компромисс — packages/offline/src/pending.ts), и
// «Принять» просит одно подтверждение (вместе с «Проверьте сумму», если сумма
// необычная). Сервер решает сам, как и раньше.
// Один экран клиента (11.11.2026, владелец: «при открытии сразу — кто брал, что
// брал, когда, сколько осталось, … и потом принять платёж»): сверху шапка
// клиента (метка, звонок), товар с датой покупки, герой «Осталось» со
// следующим и последним платежом; ниже форма приёма; под ней — график и
// платежи. Без переключателя и второго экрана. Договор грузится сразу, с
// сетью; пока его нет (или без сети) — над формой два числа «Очередной платёж /
// Осталось» из кэша, и приём работает, как раньше. Если на этом телефоне по
// договору уже принято — числа видны всегда: остаток в них — за вычетом.
import { QueryView, useOnline } from "@rasrochka/app-shell";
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
import { size, space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Icon,
  Input,
  icons,
  type LucideIcon,
  Money,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SuccessScreen,
} from "@rasrochka/ui-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { ClientHead, ContractGoods, ContractHero, ContractHistory } from "@/contract-card";
import { clock } from "@/device";
import { BusinessGate, useCan, useMe } from "@/gate";
import { useOutbox } from "@/outbox";
import { type Contract, contractQuery, contractsQuery, todayQuery } from "@/queries";

const A = t.payments.accept;
const B = t.business.accept;

/** Значок способа на плитке. */
const METHOD_ICON: Record<PaymentMethod, LucideIcon> = {
  cash: icons.Banknote,
  card_transfer: icons.ArrowLeftRight,
  bank_transfer: icons.Landmark,
  terminal: icons.CreditCard,
};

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

/** К оплате сейчас и остаток по договору с сервера — как dueKop кэша (contractsForDevice). */
const dueOf = (c: Contract) => ({
  dueKop: c.overdueKop > 0 ? c.overdueKop : (c.schedule.find((r) => r.openKop > 0)?.openKop ?? 0),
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
  const allowed = useCan("payments.accept");
  const canViewCash = useCan("cash.view");
  const router = useRouter();
  // Договор — из того, что уже есть: «Сегодня» или список для поиска (и без сети).
  const today = useQuery({ ...todayQuery(me), enabled: false });
  const contracts = useQuery({ ...contractsQuery(me), enabled: false });
  const row =
    today.data?.overdue.find((r) => r.contractId === id) ??
    today.data?.dueToday.find((r) => r.contractId === id);
  const contract = contracts.data?.find((c) => c.id === id);
  const cached = row ? fromRow(row) : contract ? fromContract(contract) : null;
  // Когда кэш договора получен или сохранён (по часам телефона) — сверка с очередью.
  // Договор целиком — шапка (метка, звонок), товар, «Осталось», график.
  const card = useQuery(contractQuery(me, id));
  // Пришёл свежий договор — суммы формы из него, чтобы не расходились с героем
  // (второй кассир мог уже принять очередной платёж); иначе — из кэша.
  const fresh = card.data?.status === "active" ? card.data : null;
  const target = fresh
    ? {
        contractId: fresh.id,
        number: fresh.number,
        clientName: `${fresh.client.lastName} ${fresh.client.firstName}`,
        ...dueOf(fresh),
      }
    : card.data
      ? null
      : cached;
  const cachedAt = fresh ? card.dataUpdatedAt : row ? today.dataUpdatedAt : contracts.dataUpdatedAt;
  const [done, setDone] = useState<Done | null>(null);
  return (
    <Screen testID="biz-accept">
      <ScreenHeader
        variant="detail"
        title={A.title}
        onBack={() => router.back()}
        {...(target && !done ? { meta: target.number } : {})}
      />
      {done ? (
        <SuccessScreen
          art="receipt"
          title={done.online ? A.doneHeading : B.savedTitle}
          message={
            done.online
              ? formatRub(BigInt(done.amountKop))
              : `${formatRub(BigInt(done.amountKop))} · ${B.savedText}`
          }
          doneTitle={A.done}
          {...(done.online && canViewCash
            ? { next: { title: "Открыть кассу", onPress: () => router.replace("/cash-day") } }
            : {})}
          onDone={() => router.back()}
        />
      ) : !allowed ? (
        <AppText>Для этой роли приём платежей недоступен.</AppText>
      ) : target && target.remainingKop > 0 ? (
        <View style={{ gap: space.lg, marginTop: space.sm }}>
          <ClientHead name={target.clientName} c={card.data} />
          {card.data ? <ContractGoods c={card.data} bought /> : null}
          {card.data ? <ContractHero c={card.data} /> : null}
          <AcceptForm target={target} cachedAt={cachedAt} withFacts={!fresh} onAccepted={setDone} />
          {card.data ? <ContractHistory c={card.data} /> : null}
        </View>
      ) : (
        <QueryView query={card}>
          {() => <AppText>По этому договору приём платежей завершён.</AppText>}
        </QueryView>
      )}
    </Screen>
  );
}

type Done = { online: boolean; amountKop: number };

function AcceptForm({
  target: cached,
  cachedAt,
  withFacts,
  onAccepted,
}: {
  target: Target;
  cachedAt: number;
  /** Числа над формой — пока нет героя «Осталось» из договора. */
  withFacts: boolean;
  onAccepted: (done: Done) => void;
}) {
  const { box, entries } = useOutbox();
  const online = useOnline();
  const client = useQueryClient();
  // Принятое на этом телефоне, которого кэш договора не видел, — за вычетом.
  const here = contractOnPhone(entries, cached.contractId, cached.remainingKop, cachedAt);
  const repeat = here.waitingKop + here.sentKop > 0;
  const target: Target = { ...cached, remainingKop: here.remainingKop };
  const suggested = rubInputText(BigInt(acceptDefaultKop(target.dueKop, target.remainingKop)));
  const [text, setText] = useState(suggested);
  // Сумму не трогали — подставляем новую, когда пришёл свежий договор.
  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current) setText(suggested);
  }, [suggested]);
  const [method, setMethod] = useState<PaymentMethod>(PAYMENTS.defaultMethod);
  const [checking, setChecking] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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
      onAccepted({ online: now?.status === "sent", amountKop: amount });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const label = amount === null ? "" : formatRub(BigInt(amount));
  const confirmTitle = repeat ? B.pendingConfirm(label) : A.unusualConfirm(label);
  const quick = [
    ...(target.dueKop > 0 && target.dueKop < target.remainingKop
      ? [{ value: "due" as const, label: A.quickDue(formatRub(BigInt(target.dueKop))) }]
      : []),
    ...(target.remainingKop > 0
      ? [{ value: "all" as const, label: A.quickAll(formatRub(BigInt(target.remainingKop))) }]
      : []),
  ];
  const quickValue =
    amount === target.dueKop && quick.some((q) => q.value === "due")
      ? "due"
      : amount === target.remainingKop
        ? "all"
        : "none";
  const shownMethod: PaymentMethod = online ? method : "cash";
  return (
    <View style={{ gap: space.lg }}>
      {withFacts || repeat ? (
        <Card style={{ flexDirection: "row", flexWrap: "wrap", gap: space.lg }}>
          <Fact label={B.dueLabel} kop={target.dueKop} testID="biz-accept-due" />
          <Fact label={B.leftLabel} kop={target.remainingKop} testID="biz-accept-left" />
          {here.waitingKop > 0 ? (
            <Note icon={icons.Hourglass} testID="biz-accept-pending">
              {B.pendingHere(formatRub(BigInt(here.waitingKop)))}
            </Note>
          ) : null}
          {here.sentKop > 0 ? (
            <Note icon={icons.CircleCheck} testID="biz-accept-sent">
              {B.sentHere(formatRub(BigInt(here.sentKop)))}
            </Note>
          ) : null}
        </Card>
      ) : null}
      <Input
        label={A.amount}
        value={text}
        onChangeText={(v) => {
          touched.current = true;
          setText(v);
          setChecking(null);
        }}
        keyboardType="decimal-pad"
        numeric
        {...(fieldError && text !== "" ? { error: fieldError } : {})}
      />
      {quick.length > 0 ? (
        <SegmentedControl<"due" | "all" | "none">
          label={A.amount}
          sizing="content"
          items={quick}
          value={quickValue}
          onChange={(v) => {
            touched.current = true;
            setText(rubInputText(BigInt(v === "due" ? target.dueKop : target.remainingKop)));
          }}
        />
      ) : null}
      <View style={{ gap: space.sm }}>
        <AppText variant="smallStrong">{A.method}</AppText>
        <SegmentedControl
          label={A.method}
          variant="tiles"
          items={methods.map((m) => ({
            value: m,
            label: B.methodShort[m],
            accessibilityLabel: t.payments.method[m],
            icon: METHOD_ICON[m],
          }))}
          value={shownMethod}
          onChange={setMethod}
        />
        {t.payments.method[shownMethod] !== B.methodShort[shownMethod] ? (
          <AppText variant="small" tone="mute">
            {t.payments.method[shownMethod]}
          </AppText>
        ) : null}
      </View>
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

/** Число с подписью над ним: «Очередной платёж / 7 100 ₽». */
function Fact({ label, kop, testID }: { label: string; kop: number; testID: string }) {
  return (
    <View style={{ flexGrow: 1, flexBasis: "40%", gap: space.xxs / 2 }}>
      <AppText variant="label" tone="mute">
        {label}
      </AppText>
      <Money testID={testID} kop={BigInt(kop)} variant="strong" />
    </View>
  );
}

/** Тихая строка со значком: «На этом телефоне уже принято …». */
function Note({ icon, testID, children }: { icon: LucideIcon; testID: string; children: string }) {
  return (
    <View style={{ flexBasis: "100%", flexDirection: "row", gap: space.xs, alignItems: "center" }}>
      <Icon icon={icon} tone="mute" size={size.iconSmall} />
      <AppText variant="small" tone="mute" numeric testID={testID} style={{ flex: 1 }}>
        {children}
      </AppText>
    </View>
  );
}
