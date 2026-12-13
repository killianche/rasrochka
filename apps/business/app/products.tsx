import {
  createProduct,
  type ListProductsResponse,
  listProducts,
  unwrap,
  updateProduct,
} from "@rasrochka/api-client";
import { apiBaseUrl, QueryView } from "@rasrochka/app-shell";
import { formatRub, parseRubInput, rubInputText } from "@rasrochka/core";
import { PRODUCTS } from "@rasrochka/rules";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Icon,
  Input,
  icons,
  ProductPhoto,
  Screen,
  ScreenHeader,
  SearchField,
  SegmentedControl,
  useTheme,
} from "@rasrochka/ui-native";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { BackHandler, Pressable, View } from "react-native";
import { BusinessGate, useCan, useMe } from "@/gate";

type Item = ListProductsResponse["items"][number];
const stock = { in_stock: "В наличии", on_order: "Под заказ", out: "Нет в наличии" };
function publication(p: Item) {
  if (p.status === "hidden") return ["Скрыт", "mute"] as const;
  if (p.moderation.status === "listed") return ["На витрине", "goodInk"] as const;
  if (p.moderation.status === "rejected") return ["Нужно исправить", "dangerInk"] as const;
  return ["На проверке", "warningInk"] as const;
}
function photo(path?: string) {
  return path?.startsWith("/") ? { uri: apiBaseUrl() + path } : null;
}
type Filter = "all" | "listed" | "other";
export default function Products() {
  return (
    <BusinessGate>
      <Catalog />
    </BusinessGate>
  );
}
function Catalog() {
  const me = useMe();
  const allowed = useCan("products.view");
  const edit = useCan("products.edit");
  const router = useRouter();
  const { colors } = useTheme();
  const [choice, choose] = useState<{ org: string | undefined; item: Item | null }>();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const client = useQueryClient();
  const query = useInfiniteQuery({
    queryKey: ["business", me.org?.id, "products", q],
    enabled: allowed,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        listProducts({
          query: {
            filter: "all",
            ...(q ? { q } : {}),
            ...(pageParam ? { cursor: pageParam } : {}),
          },
          signal,
          throwOnError: false,
        }),
      ),
    getNextPageParam: (p) => p.nextCursor,
  });
  if (!allowed) return <Redirect href="/" />;
  if (choice && choice.org === me.org?.id && (choice.item || edit))
    return (
      <Detail
        item={choice.item}
        edit={edit}
        close={() => choose(undefined)}
        saved={() => {
          choose(undefined);
          void client.invalidateQueries({ queryKey: ["business", me.org?.id, "products"] });
        }}
      />
    );
  return (
    <Screen>
      <ScreenHeader variant="detail" onBack={() => router.back()} backLabel="Ещё" />
      <View style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <AppText variant="title" role="heading">
              Товары
            </AppText>
            <AppText tone="mute" variant="small">
              {me.orgs.find((o) => o.id === me.org?.id)?.name}
            </AppText>
          </View>
          {edit ? (
            <Pressable
              accessibilityLabel="Добавить товар"
              accessibilityRole="button"
              onPress={() => choose({ org: me.org?.id, item: null })}
              style={{
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 22,
                backgroundColor: colors.brandSoft,
              }}
            >
              <Icon icon={icons.Plus} tone="brandSoftInk" size={20} />
            </Pressable>
          ) : null}
        </View>
        <SearchField
          placeholder="Название или артикул"
          maxLength={100}
          value={search}
          onChangeText={setSearch}
        />
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            columnGap: space.md,
            borderBottomWidth: 1,
            borderColor: colors.hairline,
          }}
        >
          {(
            [
              ["all", "Все"],
              ["listed", "На витрине"],
              ["other", "Вне витрины"],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              accessibilityRole="tab"
              aria-selected={filter === key}
              onPress={() => setFilter(key)}
              style={{
                minHeight: 44,
                justifyContent: "center",
                borderBottomWidth: 2,
                borderColor: filter === key ? colors.brand : "transparent",
              }}
            >
              <AppText variant="smallStrong" tone={filter === key ? "brandSoftInk" : "mute"}>
                {label}
              </AppText>
            </Pressable>
          ))}
        </View>
        <QueryView query={query}>
          {(data) => {
            const items = data.pages
              .flatMap((page) => page.items)
              .filter(
                (p) =>
                  filter === "all" ||
                  (filter === "listed") ===
                    (p.status === "active" && p.moderation.status === "listed"),
              );
            return (
              <>
                <AppText tone="mute" variant="small">
                  {items.length
                    ? `Показано товаров · ${items.length}`
                    : query.hasNextPage
                      ? "Среди загруженных товаров совпадений нет"
                      : "Товары не найдены"}
                </AppText>
                {items.length ? (
                  <Card variant="list">
                    {items.map((p, i) => {
                      const [label, tone] = publication(p);
                      return (
                        <Pressable
                          key={p.id}
                          accessibilityRole="button"
                          onPress={() => choose({ org: me.org?.id, item: p })}
                          style={({ pressed }) => ({
                            padding: space.sm,
                            paddingVertical: space.md,
                            flexDirection: "row",
                            flexWrap: "wrap",
                            gap: space.sm,
                            alignItems: "center",
                            borderTopWidth: i ? 1 : 0,
                            borderColor: colors.hairline,
                            opacity: pressed ? 0.6 : 1,
                          })}
                        >
                          <ProductPhoto title={p.title} source={photo(p.photos[0]?.thumbUrl)} />
                          <View style={{ flex: 1, minWidth: 68, gap: space.xs }}>
                            <AppText variant="bodyStrong">{p.title}</AppText>
                            <AppText variant="small" tone="mute">
                              {stock[p.stockStatus]} · {p.sku}
                            </AppText>
                          </View>
                          <View style={{ alignItems: "flex-end", gap: space.xs, maxWidth: "41%" }}>
                            <AppText variant="bodyStrong">{formatRub(BigInt(p.priceKop))}</AppText>
                            <AppText variant="caption" tone={tone}>
                              • {label}
                            </AppText>
                          </View>
                        </Pressable>
                      );
                    })}
                  </Card>
                ) : null}
                {query.hasNextPage ? (
                  <Button
                    variant="soft"
                    title={query.isFetchNextPageError ? "Повторить" : "Показать ещё"}
                    disabled={query.isFetchingNextPage}
                    onPress={() => void query.fetchNextPage()}
                  />
                ) : null}
              </>
            );
          }}
        </QueryView>
      </View>
    </Screen>
  );
}
function Detail({
  item: p,
  edit,
  close,
  saved,
}: {
  item: Item | null;
  edit: boolean;
  close: () => void;
  saved: () => void;
}) {
  const [title, setTitle] = useState(p?.title ?? "");
  const [price, setPrice] = useState(p ? rubInputText(BigInt(p.priceKop)) : "");
  const [availability, setAvailability] = useState<Item["stockStatus"]>(
    p?.stockStatus ?? "in_stock",
  );
  const [status, setStatus] = useState<Item["status"]>(p?.status ?? "hidden");
  const [installment, setInstallment] = useState(p?.installmentEnabled ?? false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!lock.current) close();
      return true;
    });
    return () => sub.remove();
  }, [close]);
  async function submit() {
    if (lock.current || !edit) return;
    const amount = parseRubInput(price);
    if (!title.trim() || !amount || amount < 100n || amount > BigInt(Number.MAX_SAFE_INTEGER)) {
      setError("Укажите название и цену от 1 ₽");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    const body = {
      title: title.trim(),
      priceKop: Number(amount),
      stockStatus: availability,
      status,
      installmentEnabled: installment,
    };
    try {
      if (p)
        await unwrap(
          updateProduct({
            path: { id: p.id },
            body: { ...body, sku: p.sku, barcode: p.barcode, description: p.description },
            throwOnError: false,
          }),
        );
      else await unwrap(createProduct({ body, throwOnError: false }));
      saved();
    } catch {
      setError("Не удалось сохранить товар. Проверьте данные и повторите попытку.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Screen>
      <ScreenHeader
        variant="detail"
        backLabel="Товары"
        onBack={() => {
          if (!lock.current) close();
        }}
      />
      <View style={{ gap: space.md }}>
        <AppText variant="title" role="heading">
          {p?.title ?? "Новый товар"}
        </AppText>
        {p ? (
          <>
            <AppText tone={publication(p)[1]}>
              {publication(p)[0]} · {p.sku}
            </AppText>
            {p.moderation.reason ? <AppText tone="dangerInk">{p.moderation.reason}</AppText> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {p.photos.map((f) => (
                <ProductPhoto
                  key={f.fileId}
                  size="header"
                  source={photo(f.thumbUrl)}
                  title={p.title}
                />
              ))}
            </View>
            {p.description ? <AppText>{p.description}</AppText> : null}
          </>
        ) : null}
        {edit ? (
          <>
            <Input
              label="Название"
              maxLength={PRODUCTS.titleMax}
              value={title}
              onChangeText={setTitle}
            />
            <Input
              label="Цена, ₽"
              keyboardType="decimal-pad"
              numeric
              value={price}
              onChangeText={setPrice}
            />
            <AppText variant="bodyStrong">Наличие</AppText>
            <SegmentedControl
              label="Наличие"
              items={(Object.keys(stock) as Item["stockStatus"][]).map((value) => ({
                label: stock[value],
                value,
              }))}
              value={availability}
              onChange={setAvailability}
            />
            <AppText variant="bodyStrong">Рассрочка</AppText>
            <SegmentedControl
              label="Рассрочка"
              items={[
                { value: "yes", label: "Доступна" },
                { value: "no", label: "Отключена" },
              ]}
              value={installment ? "yes" : "no"}
              onChange={(v) => setInstallment(v === "yes")}
            />
            <AppText variant="bodyStrong">Публикация</AppText>
            <SegmentedControl
              label="Видимость"
              items={[
                { value: "active", label: "На проверку и витрину" },
                { value: "hidden", label: "Скрыть" },
              ]}
              value={status}
              onChange={setStatus}
            />
            {error ? (
              <AppText role="alert" tone="dangerInk">
                {error}
              </AppText>
            ) : null}
            <Button
              title={busy ? "Сохраняем…" : "Сохранить"}
              disabled={busy}
              onPress={() => void submit()}
            />
          </>
        ) : p ? (
          <Card>
            <AppText variant="title">{formatRub(BigInt(p.priceKop))}</AppText>
            <AppText>{stock[p.stockStatus]}</AppText>
            <AppText>{installment ? "Рассрочка доступна" : "Без рассрочки"}</AppText>
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}
