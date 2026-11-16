// Стопка карточек кабинета (этап 3 переноса «Ночного сейфа», D-144; макет
// docs/prototype/redesign-20261115/ux2/smes, стили — smes-src/build.mjs .stack,
// .scard). Карточки идут одна за другой и наезжают, как в Apple Wallet: у
// свёрнутой видна шапка в две строки — имя и сумма; товар (или обещание) и
// подпись к сумме. Раскрыта одна — по умолчанию последняя; нажатие на шапку
// раскрывает эту карточку, остальные сворачиваются.
//
// Шапка — кнопка с aria-expanded и aria-controls; закрытое тело недоступно ни
// фокусу, ни диктору (inert). Следующая карточка ложится только на нижний запас
// предыдущей (--stack-lip, utility stack-card в app.css), поэтому текст шапки не
// прячется на любом кегле: длинное имя переносится, сумма уходит строкой ниже.
// Раскрытие — высотой тела (grid 0fr → 1fr); при уменьшении движения — сразу
// (общее правило prefers-reduced-motion в app.css).
// Цвет — по состоянию, только токенами stack-* (data-tone), во всех трёх темах.
// Разбор 5б: у раскрытой карточки с nameLink шапка — не кнопка, а имя-ссылка в
// карточку покупателя (отдельной ссылки «К покупателю» больше нет); open="none" —
// все свёрнуты (стопка «В графике»: раскрытая карточка доставалась случайному человеку).
import { type ReactNode, useId, useState } from "react";
import { cn } from "@/lib/utils";

/** Состояние карточки → подложка: просрочка, график по разделу товара, ждёт подписи, закрыт. */
export type StackTone = "late" | "blue" | "green" | "violet" | "pending" | "closed";

const HUES = ["blue", "green", "violet"] as const satisfies readonly StackTone[];

/**
 * Раздел каталога (корень дерева, packages/contracts goods.section) → цвет
 * карточки «в графике»: телефоны, ноутбуки, ТВ — синие, мебель — зелёная,
 * техника и прочее — фиолетовые (как в макете).
 */
const SECTION_HUE: Readonly<Record<string, (typeof HUES)[number]>> = {
  phones: "blue",
  computers: "blue",
  "tv-audio": "blue",
  furniture: "green",
  appliances: "violet",
  auto: "violet",
  other: "violet",
};

/** Цвет карточки «в графике»: по разделу товара; раздела нет — по номеру договора. */
export function hueOf(section: string | null | undefined, number: string): StackTone {
  if (section && section in SECTION_HUE) return SECTION_HUE[section] as StackTone;
  let h = 0;
  for (const ch of number) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return HUES[h % HUES.length] as StackTone;
}

export interface StackCard {
  id: string;
  tone: StackTone;
  /** Шапка, первая строка слева: имя. */
  title: string;
  /** Первая строка справа у свёрнутой: сумма со словом-подписью. */
  amount?: ReactNode;
  /** Вторая строка слева: товар или обещание. */
  sub?: ReactNode;
  /** Вторая строка справа у свёрнутой: подпись к сумме, дни. */
  note?: ReactNode;
  /** Первая строка справа у раскрытой (сумма — крупно в теле): чип «40 дн.». */
  openAside?: ReactNode;
  /** Подпись шапки для диктора, если текста шапки мало (имя без суммы). */
  label?: string;
  /** Тело раскрытой карточки: крупная сумма, действия. */
  body: ReactNode;
  /** Имя раскрытой карточки — ссылкой (страница рисует Link): имя и его классы. */
  nameLink?: (name: ReactNode, className: string) => ReactNode;
}

export function CardStack({
  cards,
  label,
  open: initial = "last",
  className,
}: {
  cards: readonly StackCard[];
  /** Название списка для диктора: «Просрочено». */
  label: string;
  /** Что раскрыто, пока не нажали: последняя (по умолчанию) или ничего. */
  open?: "last" | "none";
  className?: string;
}) {
  const id = useId();
  const [picked, setPicked] = useState<string | null>(null);
  // Раскрыта выбранная; её нет (обновился список) — последняя (или ничего).
  const openId =
    picked !== null && cards.some((c) => c.id === picked)
      ? picked
      : initial === "last"
        ? (cards.at(-1)?.id ?? null)
        : null;
  return (
    <ul aria-label={label} className={cn("flex flex-col", className)}>
      {cards.map((card, i) => {
        const open = card.id === openId;
        const bodyId = `${id}-${i}`;
        return (
          <li key={card.id} data-tone={card.tone} data-open={open} className="stack-card">
            {open && card.nameLink ? (
              <div className="flex min-w-0 flex-col gap-xxs px-lg pt-md pb-sm">
                <span className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-md gap-y-xxs">
                  {card.nameLink(
                    card.title,
                    "flex-1 wrap-break-word rounded-md text-heading text-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand",
                  )}
                  {card.openAside}
                </span>
                {card.sub !== undefined ? (
                  <span className="min-w-0 wrap-break-word text-small text-mute">{card.sub}</span>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={bodyId}
                {...(card.label ? { "aria-label": card.label } : {})}
                // Шапка свёрнутой — пара «сумма и подпись к ней» (две строки справа):
                // проверка «у каждой суммы есть подпись» ищет её по data-money.
                {...(card.amount !== undefined ? { "data-money": "" } : {})}
                onClick={() => setPicked(card.id)}
                className="flex w-full min-w-0 cursor-pointer flex-col gap-xxs rounded-lg px-lg pt-md pb-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset"
              >
                <span className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-md gap-y-xxs">
                  {/* Без min-w-0: имя сжимается до самого длинного слова, дальше сумма
                      уходит строкой ниже — слова не рвутся посередине на крупном шрифте. */}
                  <span
                    className={cn(
                      "flex-1 wrap-break-word text-ink",
                      open ? "text-heading" : "text-body-strong",
                    )}
                  >
                    {card.title}
                  </span>
                  {open ? card.openAside : card.amount}
                </span>
                {card.sub !== undefined || (!open && card.note !== undefined) ? (
                  <span className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-md gap-y-xxs text-small text-mute">
                    <span className={cn("min-w-0 flex-1", open ? "wrap-break-word" : "truncate")}>
                      {card.sub}
                    </span>
                    {open ? null : card.note}
                  </span>
                ) : null}
              </button>
            )}
            <div
              id={bodyId}
              className={cn(
                "grid transition-[grid-template-rows] duration-(--duration-rise) ease-premium",
                open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
              )}
            >
              <div className="min-h-0 overflow-hidden" inert={!open}>
                <div className="flex flex-col gap-md px-lg pt-xs pb-lg">{card.body}</div>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
