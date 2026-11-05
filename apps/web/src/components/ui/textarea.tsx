// Многострочное поле (причина, пояснение): та же рамка и фокус, что у Input,
// высота от min-h-reason. Ошибка — aria-invalid (красная рамка).
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      rows={3}
      {...props}
      className={cn(
        "min-h-reason rounded-md border border-field-edge bg-canvas p-lg text-body text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand aria-invalid:border-danger",
        className,
      )}
    />
  );
}
