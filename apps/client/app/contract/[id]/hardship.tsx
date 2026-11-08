// «Мне сейчас трудно платить» (E1.10, D-085; 08 §1.2): что случилось — по
// желанию (готовый вариант или своими словами) → крупно «Сумма долга не
// изменится» → «Отправить магазину». Ключ повтора — один на открытый экран:
// двойное нажатие или повтор после обрыва связи не создадут второе заявление.
// Подать нельзя (уже у магазина, много за окно, договор закрыт) — экран
// говорит почему, а не показывает форму.

import { isUnknownOutcome } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { HARDSHIP, HARDSHIP_REASON_CHOICES, hardshipNeedsText } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  ChoiceList,
  EmptyState,
  Input,
  icons,
  Screen,
  ScreenHeader,
} from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import {
  contractQuery,
  type HardshipReason,
  invalidateMine,
  type MyContract,
  sendHardship,
} from "@/api/queries";

const B = t.hardship.buyer;

export default function HardshipScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(contractQuery(id));
  return (
    <Screen testID="hardship">
      <ScreenHeader variant="detail" title={B.title} onBack={() => router.back()} />
      <QueryView query={query}>{(c) => <HardshipForm c={c} />}</QueryView>
    </Screen>
  );
}

function HardshipForm({ c }: { c: MyContract }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const key = useMemo(() => globalThis.crypto.randomUUID(), []);
  const [reason, setReason] = useState<(typeof HARDSHIP_REASON_CHOICES)[number] | null>(null);
  const [message, setMessage] = useState("");
  const [touched, setTouched] = useState(false);
  const text = message.trim();
  // Без выбора: с текстом — «своими словами» (код «другое»), без текста —
  // «без объяснения»: объяснение необязательно (08 §1.2).
  const code: HardshipReason = reason ?? (text === "" ? "unspecified" : "other");
  const error =
    text.length > HARDSHIP.messageMax
      ? B.errors.message(HARDSHIP.messageMax)
      : hardshipNeedsText(code) && text === ""
        ? B.messageNeeded
        : undefined;

  const send = useMutation({
    mutationFn: () =>
      sendHardship({
        contractId: c.id,
        key,
        reasonCode: code,
        message: text === "" ? null : text,
      }),
    onSuccess: () => invalidateMine(queryClient),
  });

  const done = () => router.dismissTo(`/contract/${c.id}`);
  if (send.isSuccess) {
    return (
      <View style={{ marginTop: space.xl }}>
        <EmptyState
          icon={icons.CircleCheck}
          title={B.stateTitle.open}
          message={B.promise}
          action={{ title: t.buyer.claim.done, onPress: done }}
        />
      </View>
    );
  }
  if (c.hardship.block !== null) {
    const why =
      c.hardship.block === "open"
        ? B.errors.alreadyOpen
        : c.hardship.block === "too_many"
          ? B.errors.tooMany(HARDSHIP.perContractWindow.days)
          : B.errors.notActive;
    return (
      <View style={{ marginTop: space.xl }}>
        <EmptyState
          icon={icons.Inbox}
          title={B.title}
          message={why}
          action={{ title: t.buyer.claim.done, onPress: done }}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: space.lg, marginTop: space.lg }}>
      <AppText tone="mute">{B.intro}</AppText>
      <ChoiceList
        label={B.reasonsTitle}
        allowNone
        items={HARDSHIP_REASON_CHOICES.map((r) => ({
          value: r,
          label: t.hardship.buyerReasons[r],
        }))}
        value={reason}
        onChange={setReason}
      />
      <Input
        label={B.messageLabel}
        placeholder={B.messagePlaceholder}
        value={message}
        onChangeText={setMessage}
        multiline
        maxLength={HARDSHIP.messageMax}
        {...(touched && error ? { error } : {})}
      />
      <Card>
        <AppText variant="title" role="heading">
          {B.promise}
        </AppText>
        <AppText tone="mute" style={{ marginTop: space.xs }}>
          {B.promiseNote}
        </AppText>
        <AppText variant="small" tone="mute" style={{ marginTop: space.sm }}>
          {B.privacy}
        </AppText>
      </Card>
      {send.isError ? (
        <AppText tone="dangerInk" role="alert">
          {isUnknownOutcome(send.error) ? t.buyer.claim.unknownOutcome : send.error.message}
        </AppText>
      ) : null}
      <Button
        title={send.isPending ? B.sending : isUnknownOutcome(send.error) ? t.common.retry : B.send}
        loading={send.isPending}
        onPress={() => {
          setTouched(true);
          if (error === undefined) send.mutate();
        }}
      />
    </View>
  );
}
