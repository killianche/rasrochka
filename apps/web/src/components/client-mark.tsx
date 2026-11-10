// «Метка клиента» (цикл 10, D-090, D-091): с 10.11.2026 — не буква в кружке,
// а слово в пилюле цветом тона («Платит вовремя», «Бывают задержки»…) и
// пилюля «■ Не оформлять» рядом: буквы владельцу приходилось расшифровывать.
// Не только цвет — слово (WCAG 1.4.1). Касание, клик или наведение — короткое пояснение: что значит буква,
// почему она такая, кто и почему отметил «Не оформлять». Один компонент на все
// экраны кабинета: списки клиентов и договоров, «Сегодня», поиск, карточки,
// оформление договора. Правило буквы — packages/core (clientLetter), цвета —
// тона packages/tokens, подписи — t.clientMark.
import { LETTER_TONE } from "@rasrochka/core";
import { formatDate, t } from "@rasrochka/texts";
import { Popover } from "radix-ui";
import { useRef, useState } from "react";
import type { ClientMark as Mark } from "@/api/adapter";
import { cn } from "@/lib/utils";

const M = t.clientMark;

/** Классы тона (Tailwind видит их целиком — без склейки строк). */
const TONE_CLASS = {
  good: "bg-tone-good-soft text-tone-good-ink",
  warning: "bg-tone-warning-soft text-tone-warning-ink",
  danger: "bg-tone-danger-soft text-tone-danger-ink",
  // Нейтральная заливка почти как фон строки — контур, чтобы пилюля читалась.
  neutral: "bg-tone-neutral-soft text-tone-neutral-ink ring-1 ring-inset ring-hairline",
} as const;
const DOT_CLASS = {
  good: "bg-tone-good",
  warning: "bg-tone-warning",
  danger: "bg-tone-danger",
  neutral: "bg-tone-neutral",
} as const;

/** «Бывают задержки. Сейчас просрочка 15 дн. Отметка магазина: не оформлять». */
export function markLabel(mark: Mark): string {
  return [M.short[mark.letter], ...mark.reasons.slice(0, 1), mark.stop ? M.stop.spoken : null]
    .filter(Boolean)
    .join(". ");
}

export function ClientMark({
  mark,
  size = "md",
  className,
  interactive = true,
}: {
  mark: Mark;
  /** sm — в плотных строках списка; md — рядом с заголовком карточки. */
  size?: "sm" | "md";
  className?: string;
  /** false — внутри другой кнопки (выбор клиента): только знак с подписью для диктора. */
  interactive?: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Открыли наведением — первый клик не закрывает (иначе мышью не прочитать).
  const byHover = useRef(false);
  if (!interactive) {
    return (
      <span
        role="img"
        aria-label={markLabel(mark)}
        title={markLabel(mark)}
        className={cn(
          "inline-flex max-w-full flex-wrap items-center gap-xxs align-middle",
          className,
        )}
      >
        <MarkGlyph mark={mark} size={size} />
      </span>
    );
  }
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={markLabel(mark)}
          data-client-mark={mark.letter}
          // Наведение мышью тоже открывает пояснение; касание и клавиатура — как кнопка.
          onPointerEnter={(e) => {
            if (e.pointerType !== "mouse" || open) return;
            byHover.current = true;
            setOpen(true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType !== "mouse" || !byHover.current) return;
            byHover.current = false;
            setOpen(false);
          }}
          onClick={(e) => {
            if (!byHover.current) return;
            byHover.current = false;
            e.preventDefault();
          }}
          className={cn(
            // Цель нажатия ≥ 44: сам знак маленький, область — шире (after).
            "relative inline-flex max-w-full cursor-pointer flex-wrap items-center gap-xxs align-middle after:absolute after:-inset-sm after:content-['']",
            className,
          )}
        >
          <MarkGlyph mark={mark} size={size} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="z-50 flex max-w-mark-popover flex-col gap-xs rounded-md bg-sheet p-md text-small text-ink shadow-(--sheet-depth) ring-1 ring-hairline"
        >
          <p className="text-small-strong">{M.short[mark.letter]}</p>
          {mark.reasons.length > 0 ? (
            <ul className="flex flex-col gap-xxs text-mute">
              {mark.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          ) : null}
          {mark.stop ? (
            <div className="mt-xxs flex flex-col gap-xxs border-t border-hairline pt-xs">
              <p className="flex items-center gap-xs text-small-strong">
                <span
                  aria-hidden="true"
                  className="inline-block size-mark-stop-sm rounded-none bg-tone-stop"
                />
                {M.stop.mark}: {M.stop.reasons[mark.stop.reason]}
              </p>
              {mark.stop.comment ? <p className="text-mute">{mark.stop.comment}</p> : null}
              <p className="text-caption text-mute">
                {M.stop.since(mark.stop.setByName ?? "—", formatDate(mark.stop.setAt))}
              </p>
            </div>
          ) : null}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Сам знак: слово в пилюле цветом тона и «■ Не оформлять», если отмечено. */
function MarkGlyph({ mark, size }: { mark: Mark; size: "sm" | "md" }) {
  return (
    <>
      <MarkPill letter={mark.letter} size={size} />
      {mark.stop ? (
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex items-center gap-xxs rounded-full bg-tone-danger-soft px-sm text-tone-danger-ink",
            size === "sm" ? "min-h-mark-sm text-caption" : "min-h-mark text-small-strong",
          )}
        >
          <span className="inline-block size-mark-stop-sm shrink-0 rounded-none bg-tone-stop" />
          {M.stop.mark}
        </span>
      ) : null}
    </>
  );
}

/** Пилюля «● Платит вовремя»: точка и слово цветом тона. */
function MarkPill({ letter, size = "sm" }: { letter: Mark["letter"]; size?: "sm" | "md" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex items-center gap-xxs rounded-full px-sm",
        size === "sm" ? "min-h-mark-sm text-caption" : "min-h-mark text-small-strong",
        TONE_CLASS[LETTER_TONE[letter]],
      )}
    >
      <MarkDot letter={letter} />
      {M.short[letter]}
    </span>
  );
}

/** Точка цветом тона метки (рядом всегда слово). */
export function MarkDot({ letter, large = false }: { letter: Mark["letter"]; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block shrink-0 rounded-full",
        large ? "size-dot-sm" : "size-dot-legend",
        DOT_CLASS[LETTER_TONE[letter]],
      )}
    />
  );
}

/** Метка без пояснения — для фильтра: «● Платит вовремя» (пилюля — у фильтра). */
export function LetterDot({ letter }: { letter: Mark["letter"] }) {
  return (
    <span className="inline-flex items-center gap-xxs">
      <MarkDot letter={letter} />
      {M.short[letter]}
    </span>
  );
}
