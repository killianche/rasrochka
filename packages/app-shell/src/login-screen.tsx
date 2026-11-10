// Вход по коду (08 §1.2) — один экран для приложения покупателя и магазина
// (цикл 13): номер → код из SMS (или звонок на номер). Тексты — t.auth;
// заголовок и пояснение — у каждого приложения свои. После входа — onSignedIn.

import { OTP } from "@rasrochka/rules";
import { formatPhoneTyped, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Illustration,
  type IllustrationProps,
  Input,
  Screen,
} from "@rasrochka/ui-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type Href, Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import type { AppSession, LoginChallenge } from "./session";

export function LoginScreen({
  auth,
  title,
  lead,
  art,
  home,
}: {
  auth: Pick<AppSession, "startLogin" | "confirmLogin" | "useSignedIn">;
  title: string;
  lead: string;
  /** Объёмная картинка над заголовком (цикл 14): покупатель — пакеты, магазин — здание. */
  art?: IllustrationProps["name"];
  /** Куда после входа (и если вход уже есть). */
  home: Href;
}) {
  const signedIn = auth.useSignedIn();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<LoginChallenge | null>(null);
  const [waiting, setWaiting] = useState(false);
  const start = useMutation({ mutationFn: () => auth.startLogin(phone), onSuccess: setChallenge });
  const confirm = useMutation({
    mutationFn: (value?: string) => auth.confirmLogin(challenge?.otpId as string, value),
    onSuccess: (result) => {
      if (result.status === "waiting") {
        setWaiting(true);
        return;
      }
      queryClient.clear();
      router.replace(home);
    },
  });
  if (signedIn && !confirm.isPending) return <Redirect href={home} />;

  return (
    <Screen testID="login">
      <View style={{ gap: space.lg, marginTop: space.xxl }}>
        {art ? <Illustration name={art} size="hero" float /> : null}
        <AppText variant="title" role="heading">
          {title}
        </AppText>
        <AppText tone="mute">{lead}</AppText>
        {challenge === null ? (
          <>
            <Input
              label={t.buyer.login.phone}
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
