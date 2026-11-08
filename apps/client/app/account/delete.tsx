// «Удалить аккаунт» (03 1.22, D-089; Apple 5.1.1(v), Google Play): что будет —
// сразу удалим / останется у магазина (ACCOUNT_DELETION из packages/rules),
// долг — крупно и спокойно «Долг не исчезнет» с суммой по магазинам; затем код
// на номер аккаунта → «Удалить аккаунт» → «Аккаунт удалён» → вход. Ключ повтора —
// один на экран: обрыв связи после отправки не удалит «второй раз», ответ тот же.
// Сотрудник магазина удалить вход отсюда не может — экран говорит почему.

import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { ACCOUNT_DELETION } from "@rasrochka/rules";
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
} from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { type DeletionInfo, deleteAccount, deletionQuery, startDeletion } from "@/api/queries";
import { signOut } from "@/api/session";

const A = t.account;

export default function DeleteAccountScreen() {
  const router = useRouter();
  const query = useQuery(deletionQuery());
  return (
    <Screen testID="account-delete">
      <ScreenHeader variant="detail" title={A.title} onBack={() => router.back()} />
      <QueryView query={query}>{(info) => <DeleteFlow info={info} />}</QueryView>
    </Screen>
  );
}

function Bullets({ title, items }: { title: string; items: readonly string[] }) {
  return (
    <View style={{ gap: space.xs }}>
      <AppText variant="bodyStrong" role="heading">
        {title}
      </AppText>
      {items.map((item) => (
        <AppText key={item} tone="mute">{`• ${item}`}</AppText>
      ))}
    </View>
  );
}

function DeleteFlow({ info }: { info: DeletionInfo }) {
  const queryClient = useQueryClient();
  const key = useMemo(() => globalThis.crypto.randomUUID(), []);
  const [code, setCode] = useState("");
  const challenge = useMutation({ mutationFn: startDeletion });
  const remove = useMutation({
    mutationFn: () => {
      const c = challenge.data;
      if (!c) throw new Error(A.loadFailed);
      return deleteAccount({ key, otpId: c.otpId, ...(c.method === "code" ? { code } : {}) });
    },
  });

  if (remove.data?.waiting === false) {
    return (
      <View style={{ marginTop: space.xl }}>
        <EmptyState
          icon={icons.CircleCheck}
          title={A.doneTitle}
          message={A.doneText}
          action={{
            title: A.doneAction,
            onPress: async () => {
              await signOut();
              queryClient.clear();
            },
          }}
        />
      </View>
    );
  }
  if (info.blocked === "staff") {
    return (
      <View style={{ marginTop: space.xl }}>
        <EmptyState icon={icons.Inbox} title={A.title} message={A.blockedStaff} />
      </View>
    );
  }

  const c = challenge.data;
  const failure = challenge.error ?? remove.error;
  return (
    <View style={{ gap: space.lg, marginTop: space.lg }}>
      <AppText tone="mute">{A.lead}</AppText>
      <Card style={{ gap: space.lg }}>
        <Bullets title={A.erasedTitle} items={ACCOUNT_DELETION.erased.map((e) => A.erased[e])} />
        <Bullets
          title={A.keptTitle}
          items={[...ACCOUNT_DELETION.keptByStore.map((k) => A.kept[k]), A.keepYears]}
        />
      </Card>
      {info.debts.length > 0 ? (
        <Card>
          <AppText variant="title" role="heading">
            {A.debtTitle}
          </AppText>
          {info.debts.map((d) => (
            <AppText key={d.store} variant="bodyStrong" numeric style={{ marginTop: space.xs }}>
              {A.debtLine(formatRub(BigInt(d.remainingKop)), d.store)}
            </AppText>
          ))}
          <AppText tone="mute" style={{ marginTop: space.sm }}>
            {A.debtText}
          </AppText>
        </Card>
      ) : (
        <AppText tone="mute">{info.debtsKnown ? A.noDebt : A.debtUnknown}</AppText>
      )}
      <AppText tone="mute">{A.again}</AppText>
      {c === undefined ? (
        <Button
          title={A.getCode}
          variant="outline"
          loading={challenge.isPending}
          onPress={() => challenge.mutate()}
        />
      ) : (
        <View style={{ gap: space.md }}>
          <AppText tone="mute">
            {c.method === "call" ? A.callTo(c.callPhonePretty) : A.codeSent(c.phoneMasked)}
          </AppText>
          {c.method === "code" && c.devCode ? (
            <AppText tone="mute">{`${t.auth.code.devCode} ${c.devCode}`}</AppText>
          ) : null}
          {c.method === "code" ? (
            <Input
              label={A.codeLabel}
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 8))}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
            />
          ) : null}
          <Button
            title={remove.isPending ? A.deleting : A.confirm}
            loading={remove.isPending}
            disabled={c.method === "code" && code.length < 4}
            onPress={() => remove.mutate()}
          />
        </View>
      )}
      {failure ? (
        <AppText tone="dangerInk" role="alert">
          {(failure as { kind?: string }).kind === "offline" ? A.offline : failure.message}
        </AppText>
      ) : null}
    </View>
  );
}
