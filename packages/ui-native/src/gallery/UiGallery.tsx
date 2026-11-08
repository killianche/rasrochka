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
  Bell,
  ChevronRight,
  Clock,
  Inbox,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  ScanLine,
  TriangleAlert,
} from "../components/icons";
import { LinkButton } from "../components/LinkButton";
import { ListRow } from "../components/ListRow";
import { MaterialCard } from "../components/MaterialCard";
import { ProductPhoto } from "../components/ProductPhoto";
import { QuickAction } from "../components/QuickAction";
import { Screen } from "../components/Screen";
import { ScreenHeader } from "../components/ScreenHeader";
import { SearchField } from "../components/SearchField";
import { SegmentedControl } from "../components/SegmentedControl";
import { Sheet, SheetSurface } from "../components/Sheet";
import { SkeletonList } from "../components/Skeleton";
import { EmptyState, ErrorState, OfflineBanner } from "../components/States";
import { PAYMENT_STATUSES, StatusPill } from "../components/StatusPill";
import { SuccessScreen } from "../components/SuccessScreen";
import { Appear } from "../motion/Appear";
import { Bars } from "../rasrochka/Bars";
import { ContractRow } from "../rasrochka/ContractRow";
import { CopyField } from "../rasrochka/CopyField";
import { CountUpMoney } from "../rasrochka/CountUpMoney";
import { Money } from "../rasrochka/Money";
import { MoneyHero } from "../rasrochka/MoneyHero";
import { NoticePlate } from "../rasrochka/NoticePlate";
import { OverduePlate } from "../rasrochka/OverduePlate";
import { ProgressLine } from "../rasrochka/ProgressLine";
import { ScheduleList } from "../rasrochka/ScheduleList";
import { StatTile } from "../rasrochka/StatTile";
import { SummaryCard } from "../rasrochka/SummaryCard";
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
        action={{ icon: Bell, label: "Уведомления" }}
      />
      <DevPanel app={app} />
      {app === "client" ? <ClientTop /> : <BusinessTop />}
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
      <Appear index={0} style={{ marginTop: space.xl }}>
        <SummaryCard
          label="Осталось"
          remainingKop={8496800n}
          next={{
            label: "Ближайший платёж",
            text: `5${NB}декабря · ${formatRub(710000n)}`,
            store: "Электроника Назрань",
            accessibilityLabel: "Ближайший платёж 5 декабря. Как оплатить",
            onPress: () => {},
          }}
          pending={`На проверке у магазина: ${formatRub(710000n)}`}
        />
      </Appear>

      <Appear index={1} style={{ marginTop: space.xxl }}>
        <OverduePlate
          title={`Просрочка ${formatRub(590000n)} · 3${NB}дня`}
          calm="Сумма долга не изменится"
          text="Оплатите, как сможете, или позвоните в магазин."
        >
          <Wrap gap={space.md}>
            <Button title="Как оплатить" />
            <LinkButton title="Позвонить" />
          </Wrap>
        </OverduePlate>
      </Appear>

      <Appear index={2} style={{ marginTop: space.lg }}>
        <NoticePlate
          title="Ждёт вашего подтверждения"
          text="Электроника Назрань оформила на вас рассрочку. Проверьте условия и подтвердите."
        >
          <Button title="Посмотреть и подтвердить" />
        </NoticePlate>
      </Appear>
      <Appear index={3} style={{ marginTop: space.lg }}>
        <NoticePlate
          tone="danger"
          title="Вы сообщили: это не я"
          text="Магазин увидит это и свяжется с вами. Договор не подтверждён."
        />
      </Appear>

      <Section title="Как оплатить" gap={space.lg}>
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

      <Appear index={2}>
        <Section title="Мои рассрочки" gap={0}>
          {CONTRACTS.map((contract, i) => (
            <ContractRow
              key={contract.key}
              title={contract.title}
              store={contract.store}
              photo={contract.photo}
              remainingKop={contract.remainingKop}
              next={"next" in contract ? contract.next : undefined}
              overdue={"overdue" in contract}
              separator={i > 0}
              onPress={() => {}}
            />
          ))}
        </Section>
      </Appear>
    </>
  );
}

// ——— Верх экрана: «Сегодня» магазина ———

function BusinessTop() {
  return (
    <>
      <AppText tone="mute" style={{ marginTop: space.xl }}>
        {`Среда, 2${NB}декабря`}
      </AppText>
      <Appear index={0} style={{ marginTop: space.md }}>
        <CountUpMoney kop={2140000n} variant="display" />
        <AppText tone="mute" style={{ marginTop: space.xs }}>
          принято сегодня
        </AppText>
        <AppText style={{ marginTop: space.xxs }}>
          {"Ждём ещё 12 платежей на "}
          <AppText variant="bodyStrong" numeric>
            {formatRub(4530000n)}
          </AppText>
        </AppText>
        <View style={{ flexDirection: "row", gap: space.lg, marginTop: space.md }}>
          <QuickAction icon={Plus} label="Новая рассрочка" />
          <QuickAction icon={ScanLine} label="Сканировать QR" />
        </View>
      </Appear>

      <Appear index={1} style={{ marginTop: space.lg }}>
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
            Перевод по СБП, есть скриншот
          </AppText>
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.md }}
          >
            <Button title="Подтвердить" style={{ flexGrow: 1, flexBasis: "40%" }} />
            <Button title="Не нашёл" variant="outline" style={{ flexGrow: 1, flexBasis: "40%" }} />
          </View>
        </Card>
      </Appear>

      <Appear index={2} style={{ marginTop: space.xl, gap: space.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Icon icon={TriangleAlert} tone="danger" />
          <AppText variant="heading" tone="dangerInk" role="heading" style={{ flexShrink: 1 }}>
            {`Просрочено ${formatRub(1420000n)}`}
          </AppText>
        </View>
        <Card variant="list">
          <ListRow
            title="Ахмед Мальсагов"
            subtitle={`${formatRub(590000n)}, 3${NB}дня`}
            trailing={<Chip label="Позвонить" variant="outline" icon={Phone} />}
          />
          <ListRow
            separator
            title="Луиза Аушева"
            subtitle={`${formatRub(710000n)}, 9${NB}дней`}
            trailing={
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.xxs }}>
                <AppText variant="small">Просит отсрочку</AppText>
                <Icon icon={ChevronRight} size={size.iconSmall} />
              </View>
            }
            onPress={() => {}}
          />
          <ListRow
            separator
            title="Ещё 1 клиент"
            trailing={<Money kop={120000n} />}
            onPress={() => {}}
          />
        </Card>
      </Appear>

      <Appear index={3} style={{ marginTop: space.xxl }}>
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
            <Money kop={710000n} variant="display" tone="onMaterial" />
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
          totalKop={PRICE.financedKop}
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
        pill={<StatusPill status="overdue" label={`Просрочка · 40${NB}дней`} />}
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
      <Wrap>
        <View style={{ flexGrow: 1, flexBasis: "45%" }}>
          <StatTile
            title="Пришло за неделю"
            series={[9_000_000, 10_000_000, 11_200_000]}
            format={(v) => formatRub(BigInt(v))}
          />
        </View>
        <View style={{ flexGrow: 1, flexBasis: "45%" }}>
          <StatTile title="Новые магазины" series={[0, 0, 1]} format={String} />
        </View>
      </Wrap>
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
      <OfflineBanner updatedAt={`сегодня в 10:14`} />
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
