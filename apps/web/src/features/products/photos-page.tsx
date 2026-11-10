// «Фото к товарам» папкой или архивом (этап 3 плана каталога, research/05
// §3.4): имя файла — артикул («SM-A556.jpg», «SM-A556_2.jpg») или папка с
// именем-артикулом. Сначала показываем, что нашли и что нет; загружаем по
// кнопке. Каждый снимок уменьшается в браузере и уходит тем же путём, что и
// фото, добавленное руками (проверка на сервере, предел 10 фото). Вкладка
// должна оставаться открытой — об этом сказано, уход спрашивается (и закрытие
// вкладки, и переход внутри кабинета).
import { PRODUCTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useBlocker } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { sectionById } from "@/access/sections";
import { findProductsBySku, invalidateProducts, uploadProductPhoto } from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { FileInput } from "@/components/ui/field";
import { ArrowLeft, FolderOpen, Images, Lock } from "@/components/ui/icons";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { isPhotoName, lookupKeys, matchPhotos, type PhotoMatch } from "./photo-names";
import { PhotoError, resizePhoto } from "./photos";
import { useCanEditProducts } from "./products-page";
import { productsWord } from "./words";
import { readZipEntry, type ZipEntry, zipEntries } from "./zip";

const PRODUCTS_PATH: string = sectionById("products").path;
const PARALLEL = 3;

/** Снимок из папки или архива; байты читаются, только когда до него дошла очередь. */
interface Source {
  path: string;
  read: () => Promise<File>;
}

interface Plan {
  /** По товару — фото по порядку (уже без лишних сверх 10). */
  groups: Array<{ productId: string; sku: string; photos: Source[] }>;
  unmatched: string[];
  /** Фото сверх 10 у товара — пропустим. */
  over: number;
  notPhotos: number;
  /** HEIC с iPhone — браузер их не читает: подскажем сохранить как JPEG. */
  heic: number;
}

interface Progress {
  done: number;
  failed: Array<{ path: string; reason: string; productId: string; source: Source }>;
  total: number;
  /** Остановили кнопкой — сколько не дошло до очереди. */
  stopped: number;
}

const mimeFor = (path: string) =>
  /\.png$/i.test(path) ? "image/png" : /\.webp$/i.test(path) ? "image/webp" : "image/jpeg";

const isHeic = (path: string) => /\.hei[cf]$/i.test(path);

type Found = { sources: Source[]; notPhotos: number; heic: number };

function fromFiles(list: Array<{ file: File; path: string }>): Found {
  const sources: Source[] = [];
  let notPhotos = 0;
  let heic = 0;
  for (const { file, path } of list) {
    if (!isPhotoName(path)) {
      if (isHeic(path)) heic++;
      else notPhotos++;
      continue;
    }
    sources.push({ path, read: async () => file });
  }
  return { sources, notPhotos, heic };
}

/** Перетащили папку: браузер отдаёт её как «вход», файлы внутри читаем сами. */
async function droppedFiles(
  items: DataTransferItemList,
): Promise<Array<{ file: File; path: string }>> {
  const out: Array<{ file: File; path: string }> = [];
  const walk = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject),
      );
      out.push({ file, path: `${prefix}${entry.name}` });
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject),
      );
      if (batch.length === 0) break;
      for (const child of batch) await walk(child, `${prefix}${entry.name}/`);
    }
  };
  const entries = [...items]
    .map((item) => item.webkitGetAsEntry?.())
    .filter((e): e is FileSystemEntry => e !== null && e !== undefined);
  for (const entry of entries) await walk(entry, "");
  return out;
}

async function fromZip(zip: File): Promise<Found> {
  const entries = (await zipEntries(zip)).filter((e) => !e.name.endsWith("/"));
  const photos = entries.filter((e) => isPhotoName(e.name));
  const heic = entries.filter((e) => isHeic(e.name)).length;
  return {
    notPhotos: entries.length - photos.length - heic,
    heic,
    sources: photos.map((entry: ZipEntry) => ({
      path: entry.name,
      read: async () => {
        const bytes = await readZipEntry(zip, entry);
        return new File([bytes as BlobPart], entry.name.split("/").pop() ?? "photo.jpg", {
          type: mimeFor(entry.name),
        });
      },
    })),
  };
}

async function makePlan({ sources, notPhotos, heic }: Found): Promise<Plan> {
  const keys = lookupKeys(sources.map((s) => s.path));
  const known = new Map<string, { id: string; photos: number }>();
  for (let i = 0; i < keys.length; i += 5000) {
    for (const item of await findProductsBySku(keys.slice(i, i + 5000))) {
      known.set(item.sku.toLowerCase(), { id: item.id, photos: item.photos });
    }
  }
  const { matched, unmatched } = matchPhotos(sources, known);
  const byId = new Map([...known.values()].map((p) => [p.id, p]));
  let over = 0;
  const groups: Plan["groups"] = [];
  for (const [productId, list] of matched) {
    const room = Math.max(0, PRODUCTS.photosPerProduct - (byId.get(productId)?.photos ?? 0));
    over += Math.max(0, list.length - room);
    if (room > 0) {
      groups.push({
        productId,
        sku: (list[0] as PhotoMatch<Source>).sku,
        photos: list.slice(0, room).map((m) => m.photo),
      });
    }
  }
  return { groups, unmatched: unmatched.map((u) => u.path), over, notPhotos, heic };
}

export function PhotosPage() {
  if (!useCanEditProducts()) {
    return (
      <StateCard
        icon={Lock}
        art="lock"
        title={t.products.noAccess.photosTitle()}
        titleLevel={1}
        action={
          <Link to={PRODUCTS_PATH} className={buttonVariants({ variant: "primary" })}>
            {t.products.toList}
          </Link>
        }
      >
        <p>{t.products.noAccess.photosText}</p>
      </StateCard>
    );
  }
  return <PhotosFlow />;
}

function PhotosFlow() {
  const queryClient = useQueryClient();
  const folder = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [running, setRunning] = useState(false);
  const stop = useRef(false);

  useBlocker({
    shouldBlockFn: () => running && !window.confirm(t.photos.bulk.leaveConfirm),
    enableBeforeUnload: () => running,
  });

  const choose = async (picked: File[] | Array<{ file: File; path: string }>) => {
    const list = picked.map((p) =>
      p instanceof File ? { file: p, path: p.webkitRelativePath || p.name } : p,
    );
    if (list.length === 0 || busy || running) return;
    setError(null);
    setPlan(null);
    setProgress(null);
    setBusy(true);
    try {
      const zip =
        list.length === 1 && /\.zip$/i.test(list[0]?.path ?? "") ? list[0]?.file : undefined;
      const found = zip ? await fromZip(zip) : fromFiles(list);
      if (found.sources.length === 0) {
        setError(found.heic > 0 ? t.photos.bulk.heicOnly : t.photos.bulk.noneFound);
        return;
      }
      setPlan(await makePlan(found));
    } catch (e) {
      setError(
        e instanceof Error && e.name === "ZipError"
          ? e.message
          : (failureText(e, 0) ?? t.photos.bulk.readFailed),
      );
    } finally {
      setBusy(false);
      for (const input of [folder.current, files.current]) if (input) input.value = "";
    }
  };

  const upload = async (groups: Plan["groups"]) => {
    const total = groups.reduce((n, g) => n + g.photos.length, 0);
    const state: Progress = { done: 0, failed: [], total, stopped: 0 };
    setProgress({ ...state });
    setRunning(true);
    stop.current = false;
    const queue = [...groups];
    const worker = async () => {
      for (let group = queue.shift(); group; group = queue.shift()) {
        for (const photo of group.photos) {
          if (stop.current) {
            state.stopped++;
            continue;
          }
          try {
            const resized = await resizePhoto(await photo.read());
            await uploadProductPhoto(group.productId, resized);
            state.done++;
          } catch (e) {
            state.failed.push({
              path: photo.path,
              reason:
                e instanceof PhotoError
                  ? e.message
                  : (failureText(e, 0) ?? t.photos.bulk.notUploaded),
              productId: group.productId,
              source: photo,
            });
          }
          setProgress({ ...state, failed: [...state.failed] });
        }
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    setProgress({ ...state, failed: [...state.failed] });
    setRunning(false);
    await invalidateProducts(queryClient);
  };
  /** Повторить неудачные — тем же порядком у каждого товара. */
  const retryFailed = () => {
    if (!progress) return;
    const byProduct = new Map<string, Source[]>();
    for (const f of progress.failed)
      byProduct.set(f.productId, [...(byProduct.get(f.productId) ?? []), f.source]);
    void upload([...byProduct].map(([productId, photos]) => ({ productId, sku: "", photos })));
  };
  const startOver = () => {
    setProgress(null);
    setPlan(null);
    setError(null);
  };

  return (
    <div className="flex flex-col gap-xl">
      <div className="rise flex flex-col gap-xs">
        <BackLink />
        <h1 className="text-title">{t.photos.bulk.title}</h1>
      </div>
      <div className="flex flex-col gap-lg">
        {progress ? (
          <UploadState
            progress={progress}
            running={running}
            onStop={() => {
              stop.current = true;
            }}
            onRetry={retryFailed}
            onStartOver={startOver}
          />
        ) : (
          <section className="flex flex-col gap-lg rounded-lg bg-surface p-xl">
            <div className="flex flex-col gap-xs">
              <h2 className="text-heading">{t.photos.bulk.howTo.title}</h2>
              <p className="text-body text-mute">{t.photos.bulk.howTo.text}</p>
            </div>
            {/* biome-ignore lint/a11y/noStaticElementInteractions: перетаскивание — добавка для мыши; с клавиатуры то же делают кнопки внутри */}
            <div
              className="flex min-h-photos-drop flex-col items-center justify-center gap-md rounded-md border border-dashed border-outline bg-canvas p-xl text-center"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const items = e.dataTransfer.items;
                const hasFolder = [...items].some((i) => i.webkitGetAsEntry?.()?.isDirectory);
                if (hasFolder) void droppedFiles(items).then(choose);
                else void choose([...e.dataTransfer.files]);
              }}
            >
              {busy ? <Spinner /> : <Images className="size-icon text-mute" aria-hidden="true" />}
              <p className="text-body text-mute">
                {busy ? t.photos.bulk.searching : t.photos.bulk.drop}
              </p>
              <div className="flex flex-wrap justify-center gap-sm">
                <Button variant="soft" disabled={busy} onClick={() => folder.current?.click()}>
                  <FolderOpen aria-hidden="true" />
                  {t.photos.bulk.pickFolder}
                </Button>
                <Button variant="soft" disabled={busy} onClick={() => files.current?.click()}>
                  {t.photos.bulk.pickFiles}
                </Button>
              </div>
              <FileInput
                ref={folder}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                multiple
                // Выбор папки целиком — атрибут браузеров, в типах React его нет.
                {...{ webkitdirectory: "" }}
                onChange={(e) => void choose([...(e.target.files ?? [])])}
              />
              <FileInput
                ref={files}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                multiple
                accept=".zip,image/jpeg,image/png,image/webp"
                onChange={(e) => void choose([...(e.target.files ?? [])])}
              />
            </div>
            {error ? <FormAlert>{error}</FormAlert> : null}
            {plan ? <PlanSummary plan={plan} onUpload={() => void upload(plan.groups)} /> : null}
          </section>
        )}
      </div>
    </div>
  );
}

function PlanSummary({ plan, onUpload }: { plan: Plan; onUpload: () => void }) {
  const photos = plan.groups.reduce((n, g) => n + g.photos.length, 0);
  return (
    <div className="flex flex-col gap-md" aria-live="polite">
      <p className="text-body-strong tabular">
        {photos > 0
          ? t.photos.bulk.plan.found(photos, plan.groups.length, productsWord(plan.groups.length))
          : t.photos.bulk.plan.nothing}
      </p>
      {plan.unmatched.length > 0 ? (
        <div className="flex flex-col gap-xxs">
          <p className="text-small">{t.photos.bulk.plan.unmatched(plan.unmatched.length)}</p>
          <p className="text-small text-mute">
            {plan.unmatched.slice(0, 8).join(", ")}
            {plan.unmatched.length > 8 ? t.photos.bulk.plan.andMore(plan.unmatched.length - 8) : ""}
          </p>
        </div>
      ) : null}
      {plan.over > 0 ? (
        <p className="text-small text-mute">
          {t.photos.bulk.plan.over(plan.over, PRODUCTS.photosPerProduct)}
        </p>
      ) : null}
      {plan.heic > 0 ? (
        <p className="text-small text-mute">{t.photos.bulk.plan.heic(plan.heic)}</p>
      ) : null}
      {plan.notPhotos > 0 ? (
        <p className="text-small text-mute">{t.photos.bulk.plan.notPhotos(plan.notPhotos)}</p>
      ) : null}
      {photos > 0 ? (
        <Button className="w-fit" onClick={onUpload}>
          {t.photos.bulk.plan.upload(photos)}
        </Button>
      ) : null}
    </div>
  );
}

function UploadState({
  progress,
  running,
  onStop,
  onRetry,
  onStartOver,
}: {
  progress: Progress;
  running: boolean;
  onStop: () => void;
  onRetry: () => void;
  onStartOver: () => void;
}) {
  const handled = progress.done + progress.failed.length + progress.stopped;
  const heading = running
    ? t.photos.bulk.progress.running
    : progress.stopped > 0
      ? t.photos.bulk.progress.stopped
      : progress.failed.length > 0
        ? t.photos.bulk.progress.partial
        : t.common.done;
  return (
    <section className="flex flex-col gap-lg rounded-lg bg-surface p-xl">
      <h2 className="text-heading" role="status">
        {heading}
      </h2>
      <p className="text-body tabular">
        {t.photos.bulk.progress.done(progress.done, progress.total)}
        {progress.failed.length > 0 ? t.photos.bulk.progress.failed(progress.failed.length) : ""}
        {progress.stopped > 0 ? t.photos.bulk.progress.notStarted(progress.stopped) : ""}
      </p>
      <div
        className="h-sm overflow-hidden rounded-full bg-canvas"
        role="progressbar"
        aria-label={t.photos.bulk.progress.label}
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={handled}
      >
        <div
          className="h-full bg-brand"
          style={{
            width: `${progress.total ? Math.round((handled / progress.total) * 100) : 100}%`,
          }}
        />
      </div>
      {running ? (
        <div className="flex flex-wrap items-center justify-between gap-md">
          <p className="text-small text-mute">{t.photos.bulk.progress.keepTab}</p>
          <Button variant="ghost" onClick={onStop}>
            {t.photos.bulk.progress.stop}
          </Button>
        </div>
      ) : (
        <>
          {progress.failed.length > 0 ? (
            <ul className="flex flex-col gap-xxs text-small text-mute">
              {progress.failed.slice(0, 10).map((f) => (
                <li key={f.path}>{t.photos.bulk.progress.failedItem(f.path, f.reason)}</li>
              ))}
              {progress.failed.length > 10 ? (
                <li>{t.photos.bulk.progress.andMore(progress.failed.length - 10)}</li>
              ) : null}
            </ul>
          ) : null}
          <div className="flex flex-wrap items-center gap-sm">
            {progress.failed.length > 0 ? (
              <Button onClick={onRetry}>{t.photos.bulk.progress.retryFailed}</Button>
            ) : (
              <Link to={PRODUCTS_PATH} className={buttonVariants({ variant: "primary" })}>
                {t.photos.bulk.progress.toProducts}
              </Link>
            )}
            <Button variant="ghost" onClick={onStartOver}>
              {t.photos.bulk.progress.pickOther}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
/** «← Товары» над заголовком — как в карточке товара. */
function BackLink() {
  return (
    <Link
      to={PRODUCTS_PATH}
      className="-ml-xs flex min-h-touch w-fit items-center gap-xs text-small text-mute hover:text-ink"
    >
      <ArrowLeft className="size-icon-sm" aria-hidden="true" />
      {t.sections.products.title}
    </Link>
  );
}
