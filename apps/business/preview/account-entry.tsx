import { demoLogin, unwrap } from "@rasrochka/api-client";
import { space } from "@rasrochka/tokens";
import { AppText, Button, Card, ListRow, Screen } from "@rasrochka/ui-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { openBrowserAsync, WebBrowserPresentationStyle } from "expo-web-browser";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { accountPreviewEnabled, type BuyerPreview, buyerPreviewUrl } from "@/preview-settings";
import { app } from "@/session";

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
  const [phoneLogin, setPhoneLogin] = useState(false);
  if (!accountPreviewEnabled || phoneLogin) return children;
  return <AccountPicker onPhoneLogin={() => setPhoneLogin(true)} />;
}

function AccountPicker({ onPhoneLogin }: { onPhoneLogin: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const choose = useMutation({
    mutationFn: async (profile: "store" | BuyerPreview) => {
      if (profile !== "store") {
        await openBrowserAsync(buyerPreviewUrl(profile), {
          presentationStyle: WebBrowserPresentationStyle.PAGE_SHEET,
        });
        return null;
      }
      const result = await unwrap(demoLogin({ body: { who: "owner-electronics" } }));
      if (result.next !== "home" || result.orgId === null)
        throw new Error("Учебный магазин недоступен");
      return { ...result, orgId: result.orgId };
    },
    onSuccess: (result) => {
      if (result === null) return;
      queryClient.clear();
      app.setOrg(result.orgId);
      app.store.signIn(result);
      router.replace("/");
    },
  });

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
          onPress={onPhoneLogin}
        />
      </View>
    </Screen>
  );
}
