// Товар в вебе — один вид на все экраны (11.11.2026, просьба владельца:
// «правка одного окна должна менять все похожие окна»). Здесь:
//   ProductPhoto — квадратное фото товара или аккуратная заглушка;
//   ProductThumb — маленькое фото строки;
//   productTags  — метки товара («Скрыт», «Под заказ», «В архиве», «Без фото»);
//   ProductCard  — карточка сетки «Товаров», как витрина Ozon;
//   ProductLine  — строка товара: список «Товаров» и выбор товара в
//                  калькуляторе и новом договоре (calculator/fields.tsx).
// Цена и «от X ₽/мес» сюда приходят готовыми строками или узлами: считает
// экран (условия магазина), а вид — один.
import { goodsArt } from "@rasrochka/illustrations";
import { t } from "@rasrochka/texts";
import type { ReactNode } from "react";
import { fileUrl, type ProductDto } from "@/api/adapter";
import { Illustration } from "@/components/illustration";
import { cn } from "@/lib/utils";
import { ImagePlus } from "./icons";
import { Tag } from "./tag";

/** Что нужно, чтобы показать товар: и полный ProductDto, и его часть. */
export type ProductLook = Pick<ProductDto, "title" | "photos"> &
  Partial<Pick<ProductDto, "status" | "archived" | "stockStatus" | "sku" | "moderation">>;

/** Метки товара словами — одни и те же в карточке и в строке. */
export function productTags(product: ProductLook, { noPhoto = false } = {}): string[] {
  const tags: string[] = [];
  if (product.archived) tags.push(t.products.list.archivedBadge);
  else if (product.status === "hidden") tags.push(t.products.list.hiddenBadge);
  if (!product.archived && product.moderation?.status === "rejected") {
    tags.push(t.products.list.rejectedBadge);
  }
  if (product.stockStatus === "on_order") tags.push(t.products.stock.onOrder);
  if (product.stockStatus === "out") tags.push(t.products.stock.out);
  if (noPhoto && product.photos.length === 0) tags.push(t.products.card.noPhoto);
  return tags;
}

/** Маленькое фото строки (48): снимок или картинка вида товара. */
export function ProductThumb({ product, className }: { product: ProductLook; className?: string }) {
  const photo = product.photos[0];
  return (
    <span
      className={cn(
        "grid size-product-thumb shrink-0 place-items-center overflow-hidden rounded-md bg-surface-2",
        className,
      )}
    >
      {photo ? (
        <img
          src={fileUrl(photo.thumbUrl)}
          alt=""
          width={48}
          height={48}
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
      ) : (
        <Illustration name={goodsArt(product.title)} size="sm" className="scale-80" />
      )}
    </span>
  );
}

/**
 * Квадратное фото карточки. Малое (320) или основное — выбирает браузер по
 * ширине колонки. Нет фото — картинка вида товара и подпись: тем, кто меняет
 * товары, — призыв «Добавить фото», остальным — «Без фото».
 */
export function ProductPhoto({
  product,
  canAddPhoto = false,
  className,
}: {
  product: ProductLook;
  canAddPhoto?: boolean;
  className?: string;
}) {
  const photo = product.photos[0];
  return (
    <span
      className={cn(
        "relative grid aspect-square w-full place-items-center overflow-hidden bg-surface-2",
        className,
      )}
    >
      {photo ? (
        <img
          src={fileUrl(photo.thumbUrl)}
          srcSet={`${fileUrl(photo.thumbUrl)} 320w, ${fileUrl(photo.url)} 1600w`}
          sizes="(min-width: 40rem) 13rem, 50vw"
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
      ) : (
        <span className="flex flex-col items-center gap-sm p-md text-center">
          <Illustration name={goodsArt(product.title)} size="md" className="opacity-80" />
          {canAddPhoto ? (
            <span className="inline-flex items-center gap-xs rounded-full bg-surface px-md py-xxs text-caption text-brand shadow-raised">
              <ImagePlus className="size-icon-sm" aria-hidden="true" />
              {t.products.card.addPhoto}
            </span>
          ) : (
            <span className="text-caption text-mute">{t.products.card.noPhoto}</span>
          )}
        </span>
      )}
    </span>
  );
}

/**
 * Карточка товара в сетке: фото квадратом, метки поверх фото, название в две
 * строки, крупно «от X ₽/мес», под ним срок, взнос и наценка (D-054), цена —
 * тише. Вся карточка — одна цель (`main`, растянутая ссылка или подпись
 * флажка); флажок выбора и цена — поверх неё, свои нажатия. Подъём при
 * наведении — у самой карточки, появление ступенькой — у ячейки сетки.
 */
export function ProductCard({
  product,
  main,
  monthly,
  terms,
  price,
  select,
  selected = false,
  canAddPhoto = false,
}: {
  product: ProductLook;
  /** Название товара — ссылкой или подписью; растягивается на всю карточку. */
  main: (className: string) => ReactNode;
  /** «от 4 000 ₽/мес» или пояснение, почему платежа нет. */
  monthly: { text: string; strong: boolean };
  /** «12 мес. · взнос … · наценка …». */
  terms?: string | null;
  /** Цена: текст или кнопка правки. */
  price: ReactNode;
  /** Флажок выбора — в углу фото. */
  select?: ReactNode;
  selected?: boolean;
  canAddPhoto?: boolean;
}) {
  const tags = productTags(product);
  return (
    <article
      className={cn(
        "lift group relative flex h-full flex-col overflow-hidden card",
        // Рамка выбора и фокуса — outline: тень карточки (box-shadow) остаётся своей.
        "outline-brand has-[.product-main:focus-visible]:outline-2",
        selected && "outline-2",
      )}
    >
      <ProductPhoto product={product} canAddPhoto={canAddPhoto} />
      {tags.length > 0 ? (
        <span className="pointer-events-none absolute top-sm left-sm flex max-w-[calc(100%-var(--spacing-touch)-var(--space-sm))] flex-wrap gap-xxs">
          {tags.map((tag) => (
            <Tag key={tag} tone="mute" className="bg-surface shadow-raised">
              {tag}
            </Tag>
          ))}
        </span>
      ) : null}
      {select ? <span className="absolute top-xs right-xs z-10">{select}</span> : null}
      <span className="flex flex-1 flex-col gap-xxs p-md">
        {main(
          "product-main line-clamp-2 text-body-strong wrap-anywhere outline-none after:absolute after:inset-0",
        )}
        <span
          className={cn(
            "mt-xs tabular",
            monthly.strong ? "text-heading text-ink" : "text-small text-mute",
          )}
        >
          {monthly.text}
        </span>
        {terms ? <span className="text-caption text-mute tabular">{terms}</span> : null}
        <span className="relative z-10 mt-auto pt-xs">{price}</span>
      </span>
    </article>
  );
}

/**
 * Строка товара: фото, название в две строки, под ним тихая строка (артикул,
 * цена, метки). Без обёртки: кнопку или ссылку вокруг ставит экран.
 */
export function ProductLine({
  product,
  sub,
  className,
}: {
  product: ProductLook;
  /** Тихая строка под названием; по умолчанию — артикул и метки. */
  sub?: ReactNode;
  className?: string;
}) {
  const tags = productTags(product);
  return (
    <span className={cn("flex min-w-0 flex-1 items-center gap-md", className)}>
      <ProductThumb product={product} />
      <span className="flex min-w-0 flex-1 flex-col">
        {/* Две строки, а не одна: на телефоне «Наушники Ар…» не узнать. */}
        <span className="line-clamp-2 text-body-strong wrap-anywhere">{product.title}</span>
        <span className="flex min-w-0 items-center gap-x-sm overflow-hidden whitespace-nowrap text-small text-mute">
          {sub ??
            (product.sku ? (
              <span className="truncate tabular">
                {t.common.fields.skuShort} {product.sku}
              </span>
            ) : null)}
          {tags.map((tag) => (
            <Tag key={tag} tone="mute" className="shrink-0 px-sm">
              {tag}
            </Tag>
          ))}
        </span>
      </span>
    </span>
  );
}
