// Быстрое добавление товара (11.11.2026, просьба владельца «удобнее
// добавление»): окно поверх «Товаров» — фото, название и цена, остальное —
// потом в карточке товара. «Сохранить и добавить ещё» оставляет окно открытым
// для следующего товара. Под ценой сразу «от X ₽ в месяц» по условиям
// магазина, как в полной форме. Фото уходят после создания товара по одному;
// не догрузились — товар уже есть, повторное «Сохранить» догружает остальные,
// а не создаёт второй товар. «Заполнить подробно» переносит введённое в
// полную форму (черновик на этом компьютере).
import { formatRub } from "@rasrochka/core";
import { PRODUCTS, webPath } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  invalidateProducts,
  type ProductBody,
  type ProductDto,
  rememberProduct,
  saveProduct,
  tariffsQueryOptions,
  uploadProductPhoto,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { ModalDialog } from "@/components/modal-dialog";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { FileInput, Input } from "@/components/ui/field";
import { ImagePlus, X } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { useMe } from "@/features/shell/me-context";
import { fromPayment } from "./from-payment";
import { PhotoError, type ResizedPhoto, resizePhoto } from "./photos";
import {
  draftKey,
  EMPTY_PRODUCT,
  type ProductErrors,
  parsePrice,
  productBody,
  productServerErrors,
} from "./product-form";

const Q = t.products.quickAdd;

/** Товар создан, а часть фото — нет: повторное «Сохранить» догрузит их. */
class PhotosLeft extends Error {
  override name = "PhotosLeft";
  constructor(readonly left: number) {
    super(`photos left: ${left}`);
  }
}

export function QuickAddDialog({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  onAdded: (product: ProductDto) => void;
}) {
  const queryClient = useQueryClient();
  const orgId = useMe().activeOrg?.orgId ?? "none";
  const tariffs = useQuery(tariffsQueryOptions());
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [photos, setPhotos] = useState<ResizedPhoto[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [server, setServer] = useState<ProductErrors>({});
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Товар уже создан (фото не догрузились) — повторное «Сохранить» его не дублирует.
  const created = useRef<ProductDto | null>(null);
  const photosRef = useRef(photos);
  photosRef.current = photos;

  const draft = useMemo(() => ({ ...EMPTY_PRODUCT, title, price }), [title, price]);
  const parsed = useMemo(() => productBody(draft), [draft]);
  const errors: ProductErrors = attempted ? { ...parsed.errors, ...server } : server;
  const dirty = title.trim() !== "" || price.trim() !== "" || photos.length > 0;

  const reset = () => {
    setTitle("");
    setPrice("");
    setPhotos([]);
    setAttempted(false);
    setServer({});
    setPhotoError(null);
    created.current = null;
  };

  const save = useMutation({
    mutationFn: async ({ body }: { body: ProductBody; more: boolean }) => {
      const known = created.current;
      let current = await saveProduct(known ? { id: known.id, body } : { body });
      created.current = current;
      rememberProduct(queryClient, current);
      const queue = photosRef.current;
      for (let i = 0; i < queue.length; i++) {
        try {
          current = await uploadProductPhoto(current.id, queue[i] as ResizedPhoto);
        } catch {
          throw new PhotosLeft(queue.length - i);
        }
        created.current = current;
        rememberProduct(queryClient, current);
        const left = queue.slice(i + 1);
        photosRef.current = left;
        setPhotos(left);
      }
      return current;
    },
    onSuccess: async (product, { more }) => {
      await invalidateProducts(queryClient);
      onAdded(product);
      if (more) {
        reset();
        setLastAdded(product.title);
        titleRef.current?.focus();
      } else onClose();
    },
    onError: (error) => {
      if (error instanceof ApiFailure && (error.status === 400 || error.status === 409)) {
        setServer(productServerErrors(error.details, error.message));
      }
      // Товар уже есть, а фото не дошли — список должен его показать.
      if (error instanceof PhotosLeft) void invalidateProducts(queryClient);
    },
  });

  const submit = (more: boolean) => (event?: FormEvent) => {
    event?.preventDefault();
    if (save.isPending) return;
    setAttempted(true);
    setLastAdded(null);
    if (parsed.body === null) {
      const first = parsed.errors.title ? "title" : "price";
      requestAnimationFrame(() => document.getElementById(`quick-${first}`)?.focus());
      return;
    }
    save.mutate({ body: parsed.body, more });
  };

  const addPhotos = async (list: File[]) => {
    if (list.length === 0 || photoBusy) return;
    setPhotoError(null);
    setPhotoBusy(true);
    try {
      const room = PRODUCTS.photosPerProduct - photosRef.current.length;
      const files = list.slice(0, Math.max(0, room));
      if (files.length < list.length)
        setPhotoError(t.products.editorPhotos.tooMany(PRODUCTS.photosPerProduct));
      const next: ResizedPhoto[] = [];
      for (const file of files) next.push(await resizePhoto(file));
      setPhotos((current) => [...current, ...next]);
    } catch (e) {
      setPhotoError(e instanceof PhotoError ? e.message : t.products.editorPhotos.uploadFailed);
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };
  // Снимок из буфера (Ctrl+V), пока окно открыто.
  const addRef = useRef(addPhotos);
  addRef.current = addPhotos;
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const images = [...(event.clipboardData?.files ?? [])].filter((f) =>
        f.type.startsWith("image/"),
      );
      if (images.length === 0) return;
      event.preventDefault();
      void addRef.current(images);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  const close = () => {
    if (save.isPending) return;
    if (dirty && !window.confirm(t.products.editor.leaveUnsaved)) return;
    onClose();
  };

  /** Введённое — в черновик полной формы: она откроется с ним. */
  const toFullForm = () => {
    try {
      window.localStorage.setItem(draftKey(orgId), JSON.stringify(draft));
    } catch {
      // Хранилище недоступно (частный режим) — полная форма откроется пустой.
    }
  };

  const priceKop = parsePrice(price);
  const quick = priceKop !== null && tariffs.data ? fromPayment(tariffs.data, priceKop, []) : null;
  const general =
    server._general ??
    (save.error instanceof PhotosLeft
      ? t.products.editor.photosLeft(save.error.left)
      : save.isError && Object.keys(server).length === 0
        ? failureText(save.error, 0)
        : null);

  return (
    <ModalDialog title={t.products.editor.newTitle} onClose={close}>
      {() => (
        <form className="flex flex-col gap-lg" onSubmit={submit(false)} noValidate>
          <p className="text-small text-mute">{Q.lead}</p>

          <div className="flex flex-col gap-sm">
            <span className="text-small-strong">
              {Q.photos} <span className="font-normal text-mute">· {Q.photosHint}</span>
            </span>
            <ul className="flex flex-wrap gap-sm" aria-label={t.products.editorPhotos.label}>
              {photos.map((photo, index) => (
                <li
                  key={`${index}-${photo.thumb.length}`}
                  className="relative size-photo-tile max-w-[calc(50%-var(--space-sm))] overflow-hidden rounded-md bg-surface-2"
                >
                  <img
                    src={`data:image/webp;base64,${photo.thumb}`}
                    alt={t.products.editorPhotos.alt(index + 1)}
                    className="size-full object-cover"
                  />
                  {index === 0 ? (
                    <span className="absolute top-xs left-xs rounded-full bg-surface px-sm py-xxs text-caption">
                      {t.products.editorPhotos.main}
                    </span>
                  ) : null}
                  <Button
                    variant="soft"
                    size="icon"
                    aria-label={t.products.editorPhotos.remove(index + 1)}
                    disabled={save.isPending}
                    onClick={() => setPhotos((current) => current.filter((_, i) => i !== index))}
                    className="absolute top-xs right-xs"
                  >
                    <X aria-hidden="true" />
                  </Button>
                </li>
              ))}
              {photos.length < PRODUCTS.photosPerProduct ? (
                <li className="size-photo-tile max-w-[calc(50%-var(--space-sm))]">
                  <label
                    className="flex size-full cursor-pointer flex-col items-center justify-center gap-xs rounded-md border border-dashed border-hairline bg-surface p-sm text-center hover:bg-surface-pressed has-focus-visible:ring-2 has-focus-visible:ring-brand"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void addPhotos([...e.dataTransfer.files]);
                    }}
                  >
                    {photoBusy ? (
                      <Spinner />
                    ) : (
                      <ImagePlus className="size-icon text-brand" aria-hidden="true" />
                    )}
                    <span className="text-small-strong">
                      {photoBusy ? t.products.editorPhotos.uploading : t.products.editorPhotos.add}
                    </span>
                    <FileInput
                      ref={fileRef}
                      accept="image/*"
                      multiple
                      disabled={photoBusy || save.isPending}
                      onChange={(e) => void addPhotos([...(e.target.files ?? [])])}
                    />
                  </label>
                </li>
              ) : null}
            </ul>
            {photoError ? <FormAlert>{photoError}</FormAlert> : null}
          </div>

          <div className="flex flex-col gap-sm">
            <Label htmlFor="quick-title">{t.common.fields.name}</Label>
            <Input
              ref={titleRef}
              id="quick-title"
              autoFocus
              value={title}
              maxLength={PRODUCTS.titleMax}
              onChange={(e) => {
                setTitle(e.target.value);
                setServer({});
              }}
              aria-invalid={errors.title ? true : undefined}
              aria-describedby="quick-title-message"
              aria-required
            />
            <div id="quick-title-message">
              {errors.title ? (
                <FormAlert live={false}>{errors.title}</FormAlert>
              ) : (
                <p className="text-small text-mute">{t.products.editor.titleHint}</p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-sm">
            <Label htmlFor="quick-price">{t.products.editor.priceLabel}</Label>
            <Input
              id="quick-price"
              inputMode="numeric"
              value={price}
              onChange={(e) => {
                setPrice(e.target.value);
                setServer({});
              }}
              aria-invalid={errors.price ? true : undefined}
              aria-describedby="quick-price-message"
              aria-required
              className="tabular"
            />
            <div id="quick-price-message">
              {errors.price ? (
                <FormAlert live={false}>{errors.price}</FormAlert>
              ) : (
                <p className="text-small text-mute tabular">
                  {quick
                    ? Q.priceQuick(
                        formatRub(quick.quote.regular),
                        t.domain.installment.months(quick.quote.termMonths),
                      )
                    : t.products.editor.priceHint}
                </p>
              )}
            </div>
          </div>

          {general ? (
            <FormAlert>{general}</FormAlert>
          ) : attempted && parsed.body === null ? (
            <FormAlert>{t.products.editor.checkFields}</FormAlert>
          ) : lastAdded ? (
            <FormAlert tone="info">{Q.added(lastAdded)}</FormAlert>
          ) : null}

          <div className="flex flex-wrap items-center gap-sm">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? <Spinner /> : null}
              {save.isPending ? t.products.editor.saving : t.common.save}
            </Button>
            <Button variant="soft" disabled={save.isPending} onClick={() => submit(true)()}>
              {Q.saveAndMore}
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-sm border-t border-hairline pt-sm">
            {/* Фото в черновик не переносятся — ссылка только без них. */}
            {photos.length === 0 && created.current === null ? (
              <Link
                to={webPath("product-new")}
                onClick={toFullForm}
                className="flex min-h-touch w-fit items-center text-small text-brand underline-offset-4 hover:underline"
              >
                {Q.allFields}
              </Link>
            ) : (
              <span />
            )}
            <Button variant="ghost" size="sm" disabled={save.isPending} onClick={close}>
              {t.common.cancel}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
