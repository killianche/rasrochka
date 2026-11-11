// Док главной кнопки (редизайн 10.11.2026, §4): одна залитая кнопка экрана. На
// телефоне — прилипает над нижней панелью на стекле chrome и тянется во всю
// ширину; на ПК — обычная кнопка в потоке. Над экранной клавиатурой — тоже.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function ActionDock({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "sticky bottom-[calc(var(--bottom-bar)+var(--keyboard-inset))] z-10 -mx-lg flex flex-col gap-sm bg-chrome px-lg py-md backdrop-blur-xl sm:-mx-xxl sm:px-xxl",
        "lg:static lg:mx-0 lg:flex-row lg:bg-transparent lg:p-0 lg:backdrop-blur-none",
        "max-lg:[&>*]:w-full",
        className,
      )}
    >
      {children}
    </div>
  );
}
