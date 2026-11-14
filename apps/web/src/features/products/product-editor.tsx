// Товар — добавить, изменить или посмотреть (этап 2, раскадровка
// prototype/catalog/product). Порядок — как думает продавец (research/05 §7):
// название → цена (под ней сразу «от X ₽ в месяц») → фото → наличие →
// необязательное. Справа — мини-калькулятор по условиям магазина, подходящим
// по цене (D-053, D-054). Одно главное действие — «Сохранить». Введённое не
// теряется: ошибка оставляет форму, черновик нового товара хранится на этом
// компьютере, уход с несохранённым — после вопроса. Кассир и наблюдатель
// видят карточку без правки. Характеристики — строки «название — значение»
// с подсказками названий по разделу товара. Раздел витрины (D-110) — выбор
// листа дерева или «Подобрать сам» (база подбирает по названию).

import { formatRub, quoteAllTerms, tariffFromKop } from "@rasrochka/core";
import { PRODUCTS, webPath } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useRoleCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  fileUrl,
  invalidateProducts,
  type ProductCategory,
  type ProductDto,
  productCategoriesQueryOptions,
  productQueryOptions,
  rememberProduct,
  removeProductPhoto,
  reorderProductPhotos,
  saveProduct,
  setProductArchived,
  type TariffDto,
  tariffsQueryOptions,
  uploadProductPhoto,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { Button } from "@/components/ui/button";
import {
  Checkbox,
  FileInput,
  FormFooter,
  Input,
  Radio,
  Select,
  Textarea,
} from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { ArrowLeft, ArrowRight, ImagePlus, Plus, Trash2 } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { NoAccess } from "@/features/sections/no-access";
import { useMe } from "@/features/shell/me-context";
import { applicableTariffs, fromPayment } from "./from-payment";
import { PhoneQrButton } from "./phone-qr";
import { PhotoError, type ResizedPhoto, resizePhoto } from "./photos";
import {
  type AttributeErrors,
  type AttributeRow,
  attributeKey,
  attributeRow,
  draftFromDto,
  draftKey,
  EMPTY_PRODUCT,
  type ProductDraft,
  type ProductErrors,
  parsePrice,
  productBody,
  productServerErrors,
} from "./product-form";
import { STOCK_OPTIONS, useCanEditProducts } from "./shared";

const PRODUCTS_PATH: string = webPath("products");
const CALCULATOR_PATH: string = webPath("calculator");

/** Товар сохранён, а часть фото — нет: повторное «Сохранить» догрузит их. */
class PhotosLeft extends Error {
  override name = "PhotosLeft";
  constructor(readonly left: number) {
    super(`photos left: ${left}`);
  }
}

export function ProductEditorPage({ id }: { id?: string }) {
  const canEdit = useCanEditProducts();
  if (id !== undefined) return <ExistingProduct id={id} readOnly={!canEdit} />;
  if (!canEdit) {
    return <NoAccess section={sectionById("products")} reason={t.products.editor.noAccess} />;
  }
  return <NewProduct />;
}

// ------------------------------------------------------------------ черновик

function readDraft(key: string): ProductDraft | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return null;
    return { ...EMPTY_PRODUCT, ...(JSON.parse(raw) as Partial<ProductDraft>) };
  } catch {
    return null;
  }
}

function NewProduct() {
  const orgId = useMe().activeOrg?.orgId ?? "none";
  const key = draftKey(orgId);
  const [restored] = useState(() => readDraft(key));
  return (
    <ProductEditor initial={restored ?? EMPTY_PRODUCT} draft={{ key, restored: !!restored }} />
  );
}

function ExistingProduct({ id, readOnly }: { id: string; readOnly: boolean }) {
  const product = useQuery(productQueryOptions(id));
  // Устаревшая карточка (товар меняли в списке) — сначала свежая с сервера,
  // иначе сохранение затёрло бы ту правку. Открылась — дальше не прячем.
  const fresh = product.data !== undefined && (product.isFetchedAfterMount || !product.isStale);
  const [shown, setShown] = useState(false);
  if (fresh && !shown) setShown(true);
  const initial = useMemo(
    () => (product.data === undefined ? null : draftFromDto(product.data)),
    [product.data],
  );
  if ((fresh || shown) && product.data !== undefined && initial !== null) {
    // Кассир и наблюдатель товар не меняют: им нужна карточка, а не серая форма.
    if (readOnly) return <ProductView product={product.data} />;
    return (
      <ProductEditor
        key={product.data.id}
        saved={product.data}
        initial={initial}
        readOnly={readOnly}
      />
    );
  }
  if (product.isError && product.data === undefined) {
    return (
      <ErrorState
        error={product.error}
        onRetry={() => void product.refetch()}
        retrying={product.isFetching}
      />
    );
  }
  return <PageSkeleton />;
}

// ------------------------------------------------------------------ просмотр

/**
 * Карточка для тех, кто товар не меняет (кассир, наблюдатель): фото, цена и
 * платёж по срокам — сверху, без полей ввода и подсказок «как заполнить».
 */
function ProductView({ product }: { product: ProductDto }) {
  const tariffs = useQuery(tariffsQueryOptions());
  const stock = STOCK_OPTIONS.find((o) => o.value === product.stockStatus)?.label;
  const facts: Array<[string, string]> = [
    [t.products.editor.stock, stock ?? ""],
    [t.common.fields.sku, product.sku ?? ""],
    [t.common.fields.barcode, product.barcode ?? ""],
  ];
  return (
    <div className="flex flex-col gap-xl">
      <div className="flex flex-col gap-xxs">
        <Link
          to={webPath("products") as string}
          className="flex min-h-touch w-fit items-center gap-xs text-small text-mute hover:text-ink"
        >
          <ArrowLeft className="size-icon-sm" aria-hidden="true" />
          {t.sections.products.title}
        </Link>
        <h1 className="text-title">{product.title}</h1>
        <p className="text-heading tabular">{formatRub(BigInt(product.priceKop))}</p>
        {product.archived ? (
          <p className="text-small text-mute">{t.products.editor.archived}</p>
        ) : product.status === "hidden" ? (
          <p className="text-small text-mute">{t.products.editor.hidden}</p>
        ) : null}
      </div>
      <div className="grid items-start gap-xl lg:grid-cols-[minmax(0,1fr)_minmax(var(--spacing-editor-side-min),var(--spacing-editor-side-max))]">
        <div className="flex min-w-0 flex-col gap-lg">
          {product.photos.length > 0 ? (
            <ul className="flex gap-sm overflow-x-auto" aria-label={t.products.editor.photosLabel}>
              {product.photos.map((photo, index) => (
                <li key={photo.fileId} className="shrink-0">
                  <img
                    src={fileUrl(index === 0 ? photo.url : photo.thumbUrl)}
                    alt={index === 0 ? product.title : ""}
                    className={`card object-contain ${index === 0 ? "size-product-photo-main" : "size-product-photo-thumb"}`}
                  />
                </li>
              ))}
            </ul>
          ) : null}
          <MiniCalculator
            priceKop={product.priceKop}
            enabled={product.installmentEnabled}
            tariffs={tariffs.data}
            tariffsError={tariffs.isError}
            onRetry={() => void tariffs.refetch()}
            productTariffIds={product.tariffIds}
            productId={product.id}
          />
        </div>
        <Card title={t.products.editor.about}>
          <dl className="flex flex-col">
            {facts
              .filter(([, value]) => value !== "")
              .map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-baseline justify-between gap-lg border-t border-hairline py-sm first:border-t-0"
                >
                  <dt className="text-small text-mute">{label}</dt>
                  <dd className="text-body tabular">{value}</dd>
                </div>
              ))}
          </dl>
          {product.description ? (
            <p className="text-body whitespace-pre-line">{product.description}</p>
          ) : null}
          {product.attributes.length > 0 ? (
            <div className="flex flex-col gap-xs">
              <h3 className="text-body-strong">{t.products.attributes.title}</h3>
              <dl className="flex flex-col">
                {product.attributes.map((a, i) => (
                  <div
                    key={i}
                    className="flex items-baseline justify-between gap-lg border-t border-hairline py-sm first:border-t-0"
                  >
                    <dt className="text-small text-mute">{a.name}</dt>
                    <dd className="text-body">{a.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
          <p className="text-small text-mute">{t.products.editor.whoEdits}</p>
        </Card>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ форма

function ProductEditor({
  initial,
  saved,
  readOnly = false,
  draft: storedDraft,
}: {
  initial: ProductDraft;
  saved?: ProductDto;
  readOnly?: boolean;
  /** Новый товар: черновик на этом компьютере. */
  draft?: { key: string; restored: boolean };
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(initial);
  const [base] = useState(storedDraft ? EMPTY_PRODUCT : initial);
  const [restored, setRestored] = useState(storedDraft?.restored ?? false);
  const [product, setProduct] = useState<ProductDto | undefined>(saved);
  /** Фото, которых ещё нет на сервере (у нового товара — до сохранения). */
  const [queued, setQueued] = useState<ResizedPhoto[]>([]);
  const [attempted, setAttempted] = useState(false);
  const [server, setServer] = useState<ProductErrors>({});
  const tariffs = useQuery(tariffsQueryOptions());
  const categories = useQuery(productCategoriesQueryOptions());
  // Раздел для подсказок: выбранный магазином, иначе подобранный сервером.
  const categoryNow = draft.categoryId ?? (product?.categoryAuto ? product.categoryId : null);

  const changed = JSON.stringify(draft) !== JSON.stringify(base);
  const unsaved = useRef(false);
  unsaved.current = !readOnly && (changed || queued.length > 0);
  const leaving = useRef(false);
  useBlocker({
    shouldBlockFn: () =>
      !leaving.current &&
      unsaved.current &&
      !window.confirm(
        storedDraft && product === undefined
          ? t.products.editor.leaveDraft
          : t.products.editor.leaveUnsaved,
      ),
    enableBeforeUnload: () => !leaving.current && unsaved.current,
  });

  // Черновик нового товара — на этом компьютере, пока товар не создан.
  useEffect(() => {
    if (!storedDraft || product !== undefined) return;
    try {
      if (changed) window.localStorage.setItem(storedDraft.key, JSON.stringify(draft));
      else window.localStorage.removeItem(storedDraft.key);
    } catch {
      // Хранилище браузера недоступно (частный режим) — работаем без черновика.
    }
  }, [storedDraft, product, changed, draft]);
  const forgetDraft = () => {
    if (!storedDraft) return;
    try {
      window.localStorage.removeItem(storedDraft.key);
    } catch {
      // см. выше
    }
  };

  const parsed = useMemo(() => productBody(draft), [draft]);
  const errors: ProductErrors = attempted ? { ...parsed.errors, ...server } : server;
  const attributeErrors: AttributeErrors = attempted ? parsed.attributeErrors : {};
  const update = (patch: Partial<ProductDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setServer({});
    if (save.isError) save.reset();
  };

  // Последние значения — для цепочки «создать → фото по одному».
  const productRef = useRef(product);
  productRef.current = product;
  const queuedRef = useRef(queued);
  queuedRef.current = queued;

  const save = useMutation({
    mutationFn: async (body: NonNullable<typeof parsed.body>) => {
      const known = productRef.current;
      let current = await saveProduct(known ? { id: known.id, body } : { body });
      // Товар уже есть: повторное «Сохранить» (если фото не догрузились) —
      // замена полей и догрузка фото, а не второй товар.
      productRef.current = current;
      setProduct(current);
      rememberProduct(queryClient, current);
      forgetDraft();
      const photos = queuedRef.current;
      for (let i = 0; i < photos.length; i++) {
        try {
          current = await uploadProductPhoto(current.id, photos[i] as ResizedPhoto);
        } catch {
          throw new PhotosLeft(photos.length - i);
        }
        productRef.current = current;
        setProduct(current);
        setQueued(photos.slice(i + 1));
        rememberProduct(queryClient, current);
      }
      return current;
    },
    onSuccess: async () => {
      leaving.current = true;
      await invalidateProducts(queryClient);
      await navigate({ to: PRODUCTS_PATH });
    },
    onError: (error) => {
      if (error instanceof ApiFailure && (error.status === 400 || error.status === 409)) {
        setServer(productServerErrors(error.details, error.message));
      }
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (readOnly) return;
    setAttempted(true);
    if (parsed.body === null) {
      const first = Object.keys(parsed.errors)[0];
      const [badRow, bad] = Object.entries(parsed.attributeErrors)[0] ?? [];
      const target =
        first === "attributes" && badRow
          ? `product-attr-${badRow}-${bad?.name ? "name" : "value"}`
          : `product-${first}`;
      if (first) requestAnimationFrame(() => document.getElementById(target)?.focus());
      return;
    }
    save.mutate(parsed.body);
  };

  const general =
    server._general ??
    (save.error instanceof PhotosLeft
      ? t.products.editor.photosLeft(save.error.left)
      : save.isError && Object.keys(server).length === 0
        ? failureText(save.error, 0)
        : null);
  const price = parsePrice(draft.price);
  const quick =
    price !== null && draft.installmentEnabled && tariffs.data
      ? fromPayment(tariffs.data, price, product?.tariffIds)
      : null;

  return (
    <form className="flex flex-col gap-xl" onSubmit={submit} noValidate>
      <div className="rise flex flex-wrap items-end justify-between gap-md">
        <div className="flex flex-col gap-xs">
          <Link
            to={PRODUCTS_PATH}
            className="-ml-xs flex min-h-touch w-fit items-center gap-xs text-small text-mute hover:text-ink"
          >
            <ArrowLeft className="size-icon-sm" aria-hidden="true" />
            {t.sections.products.title}
          </Link>
          <h1 className="text-title">
            {product
              ? draft.title.trim() || t.products.editor.untitled
              : t.products.editor.newTitle}
          </h1>
        </div>
        {product && !readOnly ? <ArchiveButton product={product} onChange={setProduct} /> : null}
      </div>
      {product && !product.archived && product.moderation.status !== "listed" ? (
        product.moderation.status === "rejected" ? (
          <FormAlert live={false}>
            {t.products.editor.moderationRejected(product.moderation.reason)}
          </FormAlert>
        ) : (
          <FormAlert tone="info" live={false}>
            {t.products.editor.moderationPending}
          </FormAlert>
        )
      ) : null}
      {readOnly ? (
        <FormAlert tone="info">{t.products.editor.whoEdits}</FormAlert>
      ) : restored ? (
        <div className="flex flex-wrap items-center gap-md">
          <FormAlert tone="info">{t.products.editor.restored}</FormAlert>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setDraft(EMPTY_PRODUCT);
              setRestored(false);
              forgetDraft();
            }}
          >
            {t.products.editor.startOver}
          </Button>
        </div>
      ) : null}

      <div className="grid items-start gap-xl lg:grid-cols-[minmax(0,1fr)_minmax(var(--spacing-editor-side-min),var(--spacing-editor-side-max))]">
        <fieldset disabled={readOnly} className="flex min-w-0 flex-col gap-lg">
          <Card title={t.products.editor.about}>
            <Field
              id="title"
              label={t.common.fields.name}
              error={errors.title}
              hint={t.products.editor.titleHint}
            >
              <Input
                id="product-title"
                value={draft.title}
                maxLength={PRODUCTS.titleMax}
                onChange={(e) => update({ title: e.target.value })}
                aria-invalid={errors.title ? true : undefined}
                aria-describedby="product-title-message"
                aria-required
              />
            </Field>
            <Field
              id="price"
              label={t.products.editor.priceLabel}
              error={errors.price}
              hint={
                quick
                  ? t.products.editor.priceQuick(
                      formatRub(quick.quote.regular),
                      t.domain.installment.months(quick.quote.termMonths),
                    )
                  : t.products.editor.priceHint
              }
            >
              <Input
                id="product-price"
                inputMode="numeric"
                value={draft.price}
                onChange={(e) => update({ price: e.target.value })}
                aria-invalid={errors.price ? true : undefined}
                aria-describedby="product-price-message"
                aria-required
                className="tabular"
              />
            </Field>
            <CategoryField
              value={draft.categoryId}
              items={categories.data ?? []}
              loading={categories.isPending}
              failed={categories.isError}
              onRetry={() => void categories.refetch()}
              picked={product?.categoryAuto ? product.categoryId : null}
              saved={
                product && !product.categoryAuto && product.categoryId !== null
                  ? {
                      id: product.categoryId,
                      name: product.categoryName ?? "",
                      locked: product.categoryLocked,
                    }
                  : null
              }
              error={errors.categoryId}
              onChange={(categoryId) => update({ categoryId })}
            />
          </Card>
          <Card
            title={t.products.editor.photosLabel}
            text={
              product
                ? t.products.editor.photosSaved(PRODUCTS.photosPerProduct)
                : t.products.editor.photosQueued(PRODUCTS.photosPerProduct)
            }
          >
            <Photos
              product={product}
              onProduct={(next) => {
                setProduct(next);
                rememberProduct(queryClient, next);
                void invalidateProducts(queryClient);
              }}
              queued={queued}
              onQueued={setQueued}
              readOnly={readOnly}
            />
            {readOnly ? null : product ? (
              <div className="flex flex-wrap items-center gap-md">
                <PhoneQrButton
                  product={product}
                  onProduct={(next) => {
                    setProduct(next);
                    rememberProduct(queryClient, next);
                  }}
                />
                <span className="text-small text-mute">{t.products.editor.phoneHint}</span>
              </div>
            ) : (
              <p className="text-small text-mute">{t.products.editor.phoneHintNew}</p>
            )}
          </Card>
          <Card title={t.products.editor.sale}>
            <fieldset className="flex flex-col gap-sm">
              <legend className="mb-sm text-small-strong">{t.products.editor.stock}</legend>
              <div className="flex flex-wrap gap-sm">
                {STOCK_OPTIONS.map(({ value, label }) => (
                  <label
                    key={value}
                    className={`flex h-touch cursor-pointer items-center rounded-full border px-lg text-small-strong has-focus-visible:ring-2 has-focus-visible:ring-brand has-disabled:cursor-default ${
                      draft.stockStatus === value
                        ? "border-brand bg-brand-soft text-brand-soft-ink"
                        : "border-hairline bg-surface text-ink hover:bg-surface-pressed"
                    }`}
                  >
                    <Radio
                      name="stock"
                      className="sr-only"
                      checked={draft.stockStatus === value}
                      onChange={() => update({ stockStatus: value })}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <Check
              checked={draft.installmentEnabled}
              onChange={(v) => update({ installmentEnabled: v })}
            >
              {t.products.editor.installmentOn}
            </Check>
            <Check
              checked={draft.status === "active"}
              onChange={(v) => update({ status: v ? "active" : "hidden" })}
            >
              {t.products.editor.showInSale}
            </Check>
          </Card>
          <Card title={t.products.attributes.title} text={t.products.attributes.hint}>
            <Attributes
              rows={draft.attributes}
              hintsKey={rootSlug(categories.data ?? [], categoryNow)}
              error={errors.attributes}
              rowErrors={attributeErrors}
              onChange={(attributes) => update({ attributes })}
            />
          </Card>
          <Card title={t.products.editor.details} text={t.products.editor.detailsText}>
            <div className="grid gap-md sm:grid-cols-2">
              <Field
                id="sku"
                label={t.products.editor.optional(t.common.fields.sku)}
                error={errors.sku}
                hint={t.products.editor.skuHint(`${t.products.autoSkuPrefix}000124`)}
              >
                <Input
                  id="product-sku"
                  value={draft.sku}
                  maxLength={PRODUCTS.skuMax}
                  onChange={(e) => update({ sku: e.target.value })}
                  aria-invalid={errors.sku ? true : undefined}
                  aria-describedby="product-sku-message"
                />
              </Field>
              <Field
                id="barcode"
                label={t.products.editor.optional(t.common.fields.barcode)}
                error={errors.barcode}
                hint={t.products.editor.barcodeHint}
              >
                <Input
                  id="product-barcode"
                  inputMode="numeric"
                  value={draft.barcode}
                  onChange={(e) => update({ barcode: e.target.value })}
                  aria-invalid={errors.barcode ? true : undefined}
                  aria-describedby="product-barcode-message"
                  className="tabular"
                />
              </Field>
            </div>
            <Field
              id="description"
              label={t.products.editor.optional(t.products.editor.description)}
              error={errors.description}
            >
              <Textarea
                id="product-description"
                value={draft.description}
                onChange={(e) => update({ description: e.target.value })}
                aria-describedby="product-description-message"
              />
            </Field>
          </Card>
        </fieldset>

        <MiniCalculator
          priceKop={price}
          enabled={draft.installmentEnabled}
          tariffs={tariffs.data}
          tariffsError={tariffs.isError}
          onRetry={() => void tariffs.refetch()}
          productTariffIds={product?.tariffIds ?? []}
          {...(product ? { productId: product.id } : {})}
        />
      </div>

      {readOnly ? null : (
        <FormFooter always className="flex-row flex-wrap items-center justify-between gap-md">
          <div className="min-w-0 flex-1">
            {general ? (
              <FormAlert>{general}</FormAlert>
            ) : attempted && parsed.body === null ? (
              <FormAlert>{t.products.editor.checkFields}</FormAlert>
            ) : queued.length > 0 ? (
              <p className="text-small text-mute">{t.products.editor.queued(queued.length)}</p>
            ) : null}
          </div>
          <Button type="submit" disabled={save.isPending} className="min-w-product-save">
            {save.isPending ? <Spinner /> : null}
            {save.isPending ? t.products.editor.saving : t.common.save}
          </Button>
        </FormFooter>
      )}
    </form>
  );
}

function Card({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-lg card p-xl">
      <div className="flex flex-col gap-xxs">
        <h2 className="text-heading">{title}</h2>
        {text ? <p className="text-small text-mute">{text}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string | undefined;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-sm">
      <Label htmlFor={`product-${id}`}>{label}</Label>
      {children}
      <div id={`product-${id}-message`}>
        {error ? (
          <FormAlert live={false}>{error}</FormAlert>
        ) : hint ? (
          <p className="text-small text-mute">{hint}</p>
        ) : null}
      </div>
    </div>
  );
}

function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-touch cursor-pointer items-center gap-md text-body has-disabled:cursor-default">
      <Checkbox
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-icon-md shrink-0 accent-brand"
      />
      <span>{children}</span>
    </label>
  );
}

/** slug корня раздела — ключ подсказок характеристик; раздела нет — other. */
function rootSlug(items: ProductCategory[], id: number | null): string {
  const node = items.find((c) => c.id === id);
  const root = node?.parentId == null ? node : items.find((c) => c.id === node.parentId);
  return root?.slug ?? "other";
}

/**
 * Раздел витрины: «Подобрать сам» или лист дерева (группы — корни; корень без
 * листьев — сам пункт). Под выбором «сам» — что подобрано сейчас. Раздел
 * товара, которого нет в списке (закрыт площадкой), — отдельным выключенным
 * пунктом; запрещённую категорию HAL-06 меняет только площадка — поле
 * выключено. Пока список грузится — поле выключено, не загрузился — «Повторить».
 */
function CategoryField({
  value,
  items,
  loading,
  failed,
  onRetry,
  picked,
  saved,
  error,
  onChange,
}: {
  value: number | null;
  items: ProductCategory[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  /** Подобранный базой раздел сохранённого товара. */
  picked: number | null;
  /** Раздел, выбранный у сохранённого товара. */
  saved: { id: number; name: string; locked: boolean } | null;
  error: string | undefined;
  onChange: (id: number | null) => void;
}) {
  const roots = items.filter((c) => c.parentId === null);
  const pickedName = items.find((c) => c.id === picked)?.name;
  const locked = saved !== null && saved.locked && value === saved.id;
  const closed =
    value !== null && !items.some((c) => c.id === value) && saved?.id === value ? saved : null;
  const hint = locked
    ? t.products.editor.categoryLocked
    : value === null
      ? pickedName
        ? t.products.editor.categoryNow(pickedName)
        : t.products.editor.categoryAutoHint
      : undefined;
  return (
    <Field
      id="category"
      label={t.products.editor.category}
      error={error ?? (failed ? t.products.editor.categoriesFailed : undefined)}
      {...(hint ? { hint } : {})}
    >
      <Select
        id="product-category"
        value={value === null ? "" : String(value)}
        disabled={loading || locked}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        aria-invalid={error ? true : undefined}
        aria-describedby="product-category-message"
      >
        <option value="">{t.products.editor.categoryAuto}</option>
        {closed ? (
          <option value={closed.id} disabled>
            {/* Пока список грузится — просто имя: закрыт ли раздел, ещё не знаем. */}
            {closed.locked || loading ? closed.name : t.products.editor.categoryClosed(closed.name)}
          </option>
        ) : null}
        {roots.map((root) => {
          const leaves = items.filter((c) => c.parentId === root.id);
          return leaves.length === 0 ? (
            <option key={root.id} value={root.id}>
              {root.name}
            </option>
          ) : (
            <optgroup key={root.id} label={root.name}>
              {leaves.map((leaf) => (
                <option key={leaf.id} value={leaf.id}>
                  {leaf.name}
                </option>
              ))}
            </optgroup>
          );
        })}
      </Select>
      {failed ? (
        <Button type="button" variant="ghost" className="w-fit" onClick={onRetry}>
          {t.common.retry}
        </Button>
      ) : null}
    </Field>
  );
}

/**
 * Характеристики: строки «название — значение», «Добавить строку» и подсказки
 * названий по корню раздела товара. Подсказка добавляет строку с этим
 * названием и ставит курсор в значение.
 */
function Attributes({
  rows,
  hintsKey,
  error,
  rowErrors,
  onChange,
}: {
  rows: AttributeRow[];
  /** slug корня раздела (t.products.attributes.hints); незнакомый — other. */
  hintsKey: string;
  error: string | undefined;
  rowErrors: AttributeErrors;
  onChange: (rows: AttributeRow[]) => void;
}) {
  const text = t.products.attributes;
  // Куда поставить курсор после следующей отрисовки (новая строка).
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (focusNext.current === null) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  }, [rows]);

  const full = rows.length >= PRODUCTS.attributesMax;
  const used = new Set(rows.map((row) => attributeKey(row.name)));
  const suggestions = (text.hints[hintsKey] ?? text.hints.other).filter(
    (name) => !used.has(attributeKey(name)),
  );
  const add = (name = "") => {
    if (full) return;
    const row = attributeRow(name);
    focusNext.current = `product-attr-${row.id}-${name ? "value" : "name"}`;
    onChange([...rows, row]);
  };
  const edit = (id: string, patch: Partial<AttributeRow>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  return (
    <div className="flex flex-col gap-md">
      {rows.length > 0 ? (
        <ul className="flex flex-col gap-sm" aria-label={text.title}>
          {rows.map((row, index) => {
            const problem = rowErrors[row.id];
            const messages = [...new Set([problem?.name, problem?.value])].filter(
              (m): m is string => !!m,
            );
            const messageId = `product-attr-${row.id}-message`;
            return (
              <li key={row.id} className="flex flex-col gap-xs">
                <div className="flex items-start gap-sm">
                  <div className="grid min-w-0 flex-1 gap-sm sm:grid-cols-2">
                    <Input
                      id={`product-attr-${row.id}-name`}
                      aria-label={text.rowName(index + 1)}
                      placeholder={index === 0 ? text.namePlaceholder : undefined}
                      value={row.name}
                      maxLength={PRODUCTS.attributeNameMax}
                      onChange={(e) => edit(row.id, { name: e.target.value })}
                      aria-invalid={problem?.name ? true : undefined}
                      aria-describedby={messages.length > 0 ? messageId : undefined}
                    />
                    <Input
                      id={`product-attr-${row.id}-value`}
                      aria-label={text.rowValue(index + 1)}
                      placeholder={index === 0 ? text.valuePlaceholder : undefined}
                      value={row.value}
                      maxLength={PRODUCTS.attributeValueMax}
                      onChange={(e) => edit(row.id, { value: e.target.value })}
                      aria-invalid={problem?.value ? true : undefined}
                      aria-describedby={messages.length > 0 ? messageId : undefined}
                    />
                  </div>
                  <IconButton
                    tone="ghost"
                    label={text.remove(row.name.trim())}
                    onClick={() => onChange(rows.filter((r) => r.id !== row.id))}
                  >
                    <Trash2 aria-hidden="true" />
                  </IconButton>
                </div>
                {messages.length > 0 ? (
                  <div id={messageId} className="flex flex-col gap-xs">
                    {messages.map((message) => (
                      <FormAlert key={message} live={false}>
                        {message}
                      </FormAlert>
                    ))}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {error && Object.keys(rowErrors).length === 0 ? (
        <FormAlert live={false}>{error}</FormAlert>
      ) : null}
      <div className="flex flex-wrap items-center gap-md">
        <Button type="button" variant="ghost" size="sm" disabled={full} onClick={() => add()}>
          <Plus aria-hidden="true" />
          {text.add}
        </Button>
        {full ? <p className="text-small text-mute">{text.max(PRODUCTS.attributesMax)}</p> : null}
      </div>
      {!full && suggestions.length > 0 ? (
        <div className="flex flex-col gap-xs">
          <p className="text-small text-mute" id="product-attr-suggest">
            {text.suggest}
          </p>
          <ul className="flex flex-wrap gap-sm" aria-labelledby="product-attr-suggest">
            {suggestions.map((name) => (
              <li key={name}>
                <Button type="button" variant="outline" size="sm" onClick={() => add(name)}>
                  <Plus aria-hidden="true" />
                  {name}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function ArchiveButton({
  product,
  onChange,
}: {
  product: ProductDto;
  onChange: (p: ProductDto) => void;
}) {
  const queryClient = useQueryClient();
  const toggle = useMutation({
    mutationFn: () => setProductArchived(product.id, !product.archived),
    onSuccess: async (result) => {
      onChange(result);
      rememberProduct(queryClient, result);
      await invalidateProducts(queryClient);
    },
  });
  return (
    <div className="flex flex-col items-end gap-xs">
      <Button
        type="button"
        variant="soft"
        onClick={() => toggle.mutate()}
        disabled={toggle.isPending}
      >
        {product.archived ? t.products.editor.restore : t.products.editor.archive}
      </Button>
      {product.archived ? (
        <p className="text-small text-mute" role="status">
          {t.products.editor.archivedNote}
        </p>
      ) : null}
      {toggle.isError ? (
        <FormAlert>{failureText(toggle.error, 0) ?? t.common.failedRetry}</FormAlert>
      ) : null}
    </div>
  );
}

type Tile =
  | { kind: "saved"; key: string; src: string; fileId: string }
  | { kind: "queued"; key: string; src: string; index: number };

/**
 * Фото: выбрать, перетащить или вставить (Ctrl+V); порядок — стрелками;
 * первое — главное. У сохранённого товара каждое фото уходит на сервер сразу
 * и сразу видно: сбой на третьем из пяти не прячет первые два.
 */
function Photos({
  product,
  onProduct,
  queued,
  onQueued,
  readOnly,
}: {
  product: ProductDto | undefined;
  onProduct: (p: ProductDto) => void;
  queued: ResizedPhoto[];
  onQueued: (photos: ResizedPhoto[]) => void;
  readOnly: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savedCount = product?.photos.length ?? 0;
  const count = savedCount + queued.length;

  const add = async (list: File[]) => {
    if (list.length === 0 || busy) return;
    setError(null);
    setBusy(true);
    try {
      const files = list.slice(0, PRODUCTS.photosPerProduct - count);
      if (files.length < list.length)
        setError(t.products.editorPhotos.tooMany(PRODUCTS.photosPerProduct));
      let current = product;
      const pending: ResizedPhoto[] = [];
      for (const file of files) {
        const resized = await resizePhoto(file);
        if (current) {
          current = await uploadProductPhoto(current.id, resized);
          onProduct(current);
        } else pending.push(resized);
      }
      if (pending.length > 0) onQueued([...queued, ...pending]);
    } catch (e) {
      setError(
        e instanceof PhotoError
          ? e.message
          : (failureText(e, 0) ?? t.products.editorPhotos.uploadFailed),
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  // Вставка снимка из буфера (Ctrl+V) в любом месте карточки.
  const addRef = useRef(add);
  addRef.current = add;
  const canAdd = !readOnly && count < PRODUCTS.photosPerProduct;
  useEffect(() => {
    if (!canAdd) return;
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
  }, [canAdd]);

  const moveSaved = async (index: number, step: -1 | 1) => {
    if (!product) return;
    const ids = product.photos.map((p) => p.fileId);
    const [id] = ids.splice(index, 1);
    ids.splice(index + step, 0, id as string);
    setBusy(true);
    setError(null);
    try {
      onProduct(await reorderProductPhotos(product.id, ids));
    } catch (e) {
      setError(failureText(e, 0) ?? t.products.editorPhotos.orderFailed);
    } finally {
      setBusy(false);
    }
  };
  const moveQueued = (index: number, step: -1 | 1) => {
    const next = [...queued];
    const [item] = next.splice(index, 1);
    next.splice(index + step, 0, item as ResizedPhoto);
    onQueued(next);
  };
  const removeSaved = async (fileId: string) => {
    if (!product) return;
    setBusy(true);
    setError(null);
    try {
      onProduct(await removeProductPhoto(product.id, fileId));
    } catch (e) {
      setError(failureText(e, 0) ?? t.products.editorPhotos.removeFailed);
    } finally {
      setBusy(false);
    }
  };

  const tiles: Tile[] = [
    ...(product?.photos ?? []).map(
      (p): Tile => ({ kind: "saved", key: p.fileId, src: fileUrl(p.thumbUrl), fileId: p.fileId }),
    ),
    ...queued.map(
      (p, i): Tile => ({
        kind: "queued",
        key: `queued-${i}-${p.thumb.length}`,
        src: `data:image/webp;base64,${p.thumb}`,
        index: i,
      }),
    ),
  ];

  return (
    <div className="flex flex-col gap-md">
      {tiles.length > 0 ? (
        <ul
          className="grid grid-cols-[repeat(auto-fill,minmax(var(--spacing-photo-tile),1fr))] gap-sm"
          aria-label={t.products.editorPhotos.label}
        >
          {tiles.map((tile, position) => {
            // Стрелки двигают внутри своей группы: сохранённые и ждущие загрузки.
            const groupIndex = tile.kind === "saved" ? position : tile.index;
            const groupSize = tile.kind === "saved" ? savedCount : queued.length;
            const n = position + 1;
            return (
              <li key={tile.key} className="flex flex-col gap-xs">
                <div className="relative aspect-square overflow-hidden rounded-md bg-surface-2">
                  <img
                    src={tile.src}
                    alt={t.products.editorPhotos.alt(n)}
                    className="size-full object-cover"
                  />
                  {position === 0 ? (
                    <span className="absolute top-xs left-xs rounded-full bg-surface px-sm py-xxs text-caption">
                      {t.products.editorPhotos.main}
                    </span>
                  ) : null}
                  {tile.kind === "queued" && product ? (
                    <span className="absolute right-xs bottom-xs left-xs rounded-full bg-surface-2 px-sm py-xxs text-center text-caption">
                      {t.products.editorPhotos.notUploaded}
                    </span>
                  ) : null}
                </div>
                {readOnly ? null : (
                  <div className="flex justify-between">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t.products.editorPhotos.left(n)}
                      disabled={busy || groupIndex === 0}
                      onClick={() =>
                        tile.kind === "saved"
                          ? void moveSaved(groupIndex, -1)
                          : moveQueued(groupIndex, -1)
                      }
                    >
                      <ArrowLeft aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t.products.editorPhotos.remove(n)}
                      disabled={busy}
                      onClick={() =>
                        tile.kind === "saved"
                          ? void removeSaved(tile.fileId)
                          : onQueued(queued.filter((_, i) => i !== tile.index))
                      }
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t.products.editorPhotos.right(n)}
                      disabled={busy || groupIndex === groupSize - 1}
                      onClick={() =>
                        tile.kind === "saved"
                          ? void moveSaved(groupIndex, 1)
                          : moveQueued(groupIndex, 1)
                      }
                    >
                      <ArrowRight aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : readOnly ? (
        <p className="text-small text-mute">{t.products.editorPhotos.none}</p>
      ) : null}
      {readOnly ? null : count < PRODUCTS.photosPerProduct ? (
        <label
          className="flex min-h-product-photo-drop cursor-pointer flex-col items-center justify-center gap-sm rounded-md border border-dashed border-hairline bg-surface p-lg text-center hover:bg-surface-pressed has-focus-visible:ring-2 has-focus-visible:ring-brand"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void add([...e.dataTransfer.files]);
          }}
        >
          {busy ? <Spinner /> : <ImagePlus className="size-icon-md text-mute" aria-hidden="true" />}
          <span className="text-body-strong">
            {busy ? t.products.editorPhotos.uploading : t.products.editorPhotos.add}
          </span>
          <span className="text-small text-mute">{t.products.editorPhotos.drop}</span>
          <FileInput
            ref={input}
            accept="image/*"
            multiple
            className="sr-only"
            disabled={busy}
            onChange={(e) => void add([...(e.target.files ?? [])])}
          />
        </label>
      ) : (
        <p className="text-small text-mute">
          {t.products.editorPhotos.full(PRODUCTS.photosPerProduct)}
        </p>
      )}
      {error ? <FormAlert>{error}</FormAlert> : null}
    </div>
  );
}

/** Мини-калькулятор: по условиям магазина, подходящим по цене (D-053). */
function MiniCalculator({
  priceKop,
  enabled,
  tariffs,
  tariffsError,
  onRetry,
  productId,
  productTariffIds,
}: {
  productId?: string;
  productTariffIds: readonly string[];
  priceKop: number | null;
  enabled: boolean;
  tariffs: TariffDto[] | undefined;
  tariffsError: boolean;
  onRetry: () => void;
}) {
  const canSetupTariffs = useRoleCan("tariffs.manage");
  const [pick, setPick] = useState(0);
  const applicable =
    priceKop === null || tariffs === undefined
      ? []
      : applicableTariffs(tariffs, priceKop, productTariffIds);
  const tariff = applicable[Math.min(pick, applicable.length - 1)];
  let body: ReactNode;
  if (!enabled) body = <p className="text-small text-mute">{t.products.mini.off}</p>;
  else if (priceKop === null)
    body = <p className="text-small text-mute">{t.products.mini.noPrice}</p>;
  else if (tariffsError && tariffs === undefined)
    body = (
      <div className="flex flex-col items-start gap-sm">
        <FormAlert>{t.products.mini.tariffsFailed}</FormAlert>
        <Button type="button" variant="soft" onClick={onRetry}>
          {t.common.retry}
        </Button>
      </div>
    );
  else if (tariffs === undefined) body = <Spinner />;
  else if (tariff === undefined) {
    body = (
      <p className="text-small text-mute">
        {t.products.mini.noTariff}{" "}
        {canSetupTariffs ? (
          <Link
            to={webPath("tariffs") as string}
            className="text-brand underline-offset-4 hover:underline"
          >
            {t.domain.installment.setupTariffs}
          </Link>
        ) : (
          t.domain.installment.whoSetsTariffs()
        )}
      </p>
    );
  } else {
    const options = quoteAllTerms(tariffFromKop(tariff), BigInt(priceKop)).filter((o) => o.ok);
    body = (
      <div className="flex flex-col gap-md">
        {applicable.length > 1 ? (
          <fieldset className="flex flex-wrap gap-xs">
            <legend className="sr-only">{t.domain.installment.tariffs}</legend>
            {applicable.map((item, i) => (
              <label
                key={item.id}
                className={`flex h-touch cursor-pointer items-center rounded-full border px-md text-small-strong has-focus-visible:ring-2 has-focus-visible:ring-brand ${
                  item.id === tariff.id
                    ? "border-brand bg-brand-soft text-brand-soft-ink"
                    : "border-hairline bg-surface"
                }`}
              >
                <Radio
                  name="calculator-tariff"
                  className="sr-only"
                  checked={item.id === tariff.id}
                  onChange={() => setPick(i)}
                />
                {item.name}
              </label>
            ))}
          </fieldset>
        ) : (
          <p className="text-small text-mute">{t.products.mini.byTariff(tariff.name)}</p>
        )}
        <table className="w-full text-small tabular">
          <caption className="sr-only">{t.products.mini.tableCaption}</caption>
          <thead>
            <tr className="text-left text-mute">
              <th className="py-xs font-normal">{t.domain.installment.term}</th>
              <th className="py-xs pl-sm text-right font-normal">{t.products.mini.monthly}</th>
              <th className="py-xs pl-sm text-right font-normal">{t.domain.installment.markup}</th>
              <th className="py-xs pl-sm text-right font-normal">{t.products.mini.total}</th>
            </tr>
          </thead>
          <tbody>
            {options.map((o) =>
              o.ok ? (
                <tr key={o.termMonths} className="border-t border-hairline">
                  <td className="py-sm">{t.domain.installment.months(o.termMonths)}</td>
                  <td className="py-sm pl-sm text-right text-small-strong">
                    {formatRub(o.quote.regular)}
                  </td>
                  <td className="py-sm pl-sm text-right">{formatRub(o.quote.markup)}</td>
                  <td className="py-sm pl-sm text-right">{formatRub(o.quote.total)}</td>
                </tr>
              ) : null,
            )}
          </tbody>
        </table>
        {options[0]?.ok ? (
          <p className="text-small text-mute tabular">
            {t.products.mini.downFrom(formatRub(options[0].quote.minDown))}
          </p>
        ) : null}
        {productId ? (
          <Link
            to={CALCULATOR_PATH}
            search={{ product: productId }}
            className="flex min-h-touch w-fit items-center text-small text-brand underline-offset-4 hover:underline"
          >
            {t.products.mini.otherDown}
          </Link>
        ) : null}
      </div>
    );
  }
  return (
    <aside
      aria-label={t.domain.installment.monthly}
      className="flex flex-col gap-md card p-xl lg:sticky lg:top-xl"
    >
      <h2 className="text-heading">{t.domain.installment.monthly}</h2>
      {priceKop !== null ? (
        <p className="text-small tabular">{t.products.mini.price(formatRub(BigInt(priceKop)))}</p>
      ) : null}
      {body}
    </aside>
  );
}
