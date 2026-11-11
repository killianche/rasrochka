// Фото товара: API отдаёт подписанную ссылку от своего корня («/v1/files/…»,
// до конца следующего часа) — картинке нужен полный адрес API.
import type { ImageSource } from "expo-image";
import { apiBaseUrl } from "@/api/session";

export function photoSource(url: string | null | undefined): ImageSource | null {
  return url ? { uri: `${apiBaseUrl()}${url}` } : null;
}
