// Товар — добавить, изменить или посмотреть (этап 2, раскадровка
// prototype/catalog/product). Порядок — как думает продавец (research/05 §7):
// название → цена (под ней сразу «от X ₽ в месяц») → фото → наличие →
// необязательное. Справа — мини-калькулятор по условиям магазина, подходящим
// по цене (D-053, D-054). Одно главное действие — «Сохранить». Введённое не
// теряется: ошибка оставляет форму, черновик нового товара хранится на этом
// компьютере, уход с несохранённым — после вопроса. Кассир и наблюдатель
// видят карточку без правки.
import { formatRub, quoteAllTerms, tariffFromKop } from "@rasrochka/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { sectionById } from "@/access/sections";
import {
  fileUrl,
  invalidateProducts,
  type ProductDto,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { NoAccess } from "@/features/sections/no-access";
import { useMe } from "@/features/shell/me-context";
import { monthsWord } from "@/features/tariffs/words";
import { applicableTariffs, fromPayment } from "./from-payment";
import { PhoneQrButton } from "./phone-qr";
import { PhotoError, type ResizedPhoto, resizePhoto } from "./photos";
import {
  draftFromDto,
  EMPTY_PRODUCT,
  type ProductDraft,
  type ProductErrors,
  parsePrice,
  productBody,
  productServerErrors,
} from "./product-form";
import { STOCK_OPTIONS, useCanEditProducts } from "./products-page";

const PRODUCTS_PATH: string = sectionById("products").path;
const CALCULATOR_PATH: string = sectionById("calculator").path;
const MAX_PHOTOS = 10;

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
    return (
      <NoAccess
        section={sectionById("products")}
        reason="Добавлять и менять товары могут владелец магазина и продавец."
      />
    );
  }
  return <NewProduct />;
}

// ------------------------------------------------------------------ черновик

const draftKey = (orgId: string) => `rasrochka:product-draft:${orgId}`;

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
    ["Наличие", stock ?? ""],
    ["Артикул", product.sku ?? ""],
    ["Штрихкод", product.barcode ?? ""],
  ];
  return (
    <div className="flex flex-col gap-xl">
      <div className="flex flex-col gap-xxs">
        <Link
          to={sectionById("products").path}
          className="flex min-h-touch w-fit items-center gap-xs text-small text-mute hover:text-ink"
        >
          <ArrowLeft className="size-icon-sm" aria-hidden="true" />
          Товары
        </Link>
        <h1 className="text-title">{product.title}</h1>
        <p className="text-heading tabular">{formatRub(BigInt(product.priceKop))}</p>
        {product.archived ? (
          <p className="text-small text-mute">В архиве</p>
        ) : product.status === "hidden" ? (
          <p className="text-small text-mute">Скрыт из продажи</p>
        ) : null}
      </div>
      <div className="grid items-start gap-xl lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
        <div className="flex min-w-0 flex-col gap-lg">
          {product.photos.length > 0 ? (
            <ul className="flex gap-sm overflow-x-auto" aria-label="Фото">
              {product.photos.map((photo, index) => (
                <li key={photo.fileId} className="shrink-0">
                  <img
                    src={fileUrl(index === 0 ? photo.url : photo.thumbUrl)}
                    alt={index === 0 ? product.title : ""}
                    className={`rounded-lg bg-surface object-contain ${index === 0 ? "size-[280px]" : "size-[120px]"}`}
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
        <Card title="О товаре">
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
          <p className="text-small text-mute">Менять товары могут владелец магазина и продавец.</p>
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
          ? "Товар не сохранён. Уйти? Введённое останется на этом компьютере"
          : "Изменения не сохранены. Уйти без сохранения?",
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
      if (first) requestAnimationFrame(() => document.getElementById(`product-${first}`)?.focus());
      return;
    }
    save.mutate(parsed.body);
  };

  const general =
    server._general ??
    (save.error instanceof PhotosLeft
      ? `Товар сохранён, но не загрузились фото: ${save.error.left}. Проверьте связь и нажмите «Сохранить» ещё раз`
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
            Товары
          </Link>
          <h1 className="text-title">{product ? draft.title.trim() || "Товар" : "Новый товар"}</h1>
        </div>
        {product && !readOnly ? <ArchiveButton product={product} onChange={setProduct} /> : null}
      </div>
      {readOnly ? (
        <FormAlert tone="info">Менять товары могут владелец магазина и продавец.</FormAlert>
      ) : restored ? (
        <div className="flex flex-wrap items-center gap-md">
          <FormAlert tone="info">Вернули то, что вы начали вводить в прошлый раз.</FormAlert>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setDraft(EMPTY_PRODUCT);
              setRestored(false);
              forgetDraft();
            }}
          >
            Начать заново
          </Button>
        </div>
      ) : null}

      <div className="grid items-start gap-xl lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
        <fieldset disabled={readOnly} className="flex min-w-0 flex-col gap-lg">
          <Card title="О товаре">
            <Field
              id="title"
              label="Название"
              error={errors.title}
              hint="Как на ценнике, например «Samsung Galaxy A55 8/256»"
            >
              <Input
                id="product-title"
                value={draft.title}
                maxLength={200}
                onChange={(e) => update({ title: e.target.value })}
                aria-invalid={errors.title ? true : undefined}
                aria-describedby="product-title-message"
                aria-required
              />
            </Field>
            <Field
              id="price"
              label="Цена при оплате сразу, ₽"
              error={errors.price}
              hint={
                quick
                  ? `В рассрочку — от ${formatRub(quick.quote.regular)} в месяц, ${quick.quote.termMonths} ${monthsWord(quick.quote.termMonths)}. Все сроки — в расчёте`
                  : "Её клиент увидит как цену товара"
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
          </Card>
          <Card
            title="Фото"
            text={
              product
                ? "Первое — главное. До 10 снимков, мы уменьшим их сами. Фото сохраняются сразу."
                : "Первое — главное. До 10 снимков, мы уменьшим их сами. Загрузятся после сохранения."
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
                <span className="text-small text-mute">Фото в телефоне? Покажем QR-код</span>
              </div>
            ) : (
              <p className="text-small text-mute">
                Фото в телефоне? После сохранения можно будет снять телефоном по QR-коду.
              </p>
            )}
          </Card>
          <Card title="Продажа">
            <fieldset className="flex flex-col gap-sm">
              <legend className="mb-sm text-small-strong">Наличие</legend>
              <div className="flex flex-wrap gap-sm">
                {STOCK_OPTIONS.map(({ value, label }) => (
                  <label
                    key={value}
                    className={`flex h-touch cursor-pointer items-center rounded-full border px-lg text-small-strong has-focus-visible:ring-2 has-focus-visible:ring-brand has-disabled:cursor-default ${
                      draft.stockStatus === value
                        ? "border-brand bg-brand-soft text-brand-soft-ink"
                        : "border-outline bg-canvas text-ink hover:bg-surface-pressed"
                    }`}
                  >
                    <input
                      type="radio"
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
              Можно купить в рассрочку
            </Check>
            <Check
              checked={draft.status === "active"}
              onChange={(v) => update({ status: v ? "active" : "hidden" })}
            >
              Показывать в продаже (снимите, чтобы скрыть товар, не удаляя)
            </Check>
          </Card>
          <Card title="Подробнее" text="Всё здесь — необязательно.">
            <div className="grid gap-md sm:grid-cols-2">
              <Field
                id="sku"
                label="Артикул · необязательно"
                error={errors.sku}
                hint="Пусто — присвоим сами, например Т-000124"
              >
                <Input
                  id="product-sku"
                  value={draft.sku}
                  maxLength={40}
                  onChange={(e) => update({ sku: e.target.value })}
                  aria-invalid={errors.sku ? true : undefined}
                  aria-describedby="product-sku-message"
                />
              </Field>
              <Field
                id="barcode"
                label="Штрихкод · необязательно"
                error={errors.barcode}
                hint="Цифры под полосками на коробке"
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
            <Field id="description" label="Описание · необязательно" error={errors.description}>
              <textarea
                id="product-description"
                rows={4}
                value={draft.description}
                onChange={(e) => update({ description: e.target.value })}
                aria-describedby="product-description-message"
                className="min-h-[112px] rounded-md border border-field-edge bg-canvas p-lg text-body text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand disabled:text-mute"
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
        <div className="sticky bottom-(--bottom-bar) z-10 -mx-lg flex flex-wrap items-center justify-between gap-md border-t border-hairline bg-canvas px-lg py-md sm:-mx-xxl sm:px-xxl">
          <div className="min-w-0 flex-1">
            {general ? (
              <FormAlert>{general}</FormAlert>
            ) : attempted && parsed.body === null ? (
              <FormAlert>Проверьте поля, отмеченные красным</FormAlert>
            ) : queued.length > 0 ? (
              <p className="text-small text-mute">
                Фото загрузятся после сохранения: {queued.length}
              </p>
            ) : null}
          </div>
          <Button type="submit" disabled={save.isPending} className="min-w-[200px]">
            {save.isPending ? <Spinner /> : null}
            {save.isPending ? "Сохраняем" : "Сохранить"}
          </Button>
        </div>
      )}
    </form>
  );
}

function Card({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-lg rounded-lg bg-surface p-xl">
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
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-icon-md shrink-0 accent-brand"
      />
      <span>{children}</span>
    </label>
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
        {product.archived ? "Вернуть из архива" : "Убрать в архив"}
      </Button>
      {product.archived ? (
        <p className="text-small text-mute" role="status">
          Товар в архиве: в продаже его нет, договоры и история остались.
        </p>
      ) : null}
      {toggle.isError ? (
        <FormAlert>{failureText(toggle.error, 0) ?? "Не получилось. Повторите"}</FormAlert>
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
      const files = list.slice(0, MAX_PHOTOS - count);
      if (files.length < list.length)
        setError(`Не больше ${MAX_PHOTOS} фото — лишние не добавлены`);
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
          : (failureText(e, 0) ?? "Фото не загрузилось. Проверьте связь и повторите"),
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  // Вставка снимка из буфера (Ctrl+V) в любом месте карточки.
  const addRef = useRef(add);
  addRef.current = add;
  const canAdd = !readOnly && count < MAX_PHOTOS;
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
      setError(failureText(e, 0) ?? "Порядок не сохранился, повторите");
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
      setError(failureText(e, 0) ?? "Фото не убралось, повторите");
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
          className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-sm"
          aria-label="Фото товара"
        >
          {tiles.map((tile, position) => {
            // Стрелки двигают внутри своей группы: сохранённые и ждущие загрузки.
            const groupIndex = tile.kind === "saved" ? position : tile.index;
            const groupSize = tile.kind === "saved" ? savedCount : queued.length;
            const n = position + 1;
            return (
              <li key={tile.key} className="flex flex-col gap-xs">
                <div className="relative aspect-square overflow-hidden rounded-md bg-canvas">
                  <img src={tile.src} alt={`Фото ${n}`} className="size-full object-cover" />
                  {position === 0 ? (
                    <span className="absolute top-xs left-xs rounded-full bg-canvas px-sm py-xxs text-caption">
                      Главное
                    </span>
                  ) : null}
                  {tile.kind === "queued" && product ? (
                    <span className="absolute right-xs bottom-xs left-xs rounded-full bg-canvas px-sm py-xxs text-center text-caption">
                      Не загрузилось
                    </span>
                  ) : null}
                </div>
                {readOnly ? null : (
                  <div className="flex justify-between">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Фото ${n} левее`}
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
                      aria-label={`Убрать фото ${n}`}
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
                      aria-label={`Фото ${n} правее`}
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
        <p className="text-small text-mute">Фото нет.</p>
      ) : null}
      {readOnly ? null : count < MAX_PHOTOS ? (
        <label
          className="flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-sm rounded-md border border-dashed border-outline bg-canvas p-lg text-center hover:bg-surface-pressed has-focus-visible:ring-2 has-focus-visible:ring-brand"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void add([...e.dataTransfer.files]);
          }}
        >
          {busy ? <Spinner /> : <ImagePlus className="size-icon-md text-mute" aria-hidden="true" />}
          <span className="text-body-strong">{busy ? "Загружаем фото" : "Добавить фото"}</span>
          <span className="text-small text-mute">
            Перетащите снимки сюда, вставьте (Ctrl+V) или выберите на компьютере
          </span>
          <input
            ref={input}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            disabled={busy}
            onChange={(e) => void add([...(e.target.files ?? [])])}
          />
        </label>
      ) : (
        <p className="text-small text-mute">Уже 10 фото — чтобы добавить новое, уберите одно.</p>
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
  const role = useMe().activeOrg?.role;
  const [pick, setPick] = useState(0);
  const applicable =
    priceKop === null || tariffs === undefined
      ? []
      : applicableTariffs(tariffs, priceKop, productTariffIds);
  const tariff = applicable[Math.min(pick, applicable.length - 1)];
  let body: ReactNode;
  if (!enabled)
    body = (
      <p className="text-small text-mute">
        Рассрочка для этого товара выключена — только оплата сразу.
      </p>
    );
  else if (priceKop === null)
    body = <p className="text-small text-mute">Укажите цену — здесь появится платёж в месяц.</p>;
  else if (tariffsError && tariffs === undefined)
    body = (
      <div className="flex flex-col items-start gap-sm">
        <FormAlert>Не удалось загрузить условия рассрочки.</FormAlert>
        <Button type="button" variant="soft" onClick={onRetry}>
          Повторить
        </Button>
      </div>
    );
  else if (tariffs === undefined) body = <Spinner />;
  else if (tariff === undefined) {
    body = (
      <p className="text-small text-mute">
        Для такой цены нет условий рассрочки.{" "}
        {role === "owner" ? (
          <Link
            to={sectionById("tariffs").path as string}
            className="text-brand underline-offset-4 hover:underline"
          >
            Настроить условия
          </Link>
        ) : (
          "Их настраивает владелец магазина."
        )}
      </p>
    );
  } else {
    const options = quoteAllTerms(tariffFromKop(tariff), BigInt(priceKop)).filter((o) => o.ok);
    body = (
      <div className="flex flex-col gap-md">
        {applicable.length > 1 ? (
          <fieldset className="flex flex-wrap gap-xs">
            <legend className="sr-only">Условия рассрочки</legend>
            {applicable.map((t, i) => (
              <label
                key={t.id}
                className={`flex h-touch cursor-pointer items-center rounded-full border px-md text-small-strong has-focus-visible:ring-2 has-focus-visible:ring-brand ${
                  t.id === tariff.id
                    ? "border-brand bg-brand-soft text-brand-soft-ink"
                    : "border-outline bg-canvas"
                }`}
              >
                <input
                  type="radio"
                  name="calculator-tariff"
                  className="sr-only"
                  checked={t.id === tariff.id}
                  onChange={() => setPick(i)}
                />
                {t.name}
              </label>
            ))}
          </fieldset>
        ) : (
          <p className="text-small text-mute">По условиям «{tariff.name}», при наименьшем взносе</p>
        )}
        <table className="w-full text-small tabular">
          <caption className="sr-only">Платёж по каждому сроку</caption>
          <thead>
            <tr className="text-left text-mute">
              <th className="py-xs font-normal">Срок</th>
              <th className="py-xs text-right font-normal">В месяц</th>
              <th className="py-xs text-right font-normal">Наценка</th>
              <th className="py-xs text-right font-normal">Всего</th>
            </tr>
          </thead>
          <tbody>
            {options.map((o) =>
              o.ok ? (
                <tr key={o.termMonths} className="border-t border-hairline">
                  <td className="py-sm">
                    {o.termMonths} {monthsWord(o.termMonths)}
                  </td>
                  <td className="py-sm text-right text-small-strong">
                    {formatRub(o.quote.regular)}
                  </td>
                  <td className="py-sm text-right">{formatRub(o.quote.markup)}</td>
                  <td className="py-sm text-right">{formatRub(o.quote.total)}</td>
                </tr>
              ) : null,
            )}
          </tbody>
        </table>
        {options[0]?.ok ? (
          <p className="text-small text-mute tabular">
            Первый взнос от {formatRub(options[0].quote.minDown)}
          </p>
        ) : null}
        {productId ? (
          <Link
            to={CALCULATOR_PATH}
            search={{ product: productId }}
            className="flex min-h-touch w-fit items-center text-small text-brand underline-offset-4 hover:underline"
          >
            Посчитать с другим взносом — в калькуляторе
          </Link>
        ) : null}
      </div>
    );
  }
  return (
    <aside
      aria-label="Платёж в месяц"
      className="flex flex-col gap-md rounded-lg bg-surface p-xl lg:sticky lg:top-xl"
    >
      <h2 className="text-heading">Платёж в месяц</h2>
      {priceKop !== null ? (
        <p className="text-small tabular">Цена товара {formatRub(BigInt(priceKop))}</p>
      ) : null}
      {body}
    </aside>
  );
}
