// «Найти» у прилавка (E2.1): договор по номеру, фамилии или последним цифрам
// телефона — по договорам, сохранённым на телефоне (searchContracts,
// @rasrochka/offline), поэтому ищет и без сети. Касание — «Принять».
import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { type DeviceContract, searchContracts } from "@rasrochka/offline";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  EmptyState,
  icons,
  ListRow,
  Screen,
  ScreenHeader,
  SearchField,
  StatusPill,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useCan, useMe } from "@/gate";
import { contractsQuery, loadSaved } from "@/queries";
import { useSeedFromDevice } from "@/saved";

const F = t.business.find;
/** Сколько строк показываем: дальше — уточнить запрос. */
const SHOWN = 30;

export default function FindScreen() {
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
    return <EmptyState icon={icons.Search} art="inbox" title={F.nothing} message={F.nothingText} />;
  }
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="small" tone="mute">
        {`${t.contracts.list.total(found.length)} · ${F.hint}`}
      </AppText>
      <View>
        {found.slice(0, SHOWN).map((c) => {
          const due = formatRub(BigInt(c.dueKop));
          return (
            <ListRow
              key={c.id}
              title={`${c.lastName} ${c.firstName}`}
              subtitle={
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: space.xs,
                    alignItems: "center",
                  }}
                >
                  {c.overdueKop > 0 ? (
                    <StatusPill
                      kind="installment"
                      status="overdue"
                      label={t.today.overduePill(c.overdueDays)}
                    />
                  ) : null}
                  <AppText variant="small" tone="mute" numeric>
                    {c.number}
                  </AppText>
                </View>
              }
              trailing={due}
              trailingLabel={due}
              {...(canAccept ? { onPress: () => router.push(`/accept/${c.id}`) } : {})}
            />
          );
        })}
      </View>
    </View>
  );
}
