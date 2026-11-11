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
// Один экран клиента (11.11.2026, владелец: «зашёл на клиента — и ещё раз жать,
// чтобы увидеть больше, неправильно»): под шапкой клиента — переключатель
// «Платёж | Договор». «Договор» — товар, график, платежи на этом же экране
// (apps/business/src/contract-card.tsx), без перехода; набранная сумма и способ
// при переключении не теряются. Договор грузится сразу, с сетью: буква метки и
// звонок появляются в шапке; без сети вкладка «Договор» — обычное «Нет сети», а
// приём работает, как раньше.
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
  EmptyState,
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
import { BackHandler, Keyboard, View } from "react-native";
import { ClientHead, ContractBody } from "@/contract-card";
import { clock } from "@/device";
import { BusinessGate, useMe } from "@/gate";
import { useOutbox } from "@/outbox";
import { contractQuery, contractsQuery, todayQuery } from "@/queries";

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
  // Договор целиком — для шапки (метка, звонок) и вкладки «Договор».
  const card = useQuery(contractQuery(me, id));
  const [tab, setTab] = useState<"pay" | "contract">("pay");
  const [done, setDone] = useState<Done | null>(null);
  // На «Договоре» «назад» (стрелка и кнопка Android) — к форме с той же суммой.
  const onContract = tab === "contract" && !done;
  useEffect(() => {
    if (!onContract) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setTab("pay");
      return true;
    });
    return () => sub.remove();
  }, [onContract]);
  const showTab = (next: "pay" | "contract") => {
    // Скрытое поле суммы не держит клавиатуру над договором.
    if (next === "contract") Keyboard.dismiss();
    setTab(next);
  };
  return (
    <Screen testID="biz-accept">
      <ScreenHeader
        variant="detail"
        title={tab === "pay" || done ? A.title : t.business.contract.title}
        onBack={() => (onContract ? setTab("pay") : router.back())}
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
          onDone={() => router.back()}
        />
      ) : target ? (
        <View style={{ gap: space.lg, marginTop: space.sm }}>
          <ClientHead name={target.clientName} c={card.data} />
          <SegmentedControl<"pay" | "contract">
            label={B.tabs}
            items={[
              { value: "pay", label: B.tabPay },
              { value: "contract", label: B.tabContract },
            ]}
            value={tab}
            onChange={showTab}
          />
          {/* Форма остаётся смонтированной: сумма и способ не сбрасываются. */}
          <View style={tab === "pay" ? undefined : { display: "none" }}>
            <AcceptForm target={target} cachedAt={cachedAt} onAccepted={setDone} />
          </View>
          {tab === "contract" ? (
            <QueryView query={card}>
              {(c) => <ContractBody c={c} onAccept={() => setTab("pay")} />}
            </QueryView>
          ) : null}
        </View>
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
  onAccepted,
}: {
  target: Target;
  cachedAt: number;
  onAccepted: (done: Done) => void;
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
      {quick.length > 0 ? (
        <SegmentedControl<"due" | "all" | "none">
          label={A.amount}
          sizing="content"
          items={quick}
          value={quickValue}
          onChange={(v) =>
            setText(rubInputText(BigInt(v === "due" ? target.dueKop : target.remainingKop)))
          }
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
