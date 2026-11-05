// Вход в «Рассрочки» и остальные вкладки: нет входа — на «Вход»; правила и
// политика текущей версии не приняты (цикл 9) — на «Правила и обработка
// данных»; личность на этом входе не подтверждена (D-079) — на «Подтвердите,
// что это вы».
import { useQuery } from "@tanstack/react-query";
import { Redirect } from "expo-router";
import type { ReactNode } from "react";
import { identityQuery, legalQuery } from "./api/queries";
import { useSignedIn } from "./auth";

export function BuyerGate({ children }: { children: ReactNode }) {
  const signedIn = useSignedIn();
  const identity = useQuery({ ...identityQuery(), enabled: signedIn });
  const legal = useQuery({ ...legalQuery(), enabled: signedIn });
  if (!signedIn) return <Redirect href="/login" />;
  if (identity.isPending || legal.isPending) return null;
  // Нет связи — не держим у дверей: спросим при следующем запуске.
  if (legal.data?.needed) return <Redirect href="/legal" />;
  // Нет связи на запуске — не выкидываем: вкладки покажут «Нет сети». По
  // номеру никого нет — подтверждать нечего: вкладки покажут «пусто».
  if (identity.data?.found && !identity.data.verified) return <Redirect href="/identity" />;
  return <>{children}</>;
}
