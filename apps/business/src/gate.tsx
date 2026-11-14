// Вход в приложение магазина: нет входа — «Вход»; магазин не выбран — один
// выбирается сам, несколько — «Выберите магазин». «Кто я» сохраняется на
// телефоне (без номера телефона), чтобы приложение открывалось и без сети.
// Дальше — очередь отправки этого человека в этом магазине и поток событий
// магазина (живое «Сегодня», D-100); токен push телефона — на сервер (D-131).
import { deviceStorage, QueryView } from "@rasrochka/app-shell";
import { businessHref, canOrg, type OrgAction } from "@rasrochka/rules";
import { space } from "@rasrochka/tokens";
import { Screen, SkeletonList } from "@rasrochka/ui-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect } from "expo-router";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { View } from "react-native";
import { LiveEvents } from "./live";
import { OutboxProvider } from "./outbox";
import { registerPush } from "./push";
import { chooseStore, type Me, meQuery } from "./queries";
import { useSignedIn } from "./session";

const ME_KEY = "rasrochka.business.me";

const MeContext = createContext<Me | null>(null);

export function useMe(): Me {
  const me = useContext(MeContext);
  if (!me) throw new Error("useMe() вне <BusinessGate>");
  return me;
}

/** Может ли этот сотрудник действие (та же матрица, что у сервера и кабинета). */
export function useCan(action: OrgAction): boolean {
  const me = useMe();
  return canOrg(me.org?.role ?? null, action);
}

function useSavedMe(enabled: boolean) {
  const [saved, setSaved] = useState<{ data: Me; at: number } | null | undefined>(undefined);
  useEffect(() => {
    if (!enabled) return;
    void deviceStorage
      .get(ME_KEY)
      .then((raw) => setSaved(raw ? JSON.parse(raw) : null))
      .catch(() => setSaved(null));
  }, [enabled]);
  return saved;
}

export function BusinessGate({ children }: { children: ReactNode }) {
  const signedIn = useSignedIn();
  const saved = useSavedMe(signedIn);
  if (!signedIn) return <Redirect href={businessHref("login")} />;
  if (saved === undefined) return <Loading />;
  return <WithMe saved={saved}>{children}</WithMe>;
}

function WithMe({
  saved,
  children,
}: {
  saved: { data: Me; at: number } | null;
  children: ReactNode;
}) {
  const client = useQueryClient();
  const me = useQuery({
    ...meQuery(),
    ...(saved ? { initialData: saved.data, initialDataUpdatedAt: saved.at } : {}),
  });
  const data = me.data;
  useEffect(() => {
    if (!data || me.isPlaceholderData) return;
    // Номер телефона сотрудника на телефоне не нужен — без него.
    const keep = { ...data, user: { ...data.user, phone: "" } };
    void deviceStorage.set(ME_KEY, JSON.stringify({ data: keep, at: me.dataUpdatedAt }));
  }, [data, me.dataUpdatedAt, me.isPlaceholderData]);
  // Один магазин — выбираем сами, без лишнего экрана.
  const only = data && !data.org && data.orgs.length === 1 ? data.orgs[0] : undefined;
  useEffect(() => {
    if (only) void chooseStore(client, only.id);
  }, [only, client]);
  // Токен push этого телефона — на сервер (D-131): заявки приходят и при закрытом приложении.
  const userId = data?.user.id;
  useEffect(() => {
    if (userId) void registerPush(userId);
  }, [userId]);
  if (data === undefined) return <QueryView query={me}>{() => null}</QueryView>;
  if (!data.org) return only ? <Loading /> : <Redirect href={businessHref("store")} />;
  return (
    <MeContext.Provider value={data}>
      <OutboxProvider userId={data.user.id} orgId={data.org.id}>
        <LiveEvents orgId={data.org.id} />
        {children}
      </OutboxProvider>
    </MeContext.Provider>
  );
}

function Loading() {
  return (
    <Screen testID="gate-loading">
      <View style={{ marginTop: space.xxl }}>
        <SkeletonList rows={4} />
      </View>
    </Screen>
  );
}
