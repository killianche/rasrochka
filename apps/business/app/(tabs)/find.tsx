import { QueryView, useOnline } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { type DeviceContract, searchContracts } from "@rasrochka/offline";
import { businessHref } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import {
  AppText,
  Card,
  EmptyState,
  Initials,
  icons,
  ListRow,
  Money,
  Screen,
  ScreenHeader,
  SearchField,
  SectionTitle,
  StatusText,
  useTheme,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useCan, useMe } from "@/gate";
import { MerchantRegister } from "@/merchant-register";

import { contractsQuery, loadSaved } from "@/queries";
import { useSeedFromDevice } from "@/saved";

const F = t.business.find;
/** Сколько строк показываем: дальше — уточнить запрос. */
const SHOWN = 30;

export default function FindScreen() {
  const online = useOnline();
  const canView = useCan("contracts.view");
  const router = useRouter();
  const { colors } = useTheme();
  const create = useCan("contracts.create");
  const quote = useCan("tariffs.view");
  const [text, setText] = useState("");
  if (!canView) return <Redirect href="/" />;
  return (
    <Screen testID="merchant-register">
      <ScreenHeader
        title="Рассрочки"
        {...(create && quote
          ? {
              action: {
                icon: icons.Plus,
                label: "Новая рассрочка",
                onPress: () => router.push("/calculator?mode=new"),
              },
            }
          : {})}
      />
      <View style={{ gap: space.md }}>
        <SearchField
          value={text}
          onChangeText={setText}
          style={{ borderRadius: 12, borderWidth: 1, borderColor: colors.fieldEdge }}
          placeholder="Клиент или № договора"
        />
        <RegisterResults text={text} online={online} />
      </View>
    </Screen>
  );
}

function RegisterResults({ text, online }: { text: string; online: boolean }) {
  const me = useMe();
  const options = contractsQuery(me);
  useSeedFromDevice(options.queryKey, () => loadSaved(me).then((s) => s.contracts));
  const saved = useQuery(options);
  if (online) return <MerchantRegister text={text} />;
  return (
    <View style={{ gap: space.sm }}>
      <AppText tone="mute">Без сети · сохранённые активные рассрочки</AppText>
      <QueryView query={saved}>{(list) => <Results list={list} q={text} />}</QueryView>
    </View>
  );
}

function Results({ list, q }: { list: readonly DeviceContract[]; q: string }) {
  const router = useRouter();
  const canAccept = useCan("payments.accept");
  const found = searchContracts(list, q);
  if (found.length === 0) {
    return (
      <EmptyState icon={icons.Search} art="search" title={F.nothing} message={F.nothingText} />
    );
  }
  return (
    <View style={{ gap: space.md }}>
      <SectionTitle title={t.contracts.list.total(found.length)} />
      <Card variant="list">
        {found.slice(0, SHOWN).map((c, i) => {
          const due = formatRub(BigInt(c.dueKop));
          const name = `${c.lastName} ${c.firstName}`;
          return (
            <ListRow
              key={c.id}
              separator={i > 0}
              title={name}
              titleVariant="bodyStrong"
              leading={<Initials name={`${c.firstName} ${c.lastName}`} small />}
              leadingWidth={size.avatar}
              subtitle={
                c.overdueKop > 0 ? (
                  <StatusText
                    kind="installment"
                    status="overdue"
                    label={t.today.overdueShort(c.overdueDays)}
                    accessibilityLabel={t.today.overduePill(c.overdueDays)}
                  />
                ) : (
                  // Номер — без табличных цифр: у Inter они расширяют дефис.
                  <AppText variant="small" tone="mute">
                    {c.number}
                  </AppText>
                )
              }
              trailing={<Money kop={BigInt(c.dueKop)} variant="strong" />}
              trailingLabel={due}
              accessibilityLabel={[
                name,
                c.overdueKop > 0 ? t.today.overduePill(c.overdueDays) : null,
                c.number,
                due,
              ]
                .filter(Boolean)
                .join(", ")}
              onPress={() =>
                router.push(businessHref(canAccept ? "accept" : "contract", { id: c.id }))
              }
              accessibilityHint={
                canAccept ? t.today.acceptLabel(name, due) : t.business.contract.openHint
              }
            />
          );
        })}
      </Card>
      <AppText variant="small" tone="mute" style={{ paddingHorizontal: space.xxs }}>
        {F.hint}
      </AppText>
    </View>
  );
}
