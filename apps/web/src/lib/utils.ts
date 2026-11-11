import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge должен знать наши кегли-токены: иначе «text-body» и «text-ink»
// он считает одной группой (цвет текста) и выбрасывает одну из них.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "display",
            "title",
            "heading",
            "body-strong",
            "body",
            "small",
            "small-strong",
            "caption",
            "stat",
            "label",
            // Кегль поля формы (09 §4.1, --field-font-size).
            "field",
          ],
        },
      ],
    },
  },
});

/** Склейка классов с разрешением конфликтов Tailwind (как в shadcn/ui). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
