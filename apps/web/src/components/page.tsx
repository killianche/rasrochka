// Заголовок раздела (title 32/38) и его содержимое; появление — один раз (09 §6).
import type { ReactNode } from "react";

export function Page({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-xxl">
      <header className="rise flex flex-col gap-xxs">
        <h1 className="text-title">{title}</h1>
        {subtitle ? <p className="text-body text-mute first-letter:uppercase">{subtitle}</p> : null}
      </header>
      <div className="rise [--rise-step:1]">{children}</div>
    </div>
  );
}
