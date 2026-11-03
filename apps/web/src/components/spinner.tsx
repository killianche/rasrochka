// Индикатор ожидания внутри кнопки.
import { LoaderCircle } from "lucide-react";

export function Spinner() {
  return <LoaderCircle className="animate-spin" aria-hidden="true" />;
}
