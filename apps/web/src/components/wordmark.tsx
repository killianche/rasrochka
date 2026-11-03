// Название продукта текстом: знак и имя бренда — решение владельца (D-001).
import { cn } from "@/lib/utils";

export function Wordmark({ className }: { className?: string }) {
  return <span className={cn("text-heading text-ink", className)}>Рассрочка</span>;
}
