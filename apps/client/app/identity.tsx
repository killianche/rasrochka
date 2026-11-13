// «Подтвердите, что это вы» (D-079, 08 §4.4): по номеру нашли человека —
// маска имени и 4 последние цифры паспорта (без паспорта — дата рождения).
// На каждом новом входе: номер мог сменить владельца. «Это не я» — как быть.
// У номера нет рассрочек — сразу пустые «Рассрочки».

import { QueryView } from "@rasrochka/app-shell";
import { CLIENT, clientHref } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Input,
  icons,
  LinkButton,
  Screen,
} from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { confirmIdentity, type Identity, identityQuery, keys } from "@/api/queries";
import { signOut } from "@/api/session";
import { useSignedIn } from "@/auth";

const I = t.buyer.identity;

/** «12.05.1990» → «1990-05-12»; неполная дата — null. */
const isoDate = (text: string) => {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text.trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

export default function IdentityScreen() {
  const signedIn = useSignedIn();
  const query = useQuery({ ...identityQuery(), enabled: signedIn });
  if (!signedIn) return <Redirect href={clientHref("login")} />;
  return (
    <Screen testID="identity">
      <View style={{ marginTop: space.xxl }}>
        <QueryView query={query}>
          {(state) =>
            state.verified || !state.found ? (
              <Redirect href={clientHref("home")} />
            ) : (
              <VerifyForm state={state} />
            )
          }
        </QueryView>
      </View>
    </Screen>
  );
}

function VerifyForm({ state }: { state: Identity }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [value, setValue] = useState("");
  const [notMe, setNotMe] = useState(false);
  const verify = useMutation({
    mutationFn: () =>
      state.check === "birth_date"
        ? confirmIdentity({ birthDate: isoDate(value) as string })
        : confirmIdentity({ passportTail: value }),
    onSuccess: async (out) => {
      if (out.ok) {
        await queryClient.invalidateQueries({ queryKey: ["me"] });
        router.replace(clientHref("home"));
      } else {
        setValue("");
        await queryClient.invalidateQueries({ queryKey: keys.identity });
      }
    },
  });

  if (notMe) {
    return (
      <EmptyState
        icon={icons.UserRound}
        art="lock"
        title={I.notMeTitle}
        message={I.notMeText}
        action={{ title: t.buyer.profile.logout, onPress: () => void signOut() }}
      />
    );
  }
  if (state.check === "store" || state.check === null) {
    return (
      <View style={{ gap: space.lg }}>
        <Card>
          <AppText variant="heading" role="heading">
            {I.storeTitle}
          </AppText>
          <AppText tone="mute" style={{ marginTop: space.xs }}>
            {I.storeText}
          </AppText>
        </Card>
        <Button title={t.buyer.profile.logout} variant="outline" onPress={() => void signOut()} />
      </View>
    );
  }

  const passport = state.check === "passport";
  const ready = passport
    ? new RegExp(`^\\d{${CLIENT.identity.passportDigits}}$`).test(value)
    : isoDate(value) !== null;
  const wrong = verify.data && !verify.data.ok ? I.wrong(verify.data.attemptsLeft ?? 0) : undefined;
  return (
    <View style={{ gap: space.lg }}>
      <AppText variant="title" role="heading">
        {state.maskedName ? I.found(state.maskedName) : t.buyer.home.title}
      </AppText>
      <AppText tone="mute">{passport ? I.passportLead : I.birthLead}</AppText>
      <Input
        label={passport ? I.passportLabel : I.birthLabel}
        value={value}
        onChangeText={setValue}
        keyboardType={passport ? "number-pad" : "numbers-and-punctuation"}
        maxLength={passport ? CLIENT.identity.passportDigits : 10}
        numeric
        secureTextEntry={passport}
        {...(wrong ? { error: wrong } : verify.isError ? { error: verify.error.message } : {})}
      />
      <Button
        title={verify.isPending ? I.checking : I.submit}
        loading={verify.isPending}
        disabled={!ready}
        onPress={() => verify.mutate()}
      />
      <LinkButton title={I.notMe} onPress={() => setNotMe(true)} />
    </View>
  );
}
