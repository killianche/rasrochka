// Картинка товара договора: фото из магазина (photoUrl API), а нет фото —
// объёмная картинка вида товара по названию (как было). Один выбор на
// «Ждёт подтверждения», подтверждение и шапку договора.
import { ProductArt, ProductPhoto } from "@rasrochka/ui-native";
import { photoSource } from "@/photo";

/** card — 64 (плашка «Ждёт подтверждения», подтверждение), header — 88 (шапка договора). */
export function GoodsPicture({
  title,
  photoUrl,
  size,
}: {
  title: string | null;
  photoUrl: string | null | undefined;
  size: "card" | "header";
}) {
  const photo = photoSource(photoUrl);
  if (photo)
    return (
      <ProductPhoto source={photo} title={title} size={size === "header" ? "hero" : "header"} />
    );
  return <ProductArt title={title} size={size} {...(size === "header" ? { float: true } : {})} />;
}
