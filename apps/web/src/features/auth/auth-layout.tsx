// Рамка экранов входа: название слева сверху, тема справа, форма — узкой
// колонкой по центру на canvas. Ничего лишнего: одно действие на экран (09 §1).
import type { IllustrationName } from "@rasrochka/illustrations";
import type { ReactNode } from "react";
import { Illustration } from "@/components/illustration";
import { NetworkBanner } from "@/components/states/network-banner";
import { ThemeSwitch } from "@/components/theme-switch";
import { Wordmark } from "@/components/wordmark";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <header className="flex items-center justify-between gap-lg px-xl py-lg sm:px-xxl">
        <Wordmark />
        <ThemeSwitch />
      </header>
      <main className="flex flex-1 items-center justify-center px-lg pt-xl pb-xxxl">
        <div className="flex w-full max-w-form flex-col gap-xl">
          <NetworkBanner />
          {children}
        </div>
      </main>
    </div>
  );
}

export function StepHeader({
  title,
  art,
  children,
}: {
  title: string;
  /** Объёмная картинка над заголовком (цикл 14) — только на первом шаге входа. */
  art?: IllustrationName;
  children?: ReactNode;
}) {
  return (
    <div className="rise flex flex-col gap-xs">
      {art ? <Illustration name={art} size="lg" float className="mb-md" /> : null}
      <h1 className="text-title">{title}</h1>
      {children ? <p className="text-body text-mute">{children}</p> : null}
    </div>
  );
}
