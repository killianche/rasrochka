// Кнопка shadcn/ui на токенах «Строгий» (09 §4): главная — 48, радиус control 8,
// цвет brand; вторичная — контурная (край outline, фон surface); мягкая — с волоском hairline. Нажатие — сжатие 0,97 за 120 мс и цвет нажатия.
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  [
    // Подпись переносится, кнопка не шире экрана: при тексте 200 % «Выгрузить за
    // месяц» больше не раздвигает телефон вбок (разбор цикла 12, Б-1).
    "inline-flex max-w-full cursor-pointer items-center justify-center gap-sm rounded-control text-center",
    "whitespace-normal py-xs",
    "text-body-strong select-none",
    "transition-[transform,background-color,color] duration-(--duration-press) ease-premium",
    "active:scale-(--press-scale)",
    "disabled:pointer-events-none disabled:bg-surface-2 disabled:text-mute",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-icon-md",
  ],
  {
    variants: {
      variant: {
        // Контур и тень кнопки — если их задаёт тема (в «Строгом» обе нулевые).
        primary:
          "bg-brand text-on-brand shadow-button ring-(length:--control-edge-width) ring-line ring-inset hover:bg-brand-pressed active:bg-brand-pressed disabled:shadow-none disabled:ring-0",
        outline:
          "border border-outline bg-surface text-ink hover:bg-surface-2 active:bg-surface-pressed",
        // «Строгий»: тихая кнопка — волосок hairline вместо тени.
        soft: "bg-surface text-ink ring-1 ring-hairline ring-inset hover:bg-surface-2 active:bg-surface-pressed",
        ghost: "bg-transparent text-ink hover:bg-surface-2 active:bg-surface-pressed",
        /** Необратимое для другого человека (заблокировать магазин): пара danger-soft / danger-ink. */
        danger: "bg-danger-soft text-danger-ink hover:opacity-90 active:opacity-80",
        /** Главное действие на карточке долга (danger-soft): «Принять платёж» красным. */
        alert: "bg-danger-ink text-on-brand hover:opacity-90 active:opacity-80",
        link: "h-auto rounded-sm px-0 text-brand underline-offset-4 hover:underline active:scale-100",
      },
      size: {
        default: "min-h-button px-xl",
        sm: "min-h-touch px-lg text-small-strong",
        icon: "size-touch shrink-0 py-0",
      },
    },
    // Ссылка — текст: длинная переносится, а не раздвигает экран телефона.
    compoundVariants: [
      { variant: "link", className: "min-h-0 h-auto whitespace-normal px-0 text-left" },
    ],
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "primary",
  size = "default",
  asChild = false,
  type = "button",
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...(asChild ? {} : { type })}
      {...props}
    />
  );
}

export { Button, buttonVariants };
