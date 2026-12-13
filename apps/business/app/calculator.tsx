import { listTariffs, quoteTariff, unwrap } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { formatRub, parseRubInput } from "@rasrochka/core";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Input,
  ListRow,
  Screen,
  ScreenHeader,
  SearchField,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Keyboard, View } from "react-native";
import { ClientPagination } from "@/client-pagination";
import { clientDirectoryQuery, customerName } from "@/clients";
import { BusinessGate, useCan, useMe } from "@/gate";

export default function Calculator() {
  return (
    <BusinessGate>
      <Access />
    </BusinessGate>
  );
}
function Access() {
  const me = useMe();
  const creating = useLocalSearchParams<{ mode?: string }>().mode === "new";
  const canQuote = useCan("tariffs.view");
  const canCreate = useCan("contracts.create");
  const canView = useCan("clients.view");
  if (!canQuote || (creating && (!canCreate || !canView))) return <Redirect href="/" />;
  return <Estimate key={JSON.stringify([me.user.id, me.org?.id, creating])} creating={creating} />;
}
type Buyer = { id: string; name: string };
function Buyers({ select }: { select: (b: Buyer) => void }) {
  const me = useMe();
  const [text, setText] = useState("");
  const [offset, setOffset] = useState(0);
  const query = useQuery(clientDirectoryQuery(me, text.trim(), offset));
  return (
    <View style={{ gap: space.md }}>
      <SearchField
        placeholder="Имя или телефон"
        value={text}
        maxLength={100}
        onChangeText={(value) => {
          setText(value);
          setOffset(0);
        }}
      />
      <QueryView query={query}>
        {(page) => (
          <>
            {page.items.length ? (
              <Card variant="list">
                {page.items.map((c, i) => (
                  <ListRow
                    key={c.id}
                    separator={i > 0}
                    title={customerName(c)}
                    subtitle={c.phone ? `Телефон · ${c.phone.slice(-4)}` : "Без телефона"}
                    onPress={() => {
                      Keyboard.dismiss();
                      select({ id: c.id, name: customerName(c) });
                    }}
                  />
                ))}
              </Card>
            ) : (
              <AppText tone="mute">Покупатели не найдены</AppText>
            )}
            <ClientPagination
              offset={offset}
              count={page.items.length}
              pageSize={page.pageSize}
              total={page.total}
              onPage={setOffset}
            />
          </>
        )}
      </QueryView>
    </View>
  );
}
type Terms = { id: string; priceKop: number; downKop: number };
function Estimate({ creating }: { creating: boolean }) {
  const me = useMe();
  const router = useRouter();
  const [buyer, setBuyer] = useState<Buyer | null>(null);
  const [price, setPrice] = useState("");
  const [down, setDown] = useState("");
  const [selected, select] = useState("");
  const [terms, setTerms] = useState<Terms | null>(null);
  const [tried, setTried] = useState(false);
  const [goods, setGoods] = useState("");
  const tariffs = useQuery({
    queryKey: ["business", me.org?.id, "calculator", "tariffs"],
    enabled: !creating || !!buyer,
    queryFn: ({ signal }) => unwrap(listTariffs({ signal, throwOnError: false })),
    select: (page) => page.items.filter((t) => t.isActive && t.appliesTo === "all"),
  });
  const priceKop = parseRubInput(price);
  const downKop = /^(?:0+(?:[.,]0{1,2})?)?$/.test(down.trim()) ? 0n : parseRubInput(down);
  const invalidDown = downKop === null || (priceKop !== null && downKop >= priceKop);
  function clear() {
    setTerms(null);
    setTried(false);
  }
  return (
    <Screen testID="merchant-calculator">
      <ScreenHeader
        variant="detail"
        title={creating ? "Новая рассрочка" : "Калькулятор"}
        onBack={() => router.back()}
      />
      <View style={{ gap: space.md }}>
        {creating && !buyer ? (
          <>
            <AppText variant="bodyStrong">Выберите покупателя</AppText>
            <Buyers select={setBuyer} />
          </>
        ) : (
          <>
            {buyer ? (
              <>
                <Card variant="list">
                  <ListRow
                    title={buyer.name}
                    subtitle="Сменить покупателя"
                    onPress={() => {
                      clear();
                      setBuyer(null);
                    }}
                  />
                </Card>
                <Input
                  label="Товар"
                  value={goods}
                  maxLength={150}
                  onChangeText={(v) => {
                    setGoods(v);
                    clear();
                  }}
                  {...(tried && !goods.trim() ? { error: "Введите название товара" } : {})}
                />
              </>
            ) : null}
            <Input
              label="Цена товара, ₽"
              keyboardType="decimal-pad"
              numeric
              value={price}
              onChangeText={(v) => {
                setPrice(v);
                clear();
              }}
              {...(tried && !priceKop ? { error: "Введите цену больше нуля" } : {})}
            />
            <Input
              label="Первый взнос, ₽"
              keyboardType="decimal-pad"
              numeric
              value={down}
              placeholder="0"
              onChangeText={(v) => {
                setDown(v);
                clear();
              }}
              {...(tried && invalidDown
                ? { error: "Укажите взнос от нуля до суммы меньше цены" }
                : {})}
            />
            <QueryView query={tariffs}>
              {(items) => {
                const tariff = items.find((t) => t.id === selected) ?? items[0];
                if (!tariff)
                  return (
                    <AppText tone="mute">
                      Нет активных условий для расчёта без привязки к каталогу.
                    </AppText>
                  );
                return (
                  <View style={{ gap: space.md }}>
                    <AppText variant="bodyStrong">Условия магазина</AppText>
                    <Card variant="list">
                      {items.map((t, i) => (
                        <ListRow
                          title={t.name}
                          key={t.id}
                          separator={i > 0}
                          trailing={tariff.id === t.id ? "Выбрано" : ""}
                          onPress={() => {
                            select(t.id);
                            clear();
                          }}
                        />
                      ))}
                    </Card>
                    <Button
                      title="Рассчитать"
                      onPress={() => {
                        Keyboard.dismiss();
                        setTried(true);
                        if (
                          !priceKop ||
                          downKop === null ||
                          invalidDown ||
                          (creating && !goods.trim())
                        )
                          return;
                        setTerms({
                          id: tariff.id,
                          priceKop: Number(priceKop),
                          downKop: Number(downKop),
                        });
                      }}
                    />
                    {terms && terms.id === tariff.id ? <Results terms={terms} /> : null}
                  </View>
                );
              }}
            </QueryView>
          </>
        )}
      </View>
    </Screen>
  );
}
function Results({ terms }: { terms: Terms }) {
  const me = useMe();
  const query = useQuery({
    queryKey: ["business", me.org?.id, "calculator", terms],
    gcTime: 0,
    retry: false,
    queryFn: ({ signal }) =>
      unwrap(
        quoteTariff({
          path: { id: terms.id },
          body: { priceKop: terms.priceKop, downKop: terms.downKop },
          signal,
          throwOnError: false,
        }),
      ),
  });
  const rub = (kop: number) => formatRub(BigInt(kop));
  return (
    <QueryView query={query}>
      {(data) => (
        <View style={{ gap: space.md }}>
          <AppText variant="bodyStrong">Предварительный расчёт</AppText>
          {!data.options.length ? <AppText>Нет подходящих сроков</AppText> : null}
          {data.options.map((o) => (
            <Card key={o.termMonths} style={{ gap: space.sm }}>
              <AppText variant="bodyStrong">{o.termMonths} мес.</AppText>
              {o.ok ? (
                <>
                  <AppText>Первый взнос · {rub(o.quote.downKop)}</AppText>
                  <AppText>Остаток · {rub(o.quote.remainingKop)}</AppText>
                  {o.termMonths > 1 ? (
                    <AppText>Ежемесячно · {rub(o.quote.regularKop)}</AppText>
                  ) : null}
                  {o.termMonths === 1 || o.quote.lastKop !== o.quote.regularKop ? (
                    <AppText>Последний платёж · {rub(o.quote.lastKop)}</AppText>
                  ) : null}
                  <AppText variant="bodyStrong">Всего · {rub(o.quote.totalKop)}</AppText>
                </>
              ) : (
                <AppText tone="dangerInk">{o.message}</AppText>
              )}
            </Card>
          ))}
          {data.warnings.map((w) => (
            <AppText key={w.code + w.termMonths} tone="mute">
              {w.termMonths} мес. · {w.text}
            </AppText>
          ))}
        </View>
      )}
    </QueryView>
  );
}
