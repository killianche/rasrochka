// Страница на телефоне «Снять телефоном» (этап 5, D-059, research/05 §7): QR
// в карточке товара открывает её без входа и приложения. Одна большая кнопка
// «Сфотографировать»; после снимка — «Ещё фото» и «Готово». Секрет ссылки —
// после «#» в адресе: на сервер сайта он не уходит. Снимок уменьшается здесь
// же (как в кабинете) — быстро и на мобильном интернете.
import { PRODUCTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { phonePhotoInfo, phonePhotoUpload } from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { FileInput } from "@/components/ui/field";
import { Camera, CircleCheck, Images, TriangleAlert } from "@/components/ui/icons";
import { failureText } from "@/features/auth/form-alert";
import { PhotoError, type ResizedPhoto, resizePhoto } from "@/features/products/photos";

const KEY = "rasrochka:photo-link";
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/**
 * Секрет из «#» — и сразу убрать его из адреса: в истории браузера (и её
 * облачной копии) ссылки с секретом не остаётся. Для перезагрузки страницы —
 * в sessionStorage этой вкладки.
 */
const tokenFromHash = () => {
  const value = window.location.hash.replace(/^#/, "");
  if (TOKEN.test(value)) {
    try {
      window.sessionStorage.setItem(KEY, value);
    } catch {
      // Частный режим без хранилища — перезагрузка потребует QR заново.
    }
    window.history.replaceState(null, "", window.location.pathname);
    return value;
  }
  try {
    const kept = window.sessionStorage.getItem(KEY);
    return kept && TOKEN.test(kept) ? kept : null;
  } catch {
    return null;
  }
};

/** Текст ошибки для телефона: что случилось и что нажать. */
function phoneError(error: unknown): string {
  if (error instanceof PhotoError) return error.message;
  if (error instanceof ApiFailure && error.kind === "rate_limited") {
    return t.phonePhoto.rateLimited;
  }
  return failureText(error, 0) ?? t.phonePhoto.uploadFailed;
}

export function PhonePhotoPage() {
  const [token] = useState(tokenFromHash);
  const info = useQuery({
    queryKey: ["phone-photo", token],
    queryFn: () => phonePhotoInfo(token as string),
    enabled: token !== null,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
  if (token === null || (info.error instanceof ApiFailure && info.error.status === 404)) {
    return (
      <Screen>
        <Message icon={TriangleAlert} title={t.phonePhoto.expired.title}>
          {t.phonePhoto.expired.body}
        </Message>
      </Screen>
    );
  }
  if (info.isError) {
    return (
      <Screen>
        <Message icon={TriangleAlert} title={t.phonePhoto.notOpened}>
          {phoneError(info.error)}
        </Message>
        <Button className="w-full" onClick={() => void info.refetch()}>
          {t.common.retry}
        </Button>
      </Screen>
    );
  }
  if (!info.data) {
    return (
      <Screen>
        <div className="grid flex-1 place-items-center">
          <Spinner />
        </div>
      </Screen>
    );
  }
  return <Uploader token={token} info={info.data} />;
}

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-phone-page flex-col gap-xl bg-canvas px-lg py-xl text-ink">
      {children}
    </main>
  );
}

function Message({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Camera;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-md text-center"
      role="status"
    >
      <Icon className="size-phone-icon text-mute" aria-hidden="true" />
      <h1 className="text-title">{title}</h1>
      <p className="text-body text-mute">{children}</p>
    </div>
  );
}

function Uploader({
  token,
  info,
}: {
  token: string;
  info: { productTitle: string; storeName: string; photosLeft: number };
}) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [left, setLeft] = useState(info.photosLeft);
  const [sent, setSent] = useState<ResizedPhoto[]>([]);
  const [finished, setFinished] = useState(false);
  // Неудачный снимок не теряем: «Отправить ещё раз» пошлёт его же.
  const [lastFile, setLastFile] = useState<File | null>(null);
  const send = useMutation({
    mutationFn: async (file: File) => {
      const resized = await resizePhoto(file);
      const result = await phonePhotoUpload(token, resized);
      return { resized, left: result.photosLeft };
    },
    onSuccess: ({ resized, left: next }) => {
      setSent((list) => [...list, resized]);
      setLeft(next);
      setLastFile(null);
    },
    onError: (error) => {
      // С компьютера тем временем добавили фото до 10 — больше не предлагаем.
      if (error instanceof ApiFailure && error.status === 409) setLeft(0);
    },
  });
  const pick = (files: FileList | null) => {
    const file = files?.[0];
    if (file && !send.isPending) {
      setLastFile(file);
      send.mutate(file);
    }
    for (const input of [camera.current, gallery.current]) if (input) input.value = "";
  };
  const expired = send.error instanceof ApiFailure && send.error.status === 404;

  if (finished || expired) {
    return (
      <Screen>
        {expired ? (
          <Message icon={TriangleAlert} title={t.phonePhoto.expired.title}>
            {t.phonePhoto.expired.bodyShort}
          </Message>
        ) : (
          <Message icon={CircleCheck} title={t.common.done}>
            {sent.length > 0
              ? t.phonePhoto.finished.sent(sent.length)
              : t.phonePhoto.finished.nothing}
          </Message>
        )}
      </Screen>
    );
  }

  const busy = send.isPending;
  const limit = send.error instanceof ApiFailure && send.error.status === 409;
  const error = send.isError && !expired && !limit ? phoneError(send.error) : null;
  const retry =
    error && lastFile ? (
      <Button className="h-phone-action w-full text-heading" onClick={() => send.mutate(lastFile)}>
        {t.phonePhoto.retrySend}
      </Button>
    ) : null;
  const inputs = (
    <>
      <FileInput
        ref={camera}
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => pick(e.target.files)}
      />
      <FileInput
        ref={gallery}
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => pick(e.target.files)}
      />
    </>
  );
  return (
    <Screen>
      <header className="flex flex-col gap-xxs">
        <p className="text-small text-mute">{info.storeName}</p>
        <h1 className="text-title">{info.productTitle}</h1>
      </header>
      {inputs}
      {left === 0 && sent.length === 0 ? (
        <Message icon={CircleCheck} title={t.phonePhoto.limit.title}>
          {t.phonePhoto.limit.body(PRODUCTS.photosPerProduct)}
        </Message>
      ) : sent.length === 0 ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => camera.current?.click()}
          className="flex min-h-phone-shoot flex-col items-center justify-center gap-md rounded-xl bg-brand text-on-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink active:bg-brand-pressed disabled:opacity-80"
        >
          {busy ? <Spinner /> : <Camera className="size-phone-shoot-icon" aria-hidden="true" />}
          <span className="text-title">{busy ? t.phonePhoto.uploading : t.phonePhoto.shoot}</span>
        </button>
      ) : (
        <>
          <ul className="grid grid-cols-3 gap-sm" aria-label={t.phonePhoto.sentList}>
            {sent.map((p, i) => (
              <li
                key={`${i}-${p.thumb.length}`}
                className="aspect-square overflow-hidden rounded-md bg-surface"
              >
                <img
                  src={`data:image/webp;base64,${p.thumb}`}
                  alt={t.phonePhoto.photoAlt(i + 1)}
                  className="size-full object-cover"
                />
              </li>
            ))}
          </ul>
          <p className="text-body" role="status">
            {t.phonePhoto.sentSummary(sent.length)}
            {left === 0 ? t.phonePhoto.noMore(PRODUCTS.photosPerProduct) : ""}
          </p>
          {retry ??
            (left > 0 ? (
              <Button
                className="h-phone-action w-full text-heading"
                disabled={busy}
                onClick={() => camera.current?.click()}
              >
                {busy ? <Spinner /> : <Camera aria-hidden="true" />}
                {busy ? t.common.loading : t.phonePhoto.morePhoto}
              </Button>
            ) : null)}
          <Button
            variant="soft"
            className="h-phone-button w-full"
            disabled={busy}
            onClick={() => setFinished(true)}
          >
            {t.common.done}
          </Button>
        </>
      )}
      {error ? (
        <p className="text-body text-danger-ink" role="alert">
          {error}
        </p>
      ) : null}
      {sent.length === 0 ? retry : null}
      {left > 0 ? (
        <Button
          variant="ghost"
          className="w-full"
          disabled={busy}
          onClick={() => gallery.current?.click()}
        >
          <Images aria-hidden="true" />
          {t.phonePhoto.fromGallery}
        </Button>
      ) : null}
    </Screen>
  );
}
