// Боковое меню (08 §3): магазин и роль сверху, разделы по ролям, внизу тема и
// выход. Активный раздел — brand-soft (09 §4: цвет бренда у выбранного).
// Уже lg (телефон, узкое окно) — как в Kaspi Магазин, Ozon Seller и Revolut:
// сверху одна строка с магазином, разделы — нижней панелью (три готовых +
// «Ещё»), тема и выход — в «Ещё». Заголовок раздела виден сразу под шапкой.
import { t } from "@rasrochka/texts";
import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { type Section, visibleSections } from "@/access/sections";
import { signOut } from "@/api/adapter";
import { ThemeSwitch } from "@/components/theme-switch";
import { LogOut, Menu, X } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Wordmark } from "@/components/wordmark";
import { useKeyboardInset } from "@/lib/keyboard";
import { formatPhone, parsePhoneInput } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { useWideScreen } from "@/lib/wide-screen";
import { useMe } from "./me-context";
import { OrgSwitcher } from "./org-switcher";

// Отступ сверху как у содержимого: название и заголовок раздела на одной высоте.
const asideClass =
  "flex min-w-0 flex-col gap-lg px-lg pt-xl lg:sticky lg:top-0 lg:h-dvh lg:gap-xl lg:overflow-y-auto lg:py-xxl";

/** Название на высоте строки заголовка раздела (title 38). */
function SidebarWordmark() {
  return (
    <div className="flex h-(--line-height-title) items-center px-md">
      <Wordmark />
    </div>
  );
}

const itemClass = [
  "flex h-touch cursor-pointer items-center gap-md rounded-full px-md text-body text-ink",
  "transition-[background-color,color] duration-(--duration-press) ease-premium",
  "hover:bg-surface",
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

/** Тема и выход: внизу меню на широком экране, строкой в шапке — на узком. */
function SidebarFooter({ phone }: { phone?: string }) {
  return (
    <div className="flex gap-md max-lg:items-center max-lg:justify-between lg:mt-auto lg:flex-col">
      <ThemeSwitch />
      <div className="flex flex-col gap-xxs">
        {phone ? (
          <p className="truncate px-md text-small text-mute tabular max-lg:hidden">{phone}</p>
        ) : null}
        <SignOutButton />
      </div>
    </div>
  );
}

export function Sidebar() {
  return useWideScreen() ? <DesktopSidebar /> : <MobileBars />;
}

function DesktopSidebar() {
  const me = useMe();
  const { cabinet, admin } = visibleSections(me);
  const both = cabinet.length > 0 && admin.length > 0;

  return (
    <aside className={asideClass}>
      <SidebarWordmark />
      <OrgSwitcher />
      <nav aria-label={t.shell.nav.label} className="flex flex-col gap-xl">
        {cabinet.length > 0 ? (
          <NavGroup label={both ? t.shell.nav.groupOrg : undefined} sections={cabinet} />
        ) : null}
        {admin.length > 0 ? (
          <NavGroup label={both ? t.shell.nav.groupPlatform : undefined} sections={admin} />
        ) : null}
      </nav>
      <SidebarFooter phone={me.displayName ?? formatPhone(parsePhoneInput(me.phone))} />
    </aside>
  );
}

/** Метка будущего раздела: честно «скоро», а не «пока нет», будто он работает. */
function SoonBadge() {
  return (
    <span className="ml-auto shrink-0 rounded-full bg-surface-pressed px-sm py-xxs text-caption text-mute">
      {t.common.soon}
    </span>
  );
}

function NavGroup({
  label,
  sections,
  onNavigate,
}: {
  label: string | undefined;
  sections: Section[];
  onNavigate?: () => void;
}) {
  return (
    <div className="flex flex-col gap-xxs">
      {label ? <p className="px-md pb-xxs text-small text-mute">{label}</p> : null}
      <ul className="flex flex-col gap-xxs">
        {sections.map(({ id, path, title, icon: Icon, soon }) => (
          <li key={id}>
            <Link
              to={path}
              // «/admin» — начало адресов остальных разделов админки: подсвечиваем только сам «Обзор».
              activeOptions={{ exact: path === "/admin" }}
              onClick={onNavigate}
              className={cn(
                itemClass,
                "aria-[current=page]:bg-brand-soft aria-[current=page]:text-brand-soft-ink",
              )}
            >
              <Icon className="size-icon-md shrink-0" aria-hidden="true" />
              <span className="truncate">{title}</span>
              {/* Пробел — чтобы диктор читал «Договоры скоро», а не «Договорыскоро». */}
              {soon !== undefined ? (
                <>
                  {" "}
                  <SoonBadge />
                </>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Сколько разделов в нижней панели телефона; остальное — в «Ещё». */
const TAB_COUNT = 3;

const tabClass = [
  "flex min-h-touch min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-xxs rounded-md px-xxs py-xs text-caption text-mute",
  "transition-colors duration-(--duration-press) ease-premium",
  "aria-[current=page]:text-brand data-[active=true]:text-brand",
].join(" ");

/** Телефон: магазин сверху, нижняя панель с готовыми разделами и «Ещё». */
function MobileBars() {
  const me = useMe();
  const { cabinet, admin } = visibleSections(me);
  const both = cabinet.length > 0 && admin.length > 0;
  const all = [...cabinet, ...admin];
  const tabs = all.filter((section) => section.soon === undefined).slice(0, TAB_COUNT);
  const [open, setOpen] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const header = useBarHeight<HTMLElement>("--top-bar");
  const bar = useBarHeight<HTMLElement>("--bottom-bar");
  // Клавиатура открыта — меню прячется (высота 0), низ формы встаёт над клавиатурой.
  const keyboard = useKeyboardInset();
  const close = () => {
    setOpen(false);
    // Фокус — обратно на «Ещё» (Safari не ставит фокус на кнопку по нажатию).
    moreButton.current?.focus();
  };
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const inTabs = tabs.some(
    (t) => pathname === t.path || (t.path !== "/admin" && pathname.startsWith(`${t.path}/`)),
  );

  return (
    <>
      <header
        ref={header}
        // Низкое окно (зум 200 %, телефон боком) — шапка уезжает с экраном, не съедает высоту.
        className="sticky top-0 z-20 border-b border-hairline bg-canvas px-lg py-xs short:static"
      >
        <OrgSwitcher compact />
      </header>
      <nav
        ref={bar}
        aria-label={t.shell.nav.label}
        hidden={keyboard}
        className="fixed inset-x-0 bottom-0 z-20 flex gap-xxs [&[hidden]]:hidden border-t border-hairline bg-canvas px-xs pt-xxs pb-[max(var(--space-xxs),env(safe-area-inset-bottom))]"
      >
        {tabs.map(({ id, path, title, shortTitle, icon: Icon }) => (
          <Link
            key={id}
            to={path}
            activeOptions={{ exact: path === "/admin" }}
            className={tabClass}
            aria-label={title}
          >
            <Icon className="size-icon-md shrink-0" aria-hidden="true" />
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
          <Menu className="size-icon-md shrink-0" aria-hidden="true" />
          <span className="max-narrow:sr-only">{t.common.more}</span>
        </button>
      </nav>
      {open ? (
        <MoreSheet onClose={close}>
          {cabinet.length > 0 ? (
            <NavGroup
              label={both ? t.shell.nav.groupOrg : undefined}
              sections={cabinet}
              onNavigate={close}
            />
          ) : null}
          {admin.length > 0 ? (
            <NavGroup
              label={both ? t.shell.nav.groupPlatform : undefined}
              sections={admin}
              onNavigate={close}
            />
          ) : null}
          <div className="flex flex-col gap-xs border-t border-hairline pt-lg">
            {/* Для диктора тему называет legend переключателя. */}
            <p className="px-md text-small text-mute" aria-hidden="true">
              {t.common.theme}
            </p>
            <ThemeSwitch />
          </div>
          <div className="flex flex-col gap-xxs">
            <p className="truncate px-md text-small text-mute tabular">
              {me.displayName ?? formatPhone(parsePhoneInput(me.phone))}
            </p>
            <SignOutButton />
          </div>
        </MoreSheet>
      ) : null}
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
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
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
      className="mx-0 mt-auto mb-0 max-h-sheet w-full max-w-none rounded-t-xl bg-canvas p-0 text-ink backdrop:bg-scrim"
    >
      <div className="flex flex-col gap-lg px-lg pt-md pb-[max(var(--space-xl),env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <h2 id={titleId} className="px-md text-heading">
            {t.shell.nav.allSections}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="grid size-touch cursor-pointer place-items-center rounded-full text-mute hover:bg-surface"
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
      <div className="flex flex-col rounded-lg bg-surface px-md py-sm">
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
