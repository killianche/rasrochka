// Только демо (сборка с VITE_DEMO_LOGIN=1): вход по постоянной ссылке
// /demo/<кто> — без номера и кода, сразу в нужную роль. Кто есть кто и проверку
// роли держит сервер (/v1/auth/demo-login есть только в демо); в рабочей
// сборке этой страницы нет — маршрут не регистрируется (router.tsx).
import { webPath } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { demoSignIn } from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { AuthLayout, StepHeader } from "./auth-layout";
import { DEMO_WHO_KEY } from "./demo-who";

type Who = Parameters<typeof demoSignIn>[0];

export function DemoLoginPage({ who, to }: { who: string; to?: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const started = useRef(-1);

  useEffect(() => {
    // Один вход на попытку (StrictMode вызывает эффект дважды).
    if (started.current === attempt) return;
    started.current = attempt;
    setError(null);
    // Роль проверяет сервер: неизвестная — 400 и экран ошибки.
    demoSignIn(who as Who, to)
      .then(async ({ next, to: dest }) => {
        localStorage.setItem(DEMO_WHO_KEY, who);
        queryClient.clear();
        // Путь проверил сервер: только внутренний (apps/api/src/demo/link.ts).
        // И здесь — только свой сайт (ревью цикла 10): чужой origin — на главную.
        const own = dest ? new URL(dest, location.origin) : null;
        if (own && own.origin === location.origin && next !== "register") {
          await navigate({ href: own.pathname + own.search + own.hash, replace: true });
          return;
        }
        await navigate({
          to: next === "register" ? webPath("register") : webPath("home"),
          replace: true,
        });
      })
      .catch(setError);
  }, [attempt, who, to, queryClient, navigate]);

  return (
    <AuthLayout>
      {error === null ? (
        <div className="flex items-center gap-md" role="status">
          <Spinner />
          <StepHeader title={t.auth.demoLink.signingIn} />
        </div>
      ) : (
        <>
          <StepHeader title={t.auth.demoLink.failedTitle} />
          <ErrorState error={error} onRetry={() => setAttempt((n) => n + 1)} />
          <Link to={webPath("login")} className="text-body text-brand underline">
            {t.auth.demoLink.byPhone}
          </Link>
        </>
      )}
    </AuthLayout>
  );
}
