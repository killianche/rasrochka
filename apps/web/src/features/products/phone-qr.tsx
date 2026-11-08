// «Снять телефоном» в карточке товара (D-059): QR на 15 минут для этого
// товара. Пока окно открыто, карточка сама подтягивает новые фото; закрыли
// окно — ссылка отозвана. QR — чёрным по белому в любой теме: так его
// уверенно читает камера.
import { PRODUCTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { renderSVG } from "uqr";
import { type ProductDto, productQueryOptions, startPhotoLink, stopPhotoLink } from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Smartphone } from "@/components/ui/icons";
import { FormAlert, failureText } from "@/features/auth/form-alert";

export function PhoneQrButton({
  product,
  onProduct,
}: {
  product: ProductDto;
  onProduct: (p: ProductDto) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <Smartphone aria-hidden="true" />
        {t.phonePhoto.qr.open}
      </Button>
      {open ? (
        <QrDialog product={product} onProduct={onProduct} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function QrDialog({
  product,
  onProduct,
  onClose,
}: {
  product: ProductDto;
  onProduct: (p: ProductDto) => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const link = useQuery({
    queryKey: ["photo-link", product.id],
    queryFn: async () => {
      const created = await startPhotoLink(product.id);
      // Срок — по часам сервера: если часы компьютера врут, отсчёт всё равно верный.
      return { ...created, deadline: Date.now() + created.expiresInSec * 1000 };
    },
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
  });
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);
  // «now» обновляется раз в 15 с — не больше срока жизни ссылки.
  const minutesLeft = link.data
    ? Math.min(
        PRODUCTS.photoLinkLifetimeMin,
        Math.max(0, Math.ceil((link.data.deadline - now) / 60_000)),
      )
    : 0;
  const live = link.data !== undefined && minutesLeft > 0;
  // Пока окно открыто — новые фото с телефона появляются в карточке сами.
  const fresh = useQuery({
    ...productQueryOptions(product.id),
    // Код устарел или не создался — спрашивать незачем.
    refetchInterval: live ? 3000 : false,
    // Окно живёт не больше 15 минут: ждём фото и когда вкладка не в фокусе
    // (человек смотрит в телефон, а не на компьютер).
    refetchIntervalInBackground: true,
    staleTime: 0,
  });
  const before = useRef(product.photos.length);
  // Сколько было при открытии окна — «добавлено с телефона» считаем от него.
  const atOpen = useRef(product.photos.length);
  useEffect(() => {
    if (fresh.data && fresh.data.photos.length !== before.current) {
      before.current = fresh.data.photos.length;
      onProduct(fresh.data);
    }
  }, [fresh.data, onProduct]);
  // Последняя выданная ссылка — её и отзываем при закрытии окна.
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = link.data?.token ?? tokenRef.current;
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
    return () => {
      if (typeof element.close === "function" && element.open) element.close();
      opener?.focus();
      // Закрыли окно — ссылка больше не работает.
      const token = tokenRef.current;
      if (token) void stopPhotoLink(product.id, token).catch(() => undefined);
      queryClient.removeQueries({ queryKey: ["photo-link", product.id] });
    };
  }, [product.id, queryClient]);

  const url = link.data ? `${window.location.origin}/photo#${link.data.token}` : null;
  const added = (fresh.data?.photos.length ?? product.photos.length) - atOpen.current;
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: щелчок по затемнению; с клавиатуры то же делает Esc
    <dialog
      ref={dialog}
      aria-labelledby="qr-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
      className="m-auto w-[calc(100%-2*var(--space-lg))] max-w-form rounded-lg bg-sheet p-0 text-ink backdrop:bg-scrim"
    >
      <div className="flex flex-col items-center gap-lg p-xl text-center">
        <h2 id="qr-title" className="text-heading">
          {t.phonePhoto.qr.open}
        </h2>
        <p className="text-body text-mute">{t.phonePhoto.qr.hint}</p>
        {link.isError ? (
          <FormAlert>{failureText(link.error, 0) ?? t.common.failedRetry}</FormAlert>
        ) : url === null ? (
          <Spinner />
        ) : minutesLeft === 0 ? (
          <div className="flex flex-col items-center gap-sm">
            <p className="text-body">{t.phonePhoto.qr.expired}</p>
            <Button type="button" onClick={() => void link.refetch()}>
              {t.phonePhoto.qr.renew}
            </Button>
          </div>
        ) : (
          <>
            {/* QR — по стандарту тёмный на светлом в любой теме, иначе камера не прочтёт. */}
            <img
              src={`data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(url, { border: 4 }))}`}
              alt={t.phonePhoto.qr.alt}
              width={240}
              height={240}
              className="rounded-md"
            />
            <p className="text-small text-mute">
              {t.phonePhoto.qr.left(minutesLeft, product.title)}
            </p>
          </>
        )}
        {added > 0 ? (
          <p className="text-body-strong" role="status">
            {t.phonePhoto.qr.added(added)}
          </p>
        ) : null}
        <Button type="button" variant="soft" className="w-full" onClick={onClose}>
          {t.common.done}
        </Button>
      </div>
    </dialog>
  );
}
