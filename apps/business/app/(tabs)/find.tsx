// «Найти» у прилавка (E2.1): договор по номеру, фамилии или последним цифрам
// телефона — по договорам, сохранённым на телефоне (searchContracts,
// @rasrochka/offline), поэтому ищет и без сети. Касание — «Принять» (без права
// приёма — карточка договора; из «Принять» она открывается касанием по клиенту).
// Вид (редизайн 10.11.2026): строки одной высоты в карточке — аватар, имя,
// один факт («⚠ 12 дн.» или номер договора), сумма к оплате справа.

import { QueryView } from "@rasrochka/app-shell";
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
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useCan, useMe } from "@/gate";
import { MerchantRegister } from "@/merchant-register";
import { accountPreviewEnabled } from "@/preview-settings";
import { contractsQuery, loadSaved } from "@/queries";
import { useSeedFromDevice } from "@/saved";

const F = t.business.find;
/** Сколько строк показываем: дальше — уточнить запрос. */
const SHOWN = 30;

export default function FindScreen() {
  return accountPreviewEnabled ? <MerchantRegister /> : <CounterScreen />;
}

function CounterScreen() {
  const me = useMe();
  const options = contractsQuery(me);
  useSeedFromDevice(options.queryKey, () => loadSaved(me).then((s) => s.contracts));
  const query = useQuery(options);
  const [q, setQ] = useState("");
  return (
    <Screen testID="biz-find">
      <ScreenHeader title={F.title} />
      <View style={{ gap: space.lg }}>
        <SearchField value={q} onChangeText={setQ} placeholder={F.placeholder} />
        <QueryView query={query}>{(list) => <Results list={list} q={q} />}</QueryView>
      </View>
    </Screen>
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
