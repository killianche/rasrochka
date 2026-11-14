// Аватар человека (редизайн 10.11.2026, §2.5): инициалы в круге тона буквы
// клиента и сама буква-знак (А / Б / В / Н, ⊘ — «Не оформлять») в маленьком
// круге справа внизу. Буква заменяет пилюли «Платит вовремя / Бывают задержки…»
// в списках; полное слово — в подсказке (title) и для диктора (aria-label), в
// карточке клиента — пилюлей ClientMark. Вариант с кольцом оплаты — в списке
// «Рассрочки»: зелёное — по плану, красное — просрочка, полное — погашена.
// Размер в rem растёт с текстом, но не больше 56 (avatar-cap) — строка не
// раздувается при 200 %.
import { LETTER_TONE } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import type { ClientMark } from "@/api/adapter";
import { markLabel } from "@/components/client-mark";
import { StopSign } from "@/components/ui/stop-sign";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "./icons";

export type AvatarTone = "good" | "warning" | "danger" | "neutral" | "brand" | "down";

const TONE: Record<AvatarTone, string> = {
  good: "bg-tone-good-soft text-tone-good-ink [--mark:var(--tone-good-mark)]",
  warning: "bg-tone-warning-soft text-tone-warning-ink [--mark:var(--tone-warning-mark)]",
  danger: "bg-tone-danger-soft text-tone-danger-ink [--mark:var(--tone-danger-mark)]",
  neutral: "bg-surface-2 text-mute [--mark:var(--color-mute)]",
  brand: "bg-brand text-on-brand [--mark:var(--color-brand)]",
  /** Первый взнос (D-103). */
  down: "bg-tone-down-soft text-tone-down-ink [--mark:var(--tone-down-mark)]",
};

const RING: Record<"good" | "danger" | "neutral", string> = {
  good: "stroke-brand",
  danger: "stroke-danger",
  neutral: "stroke-mute",
};

/** «Котиев Ислам» → «КИ», «Зарема Е.» → «ЗЕ»: первые буквы двух первых слов. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => w.charAt(0).toLocaleUpperCase("ru"))
    .join("");
}

const SIZE = {
  /** Шапка телефона: 36. */
  sm: "size-touch max-w-avatar-cap max-h-avatar-cap text-caption",
  /** Строка списка: 44. */
  md: "size-avatar max-w-avatar-cap max-h-avatar-cap text-small-strong",
  /** Шапка карточки: 56. */
  lg: "size-avatar-lg max-w-avatar-cap max-h-avatar-cap text-body-strong",
} as const;

export function Avatar({
  name,
  mark,
  tone,
  size = "md",
  square = false,
  icon: Glyph,
  ring,
  label,
  className,
}: {
  /** Имя как на экране: из него — инициалы. */
  name: string;
  /** Буква клиента и «Не оформлять» — знаком в углу и тоном подложки. */
  mark?: ClientMark | undefined;
  /** Тон без буквы (сотрудник, магазин). По умолчанию — тон буквы или нейтральный. */
  tone?: AvatarTone;
  size?: keyof typeof SIZE;
  /** Квадрат 12 — способ оплаты, раздел. */
  square?: boolean;
  /** Иконка вместо инициалов (способ оплаты). */
  icon?: LucideIcon;
  /** Кольцо оплаты: доля 0–100 и тон. */
  ring?: { pct: number; tone: "good" | "danger" | "neutral" } | undefined;
  /** Подпись для диктора, если аватар — единственный носитель смысла. */
  label?: string;
  className?: string;
}) {
  const toneKey: AvatarTone = tone ?? (mark ? LETTER_TONE[mark.letter] : "neutral");
  const spoken = label ?? (mark ? markLabel(mark) : undefined);
  const core = (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center tabular",
        // «Строгий»: аватар — скруглённый квадрат; внутри кольца оплаты — круг.
        square ? "rounded-md" : ring ? "rounded-full" : "rounded-avatar",
        SIZE[size],
        TONE[toneKey],
        !ring && className,
      )}
      {...(spoken && !ring
        ? { role: "img", "aria-label": `${name}. ${spoken}`, title: spoken }
        : { "aria-hidden": true })}
    >
      {Glyph ? (
        <Glyph className="size-icon-md" aria-hidden="true" />
      ) : (
        <span aria-hidden="true">{initialsOf(name)}</span>
      )}
      {mark ? <LetterBadge mark={mark} /> : null}
    </span>
  );
  if (!ring) return core;
  // Кольцо: окружность r = 26 в квадрате 58, линия 3 (size.avatarRing / avatarRingStroke).
  const c = 2 * Math.PI * 26;
  const pct = Math.max(0, Math.min(100, ring.pct));
  return (
    <span
      className={cn(
        "relative grid size-avatar-ring max-w-avatar-ring-cap max-h-avatar-ring-cap shrink-0 place-items-center",
        className,
      )}
      {...(spoken ? { role: "img", "aria-label": `${name}. ${spoken}`, title: spoken } : {})}
    >
      <svg viewBox="0 0 58 58" aria-hidden="true" className="absolute inset-0 size-full -rotate-90">
        <circle cx="29" cy="29" r="26" className="fill-none stroke-hairline" strokeWidth={3} />
        {pct > 0 ? (
          <circle
            cx="29"
            cy="29"
            r="26"
            className={cn("ring-sweep fill-none", RING[ring.tone])}
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct / 100)}
            style={{ ["--arc" as string]: String(c) }}
          />
        ) : null}
      </svg>
      {core}
    </span>
  );
}

/** Буква в углу аватара: круг 20, край цветом тона, обводка фоном карточки. */
function LetterBadge({ mark }: { mark: ClientMark }) {
  return (
    <span
      aria-hidden="true"
      className="avatar-badge absolute -right-xxs -bottom-xxs grid h-avatar-badge min-w-avatar-badge place-items-center rounded-full bg-surface px-xxs"
    >
      {mark.stop ? <StopSign className="size-mark-stop" /> : t.clientMark.letter[mark.letter]}
    </span>
  );
}
