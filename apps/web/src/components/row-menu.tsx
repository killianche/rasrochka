// Меню строки «Ещё» (цикл 11, угол А): в строке списка одно главное действие,
// остальные — здесь (как Stripe: «⋯» в строке платежа). Пункты передаёт экран;
// нет пунктов — нет и кнопки. Кнопка 44 × 44 с подписью для диктора «Ещё
// действия: Зарема А.».
import { t } from "@rasrochka/texts";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { LucideIcon } from "@/components/ui/icons";
import { Ellipsis } from "@/components/ui/icons";
import { rememberOpener } from "@/lib/focus-return";

export interface RowAction {
  key: string;
  label: string;
  icon?: LucideIcon;
  /** Подпись для диктора, если пункт без имени неясен («Принять 7 100 ₽: Зарема А.»). */
  ariaLabel?: string;
  disabled?: boolean;
  onSelect: () => void;
}

export function RowMenu({ who, actions }: { who: string; actions: readonly RowAction[] }) {
  const trigger = useRef<HTMLButtonElement>(null);
  // Пункт выбран — фокус вернёт окно, которое он открыл (или вернём сами, если окна нет).
  const selected = useRef(false);
  if (actions.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button ref={trigger} variant="ghost" size="icon" aria-label={t.common.moreActions(who)}>
          <Ellipsis aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onCloseAutoFocus={(e) => {
          if (!selected.current) return;
          selected.current = false;
          // Под модальным окном Radix фокус на «⋯» не поставит, а без окна — поставим сами
          // (окно, если открылось, держит фокус у себя и вернёт его на «⋯» при закрытии).
          e.preventDefault();
          if (document.querySelector("dialog[open]") === null) {
            // Окна нет (или оно ещё грузится): фокус на «⋯»; окно потом возьмёт его отсюда.
            rememberOpener(null);
            trigger.current?.focus();
          }
        }}
      >
        {actions.map((a) => {
          const Icon = a.icon;
          return (
            <DropdownMenuItem
              key={a.key}
              disabled={a.disabled}
              aria-label={a.ariaLabel}
              onSelect={() => {
                selected.current = true;
                rememberOpener(trigger.current);
                a.onSelect();
              }}
            >
              {Icon ? <Icon aria-hidden="true" /> : null}
              {a.label}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
