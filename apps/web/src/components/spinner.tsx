// Индикатор ожидания внутри кнопки.
import { LoaderCircle } from "@/components/ui/icons";

export function Spinner() {
  return <LoaderCircle className="animate-spin" aria-hidden="true" />;
}
