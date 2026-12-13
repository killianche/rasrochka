import { listTariffs, type QuoteTariffResponse, quoteTariff, unwrap } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { formatRub, parseRubInput, schedule } from "@rasrochka/core";
import { addDays, businessToday, CONTRACTS } from "@rasrochka/rules";
import { formatDate } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  DateField,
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
  return (
    <Estimate
      key={JSON.stringify([me.user.id, me.org?.id, creating, canCreate, canView])}
      initial={creating}
      canStart={canCreate && canView}
    />
  );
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
type Offer = Extract<QuoteTariffResponse["options"][number], { ok: true }>["quote"];
type Terms = { id: string; priceKop: number; downKop: number };
function Estimate({ initial, canStart }: { initial: boolean; canStart: boolean }) {
  const [creating, setCreating] = useState(initial);
  const me = useMe();
  const router = useRouter();
  const [buyer, setBuyer] = useState<Buyer | null>(null);
  const [price, setPrice] = useState("");
  const [down, setDown] = useState("");
  const [selected, select] = useState("");
  const [terms, setTerms] = useState<Terms | null>(null);
  const [tried, setTried] = useState(false);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [first, setFirst] = useState("");
  const [review, setReview] = useState(false);
  const today = businessToday();
  const min = addDays(today, CONTRACTS.firstDue.minDaysAhead);
  const max = addDays(today, CONTRACTS.firstDue.maxDaysAhead);
  const dateError =
    first < min || first > max
      ? "Выберите дату в ближайшие 60 дней"
      : Number(first.slice(-2)) > CONTRACTS.firstDue.dayMax
        ? "Выберите число с 1 по 28"
        : null;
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
    setOffer(null);
    setReview(false);
    setTerms(null);
    setTried(false);
  }
  if (review && offer && terms && buyer && !dateError) {
    const edit = () => setReview(false);
    return (
      <Screen testID="merchant-schedule">
        <ScreenHeader variant="detail" title="График платежей" onBack={edit} />
        <View style={{ gap: space.md }}>
          <Card style={{ gap: space.sm }}>
            <AppText variant="bodyStrong">{buyer.name}</AppText>
            <AppText>{goods.trim()}</AppText>
            <ListRow title="Цена товара" trailing={formatRub(BigInt(terms.priceKop))} />
            <ListRow separator title="Первый взнос" trailing={formatRub(BigInt(offer.downKop))} />
            <ListRow separator title="Остаток" trailing={formatRub(BigInt(offer.remainingKop))} />
            <ListRow
              separator
              title="Всего со взносом"
              trailing={formatRub(BigInt(offer.totalKop))}
            />
          </Card>
          <PaymentSchedule offer={offer} first={first} terms={terms} />
          <AppText tone="mute" variant="small">
            Предварительный расчёт. Договор ещё не записан.
          </AppText>
          <Button title="Изменить условия" onPress={edit} />
        </View>
      </Screen>
    );
  }
  return (
    <Screen testID="merchant-calculator">
      <ScreenHeader
        variant="detail"
        title={creating ? "Новая рассрочка" : "Калькулятор"}
        onBack={() => {
          if (creating && !initial) {
            setBuyer(null);
            setCreating(false);
            setOffer(null);
          } else router.back();
        }}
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
            ) : null}
            <Input
              label="Товар"
              value={goods}
              maxLength={150}
              onChangeText={(v) => {
                setGoods(v);
                setTried(false);
              }}
              {...(creating && tried && !goods.trim() ? { error: "Введите название товара" } : {})}
            />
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
                        setOffer(null);
                        setTerms({
                          id: tariff.id,
                          priceKop: Number(priceKop),
                          downKop: Number(downKop),
                        });
                      }}
                    />
                    {terms && terms.id === tariff.id ? (
                      <Results
                        terms={terms}
                        select={
                          canStart
                            ? (quote) => {
                                setOffer(quote);
                                setCreating(true);
                              }
                            : null
                        }
                        starting={!creating}
                        selected={offer?.termMonths}
                      />
                    ) : null}
                  </View>
                );
              }}
            </QueryView>
            {buyer && offer && terms && (
              <Card style={{ gap: space.md }}>
                <AppText variant="bodyStrong">Срок · {offer.termMonths} мес.</AppText>
                <DateField
                  label="Первый платёж"
                  min={min}
                  max={max}
                  value={first}
                  onChange={setFirst}
                  hint="Число месяца с 1 по 28"
                  {...(first && dateError ? { error: dateError } : {})}
                />
                <Button
                  title="Проверить график"
                  disabled={!!dateError || !goods.trim()}
                  onPress={() => {
                    Keyboard.dismiss();
                    if (!dateError && goods.trim()) setReview(true);
                  }}
                />
              </Card>
            )}
          </>
        )}
      </View>
    </Screen>
  );
}
function Results({
  starting,
  terms,
  select,
  selected,
}: {
  starting: boolean;
  terms: Terms;
  select: ((offer: Offer) => void) | null;
  selected: number | undefined;
}) {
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
                  {select && (
                    <Button
                      title={
                        starting
                          ? `Оформить на ${o.termMonths} мес.`
                          : selected === o.termMonths
                            ? "Срок выбран"
                            : "Выбрать срок"
                      }
                      variant="soft"
                      onPress={() => select(o.quote)}
                    />
                  )}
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

function PaymentSchedule({ offer, first, terms }: { offer: Offer; first: string; terms: Terms }) {
  try {
    if (
      terms.priceKop !== offer.priceKop ||
      terms.downKop !== offer.downKop ||
      BigInt(offer.totalKop) !== BigInt(offer.remainingKop) + BigInt(offer.downKop)
    )
      throw new Error("quote mismatch");
    const rows = schedule(
      {
        termMonths: offer.termMonths,
        regular: BigInt(offer.regularKop),
        last: BigInt(offer.lastKop),
        remaining: BigInt(offer.remainingKop),
      },
      first,
    );
    return (
      <Card variant="list">
        {rows.map((row) => (
          <ListRow
            key={row.seq}
            title={formatDate(row.due)}
            separator={row.seq > 1}
            trailing={formatRub(row.amount)}
          />
        ))}
      </Card>
    );
  } catch {
    return (
      <AppText role="alert" tone="dangerInk">
        График не совпал с расчётом. Проверьте условия и пересчитайте.
      </AppText>
    );
  }
}
