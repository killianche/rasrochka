// «Профиль» (фаза 1 — минимум, план E1.6): номер, «Мои заявки» (D-105), тема, поддержка, правила на
// сайте (1.21), выход, «Удалить аккаунт» (1.22, D-089) — тихой строкой внизу.
// «Я поручитель» (E2.4, D-120) — строкой, когда есть хоть один договор;
// уведомления — следующие эпики (08 §1.2).
// Вид (редизайн 10.11.2026, §5.3): номер — строкой с иконкой; «Как вы платите»
// — буква в круге тона и слово метки по каждому магазину, пояснение — в
// «Подробнее»; поддержка и правила — строками с иконками-плитками.

import { getMe, unwrap } from "@rasrochka/api-client";
import { LETTER_TONE } from "@rasrochka/core";
import { clientHref } from "@rasrochka/rules";
import { formatPhoneE164, t } from "@rasrochka/texts";
import { radius, size, space, THEMES, toneColors } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  ClientMark,
  Details,
  Icon,
  IconTile,
  icons,
  LinkButton,
  ListRow,
  Screen,
  ScreenHeader,
  SectionTitle,
  SegmentedControl,
  type ThemeMode,
  useTheme,
} from "@rasrochka/ui-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { prefs } from "@/api/persist";
import { guaranteesQuery, lookupsQuery, marksQuery } from "@/api/queries";
import { signOut, siteUrl } from "@/api/session";
import { useFavorites } from "@/catalog/favorites";
import { NotificationPrefs } from "@/notification-prefs";
import { forgetPush } from "@/push";

const P = t.buyer.profile;
const MODES: readonly ThemeMode[] = THEMES;

const F = t.buyer.catalog.favorites;

export default function ProfileScreen() {
  const { mode, setMode } = useTheme();
  const router = useRouter();
  const site = siteUrl();
  const queryClient = useQueryClient();
  const [leaving, setLeaving] = useState(false);
  const me = useQuery({
    queryKey: ["me", "profile"],
    queryFn: ({ signal }) => unwrap(getMe({ signal, throwOnError: false })),
  });
  // Своя буква по магазинам — только подтверждённой сессии; нет — блока нет.
  const marks = useQuery({ ...marksQuery(), retry: false });
  const M = t.clientMark;
  const fav = useFavorites();
  // «Кто смотрел мою историю» (E2.1) — только подтверждённой сессии; нет — строки нет.
  const lookups = useQuery({ ...lookupsQuery(), retry: false });
  const views = lookups.data?.log.filter((e) => e.kind === "view").length ?? 0;
  // «Я поручитель» (E2.4) — только подтверждённой сессии и если есть договоры.
  const guarantees = useQuery({ ...guaranteesQuery(), retry: false });
  const guaranteeCount = guarantees.data?.items.length ?? 0;
  return (
    <Screen testID="profile">
      <ScreenHeader title={P.title} />
      <View style={{ gap: space.lg, marginTop: space.sm }}>
        <Card variant="list">
          <ListRow
            title={me.data ? formatPhoneE164(me.data.user.phone) : "…"}
            titleVariant="bodyStrong"
            subtitle={P.phone}
            leading={<IconTile icon={icons.Smartphone} />}
            leadingWidth={size.avatar}
          />
        </Card>
        {lookups.data ? (
          <Card variant="list">
            <ListRow
              title={t.clientQr.buyer.row}
              titleVariant="bodyStrong"
              leading={<IconTile icon={icons.QrCode} />}
              leadingWidth={size.avatar}
              trailing={<Icon icon={icons.ChevronRight} tone="mute" size={size.iconMedium} />}
              accessibilityLabel={t.clientQr.buyer.title}
              onPress={() => router.push(clientHref("qr"))}
            />
          </Card>
        ) : null}
        <Card variant="list">
          <ListRow
            title={F.row(fav.count)}
            leading={<IconTile icon={icons.Heart} />}
            leadingWidth={size.avatar}
            trailing={<Icon icon={icons.ChevronRight} tone="mute" size={size.iconMedium} />}
            accessibilityLabel={F.title}
            onPress={() => router.push(clientHref("favorites"))}
          />
          {lookups.data ? (
            <ListRow
              separator
              title={t.history.buyer.logRow(views)}
              leading={<IconTile icon={icons.UserSearch} />}
              leadingWidth={size.avatar}
              trailing={<Icon icon={icons.ChevronRight} tone="mute" size={size.iconMedium} />}
              accessibilityLabel={t.history.buyer.log}
              onPress={() => router.push(clientHref("history-log"))}
            />
          ) : null}
          {guaranteeCount > 0 ? (
            <ListRow
              separator
              title={t.guarantees.buyer.listRow(guaranteeCount)}
              leading={<IconTile icon={icons.Users} />}
              leadingWidth={size.avatar}
              trailing={<Icon icon={icons.ChevronRight} tone="mute" size={size.iconMedium} />}
              accessibilityLabel={t.guarantees.buyer.listTitle}
              onPress={() => router.push(clientHref("guarantees"))}
            />
          ) : null}
        </Card>
        {marks.data && marks.data.items.length > 0 ? (
          <View style={{ gap: space.md, marginTop: space.sm }}>
            <SectionTitle title={M.buyer.title} />
            <Card variant="list">
              {marks.data.items.map((m, i) => (
                <ListRow
                  key={m.orgId}
                  separator={i > 0}
                  title={M.buyer.store(m.orgName)}
                  titleVariant="bodyStrong"
                  leading={<LetterCircle letter={m.letter} />}
                  leadingWidth={size.avatar}
                  subtitle={
                    <View style={{ gap: space.xxs }}>
                      <ClientMark letter={m.letter} plain />
                      {/* Причины — по одной в строке, а не цепочкой через «·». */}
                      {m.reasons.map((r) => (
                        <AppText key={r} variant="small" tone="mute">
                          {r}
                        </AppText>
                      ))}
                    </View>
                  }
                />
              ))}
            </Card>
            <Details>
              <AppText variant="small" tone="mute">
                {M.buyer.lead}
              </AppText>
            </Details>
          </View>
        ) : null}
        {/* Напоминания о платеже (E1.7): заранее и суммы на экране блокировки. */}
        <View style={{ marginTop: space.sm }}>
          <NotificationPrefs />
        </View>
        <View style={{ gap: space.sm, marginTop: space.sm }}>
          <AppText variant="label" tone="mute" style={{ paddingHorizontal: space.xxs }}>
            {P.theme}
          </AppText>
          <SegmentedControl
            label={P.theme}
            sizing="content"
            items={MODES.map((m) => ({ value: m, label: P.themes[m] }))}
            value={mode}
            onChange={(m) => {
              setMode(m);
              void prefs.set("theme", m);
            }}
          />
        </View>
        <View style={{ gap: space.md, marginTop: space.sm }}>
          <SectionTitle title={P.support} />
          {site ? (
            <Card variant="list">
              <ListRow
                title={P.supportSite}
                leading={<IconTile icon={icons.LifeBuoy} />}
                leadingWidth={size.avatar}
                trailing={<Icon icon={icons.ChevronRight} tone="mute" size={size.iconMedium} />}
                accessibilityLabel={P.supportSite}
                onPress={() => void Linking.openURL(`${site}/support/`)}
              />
              <ListRow
                separator
                title={P.rules}
                leading={<IconTile icon={icons.ScrollText} />}
                leadingWidth={size.avatar}
                trailing={<Icon icon={icons.ChevronRight} tone="mute" size={size.iconMedium} />}
                accessibilityLabel={P.rules}
                onPress={() => void Linking.openURL(`${site}/privacy/`)}
              />
            </Card>
          ) : null}
          <AppText variant="small" tone="mute" style={{ paddingHorizontal: space.xxs }}>
            {P.supportText}
          </AppText>
        </View>
        <Button
          title={leaving ? P.loggingOut : P.logout}
          variant="outline"
          icon={icons.LogOut}
          loading={leaving}
          onPress={async () => {
            setLeaving(true);
            await signOut();
            forgetPush();
            queryClient.clear();
          }}
        />
        <LinkButton
          title={t.account.entry}
          onPress={() => router.push(clientHref("account-delete"))}
        />
      </View>
    </Screen>
  );
}

/** Своя буква крупно в круге тона (А/Б/В/Н) — как её видит магазин. */
function LetterCircle({ letter }: { letter: keyof typeof t.clientMark.letter }) {
  const { colors } = useTheme();
  const tone = toneColors[LETTER_TONE[letter]];
  return (
    <View
      aria-hidden
      style={{
        width: size.avatar,
        height: size.avatar,
        borderRadius: radius.full,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors[tone.soft],
      }}
    >
      <AppText variant="heading" allowFontScaling={false} style={{ color: colors[tone.ink] }}>
        {t.clientMark.letter[letter]}
      </AppText>
    </View>
  );
}
