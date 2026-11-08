// «Сообщить об оплате» (08 §4.3): сумма (по умолчанию — к оплате), как
// платили, скриншот перевода (по желанию), комментарий → «Отправить
// магазину». Ключ повтора — один на открытый экран: двойное нажатие или
// повтор после обрыва связи не создадут второе сообщение.

import { isUnknownOutcome } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { parseRubInput, rubInputText } from "@rasrochka/core";
import { PAYMENTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Input,
  icons,
  Screen,
  ScreenHeader,
  SegmentedControl,
} from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Image, View } from "react-native";
import { contractQuery, invalidateMine, type MyContract, sendClaim } from "@/api/queries";
import { businessToday, rub } from "@/format";

const K = t.buyer.claim;
type Method = (typeof PAYMENTS.claimMethods)[number];

export default function ClaimScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(contractQuery(id));
  return (
    <Screen testID="claim">
      <ScreenHeader variant="detail" title={K.title} onBack={() => router.back()} />
      <QueryView query={query}>{(c) => <ClaimForm c={c} />}</QueryView>
    </Screen>
  );
}

interface Shot {
  base64: string;
  uri: string;
}

/** Снимок из галереи: base64 без «data:…;base64,», тип — по первым байтам на сервере. */
async function pickScreenshot(): Promise<Shot | "too_big" | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    base64: true,
    quality: 0.8,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  const base64 = asset.base64 ?? asset.uri.split(",")[1] ?? "";
  if (base64 === "") return null;
  if ((base64.length * 3) / 4 > PAYMENTS.claimFileMaxBytes) return "too_big";
  return { base64, uri: asset.uri };
}

function ClaimForm({ c }: { c: MyContract }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const key = useMemo(() => globalThis.crypto.randomUUID(), []);
  const due = c.overdueKop > 0 ? c.overdueKop : (c.nextDueKop ?? c.remainingKop);
  const [amount, setAmount] = useState(rubInputText(BigInt(due)));
  const [method, setMethod] = useState<Method>(PAYMENTS.claimMethods[0]);
  const [shot, setShot] = useState<Shot | null>(null);
  const [shotError, setShotError] = useState<string | undefined>();
  const [comment, setComment] = useState("");
  const [touched, setTouched] = useState(false);
  const kop = parseRubInput(amount);
  const amountError =
    kop === null
      ? K.amountRequired
      : kop > BigInt(c.remainingKop)
        ? K.amountTooBig(rub(c.remainingKop))
        : undefined;

  const send = useMutation({
    mutationFn: () =>
      sendClaim({
        contractId: c.id,
        key,
        amountKop: Number(kop),
        method,
        paidOn: businessToday(),
        comment: comment.trim() === "" ? null : comment.trim(),
        screenshot: shot?.base64 ?? null,
      }),
    onSuccess: () => invalidateMine(queryClient),
  });

  if (send.isSuccess) {
    return (
      <View style={{ marginTop: space.xl }}>
        <EmptyState
          icon={icons.CircleCheck}
          title={K.doneTitle}
          message={K.doneText}
          action={{ title: K.done, onPress: () => router.dismissTo(`/contract/${c.id}`) }}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: space.lg, marginTop: space.lg }}>
      <Input
        label={K.amount}
        value={amount}
        onChangeText={setAmount}
        numeric
        keyboardType="decimal-pad"
        {...(touched && amountError ? { error: amountError } : {})}
      />
      <SegmentedControl
        label={K.method}
        items={PAYMENTS.claimMethods.map((m) => ({ value: m, label: K.methods[m] }))}
        value={method}
        onChange={setMethod}
      />
      <Card>
        <AppText variant="bodyStrong">{`${K.screenshot} · ${K.optional}`}</AppText>
        <AppText
          variant="small"
          tone={shotError ? "dangerInk" : "mute"}
          style={{ marginTop: space.xs }}
        >
          {shotError ?? K.fileHint}
        </AppText>
        {shot ? (
          <Image
            source={{ uri: shot.uri }}
            accessibilityIgnoresInvertColors
            style={{ width: "100%", aspectRatio: 1, marginTop: space.md }}
            resizeMode="contain"
          />
        ) : null}
        <View
          style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.md }}
        >
          <Button
            title={shot ? K.replace : K.attach}
            variant="soft"
            icon={icons.ImagePlus}
            onPress={async () => {
              const picked = await pickScreenshot();
              setShotError(picked === "too_big" ? K.fileHint : undefined);
              if (picked !== null && picked !== "too_big") setShot(picked);
            }}
          />
          {shot ? (
            <Button title={K.remove} variant="outline" onPress={() => setShot(null)} />
          ) : null}
        </View>
      </Card>
      <Input
        label={`${K.comment} · ${K.optional}`}
        value={comment}
        onChangeText={setComment}
        maxLength={PAYMENTS.commentMax}
      />
      {send.isError ? (
        <AppText tone="dangerInk" role="alert">
          {isUnknownOutcome(send.error) ? K.unknownOutcome : send.error.message}
        </AppText>
      ) : null}
      <Button
        title={
          send.isPending ? K.sending : isUnknownOutcome(send.error) ? t.common.retry : K.submit
        }
        loading={send.isPending}
        onPress={() => {
          setTouched(true);
          if (amountError === undefined) send.mutate();
        }}
      />
    </View>
  );
}
