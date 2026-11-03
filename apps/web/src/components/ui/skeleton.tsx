// Скелетон shadcn/ui: блок surface в форме будущего содержимого.
// Пульсация выключается при уменьшении движения (app.css).
import type * as React from "react";
import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-surface", className)}
      {...props}
    />
  );
}

export { Skeleton };
