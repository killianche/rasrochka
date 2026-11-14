// Всё за входом. Пока /v1/me грузится — скелетон раскладки; ошибка — карточка
// с «Повторить»; 401 после неудачного refresh — выход на страницу входа.
// Дальше — шаг TOTP (если сервер просит), выбор магазина и меню по ролям.
import { t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Outlet } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { type Me, meQueryOptions, selectOrg, signOut } from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { session } from "@/api/session";
import { ErrorState } from "@/components/states/error-state";
import { NetworkBanner } from "@/components/states/network-banner";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { TotpScreen } from "@/features/auth/totp-screen";
import { LiveEvents } from "@/features/live/live-events";
import { NewRequestNotice } from "@/features/requests/new-request-notice";
import { InviteGate } from "@/features/staff/invites-gate";
import { MeContext } from "./me-context";
import { OrgPicker } from "./org-picker";
import { PendingOrgNotice } from "./pending-org-notice";
import { Sidebar, SidebarFallback, SidebarSkeleton } from "./sidebar";

export function AppLayout() {
  const me = useQuery(meQueryOptions());
  // 401 — выход, только если сессии больше нет (refresh отклонён сервером).
  // Сессия цела — это сбой связи на полпути, а не «войдите заново»: карточка
  // с «Повторить» (разбор 2026-11-04-payments-and-session, угол 1).
  const unauthorized =
    me.error instanceof ApiFailure && me.error.kind === "unauthorized" && !session.hasSession();

  useEffect(() => {
    if (unauthorized) void signOut({ keepReturnTo: true });
  }, [unauthorized]);

  if (me.data === undefined) {
    if (me.isError && !unauthorized) {
      return (
        <Frame sidebar={<SidebarFallback />}>
          <ErrorState error={me.error} onRetry={() => void me.refetch()} retrying={me.isFetching} />
        </Frame>
      );
    }
    return (
      <Frame sidebar={<SidebarSkeleton />}>
        <PageSkeleton />
      </Frame>
    );
  }

  const data = me.data;
  if (data.totpRequired) return <TotpScreen />;

  return (
    <MeContext.Provider value={data}>
      {/* Приглашение в магазин (E1.8) — раньше выбора магазина и регистрации. */}
      <InviteGate me={data}>
        <OrgGate me={data}>
          <Frame sidebar={<Sidebar />}>
            {data.activeOrg !== null && <LiveEvents orgId={data.activeOrg.orgId} />}
            <PendingOrgNotice />
            {data.activeOrg !== null && <NewRequestNotice />}
            <Outlet />
          </Frame>
        </OrgGate>
      </InviteGate>
    </MeContext.Provider>
  );
}

function Frame({ sidebar, children }: { sidebar: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas text-ink lg:grid lg:grid-cols-[var(--spacing-sidebar)_minmax(0,1fr)]">
      {/* Первой в документе — «к содержимому»: клавиатура не проходит меню каждый раз
          (до цикла 12 стояла после меню — 13-й по Tab, разбор Б-5). */}
      <a
        href="#main"
        className="sr-only z-30 rounded-md bg-brand px-lg py-sm text-body-strong text-on-brand focus:not-sr-only focus:fixed focus:top-xs focus:left-xs"
      >
        {t.shell.skipToContent}
      </a>
      {sidebar}
      <main
        id="main"
        tabIndex={-1}
        className="min-w-0 px-lg pt-xl pb-[calc(var(--space-xl)+var(--bottom-bar))] outline-none sm:px-xxl lg:py-xxl"
      >
        {/* Широкий экран (мастер договора: шаги, форма, итог) отмечен data-wide. */}
        <div className="flex w-full max-w-content flex-col gap-xl has-[[data-wide]]:max-w-wide">
          <NetworkBanner />
          {children}
        </div>
      </main>
    </div>
  );
}

/**
 * Магазин в токене не выбран (сразу после входа): единственный выбираем сами,
 * из нескольких — спрашиваем. Админ платформы без выбора попадает в админку.
 */
function OrgGate({ me, children }: { me: Me; children: React.ReactNode }) {
  const queryClient = useQueryClient();
  // Магазинов нет, но человека только что отключили — показать причину (E1.8).
  const needsOrg =
    me.activeOrg === null && (me.orgs.length > 0 || me.lostOrg === "auth.org_forbidden");
  // Заблокированный магазин выбрать нельзя (Б-1). Единственный доступный
  // выбираем сами — если только человека не выкинуло из закрытого магазина:
  // тогда показываем выбор, чтобы он увидел, что случилось.
  const selectable = me.orgs.filter((org) => org.status !== "blocked");
  const only = needsOrg && selectable.length === 1 && !me.lostOrg ? selectable[0] : undefined;
  // После выбора — та же страница: ссылка на договор или раздел, открытая в
  // новой вкладке (магазин у вкладки ещё не выбран), не уводит на «Сегодня» (В-2).
  const choose = useMutation({
    mutationFn: selectOrg,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meQueryOptions().queryKey }),
  });

  // Ref, а не choose.isIdle: в StrictMode эффект запускается дважды до перерисовки.
  const started = useRef(false);
  const { mutate } = choose;
  useEffect(() => {
    if (only === undefined || started.current) return;
    started.current = true;
    mutate(only.orgId);
  }, [only, mutate]);

  if (!needsOrg || (me.platformRole !== null && only === undefined)) return children;
  if (only !== undefined && !choose.isError) {
    return (
      <Frame sidebar={<SidebarSkeleton />}>
        <PageSkeleton />
      </Frame>
    );
  }
  return <OrgPicker orgs={me.orgs} choose={choose} lostOrg={me.lostOrg ?? null} />;
}
