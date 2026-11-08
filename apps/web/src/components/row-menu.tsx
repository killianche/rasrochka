// Меню строки «Ещё» (цикл 11, угол А): в строке списка одно главное действие,
// остальные — здесь (как Stripe: «⋯» в строке платежа). Пункты передаёт экран;
// нет пунктов — нет и кнопки. Кнопка 44 × 44 с подписью для диктора «Ещё
// действия: Зарема А.».
import { t } from "@rasrochka/texts";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { LucideIcon } from "@/components/ui/icons";
import { Ellipsis } from "@/components/ui/icons";

export interface RowAction {
  key: string;
  label: string;
  icon?: LucideIcon;
  /** Подпись для диктора, если пункт без имени неясен («Отсрочка: Зарема А.»). */
  ariaLabel?: string;
  disabled?: boolean;
  onSelect: () => void;
}

export function RowMenu({ who, actions }: { who: string; actions: readonly RowAction[] }) {
  if (actions.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t.common.moreActions(who)}>
          <Ellipsis aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {actions.map((a) => {
          const Icon = a.icon;
          return (
            <DropdownMenuItem
              key={a.key}
              disabled={a.disabled}
              aria-label={a.ariaLabel}
              onSelect={a.onSelect}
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
