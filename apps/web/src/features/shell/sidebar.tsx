// Боковое меню (08 §3): магазин и роль сверху, разделы по ролям, внизу тема и
// выход. Активный раздел — brand-soft (09 §4: цвет бренда у выбранного).
// Уже lg (телефон, узкое окно) меню становится шапкой: разделы — строкой с
// прокруткой, тема и выход — одной строкой, чтобы раздел был виден сразу.
import { Link } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { type Section, visibleSections } from "@/access/sections";
import { signOut } from "@/api/adapter";
import { ThemeSwitch } from "@/components/theme-switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Wordmark } from "@/components/wordmark";
import { formatPhone, parsePhoneInput } from "@/lib/phone";
import { cn } from "@/lib/utils";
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
      Выйти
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
  const me = useMe();
  const { cabinet, admin } = visibleSections(me);
  const both = cabinet.length > 0 && admin.length > 0;

  return (
    <aside className={asideClass}>
      <SidebarWordmark />
      <OrgSwitcher />
      <nav
        aria-label="Разделы"
        className="flex gap-xl max-lg:gap-xxs max-lg:overflow-x-auto lg:flex-col"
      >
        {cabinet.length > 0 ? (
          <NavGroup label={both ? "Магазин" : undefined} sections={cabinet} />
        ) : null}
        {admin.length > 0 ? (
          <NavGroup label={both ? "Платформа" : undefined} sections={admin} />
        ) : null}
      </nav>
      <SidebarFooter phone={me.displayName ?? formatPhone(parsePhoneInput(me.phone))} />
    </aside>
  );
}

function NavGroup({ label, sections }: { label: string | undefined; sections: Section[] }) {
  return (
    <div className="flex flex-col gap-xxs">
      {label ? <p className="px-md pb-xxs text-small text-mute max-lg:hidden">{label}</p> : null}
      <ul className="flex gap-xxs lg:flex-col">
        {sections.map(({ id, path, title, icon: Icon }) => (
          <li key={id} className="max-lg:shrink-0">
            <Link
              to={path}
              className={cn(
                itemClass,
                "aria-[current=page]:bg-brand-soft aria-[current=page]:text-brand-soft-ink",
              )}
            >
              <Icon className="size-icon-md shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap lg:truncate">{title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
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
