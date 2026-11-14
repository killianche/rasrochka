// Вход в «Рассрочки» и остальные вкладки: нет входа — на «Вход»; правила и
// политика текущей версии не приняты (цикл 9) — на «Правила и обработка
// данных»; личность на этом входе не подтверждена (D-079) — на «Подтвердите,
// что это вы». После подтверждения — push напоминаний о платеже (E1.7).
import { clientHref } from "@rasrochka/rules";
import { space } from "@rasrochka/tokens";
import { Screen, SkeletonList } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { Redirect } from "expo-router";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { View } from "react-native";
import { identityQuery, legalQuery } from "./api/queries";
import { useSignedIn } from "./auth";
import { useAppOpened } from "./opened";
import { registerPush } from "./push";

export function BuyerGate({ children }: { children: ReactNode }) {
  const signedIn = useSignedIn();
  const identity = useQuery({ ...identityQuery(), enabled: signedIn });
  const legal = useQuery({ ...legalQuery(), enabled: signedIn });
  // Личность подтверждена (D-079) — телефон получает напоминания о платеже
  // (E1.7), а запуск приложения отмечает их прочитанными.
  const verified = signedIn && identity.data?.verified === true;
  useEffect(() => {
    if (verified) void registerPush();
  }, [verified]);
  useAppOpened(verified);
  if (!signedIn) return <Redirect href={clientHref("login")} />;
  // Пока проверяем — скелетон, а не пустой экран (разбор цикла 13: на медленной
  // связи и при молчащем сервере главная была пустой). Ошибка — не держим:
  // вкладки покажут «Нет сети» или «Сервер не отвечает» с «Повторить».
  if (identity.isPending || legal.isPending) {
    return (
      <Screen testID="gate-loading">
        <View style={{ marginTop: space.xxl }}>
          <SkeletonList rows={4} />
        </View>
      </Screen>
    );
  }
  // Нет связи — не держим у дверей: спросим при следующем запуске.
  if (legal.data?.needed) return <Redirect href={clientHref("legal")} />;
  // Нет связи на запуске — не выкидываем: вкладки покажут «Нет сети». По
  // номеру никого нет — подтверждать нечего: вкладки покажут «пусто».
  if (identity.data?.found && !identity.data.verified)
    return <Redirect href={clientHref("identity")} />;
  return <>{children}</>;
}
