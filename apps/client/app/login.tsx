// Вход покупателя (08 §1.2): номер → код из SMS (или звонок на номер) →
// подтверждение личности на этом входе (D-079, /identity). Тот же сервер и
// та же логика сессии, что у кабинета (@rasrochka/api-client).

import { OTP } from "@rasrochka/rules";
import { formatPhoneTyped, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, Button, Input, Screen } from "@rasrochka/ui-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { confirmLogin, type LoginChallenge, startLogin } from "@/api/session";
import { useSignedIn } from "@/auth";

const L = t.buyer.login;

export default function LoginScreen() {
  const signedIn = useSignedIn();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<LoginChallenge | null>(null);
  const [waiting, setWaiting] = useState(false);
  const start = useMutation({ mutationFn: () => startLogin(phone), onSuccess: setChallenge });
  const confirm = useMutation({
    mutationFn: (value?: string) => confirmLogin(challenge?.otpId as string, value),
    onSuccess: (result) => {
      if (result.status === "waiting") {
        setWaiting(true);
        return;
      }
      queryClient.clear();
      router.replace("/");
    },
  });
  if (signedIn && !confirm.isPending) return <Redirect href="/" />;

  return (
    <Screen testID="login">
      <View style={{ gap: space.lg, marginTop: space.xxl }}>
        <AppText variant="title" role="heading">
          {L.title}
        </AppText>
        <AppText tone="mute">{L.lead}</AppText>
        {challenge === null ? (
          <>
            <Input
              label={L.phone}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoComplete="tel"
              numeric
              {...(start.isError ? { error: start.error.message } : {})}
            />
            <Button
              title={start.isPending ? t.auth.login.sending : t.auth.login.getCode}
              loading={start.isPending}
              onPress={() => start.mutate()}
            />
          </>
        ) : challenge.method === "call" ? (
          <>
            <AppText variant="heading">{t.auth.call.title}</AppText>
            <AppText variant="display" numeric selectable>
              {challenge.callPhonePretty}
            </AppText>
            <AppText tone="mute">{`${t.auth.call.lead} ${formatPhoneTyped(phone)}`}</AppText>
            {waiting ? <AppText tone="mute">{t.auth.call.notYet}</AppText> : null}
            <Button
              title={t.auth.call.done}
              loading={confirm.isPending}
              onPress={() => confirm.mutate(undefined)}
            />
          </>
        ) : (
          <>
            <AppText tone="mute">{`${t.auth.code.sentTo} ${formatPhoneTyped(phone)}`}</AppText>
            {challenge.devCode ? (
              <AppText tone="mute">{`${t.auth.code.devCode} ${challenge.devCode}`}</AppText>
            ) : null}
            <Input
              label={t.auth.code.label}
              value={code}
              onChangeText={(v) => {
                setCode(v);
                if (v.length === OTP.digits) confirm.mutate(v);
              }}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              maxLength={OTP.digits}
              numeric
              {...(confirm.isError ? { error: confirm.error.message } : {})}
            />
            <Button
              title={t.auth.code.submit}
              loading={confirm.isPending}
              onPress={() => confirm.mutate(code)}
            />
          </>
        )}
        {challenge !== null ? (
          <Button
            title={t.auth.login.changePhone}
            variant="soft"
            onPress={() => {
              setChallenge(null);
              setCode("");
            }}
          />
        ) : null}
      </View>
    </Screen>
  );
}
