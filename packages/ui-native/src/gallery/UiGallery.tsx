// Галерея UI-кита /dev/ui: все компоненты в их состояниях на синтетических
// данных макета «Премиум». Живёт в ui-native, чтобы клиентское и
// бизнес-приложение показывали одно и то же; различается только верх экрана —
// главная клиента или «Сегодня» магазина. Переключатели сверху: тема,
// крупный шрифт ×2, уменьшение движения.

import { formatRub } from "@rasrochka/core";
import { ILLUSTRATION_NAMES } from "@rasrochka/illustrations";
import { STATUS_LISTS } from "@rasrochka/rules";
import { radius, size, space } from "@rasrochka/tokens";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { AppErrorBoundary } from "../components/AppErrorBoundary";
import { AppText } from "../components/AppText";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Chip } from "../components/Chip";
import { ChoiceList } from "../components/ChoiceList";
import { Details } from "../components/Details";
import { DateField, Select, Stepper } from "../components/FormFields";
import { Icon } from "../components/Icon";
import { Illustration } from "../components/Illustration";
import { Initials } from "../components/Initials";
import { Input, TextArea } from "../components/Input";
import {
  ArrowLeftRight,
  Banknote,
  Bell,
  CalendarDays,
  Clock,
  CreditCard,
  Ellipsis,
  Inbox,
  Landmark,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  ScanLine,
  Search,
  TriangleAlert,
  Wallet,
} from "../components/icons";
import { ListRow } from "../components/ListRow";
import { MaterialCard } from "../components/MaterialCard";
import { ProductArt } from "../components/ProductArt";
import { ProductPhoto } from "../components/ProductPhoto";
import { QuickAction } from "../components/QuickAction";
import { Screen } from "../components/Screen";
import { IconButton, ScreenHeader } from "../components/ScreenHeader";
import { SearchField } from "../components/SearchField";
import { SegmentedControl } from "../components/SegmentedControl";
import { Sheet, SheetSurface } from "../components/Sheet";
import { SkeletonList } from "../components/Skeleton";
import { EmptyState, ErrorState, NetworkBanner } from "../components/States";
import { PAYMENT_STATUSES, StatusPill, StatusText } from "../components/StatusPill";
import { SuccessScreen } from "../components/SuccessScreen";
import { TabBar } from "../components/TabBar";
import { Appear } from "../motion/Appear";
import { PulseDot } from "../motion/PulseDot";
import { Bars } from "../rasrochka/Bars";
import { ContractRow } from "../rasrochka/ContractRow";
import { CopyField } from "../rasrochka/CopyField";
import { DueNowCard } from "../rasrochka/DueNowCard";
import { HeroChip } from "../rasrochka/HeroParts";
import { Money } from "../rasrochka/Money";
import { MoneyHero } from "../rasrochka/MoneyHero";
import { NoticePlate } from "../rasrochka/NoticePlate";
import { OverduePlate } from "../rasrochka/OverduePlate";
import { ProgressLine } from "../rasrochka/ProgressLine";
import { ScheduleList } from "../rasrochka/ScheduleList";
import { Count, SectionTitle } from "../rasrochka/SectionTitle";
import { StatTile } from "../rasrochka/StatTile";
import { SummaryCard } from "../rasrochka/SummaryCard";
import { TileGrid } from "../rasrochka/TileGrid";
import { type ThemeMode, useTheme } from "../theme/ThemeProvider";
import { CONTRACTS, PHOTO_CREDITS, PHOTOS, PRICE, SCHEDULE, SCHEDULE_LATE } from "./demo";

const NB = " ";

export type GalleryApp = "client" | "business";

export interface UiGalleryProps {
  app: GalleryApp;
}

export function UiGallery({ app }: UiGalleryProps) {
  return (
    <Screen testID="ui-gallery">
      <ScreenHeader
        title={app === "client" ? "Рассрочки" : "Сегодня"}
        {...(app === "client" ? {} : { titleMute: `2${NB}декабря` })}
        action={{ icon: Bell, label: "Уведомления" }}
      />
      <DevPanel app={app} />
      {app === "client" ? <ClientTop /> : <BusinessTop />}
      <Redesign />
      <ContractDetail />
      <Statuses />
      <Lightness />
      <Charts />
      <Buttons />
      <ChipsAndSegments />
      <Fields />
      <PhotosAndPeople />
      <SheetDemo />
      <StatesDemo />
      <TypeScale />
      <AppText variant="caption" tone="mute" style={{ marginTop: space.xxl }}>
        {PHOTO_CREDITS}
      </AppText>
    </Screen>
  );
}

// ——— Обвязка ———

function Section({
  title,
  children,
  gap = space.sm,
}: {
  title: string;
  children: ReactNode;
  gap?: number;
}) {
  return (
    <View style={{ marginTop: space.xxl, gap }}>
      <AppText variant="heading" role="heading">
        {title}
      </AppText>
      {children}
    </View>
  );
}

function Wrap({ children, gap = space.sm }: { children: ReactNode; gap?: number }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap }}>
      {children}
    </View>
  );
}

/** Строка «ключ — значение» с суммой справа. */
function KeyValue({
  label,
  kop,
  strong = false,
}: {
  label: string;
  kop: bigint;
  strong?: boolean;
}) {
  return (
    <View
      style={{ flexDirection: "row", alignItems: "baseline", gap: space.md, minHeight: space.xl }}
    >
      <AppText
        variant={strong ? "smallStrong" : "small"}
        tone={strong ? "ink" : "mute"}
        style={{ flex: 1 }}
      >
        {label}
      </AppText>
      <Money kop={kop} variant={strong ? "smallStrong" : "small"} />
    </View>
  );
}

const THEME_ITEMS: { value: ThemeMode; label: string }[] = [
  { value: "system", label: "Как в системе" },
  { value: "light", label: "Светлая" },
  { value: "dark", label: "Тёмная" },
];

function DevPanel({ app }: { app: GalleryApp }) {
  const theme = useTheme();
  return (
    // На canvas, а не в карточке: мягкие сегменты и чипы — это surface.
    <View style={{ marginTop: space.xs, gap: space.sm }}>
      <AppText variant="small" tone="mute">
        {`Галерея UI-кита · ${app === "client" ? "клиентское приложение" : "бизнес-приложение"}`}
      </AppText>
      <SegmentedControl
        label="Тема оформления"
        items={THEME_ITEMS}
        value={theme.mode}
        onChange={theme.setMode}
        sizing="content"
      />
      <Wrap>
        <Chip
          toggle
          label="Крупный шрифт"
          selected={theme.largeText}
          onPress={() => theme.setLargeText(!theme.largeText)}
        />
        <Chip
          toggle
          label="Уменьшить движение"
          selected={theme.forceReduceMotion}
          onPress={() => theme.setForceReduceMotion(!theme.forceReduceMotion)}
        />
      </Wrap>
    </View>
  );
}

// ——— Верх экрана: главная клиента ———

function ClientTop() {
  return (
    <>
      <Appear index={0} style={{ marginTop: space.lg }}>
        <DueNowCard
          label="К оплате сейчас"
          amountKop={1500000n}
          chip={<HeroChip tone="danger" icon={TriangleAlert} label={`40${NB}дней`} />}
          chipLabel={`Просрочка · 40${NB}дней`}
          calm="Сумма не вырастет"
          footer={{ label: "Электроника Назрань", value: `Осталось всего ${formatRub(5041400n)}` }}
          footerAction={<IconButton tone="glass" icon={Phone} label="Позвонить в магазин" />}
          onPress={() => {}}
          pressHint="Открыть договор"
        />
      </Appear>

      <Appear index={1} style={{ marginTop: space.md }}>
        <Card style={{ gap: space.md }}>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: space.sm,
            }}
          >
            <StatusPill kind="contract" status="awaiting_signature" />
            <Money kop={2097800n} variant="strong" />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <ProductArt title="Xiaomi Redmi Note 13" size="card" />
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">Xiaomi Redmi Note 13</AppText>
              <AppText variant="small" tone="mute">
                Электроника Назрань
              </AppText>
            </View>
          </View>
          <Button title="Проверить и подтвердить" />
        </Card>
      </Appear>

      <Appear index={2} style={{ marginTop: space.xl }}>
        <SummaryCard
          label="Осталось"
          remainingKop={8496800n}
          next={{
            label: "Ближайший платёж",
            text: `5${NB}декабря · ${formatRub(710000n)}`,
            store: "Электроника Назрань",
            onPress: () => {},
          }}
          pending={`На проверке у магазина: ${formatRub(710000n)}`}
        />
      </Appear>

      <Appear index={3} style={{ marginTop: space.lg }}>
        <OverduePlate
          title={`Просрочка ${formatRub(590000n)} · 3${NB}дня`}
          calm="Сумма долга не изменится"
          text="Оплатите, как сможете, или позвоните в магазин."
        >
          <Button title="Открыть договор" variant="soft" />
        </OverduePlate>
      </Appear>

      <Appear index={4} style={{ marginTop: space.lg }}>
        <NoticePlate
          tone="danger"
          title="Вы сообщили: это не я"
          text="Магазин увидит это и свяжется с вами. Договор не подтверждён."
        />
      </Appear>

      <Section title="Поле с копированием" gap={space.lg}>
        <Card>
          <CopyField
            label="По номеру телефона (СБП)"
            value="+7 928 000-00-01"
            hint="Т-Банк · Ибрагим М."
            copyTitle="Скопировать"
            copiedTitle="Скопировано"
            copyAccessibilityLabel="Скопировать: номер для перевода"
            onCopy={() => {}}
          />
        </Card>
      </Section>

      <View style={{ marginTop: space.xxl - space.xxs, gap: space.md }}>
        <SectionTitle title="Мои рассрочки" count={CONTRACTS.length} />
        <Card variant="list">
          {CONTRACTS.map((contract, i) => (
            <ContractRow
              key={contract.key}
              title={contract.title}
              store={contract.store}
              remainingKop={contract.remainingKop}
              next={"next" in contract ? contract.next : undefined}
              overdue={"overdue" in contract}
              separator={i > 0}
              onPress={() => {}}
            />
          ))}
        </Card>
      </View>
    </>
  );
}

// ——— Верх экрана: «Сегодня» магазина ———

const QUEUE = [
  { name: "Зарема Евлоева", letter: "V", days: 40, kop: 1500000n },
  { name: "Магомед Барахоев", letter: "B", days: 20, kop: 2020000n },
  { name: "Хадижат Мальсагова", letter: "B", days: 15, kop: 390000n, stop: true },
] as const;

function BusinessTop() {
  return (
    <>
      <Appear index={0} style={{ marginTop: space.lg }}>
        <MoneyHero
          label="Принято сегодня"
          kop={2140000n}
          progress={{ paidKop: 2140000n, totalKop: 6670000n }}
          sub={
            <AppText variant="small" tone="onMaterialSecondary" numeric>
              {"Ждём ещё "}
              <AppText variant="smallStrong" tone="onMaterial" numeric>
                {formatRub(4530000n)}
              </AppText>
            </AppText>
          }
          subEnd={<HeroChip label="12 клиентов" />}
        />
      </Appear>

      <Appear index={1} style={{ marginTop: space.xxl - space.xxs, gap: space.md }}>
        <SectionTitle title="С кого начинать" count={QUEUE.length} />
        <Card variant="list">
          {QUEUE.map((q, i) => (
            <ListRow
              key={q.name}
              separator={i > 0}
              title={q.name.split(" ")[0] ?? q.name}
              titleVariant="bodyStrong"
              leading={
                <Initials name={q.name} small letter={q.letter} stop={"stop" in q && q.stop} />
              }
              leadingWidth={size.avatar}
              subtitle={
                <StatusText
                  kind="installment"
                  status="overdue"
                  label={`${q.days}${NB}дн.`}
                  accessibilityLabel={`Просрочка · ${q.days}${NB}дней`}
                />
              }
              trailing={<Money kop={q.kop} variant="strong" />}
              trailingLabel={formatRub(q.kop)}
              action={<IconButton tone="brand" icon={Phone} label="Позвонить" />}
            />
          ))}
        </Card>
      </Appear>

      <Appear index={2} style={{ marginTop: space.xxl - space.xxs, gap: space.md }}>
        <SectionTitle title="Ждём сегодня" count={1} live />
        <Card variant="list">
          <ListRow
            title="Ислам К."
            titleVariant="bodyStrong"
            leading={<Initials name="Ислам Костоев" small letter="A" />}
            leadingWidth={size.avatar}
            subtitle={formatRub(2020000n)}
            action={<Button title="Принять" icon={Wallet} size="small" />}
            onPress={() => {}}
          />
        </Card>
      </Appear>

      <Appear index={3} style={{ marginTop: space.lg }}>
        <Card>
          <AppText variant="heading" role="heading">
            Проверьте оплату
          </AppText>
          <View
            style={{
              flexDirection: "row",
              alignItems: "baseline",
              gap: space.md,
              marginTop: space.xs,
            }}
          >
            <AppText style={{ flex: 1 }}>Зарема Евлоева</AppText>
            <Money kop={710000n} variant="strong" />
          </View>
          <AppText variant="small" tone="mute">
            Наличными в магазине
          </AppText>
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.md }}
          >
            <Button title="Подтвердить" style={{ flexGrow: 1, flexBasis: "40%" }} />
            <Button title="Не нашёл" variant="outline" style={{ flexGrow: 1, flexBasis: "40%" }} />
          </View>
        </Card>
      </Appear>

      <Appear index={4} style={{ marginTop: space.xxl }}>
        <AppText variant="small" tone="mute" style={{ marginBottom: space.sm }}>
          Итог в оформлении договора
        </AppText>
        <MaterialCard>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "baseline",
              columnGap: space.sm,
            }}
          >
            <Money kop={710000n} variant="display" tone="onMaterial" unit="small" />
            <AppText variant="heading" tone="onMaterial">
              в месяц
            </AppText>
          </View>
          <AppText variant="small" tone="onMaterialSecondary" style={{ marginTop: space.xs }}>
            {`5 платежей по ${formatRub(710000n)} и последний ${formatRub(696800n)}`}
          </AppText>
          <AppText variant="small" tone="onMaterialSecondary">
            {`Первый платёж 5${NB}января`}
          </AppText>
        </MaterialCard>
      </Appear>
    </>
  );
}

// ——— Редизайн 10.11.2026: аватары, кнопки-иконки, счётчики, панель ———

function Redesign() {
  const [segment, setSegment] = useState<"all" | "late">("all");
  const [method, setMethod] = useState<"cash" | "transfer" | "terminal" | "bank">("cash");
  const [tab, setTab] = useState("today");
  return (
    <Section title="Аватары, действия, панель" gap={space.lg}>
      <Wrap gap={space.lg}>
        <Initials name="Ислам Костоев" small letter="A" />
        <Initials name="Магомед Барахоев" small letter="B" />
        <Initials name="Зарема Евлоева" small letter="V" />
        <Initials name="Адам Газиков" small letter="N" />
        <Initials name="Беслан Цечоев" small letter="V" stop />
        <Initials name="Ахмед Оздоев" letter="A" />
      </Wrap>
      <Wrap gap={space.lg}>
        <Initials name="Ислам Костоев" small letter="A" ring={{ fraction: 0.67, tone: "good" }} />
        <Initials
          name="Зарема Евлоева"
          small
          letter="V"
          ring={{ fraction: 0.17, tone: "danger" }}
        />
        <Initials name="Адам Газиков" small letter="A" ring={{ fraction: 1, tone: "good" }} />
      </Wrap>
      <Wrap gap={space.md}>
        <IconButton tone="ghost" icon={Bell} label="Уведомления" />
        <IconButton tone="soft" icon={Ellipsis} label="Ещё" />
        <IconButton tone="brand" icon={Phone} label="Позвонить" />
        <MaterialCard padding={space.sm}>
          <IconButton tone="glass" icon={Phone} label="Позвонить в магазин" />
        </MaterialCard>
        <Count value={5} />
        <Count value={3} tone="danger" />
        <PulseDot />
      </Wrap>
      <Wrap gap={space.md}>
        <StatusText kind="installment" status="overdue" label={`40${NB}дн.`} />
        <StatusText kind="contract" status="awaiting_signature" label="Ждёт" />
        <StatusText kind="contract" status="completed" />
      </Wrap>
      <Wrap gap={space.md}>
        <ProductArt title="Apple iPhone 13" />
        <ProductArt title="Диван угловой" size="card" />
        <ProductArt title="Холодильник" size="header" />
      </Wrap>
      <SegmentedControl
        label="Фильтр"
        items={[
          { value: "all", label: "Все", count: 20 },
          { value: "late", label: "Просрочка", count: 5 },
        ]}
        value={segment}
        onChange={setSegment}
      />
      <SegmentedControl
        label="Способ"
        variant="tiles"
        items={[
          { value: "cash", label: "Наличные", icon: Banknote },
          { value: "transfer", label: "Перевод", icon: ArrowLeftRight },
          { value: "bank", label: "На счёт", icon: Landmark },
          { value: "terminal", label: "Терминал", icon: CreditCard },
        ]}
        value={method}
        onChange={setMethod}
      />
      <View style={{ marginHorizontal: -space.lg }}>
        <TabBar
          items={[
            { key: "today", label: "Сегодня", icon: CalendarDays },
            { key: "find", label: "Найти", icon: Search },
            { key: "cash", label: "Касса", icon: Wallet },
            { key: "more", label: "Ещё", icon: Ellipsis },
          ].map((item) => ({
            ...item,
            focused: tab === item.key,
            onPress: () => setTab(item.key),
          }))}
        />
      </View>
    </Section>
  );
}

// ——— Общие разделы ———

function ContractDetail() {
  return (
    <Section title="Договор" gap={space.md}>
      <ScreenHeader variant="detail" backLabel="Рассрочки" />
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <ProductPhoto source={PHOTOS.phone} size="header" />
        <View style={{ flex: 1 }}>
          <AppText variant="heading">Samsung Galaxy A55</AppText>
          <AppText variant="small" tone="mute">
            Договор А-000123
          </AppText>
        </View>
      </View>
      <View>
        <Money kop={PRICE.remainingKop} variant="display" />
        <AppText tone="mute" style={{ marginTop: space.xs }}>
          {`осталось из ${formatRub(PRICE.financedKop)}`}
        </AppText>
        <ProgressLine
          paidKop={PRICE.paidKop}
          downKop={PRICE.downKop}
          totalKop={PRICE.financedKop + PRICE.downKop}
          style={{ marginTop: space.md }}
        />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.md }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: "45%" }}>
          <AppText variant="bodyStrong">Электроника Назрань</AppText>
          <AppText variant="small" tone="mute">
            пр. Базоркина, 12
          </AppText>
        </View>
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <QuickAction icon={Phone} label="Позвонить" />
          <QuickAction icon={MessageCircle} label="Написать" />
        </View>
      </View>
      <ScheduleList items={SCHEDULE} />
      <Card style={{ paddingVertical: space.md }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: space.sm,
            marginBottom: space.xs,
          }}
        >
          <Icon icon={Lock} size={size.iconSmall} />
          <AppText variant="smallStrong" style={{ flexShrink: 1 }}>
            {`Цена закреплена 5${NB}сентября 2026`}
          </AppText>
        </View>
        <KeyValue label="Цена товара" kop={PRICE.productKop} />
        <KeyValue label="Наценка" kop={PRICE.markupKop} />
        <KeyValue label="Стоимость в рассрочку" kop={PRICE.totalKop} strong />
        <KeyValue label="Первый взнос" kop={PRICE.downKop} />
      </Card>
      <AppText variant="small" tone="mute">
        График с просрочкой и частичной оплатой
      </AppText>
      <ScheduleList items={SCHEDULE_LATE} label="График: Холодильник Atlant" />
      <Button title="Сообщить об оплате" />
    </Section>
  );
}

function Statuses() {
  return (
    <Section title="Статусы и бейджи">
      <Wrap>
        {PAYMENT_STATUSES.map((status) => (
          <StatusPill key={status} status={status} />
        ))}
      </Wrap>
      <Wrap>
        <StatusPill status="overdue" label={`Просрочка 3${NB}дня`} />
        <StatusPill status="partial" label={`Оплачено 3${NB}000 из 7${NB}100`} />
        <Badge label={`через 3${NB}дня`} />
        <Badge label="Сегодня" icon={Clock} />
        <Badge label="Закрыта" />
      </Wrap>
    </Section>
  );
}

/**
 * Компоненты лёгкости (цикл 12): пилюли всех видов статусов из STATUS_LOOK,
 * главная сумма, «Подробнее», пустое состояние и экран успеха с объёмной
 * картинкой, весь набор картинок.
 */
function Lightness() {
  return (
    <Section title="Главное видно, лишнее убрано" gap={space.lg}>
      <MoneyHero
        label="К оплате сейчас"
        kop={1_500_000n}
        chip={<HeroChip tone="danger" icon={TriangleAlert} label={`40${NB}дней`} />}
        sub={`Осталось всего 50${NB}414${NB}₽`}
      />
      {(["contract", "installment", "payment", "org"] as const).map((kind) => (
        <Wrap key={kind}>
          {STATUS_LISTS[kind].map((status) => (
            <StatusPill key={status} kind={kind as "contract"} status={status as "active"} />
          ))}
        </Wrap>
      ))}
      <Details hint="товары, документы">
        <KeyValue label="Цена товара" kop={5_299_000n} />
        <KeyValue label="Первый взнос" kop={529_900n} />
      </Details>
      <Wrap gap={space.md}>
        {ILLUSTRATION_NAMES.map((name) => (
          <Illustration
            key={name}
            name={name}
            style={{ width: size.initials, height: size.initials }}
          />
        ))}
      </Wrap>
      <EmptyState
        icon={Inbox}
        art="box"
        title="Рассрочек пока нет"
        message="Когда магазин оформит рассрочку, она появится здесь"
      />
      <SuccessScreen
        art="receipt"
        title="Платёж принят"
        message={`9${NB}000${NB}₽ · наличные`}
        onDone={() => undefined}
        next={{ title: "Принять ещё", onPress: () => undefined }}
      />
    </Section>
  );
}

/** Картинки второй очереди (цикл 11): столбики прогноза и плитка с мини-графиком. */
function Charts() {
  const [picked, setPicked] = useState<string | null>(null);
  const weeks = [
    { key: "w1", label: `5${NB}нояб.`, fullLabel: "5–11 ноября", amountKop: 4_260_000, count: 6 },
    { key: "w2", label: `12${NB}нояб.`, fullLabel: "12–18 ноября", amountKop: 710_000, count: 1 },
    { key: "w3", label: `19${NB}нояб.`, fullLabel: "19–25 ноября", amountKop: 0, count: 0 },
    {
      key: "w4",
      label: `26${NB}нояб.`,
      fullLabel: "26 ноября – 2 декабря",
      amountKop: 2_130_000,
      count: 3,
    },
  ];
  return (
    <Section title="Столбики и плитки" gap={space.lg}>
      <Bars title="Придёт по графику" items={weeks} selectedKey={picked} onPick={setPicked} />
      <TileGrid>
        <StatTile
          title="Пришло за неделю"
          series={[9_000_000, 10_000_000, 11_200_000]}
          format={(v) => formatRub(BigInt(v))}
        />
        <StatTile title="Новые магазины" series={[0, 0, 1]} format={String} />
      </TileGrid>
    </Section>
  );
}

function Buttons() {
  return (
    <Section title="Кнопки">
      <Button title="Отправить магазину" />
      <Wrap>
        <Button title="Подтвердить" />
        <Button title="Не нашёл" variant="outline" />
        <Button title="Позвонить" variant="soft" icon={Phone} />
      </Wrap>
      <Wrap>
        <Button title="Далее" disabled />
        <Button title="Отправить магазину" loading />
      </Wrap>
    </Section>
  );
}

function ChipsAndSegments() {
  const [plan, setPlan] = useState<"express" | "standard" | "economy">("standard");
  const [term, setTerm] = useState<"3" | "6" | "9" | "12">("6");
  const [share, setShare] = useState<20 | 30 | null>(null);
  const [why, setWhy] = useState<"income" | "health" | "family" | null>("health");
  return (
    <Section title="Чипы, сегменты, быстрые действия">
      <ChoiceList
        label="Что случилось? Можно не отвечать"
        allowNone
        value={why}
        onChange={setWhy}
        items={[
          { value: "income", label: "Задержали зарплату или нет работы" },
          { value: "health", label: "Болезнь — моя или близких" },
          { value: "family", label: "Семейные обстоятельства" },
        ]}
      />
      <AppText variant="small" tone="mute">
        Тариф
      </AppText>
      <SegmentedControl
        label="Тариф"
        value={plan}
        onChange={setPlan}
        items={[
          { value: "express", label: "Экспресс" },
          { value: "standard", label: "Стандарт" },
          { value: "economy", label: "Эконом" },
        ]}
      />
      <AppText variant="small" tone="mute">
        Срок
      </AppText>
      <SegmentedControl
        label="Срок"
        value={term}
        onChange={setTerm}
        items={[
          { value: "3", label: "3 мес" },
          { value: "6", label: "6 мес" },
          { value: "9", label: "9 мес" },
          { value: "12", label: "12 мес" },
        ]}
      />
      <Wrap>
        <Chip label={`20${NB}%`} selected={share === 20} onPress={() => setShare(20)} />
        <Chip label={`30${NB}%`} selected={share === 30} onPress={() => setShare(30)} />
        <Chip label="Позвонить" variant="outline" icon={Phone} />
      </Wrap>
      <Wrap gap={space.lg}>
        <QuickAction icon={Plus} label="Новая рассрочка" />
        <QuickAction icon={ScanLine} label="Сканировать QR" />
        <QuickAction icon={Phone} label="Позвонить" />
        <QuickAction icon={MessageCircle} label="Написать" />
      </Wrap>
    </Section>
  );
}

function Fields() {
  const [down, setDown] = useState(`10${NB}000${NB}₽`);
  const [phone, setPhone] = useState("+7 (928) 123-45");
  const [query, setQuery] = useState("");
  const [reason, setReason] = useState<"hardship" | "goodwill">("hardship");
  const [due, setDue] = useState("2026-12-05");
  const [count, setCount] = useState(2);
  const [note, setNote] = useState("");
  return (
    <Section title="Поля" gap={space.lg}>
      <Input
        label="Первый взнос"
        value={down}
        onChangeText={setDown}
        inputMode="numeric"
        numeric
        hint={`от 9${NB}198 до 36${NB}792${NB}₽`}
      />
      <Input
        label="Телефон клиента"
        value={phone}
        onChangeText={setPhone}
        inputMode="tel"
        numeric
        error="Номер неполный: нужно 10 цифр после +7"
      />
      <SearchField value={query} onChangeText={setQuery} placeholder="Имя, телефон или товар" />
      <Select
        label="Причина"
        value={reason}
        onChange={setReason}
        options={[
          { value: "hardship", label: "Трудности у клиента" },
          { value: "goodwill", label: "По доброй воле магазина" },
        ]}
      />
      <DateField label="Первая новая дата" value={due} onChange={setDue} />
      <Stepper
        label="Сколько платежей"
        value={count}
        onChange={setCount}
        min={1}
        max={12}
        decreaseLabel="Меньше платежей"
        increaseLabel="Больше платежей"
      />
      <TextArea label="Подробнее" value={note} onChangeText={setNote} />
    </Section>
  );
}

function PhotosAndPeople() {
  return (
    <Section title="Фото товаров и инициалы">
      <Wrap gap={space.md}>
        <ProductPhoto source={PHOTOS.phone} size="header" />
        <ProductPhoto source={PHOTOS.sofa} />
        <ProductPhoto source={PHOTOS.fridgeAtlant} />
        <ProductPhoto source={PHOTOS.fridgeLg} />
        <ProductPhoto />
      </Wrap>
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: space.md, marginTop: space.sm }}
      >
        <Initials name="Мурад Албаков" />
        <View style={{ flex: 1 }}>
          <AppText variant="heading">Мурад Албаков</AppText>
          <AppText variant="small" tone="mute" numeric>
            {`+7${NB}928 •••${NB}45${NB}67, 34${NB}года`}
          </AppText>
        </View>
      </View>
      <ListRow
        title="Холодильник LG GA-B509"
        subtitle={`Следующий платёж 15${NB}декабря`}
        leading={<ProductPhoto source={PHOTOS.fridgeLg} />}
        trailing={<Money kop={2130000n} variant="strong" />}
        trailingSub={
          <AppText variant="small" tone="mute">
            осталось
          </AppText>
        }
      />
    </Section>
  );
}

function SheetDemo() {
  const [open, setOpen] = useState(false);
  const body = (
    <>
      <View style={{ marginTop: space.sm }}>
        <Money kop={710000n} variant="display" />
        <AppText tone="mute" style={{ marginTop: space.xs }}>
          {`платёж 5${NB}декабря`}
        </AppText>
      </View>
      <AppText variant="small" tone="mute" style={{ marginTop: space.lg }}>
        Магазин проверит перевод и пришлёт чек
      </AppText>
      <Button title="Отправить магазину" style={{ marginTop: space.lg }} />
    </>
  );
  return (
    <Section title="Шторка">
      <SheetPreview>
        <SheetSurface title="Сообщить об оплате" onClose={() => {}}>
          {body}
        </SheetSurface>
      </SheetPreview>
      <Button title="Открыть шторку" variant="soft" onPress={() => setOpen(true)} />
      <Sheet visible={open} onClose={() => setOpen(false)} title="Сообщить об оплате">
        {body}
      </Sheet>
    </Section>
  );
}

/** Шторка в рамке «экрана» под затемнением — как на экране 3 макета. */
function SheetPreview({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        borderRadius: radius.lg,
        overflow: "hidden",
        backgroundColor: colors.canvas,
        borderWidth: size.hairline,
        borderColor: colors.hairline,
      }}
    >
      <View style={{ backgroundColor: colors.scrim, paddingTop: space.xxxl }}>{children}</View>
    </View>
  );
}

function Divider() {
  const { colors } = useTheme();
  return <View style={{ height: size.hairline, backgroundColor: colors.hairline }} />;
}

function Fragile({ broken }: { broken: boolean }) {
  if (broken) throw new Error("Синтетическая ошибка галереи");
  return (
    <AppText variant="small" tone="mute">
      Компонент работает. Нажмите «Сломать», чтобы увидеть запасной экран.
    </AppText>
  );
}

function StatesDemo() {
  const [broken, setBroken] = useState(false);
  return (
    <Section title="Состояния экрана" gap={space.md}>
      <NetworkBanner mode="offline" updatedAt="10:14" />
      <NetworkBanner mode="server" onRetry={() => {}} />
      <SkeletonList rows={2} />
      <EmptyState
        icon={Inbox}
        title="Рассрочек пока нет"
        message="Когда магазин оформит рассрочку, она появится здесь"
      />
      <Divider />
      <ErrorState onRetry={() => {}} />
      <Divider />
      <Card>
        <AppErrorBoundary onReset={() => setBroken(false)}>
          <Fragile broken={broken} />
        </AppErrorBoundary>
        {broken ? null : (
          <Button
            title="Сломать"
            variant="outline"
            onPress={() => setBroken(true)}
            style={{ marginTop: space.md }}
          />
        )}
      </Card>
    </Section>
  );
}

function TypeScale() {
  return (
    <Section title="Шрифт Inter">
      <AppText variant="display" numeric>
        {formatRub(5246800n)}
      </AppText>
      <AppText variant="title">Рассрочки</AppText>
      <AppText variant="heading">Мои рассрочки</AppText>
      <AppText variant="bodyStrong">Samsung Galaxy A55</AppText>
      <AppText>Магазин проверит перевод и пришлёт чек</AppText>
      <AppText variant="small" tone="mute">
        Электроника Назрань, пр. Базоркина, 12
      </AppText>
      <AppText variant="smallStrong">Стандарт</AppText>
      <AppText variant="caption">Новая рассрочка</AppText>
    </Section>
  );
}
