import { demoLogin, unwrap } from "@rasrochka/api-client";
import { deviceStorage } from "@rasrochka/app-shell";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Icon,
  icons,
  LinkButton,
  ListRow,
  Screen,
  useTheme,
} from "@rasrochka/ui-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Redirect } from "expo-router";
import { openBrowserAsync, WebBrowserPresentationStyle } from "expo-web-browser";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { accountPreviewEnabled, type PreviewProfile, previewDestination } from "@/preview-settings";
import { app, useSignedIn } from "@/session";

const profiles = [
  { id: "store", title: "Магазин", description: "Кабинет «Электроника Назрань»" },
  { id: "buyer", title: "Адам ГӀазиков", description: "Одна рассрочка в «Электронике Назрань»" },
  {
    id: "buyer-two-stores",
    title: "Ислам Котиев",
    description: "Рассрочки в трёх магазинах, есть просрочки",
  },
] as const;

export function PreviewEntry({ children }: { children: ReactNode }) {
  if (!accountPreviewEnabled) return children;
  return <AccountPicker phoneLogin={children} />;
}

function AccountPicker({ phoneLogin }: { phoneLogin: ReactNode }) {
  const { colors } = useTheme();
  const signedIn = useSignedIn();
  const client = useQueryClient();
  const [phone, setPhone] = useState(false);
  const choose = useMutation({
    mutationFn: async (profile: PreviewProfile) => {
      const destination = previewDestination(profile);
      if (destination.kind === "browser") {
        await openBrowserAsync(destination.url, {
          presentationStyle: WebBrowserPresentationStyle.FULL_SCREEN,
          dismissButtonStyle: "close",
        });
        return;
      }
      await deviceStorage.remove("rasrochka.business.me");
      client.removeQueries({ queryKey: ["business"] });
      if (destination.kind === "phone") {
        setPhone(true);
        return;
      }
      const session = await unwrap(
        demoLogin({ body: { who: "owner-electronics" }, throwOnError: false }),
      );
      if (!session.orgId || session.next !== "home") throw new Error("Нет доступа к магазину");
      app.setOrg(session.orgId);
      app.store.signIn(session);
    },
  });
  if (signedIn) return <Redirect href="/" />;
  if (phone)
    return (
      <View style={{ flex: 1 }}>
        {phoneLogin}
        <LinkButton title="К выбору аккаунта" onPress={() => setPhone(false)} />
      </View>
    );
  return (
    <Screen testID="preview-account-choice">
      <View style={{ gap: space.lg, marginTop: space.xxl }}>
        <View style={{ gap: space.xs }}>
          <AppText variant="title" role="heading">
            Выберите аккаунт
          </AppText>
          <AppText tone="mute">Тестовая версия с учебными данными</AppText>
        </View>
        <Card variant="list">
          {profiles.map((profile, index) => (
            <ListRow
              key={profile.id}
              title={profile.title}
              titleVariant="bodyStrong"
              action={<Icon icon={icons.ChevronRight} color={colors.mute} />}
              subtitle={
                choose.isPending && choose.variables === profile.id
                  ? "Открываем…"
                  : profile.description
              }
              separator={index > 0}
              {...(!choose.isPending ? { onPress: () => choose.mutate(profile.id) } : {})}
            />
          ))}
        </Card>
        {choose.isError ? (
          <AppText accessibilityRole="alert">
            Не удалось открыть аккаунт. Проверьте интернет и попробуйте ещё раз.
          </AppText>
        ) : null}
        <Button
          title="Войти по номеру"
          variant="soft"
          disabled={choose.isPending}
          onPress={() => choose.mutate("phone")}
        />
      </View>
    </Screen>
  );
}
