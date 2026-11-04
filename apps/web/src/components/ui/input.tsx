// Поле shadcn/ui по токенам (09 §4): высота 56, радиус 12, край 1 px field-edge
// (≥ 3:1 к фону); в фокусе край brand, при ошибке — danger.
import type * as React from "react";
import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "min-h-input w-full min-w-0 rounded-md border border-field-edge bg-canvas px-lg text-body text-ink",
        "outline-none transition-[border-color,box-shadow] duration-(--duration-press) ease-premium",
        "placeholder:text-mute",
        "focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand",
        "aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger",
        "disabled:cursor-not-allowed disabled:bg-surface disabled:text-mute",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
