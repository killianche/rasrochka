import { ACTION_ICON, type OrgAction, webPath } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { can, useCan } from "@/access/can";
import {
  isInSection,
  type Section,
  type SectionGroup,
  sectionGroups,
  visibleSections,
} from "@/access/sections";
import { signOut } from "@/api/adapter";
import { SectionGlyph } from "@/components/section-glyph";
import { THEME_OPTIONS, ThemeSwitch } from "@/components/theme-switch";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { iconButtonClass } from "@/components/ui/icon-button";
import {
  Ellipsis,
  FilePlus,
  LayoutGrid,
  LogOut,
  type LucideIcon,
  UserPlus,
  Wallet,
  X,
} from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Wordmark } from "@/components/wordmark";
import { SectionBadge } from "@/features/requests/section-badge";
import { useKeyboardInset } from "@/lib/keyboard";
import { formatPhone, parsePhoneInput } from "@/lib/phone";
import { setThemePreference, type ThemePreference, useThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { useWideScreen } from "@/lib/wide-screen";
import { useMe } from "./me-context";
import { OrgSwitcher } from "./org-switcher";
import { StoreOnlinePaySheet } from "./store-online-pay";
import { StoreReminderSmsSheet } from "./store-reminder-sms";
import { StoreShowcaseSheet } from "./store-showcase";
import { StoreWhatsappSheet } from "./store-whatsapp";

// Редизайн 10.11.2026 (§4): меню легче содержимого. ПК — знак и название
// магазина, разделы (активный — белая «таблетка» с тенью и иконкой brand),
// неготовые («скоро») скрыты, тема и выход — в меню «⋯» у имени внизу.
// Телефон — нижняя панель на стекле tabbar: ровный ряд из четырёх вкладок
// «Сегодня · Заявки · Покупатели · Ещё» без выделенной кнопки, активная — цветом
// бренда (в «Сейфе» — латунь, D-144); магазин и настройки — в листе «Ещё».
const asideClass =
  "flex min-w-0 flex-col gap-xl px-lg pt-xl lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:py-xxl";

/** Название платформы — когда магазина нет (админ платформы). */
function SidebarWordmark() {
  return (
    <div className="flex h-(--line-height-title) items-center px-md">
      <Wordmark />
    </div>
  );
}

const itemClass = [
  "flex min-h-touch cursor-pointer items-center gap-md rounded-md px-md py-xs text-body text-ink",
  "transition-[background-color,color,box-shadow] duration-(--duration-press) ease-premium",
  "hover:bg-surface-2",
].join(" ");

function SignOutButton() {
  return (
    <button
      type="button"
      className={cn(itemClass, "max-lg:shrink-0 lg:w-full")}
      onClick={() => void signOut()}
    >
      <LogOut className="size-icon-md shrink-0" aria-hidden="true" />
      {t.common.logout}
    </button>
  );
}

type StoreSetting = "whatsapp" | "showcase" | "reminderSms" | "onlinePay";

/**
 * Настройки магазина владельцу — одним списком для меню у аватара (ПК) и листа
 * «Ещё» (телефон): WhatsApp (D-101), логотип (D-128), SMS-напоминания (D-134),
 * онлайн-оплата через ЮKassa магазина (D-135). `sheet` — открытый лист настройки.
 */
function useStoreSettings() {
  const allowed: Record<StoreSetting, boolean> = {
    whatsapp: useCan("org.contacts"),
    showcase: useCan("org.showcase"),
    reminderSms: useCan("org.reminderSms"),
    onlinePay: useCan("org.onlinePay"),
  };
  const [opened, setOpened] = useState<StoreSetting | null>(null);
  const items = (
    [
      { id: "whatsapp", icon: ACTION_ICON.whatsapp, label: t.org.whatsapp.menu },
      { id: "showcase", icon: ACTION_ICON.showcase, label: t.org.showcase.menu },
      { id: "reminderSms", icon: ACTION_ICON.remind, label: t.org.reminderSms.menu },
      { id: "onlinePay", icon: ACTION_ICON.onlinePay, label: t.onlinePay.settings.menu },
    ] as const
  ).filter((item) => allowed[item.id]);
  const close = () => setOpened(null);
  const sheet =
    opened === "whatsapp" ? (
      <StoreWhatsappSheet onClose={close} />
    ) : opened === "showcase" ? (
      <StoreShowcaseSheet onClose={close} />
    ) : opened === "reminderSms" ? (
      <StoreReminderSmsSheet onClose={close} />
    ) : opened === "onlinePay" ? (
      <StoreOnlinePaySheet onClose={close} />
    ) : null;
  return { items, open: setOpened, sheet };
}

/** Меню пользователя на ПК: тема, настройки магазина и выход. */
function UserMenu({ trigger }: { trigger: React.ReactNode }) {
  const theme = useThemePreference();
  const settings = useStoreSettings();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{t.common.theme}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={theme}
            onValueChange={(v) => setThemePreference(v as ThemePreference)}
          >
            {THEME_OPTIONS.map((o) => (
              <DropdownMenuRadioItem key={o.value} value={o.value}>
                {o.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          {settings.items.map((item) => (
            <DropdownMenuItem key={item.id} onSelect={() => settings.open(item.id)}>
              <Icon name={item.icon} size="md" />
              {item.label}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem onSelect={() => void signOut()}>
            <LogOut className="size-icon-md" aria-hidden="true" />
            {t.common.logout}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {settings.sheet}
    </>
  );
}

/**
 * Настройки магазина в листе «Ещё» (телефон): строки-кнопки. Нажатие закрывает лист
 * и открывает настройку — два родных <dialog> друг на друге не держим.
 */
function SheetStoreSettings({
  items,
  onPick,
}: {
  items: ReturnType<typeof useStoreSettings>["items"];
  onPick: (id: StoreSetting) => void;
}) {
  const labelId = useId();
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-xs">
      <p id={labelId} className="px-xxs text-label text-mute">
        {t.shell.nav.storeSettings}
      </p>
      <ul aria-labelledby={labelId} className="card flex flex-col py-xxs">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onPick(item.id)}
              className="flex min-h-touch w-full cursor-pointer items-center gap-md px-md py-xs text-left text-body hover:bg-surface-2"
            >
              <Icon name={item.icon} size="md" />
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function userName(me: ReturnType<typeof useMe>): string {
  return me.displayName ?? formatPhone(parsePhoneInput(me.phone));
}

/** Низ меню на ПК: аватар, имя и «⋯» — тема и выход. */
function SidebarUser({ name }: { name: string }) {
  return (
    <div className="mt-auto flex items-center gap-md px-xs">
      <Avatar name={name} size="md" />
      <span className="min-w-0 flex-1 text-small-strong wrap-break-word">{name}</span>
      <UserMenu
        trigger={
          <button type="button" className={iconButtonClass("ghost")} aria-label={t.shell.userMenu}>
            <Ellipsis aria-hidden="true" />
          </button>
        }
      />
    </div>
  );
}

/** Без профиля (/v1/me не загрузился): тема и выход на виду — меню некому открыть. */
function SidebarFooter() {
  return (
    <div className="flex gap-md max-lg:items-center max-lg:justify-between lg:mt-auto lg:flex-col">
      <ThemeSwitch />
      <SignOutButton />
    </div>
  );
}

export function Sidebar() {
  return useWideScreen() ? <DesktopSidebar /> : <MobileBars />;
}

/** Группы меню (D-132) из готовых разделов: «скоро» не показываем. */
function useMenuGroups(): SectionGroup[] {
  const { cabinet, admin } = visibleSections(useMe());
  return sectionGroups(ready(cabinet), ready(admin));
}

function DesktopSidebar() {
  const me = useMe();
  const { cabinet } = visibleSections(me);
  const groups = useMenuGroups();

  return (
    <aside className={asideClass}>
      {me.activeOrg ? null : <SidebarWordmark />}
      <OrgSwitcher />
      {cabinet.length > 0 ? <QuickActions place="sidebar" /> : null}
      <nav aria-label={t.shell.nav.label} className="flex flex-col gap-xl">
        {groups.map((group) => (
          <NavGroup key={group.id} group={group} />
        ))}
      </nav>
      <SidebarUser name={userName(me)} />
    </aside>
  );
}

/** Неготовые разделы («скоро») в меню не показываем — адрес по-прежнему открывается. */
const ready = (sections: Section[]) => sections.filter((s) => s.soon === undefined);

/**
 * Группа пунктов меню с подписью (D-132). «Главное» — крупнее и темнее:
 * подпись, названия и значки ink, кегль body; остальные группы — тише: small,
 * mute (выбранный и под курсором — ink).
 */
function NavGroup({ group }: { group: SectionGroup }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const main = group.id === "main";
  const labelId = useId();
  return (
    <div className="flex flex-col gap-xxs">
      {group.label ? (
        <p id={labelId} className={cn("px-md pb-xxs text-label", main ? "text-ink" : "text-mute")}>
          {group.label}
        </p>
      ) : null}
      <ul
        className="flex flex-col gap-xxs"
        {...(group.label ? { "aria-labelledby": labelId } : {})}
      >
        {group.sections.map(({ id, path, title }) => (
          <li key={id}>
            <Link
              to={path}
              // «/admin» — начало адресов остальных разделов админки: подсвечиваем только сам «Обзор».
              activeOptions={{ exact: path === "/admin" }}
              // Вкладка раздела («Все клиенты» в «Клиентах») — пункт родителя тоже подсвечен.
              data-active={path !== "/admin" && isInSection(id, pathname)}
              className={cn(
                itemClass,
                // Выбранный пункт — поверхность с мягкой тенью («Премиум», D-143).
                "group aria-[current=page]:bg-surface aria-[current=page]:shadow-raised data-[active=true]:bg-surface data-[active=true]:shadow-raised",
                main
                  ? "aria-[current=page]:text-body-strong data-[active=true]:text-body-strong"
                  : [
                      "text-small text-mute hover:text-ink",
                      "aria-[current=page]:text-small-strong aria-[current=page]:text-ink",
                      "data-[active=true]:text-small-strong data-[active=true]:text-ink",
                    ],
              )}
            >
              <SectionGlyph
                id={id}
                className={cn(
                  "size-icon-md shrink-0 group-aria-[current=page]:text-brand group-data-[active=true]:text-brand",
                  main ? "text-ink" : "text-mute",
                )}
              />
              <span className="truncate">{title}</span>
              <SectionBadge id={id} className="ml-auto" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Лист «Все разделы» — макет «Пульт» (docs/prototype/menu/b-bank.html, выбор
// владельца 11.11.2026): кнопки быстрых действий, карточка дня, разделы круглыми
// значками по 4 в ряд (на крупном шрифте — меньше).

/** Быстрые действия: по правам роли и статусу магазина; первое — главная кнопка. */
const QUICK_ACTIONS: ReadonlyArray<{
  action: OrgAction;
  /** Путь раздела или формы; «Сегодня» — из списка разделов (маршрут строится из него). */
  to: string;
  icon: LucideIcon;
  label: string;
  search?: Record<string, string>;
}> = [
  {
    action: "contracts.create",
    to: webPath("contract-new"),
    icon: FilePlus,
    label: t.shell.nav.quick.newContract,
  },
  // Оплата принимается по договору: найти человека (5б «Сейфа»), в его карточке — «Принять».
  {
    action: "payments.accept",
    to: webPath("clients"),
    search: { find: "pay" },
    icon: Wallet,
    label: t.shell.nav.quick.acceptPayment,
  },
  {
    action: "clients.create",
    to: webPath("client-new"),
    icon: UserPlus,
    label: t.shell.nav.quick.newClient,
  },
];

/**
 * Быстрые действия — кнопки, а не пункты меню (голос владельца 14.11.2026):
 * первое — главная синяя кнопка, остальные — контурные; форма, высота и
 * нажатие — как у кнопок экранов (Button). Телефон, лист «Все разделы»:
 * главная во всю ширину, под ней две в ряд (на крупном шрифте — столбиком).
 * ПК: столбик под названием магазина, вторичные — компактнее.
 */
function QuickActions({
  place,
  onNavigate,
}: {
  place: "sheet" | "sidebar";
  onNavigate?: () => void;
}) {
  const me = useMe();
  const sheet = place === "sheet";
  // В листе «Ещё» — одна главная кнопка (5б «Сейфа»): остальное есть в разделах.
  const actions = QUICK_ACTIONS.filter((a) => can(me, a.action)).slice(0, sheet ? 1 : undefined);
  if (actions.length === 0) return null;
  return (
    <ul
      aria-label={t.shell.nav.quick.label}
      className={
        sheet
          ? "grid grid-cols-[repeat(auto-fit,minmax(var(--spacing-quick-cell),1fr))] gap-sm"
          : "flex flex-col gap-xs"
      }
    >
      {actions.map(({ action, to, search, icon: Icon, label }, i) => (
        <li key={action} className={cn("flex min-w-0", i === 0 && "col-span-full")}>
          <Button
            asChild
            variant={i === 0 ? "primary" : "outline"}
            size={i === 0 ? "default" : "sm"}
            // В листе вторичные — той же высоты, что главная; узкие поля — подпись в строку.
            className={cn("w-full", i > 0 && sheet && "min-h-button px-sm")}
          >
            <Link
              to={to}
              {...(search ? { search } : {})}
              {...(onNavigate ? { onClick: onNavigate } : {})}
            >
              <Icon aria-hidden="true" />
              {label}
            </Link>
          </Button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Разделы в листе: круглый значок и название под ним; текущий — brand-soft.
 * Колонка не уже --spacing-section-cell (rem): на телефоне 4 в ряд, на крупном
 * шрифте и узком окне — 3 или 2, слова не рвутся.
 */
function TileGroup({ group, onNavigate }: { group: SectionGroup; onNavigate: () => void }) {
  const labelId = useId();
  return (
    <div className="flex flex-col gap-md">
      {group.label ? (
        <p
          id={labelId}
          className={cn("px-xxs text-label", group.id === "main" ? "text-ink" : "text-mute")}
        >
          {group.label}
        </p>
      ) : null}
      <ul
        className="grid grid-cols-[repeat(auto-fill,minmax(var(--spacing-section-cell),1fr))] gap-x-xxs gap-y-lg"
        {...(group.label ? { "aria-labelledby": labelId } : {})}
      >
        {group.sections.map(({ id, path, title }) => (
          <li key={id} className="min-w-0">
            <Link
              to={path}
              activeOptions={{ exact: path === "/admin" }}
              onClick={onNavigate}
              className={cn(
                "flex flex-col items-center gap-xs rounded-md text-center text-caption text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand transition-transform duration-(--duration-press) ease-premium active:scale-[0.97]",
                // Не «Главное» — подписи тише (D-132), как в меню на ПК.
                group.id === "main" ? null : "text-mute",
              )}
            >
              <span className="glyph-tile relative size-section-tile">
                <SectionGlyph id={id} className="size-section-glyph" />
                <SectionBadge id={id} className="absolute -top-xxs -right-xxs" />
              </span>
              <span className="min-w-0 max-w-full wrap-break-word">{title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Сколько разделов в нижней панели телефона; остальное — в «Ещё». */
const TAB_COUNT = 3;

/** Карточка договора и операции над ним — без нижней панели; мастер «/contracts/new» — с ней. */
const CONTRACT_PAGE = /^\/contracts\/(?!new(?:\/|$))[^/]+/;

/**
 * Вкладка нижней панели (прототип «Ночной сейф», D-144): значок над подписью,
 * все вкладки равны; активная — значок и подпись цветом бренда, без подложки.
 */
const tabClass = [
  "flex min-h-touch min-w-0 cursor-pointer flex-col items-center justify-center gap-xxs rounded-md px-xxs py-xxs text-[min(var(--font-size-caption),var(--spacing-tab-label))] font-medium text-mute",
  "transition-colors duration-(--duration-press) ease-premium hover:text-ink",
  "aria-[current=page]:text-brand data-[active=true]:text-brand",
].join(" ");

/**
 * Телефон: нижняя панель с готовыми разделами и «Ещё». Шапки с магазином нет
 * (голос владельца 15.11.2026: «не нужна, занимает место»): магазин, его смена и
 * настройки — в листе «Ещё».
 */
function MobileBars() {
  const me = useMe();
  const { cabinet } = visibleSections(me);
  const groups = useMenuGroups();
  // Нижняя панель — первые готовые разделы (у кабинета — «Главное», D-132).
  const tabs = groups.flatMap((g) => g.sections).slice(0, TAB_COUNT);
  // В листе «Ещё» — без разделов нижней панели (5б «Сейфа»: повтор меню).
  const sheetGroups = groups
    .map((g) => ({ ...g, sections: g.sections.filter((s) => !tabs.some((x) => x.id === s.id)) }))
    .filter((g) => g.sections.length > 0);
  const [open, setOpen] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const bar = useBarHeight<HTMLElement>("--bottom-bar");
  // Клавиатура открыта — меню прячется (высота 0), низ формы встаёт над клавиатурой.
  const keyboard = useKeyboardInset();
  const close = () => {
    setOpen(false);
    // Фокус — обратно на «Ещё» (Safari не ставит фокус на кнопку по нажатию).
    moreButton.current?.focus();
  };
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // Внутри договора нижнее меню не нужно (голос владельца 11.11.2026): разделы —
  // вкладками карточки, назад — стрелкой в шапке, внизу — только главная кнопка.
  const insideContract = CONTRACT_PAGE.test(pathname);
  const inTabs = tabs.some(
    (t) => pathname === t.path || (t.path !== "/admin" && isInSection(t.id, pathname)),
  );
  const name = userName(me);
  const settings = useStoreSettings();

  return (
    <>
      <nav
        ref={bar}
        aria-label={t.shell.nav.label}
        hidden={keyboard || insideContract}
        className="fixed inset-x-0 bottom-0 z-20 grid auto-cols-fr grid-flow-col gap-xxs [&[hidden]]:hidden bg-tabbar px-xxs pt-xs pb-[max(var(--space-xs),env(safe-area-inset-bottom))] shadow-[0_calc(var(--size-hairline)*-1)_0_var(--color-hairline)] backdrop-blur-2xl"
      >
        {tabs.map(({ id, path, title, shortTitle }) => (
          <Link
            key={id}
            to={path}
            activeOptions={{ exact: path === "/admin" }}
            data-active={path !== "/admin" && isInSection(id, pathname)}
            className={tabClass}
            aria-label={title}
          >
            <span className="relative grid place-items-center">
              <SectionGlyph id={id} className="size-icon-md shrink-0" />
              <SectionBadge id={id} className="absolute -top-xs left-[calc(50%+var(--space-xs))]" />
            </span>
            {/* Очень узкое окно — только значки; название — в aria-label. */}
            <span className="max-w-full truncate max-narrow:sr-only">{shortTitle ?? title}</span>
          </Link>
        ))}
        <button
          ref={moreButton}
          type="button"
          className={tabClass}
          data-active={!inTabs}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <LayoutGrid className="size-icon-md shrink-0" aria-hidden="true" />
          <span className="max-narrow:sr-only">{t.common.more}</span>
        </button>
      </nav>
      {open ? (
        <MoreSheet onClose={close}>
          {me.orgs.length > 0 ? <OrgSwitcher inline onSwitched={close} /> : null}
          {cabinet.length > 0 ? <QuickActions place="sheet" onNavigate={close} /> : null}
          {sheetGroups.map((group) => (
            <TileGroup key={group.id} group={group} onNavigate={close} />
          ))}
          <SheetStoreSettings
            items={settings.items}
            onPick={(id) => {
              close();
              settings.open(id);
            }}
          />
          <div className="flex flex-col gap-xs border-t border-hairline pt-lg">
            {/* Для диктора тему называет legend переключателя. */}
            <p className="px-xxs text-label text-mute" aria-hidden="true">
              {t.common.theme}
            </p>
            <ThemeSwitch />
          </div>
          <div className="flex items-center gap-md">
            <Avatar name={name} size="md" />
            <p className="min-w-0 flex-1 truncate text-small-strong tabular">{name}</p>
            <SignOutButton />
          </div>
        </MoreSheet>
      ) : null}
      {settings.sheet}
    </>
  );
}

/**
 * Высота панели → CSS-переменная на корне (растёт с крупным шрифтом, safe-area);
 * панель убрали — переменная снова 0.
 */
function useBarHeight<T extends HTMLElement>(variable: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const element = ref.current;
    if (element === null) return;
    const root = document.documentElement.style;
    const write = () => root.setProperty(variable, `${element.getBoundingClientRect().height}px`);
    write();
    const observer = new ResizeObserver(write);
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.removeProperty(variable);
    };
  }, [variable]);
  return ref;
}

/** «Ещё» — системное модальное окно снизу: Esc и «Закрыть» закрывают, фокус возвращает родитель. */
function MoreSheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
    // Сам showModal ставит фокус на «Закрыть», и Safari рисует вокруг неё кольцо,
    // хотя её не нажимали. Фокус — на заголовок: диктор читает название листа.
    title.current?.focus();
    return () => {
      if (typeof element.close === "function" && element.open) element.close();
    };
  }, []);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: с клавиатуры закрывает Esc (onCancel) и кнопка «Закрыть»; щелчок — только по затемнению
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // Нажатие на затемнение (мимо листа) закрывает, как у системных листов.
        if (event.target === event.currentTarget) onClose();
      }}
      className="more-sheet mx-0 mt-auto mb-0 max-h-sheet w-full max-w-none rounded-t-xl bg-sheet p-0 text-ink backdrop:bg-scrim"
    >
      <div className="flex flex-col gap-lg px-lg pt-md pb-[max(var(--space-xl),env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <h2 ref={title} id={titleId} tabIndex={-1} className="px-md text-heading outline-none">
            {t.shell.nav.allSections}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="grid size-touch cursor-pointer place-items-center rounded-full text-mute hover:bg-surface-2"
          >
            <X className="size-icon-md" aria-hidden="true" />
            <span className="sr-only">{t.common.close}</span>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Скелетон меню, пока /v1/me не пришёл: те же места, что у настоящего. */
export function SidebarSkeleton() {
  return (
    <aside className={asideClass} aria-hidden="true">
      <SidebarWordmark />
      <div className="flex flex-col card px-md py-sm">
        <span className="flex h-(--line-height-body-strong) items-center">
          <Skeleton className="h-md w-40 bg-surface-pressed" />
        </span>
        <span className="flex h-(--line-height-small) items-center">
          <Skeleton className="h-sm w-24 bg-surface-pressed" />
        </span>
      </div>
      <div className="flex gap-xxs max-lg:overflow-hidden lg:flex-col">
        {[0, 1, 2, 3, 4].map((item) => (
          <div key={item} className="flex h-touch shrink-0 items-center gap-md px-md">
            <Skeleton className="size-icon-md rounded-full" />
            <Skeleton className="h-md w-32" />
          </div>
        ))}
      </div>
    </aside>
  );
}

/**
 * Меню без профиля (/v1/me не загрузился): не скелетон — загрузки уже нет, —
 * а то, что работает без данных: тема и выход.
 */
export function SidebarFallback() {
  return (
    <aside className={asideClass}>
      <SidebarWordmark />
      <SidebarFooter />
    </aside>
  );
}
