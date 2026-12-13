// «Ещё» (E0.7): магазин и роль, сменить магазин, тема, уведомления (D-131), выйти. Выйти и сменить
// магазин нельзя, пока на телефоне есть неотправленные платежи — иначе деньги
// потеряются (как у Square: выход стирает ждущие). Выход стирает кэш телефона.
// Демо: «Представить, что нет сети» — только в сборке демо (EXPO_PUBLIC_DEMO).
// Вид (редизайн 10.11.2026): магазин — карточкой со знаком (инициалы на
// brand-soft) и ролью; разделы — строками с иконками-плитками; тема — сегментом.

import { formatRub } from "@rasrochka/core";
import { businessHref } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Icon,
  IconTile,
  icons,
  initialsOf,
  ListRow,
  Screen,
  ScreenHeader,
  SegmentedControl,
  type ThemeMode,
  useTheme,
} from "@rasrochka/ui-native";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { DemoOfflineSwitch } from "@/demo-offline";
import { clearCache } from "@/device";
import { useCan, useMe } from "@/gate";
import { NotificationPrefs } from "@/notification-prefs";
import { useOutbox } from "@/outbox";
import { accountPreviewEnabled } from "@/preview-settings";
import { forgetPush } from "@/push";
import { app, prefs } from "@/session";

const M = t.business.more;

export default function MoreScreen() {
  const me = useMe();
  const router = useRouter();
  const client = useQueryClient();
  const { box, entries } = useOutbox();
  const { mode, setMode } = useTheme();
  const canHandleRequests = useCan("requests.handle");
  const canDigest = useCan("today.digest");
  const canProducts = useCan("products.view");
  const canReport = useCan("reports.view");
  const canViewCash = useCan("cash.view");
  const canViewClients = useCan("clients.view");
  const [leaving, setLeaving] = useState(false);
  const waiting = entries.filter((e) => e.status === "queued" || e.status === "sending");
  const store = me.orgs.find((o) => o.id === me.org?.id);
  const blocked = waiting.length > 0;
  const signOut = async () => {
    if (!box.canSignOut()) return;
    setLeaving(true);
    await box.clear();
    await clearCache();
    client.clear();
    await app.signOut();
    forgetPush();
    router.replace(businessHref("login"));
  };
  return (
    <Screen testID="biz-more">
      <ScreenHeader title={t.business.tabs.more} />
      <View style={{ gap: space.lg, marginTop: space.sm }}>
        <Card variant="list">
          <ListRow
            title={store?.name ?? ""}
            titleVariant="bodyStrong"
            subtitle={me.org ? `${M.store} · ${t.domain.role[me.org.role]}` : M.store}
            leading={<StoreMark name={store?.name ?? ""} />}
            leadingWidth={size.avatar}
          />
          {me.orgs.length > 1 ? (
            <ListRow
              separator
              title={M.switchStore}
              leading={<IconTile icon={icons.Store} />}
              leadingWidth={size.avatar}
              trailing={<Icon icon={icons.ChevronRight} tone="mute" size={size.iconMedium} />}
              accessibilityLabel={M.switchStore}
              onPress={() => {
                if (!blocked) router.push(businessHref("store"));
              }}
            />
          ) : null}
        </Card>
        {blocked ? (
          <AppText tone="dangerInk" role="alert">
            {`${M.pendingBlocks(waiting.length)} · ${formatRub(BigInt(waiting.reduce((s, e) => s + e.amountKop, 0)))}`}
          </AppText>
        ) : null}
        {canProducts && (
          <Card variant="list">
            <ListRow
              title={t.screens.business.products}
              leading={<IconTile icon={icons.Package} />}
              leadingWidth={size.avatar}
              action={<Icon icon={icons.ChevronRight} tone="mute" size={size.iconMedium} />}
              onPress={() => router.push(businessHref("products"))}
            />
          </Card>
        )}
        {canReport && (
          <Card variant="list">
            <ListRow
              title={t.screens.business.reports}
              leading={<IconTile icon={icons.ChartColumn} />}
              leadingWidth={size.avatar}
              action={<Icon icon={icons.ChevronRight} tone="mute" size={size.iconMedium} />}
              onPress={() => router.push(businessHref("reports"))}
            />
          </Card>
        )}
        {canViewCash && (
          <Card variant="list">
            <ListRow
              title="Касса"
              leading={<IconTile icon={icons.Wallet} />}
              leadingWidth={size.avatar}
              action={<Icon icon={icons.ChevronRight} tone="mute" size={size.iconMedium} />}
              onPress={() => router.push("/cash-day")}
            />
          </Card>
        )}
        {canViewClients ? (
          <Card variant="list">
            <ListRow
              title={t.screens.business.clients}
              leading={<IconTile icon={icons.Users} />}
              leadingWidth={size.avatar}
              action={<Icon icon={icons.ChevronRight} tone="mute" size={size.iconMedium} />}
              onPress={() => router.push(businessHref("clients"))}
            />
          </Card>
        ) : null}
        <View style={{ gap: space.sm }}>
          <AppText variant="label" tone="mute" style={{ paddingHorizontal: space.xxs }}>
            {M.theme}
          </AppText>
          <SegmentedControl<ThemeMode>
            label={M.theme}
            items={[
              { value: "nebo", label: "Светлая" },
              { value: "tetrad", label: "Тёмная" },
            ]}
            value={mode}
            onChange={(v) => {
              setMode(v);
              void prefs.set("theme", v);
            }}
          />
        </View>
        {/* Push «Новая заявка» — тем, кто разбирает заявки (D-131); сводка — D-134. */}
        <NotificationPrefs
          codes={[
            ...(canHandleRequests ? (["application.new"] as const) : []),
            ...(canDigest ? (["digest.daily"] as const) : []),
          ]}
        />
        {/* Только демо: в рабочей сборке модуль пустой (metro.config.js). */}
        <DemoOfflineSwitch />
        <Card variant="list">
          <ListRow
            title={M.gallery}
            leading={<IconTile icon={icons.LayoutDashboard} />}
            leadingWidth={size.avatar}
            trailing={<Icon icon={icons.ChevronRight} tone="mute" size={size.iconMedium} />}
            accessibilityLabel={M.gallery}
            onPress={() => router.push(businessHref("dev-ui"))}
          />
        </Card>
        <Button
          title={accountPreviewEnabled ? "Сменить учебный аккаунт" : M.signOut}
          variant="soft"
          disabled={blocked}
          loading={leaving}
          onPress={() => void signOut()}
        />
      </View>
    </Screen>
  );
}

/** Знак магазина: инициалы названия на brand-soft (свой знак, без загрузки файлов). */
function StoreMark({ name }: { name: string }) {
  const { colors } = useTheme();
  return (
    <View
      aria-hidden
      style={{
        width: size.avatar,
        height: size.avatar,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.brandSoft,
      }}
    >
      <AppText variant="smallStrong" tone="brandSoftInk" allowFontScaling={false}>
        {initialsOf(name)}
      </AppText>
    </View>
  );
}
