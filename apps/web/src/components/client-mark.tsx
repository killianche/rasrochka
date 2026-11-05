// «Метка клиента» (цикл 10, D-090, D-091): буква в кружке (А, Б, В, Н) цветом
// тона и ■ «Не оформлять» рядом. Не только цвет — сама буква и квадрат (WCAG
// 1.4.1). Касание, клик или наведение — короткое пояснение: что значит буква,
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
  good: "bg-tone-good-soft text-tone-good-ink ring-tone-good",
  warning: "bg-tone-warning-soft text-tone-warning-ink ring-tone-warning",
  danger: "bg-tone-danger-soft text-tone-danger-ink ring-tone-danger",
  neutral: "bg-tone-neutral-soft text-tone-neutral-ink ring-tone-neutral",
} as const;

/** «Б — бывают задержки. Сейчас просрочка 15 дн. Отметка магазина: не оформлять». */
export function markLabel(mark: Mark): string {
  const letter = M.letter[mark.letter];
  return [
    M.spoken(letter, M.name[mark.letter]),
    ...mark.reasons.slice(0, 1),
    mark.stop ? M.stop.spoken : null,
  ]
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
  const letter = M.letter[mark.letter];
  if (!interactive) {
    return (
      <span
        role="img"
        aria-label={markLabel(mark)}
        title={markLabel(mark)}
        className={cn("inline-flex shrink-0 items-center gap-xxs align-middle", className)}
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
            "relative inline-flex shrink-0 cursor-pointer items-center gap-xxs align-middle after:absolute after:-inset-sm after:content-['']",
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
          <p className="text-small-strong">{M.spoken(letter, M.name[mark.letter])}</p>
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

/** Сам знак: буква в кружке цветом тона и ■, если «Не оформлять». */
function MarkGlyph({ mark, size }: { mark: Mark; size: "sm" | "md" }) {
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex items-center justify-center rounded-full font-semibold tabular ring-1 ring-inset",
          size === "sm" ? "size-mark-sm text-caption" : "size-mark text-small-strong",
          TONE_CLASS[LETTER_TONE[mark.letter]],
        )}
      >
        {M.letter[mark.letter]}
      </span>
      {mark.stop ? (
        <span
          aria-hidden="true"
          className={cn(
            "inline-block rounded-none bg-tone-stop",
            size === "sm" ? "size-mark-stop-sm" : "size-mark-stop",
          )}
        />
      ) : null}
    </>
  );
}

/** Буква в кружке без пояснения — для фильтра и легенды (подпись — у родителя). */
export function LetterDot({ letter }: { letter: Mark["letter"] }) {
  return (
    <span
      className={cn(
        "inline-flex size-mark-sm items-center justify-center rounded-full text-caption font-semibold ring-1 ring-inset",
        TONE_CLASS[LETTER_TONE[letter]],
      )}
    >
      {M.letter[letter]}
    </span>
  );
}

/** Строка-легенда над списком: «А — легко, Б — бывают задержки…». */
export function MarkLegend({ className }: { className?: string }) {
  return (
    <p className={cn("text-small text-mute", className)}>
      <span className="sr-only">{M.legendLabel}: </span>
      {M.legend}
    </p>
  );
}
