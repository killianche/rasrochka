// «Сканировать QR» на «Клиентах» (E2.8, D-123; 08 §4.2): покупатель показывает
// «Мой QR» в приложении, касса находит его за один скан. Два способа сразу:
// камера компьютера (jsQR — грузится, только когда окно открыто) и поле, в
// которое ручной сканер сам впишет код и нажмёт Enter. Свой клиент → карточка
// (там договоры и «Принять»); не клиент → только «нет среди ваших клиентов» и
// «Новый клиент» — ни имени, ни телефона: добавить можно по паспорту, как всегда.
import { CLIENT_QR_CODE, normalizeClientQr, webPath } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { useCan } from "@/access/can";
import { scanClientQr } from "@/api/adapter";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Plus, ScanQrCode } from "@/components/ui/icons";
import { FormAlert } from "@/features/auth/form-alert";

const S = t.clientQr.scan;
/** Кадр с камеры разбираем не чаще — экономим процессор кассы. */
const FRAME_MS = 250;
/** Длинная сторона кадра для разбора, пикселей. */
const FRAME_PX = 640;

export function QrScanButton() {
  const can = useCan("clients.qrScan");
  const [open, setOpen] = useState(false);
  if (!can) return null;
  return (
    <>
      <Button type="button" variant="soft" onClick={() => setOpen(true)}>
        <ScanQrCode className="size-icon-md" aria-hidden="true" />
        {S.open}
      </Button>
      {open ? <QrScanDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}

type Camera = "starting" | "on" | "off" | "denied";

export function QrScanDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const canCreate = useCan("clients.create");
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  // Кадр камеры уходит и возвращается («не клиент» → «Сканировать ещё»):
  // поток привязываем к каждому новому элементу.
  const attach = useCallback((element: HTMLVideoElement | null) => {
    video.current = element;
    if (element && stream.current && element.srcObject !== stream.current) {
      element.srcObject = stream.current;
      void element.play().catch(() => undefined);
    }
  }, []);
  const fieldId = useId();
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState(false);
  const [camera, setCamera] = useState<Camera>("starting");

  const scan = useMutation({
    mutationFn: scanClientQr,
    onSuccess: (r) => {
      if (r.result === "client") {
        onClose();
        void navigate({ to: webPath("client"), params: { personId: r.personId } });
      }
    },
  });
  const busy = scan.isPending;
  const notClient = scan.data?.result === "not_client";
  const paused = busy || notClient || scan.isError;

  const submit = useCallback(
    (raw: string) => {
      const value = normalizeClientQr(raw);
      if (!CLIENT_QR_CODE.test(value)) {
        setWrong(true);
        return;
      }
      setWrong(false);
      scan.mutate(value);
    },
    [scan.mutate],
  );

  // Модальное окно: фокус внутри, Esc и щелчок по затемнению закрывают.
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
    return () => {
      if (typeof element.close === "function" && element.open) element.close();
      opener?.focus();
    };
  }, []);

  // Камера: задняя, если есть; нет или запретили — остаётся поле.
  useEffect(() => {
    const media = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
    if (media?.getUserMedia === undefined) {
      setCamera("off");
      return;
    }
    let stopped = false;
    media
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((s) => {
        if (stopped) {
          for (const track of s.getTracks()) track.stop();
          return;
        }
        stream.current = s;
        attach(video.current);
        setCamera("on");
      })
      .catch((error: unknown) => {
        const name = error instanceof DOMException ? error.name : "";
        setCamera(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "off");
      });
    return () => {
      stopped = true;
      for (const track of stream.current?.getTracks() ?? []) track.stop();
      stream.current = null;
    };
  }, [attach]);

  // Разбор кадров, пока камера включена и ответа ещё нет.
  useEffect(() => {
    if (camera !== "on" || paused) return;
    let cancelled = false;
    let decode: ((data: Uint8ClampedArray, w: number, h: number) => string | null) | null = null;
    void import("jsqr").then(({ default: jsQR }) => {
      decode = (data, w, h) => jsQR(data, w, h, { inversionAttempts: "dontInvert" })?.data ?? null;
    });
    const canvas = document.createElement("canvas");
    const timer = setInterval(() => {
      const v = video.current;
      if (cancelled || decode === null || v === null || v.videoWidth === 0) return;
      // Кадр — не больше FRAME_PX по длинной стороне: QR на экране телефона
      // крупный, а полный кадр 1080p каждые 250 мс нагрузил бы кассу.
      const scale = Math.min(1, FRAME_PX / Math.max(v.videoWidth, v.videoHeight));
      canvas.width = Math.round(v.videoWidth * scale);
      canvas.height = Math.round(v.videoHeight * scale);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (ctx === null) return;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const found = decode(frame.data, frame.width, frame.height);
      // Чужой QR (ссылка, оплата) — подсказка, а камера ищет дальше.
      if (found !== null && CLIENT_QR_CODE.test(normalizeClientQr(found))) {
        cancelled = true;
        submit(found);
      } else if (found !== null) {
        setWrong(true);
      }
    }, FRAME_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [camera, paused, submit]);

  const again = () => {
    scan.reset();
    setCode("");
    setWrong(false);
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: щелчок по затемнению; с клавиатуры то же делает Esc
    <dialog
      ref={dialog}
      aria-labelledby="qr-scan-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
      className="m-auto w-[calc(100%-2*var(--space-lg))] max-w-form rounded-lg bg-sheet p-0 text-ink backdrop:bg-scrim"
    >
      <div className="flex flex-col gap-lg p-xl">
        <div className="flex flex-col gap-xs text-center">
          <h2 id="qr-scan-title" className="text-heading">
            {S.title}
          </h2>
          <p className="text-body text-mute">{S.lead}</p>
        </div>

        {notClient ? (
          <div className="flex flex-col items-center gap-sm text-center" role="status">
            <p className="text-body-strong">{S.notClient}</p>
            <p className="text-body text-mute">{S.notClientHint}</p>
            <div className="flex flex-wrap justify-center gap-sm">
              {canCreate ? (
                <Link to={webPath("client-new")} className={buttonVariants({ variant: "primary" })}>
                  <Plus className="size-icon-md" aria-hidden="true" />
                  {S.addClient}
                </Link>
              ) : null}
              <Button type="button" variant="soft" onClick={again}>
                {S.again}
              </Button>
            </div>
          </div>
        ) : (
          <>
            {camera === "on" || camera === "starting" ? (
              <div className="flex flex-col items-center gap-xs">
                {/* Без звука и подписей: кадр камеры только для наведения. */}
                <video
                  ref={attach}
                  muted
                  playsInline
                  aria-label={S.camera}
                  className="aspect-square w-full rounded-md bg-surface-2 object-cover"
                />
                <p className="text-small text-mute">{S.camera}</p>
              </div>
            ) : (
              <p className="text-small text-mute">
                {camera === "denied" ? S.cameraDenied : S.cameraOff}
              </p>
            )}
            <form
              className="flex flex-col gap-sm"
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                submit(code);
              }}
            >
              <label htmlFor={fieldId} className="text-small text-mute">
                {S.field}
              </label>
              <div className="flex gap-sm">
                <Input
                  id={fieldId}
                  // Ручной сканер печатает в поле с фокусом.
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  aria-describedby={`${fieldId}-hint`}
                  className="min-w-0 flex-1"
                />
                <Button type="submit" disabled={busy || code.trim() === ""}>
                  {busy ? S.searching : S.submit}
                </Button>
              </div>
              <p id={`${fieldId}-hint`} className="text-small text-mute">
                {S.fieldHint}
              </p>
            </form>
            {wrong ? <FormAlert>{S.wrongCode}</FormAlert> : null}
            {scan.isError ? (
              <div className="flex flex-col items-start gap-sm">
                <FormAlert>
                  {scan.error instanceof Error ? scan.error.message : t.common.failedRetry}
                </FormAlert>
                <Button type="button" variant="soft" onClick={again}>
                  {S.again}
                </Button>
              </div>
            ) : null}
          </>
        )}

        <Button type="button" variant="ghost" className="self-center" onClick={onClose}>
          {S.close}
        </Button>
      </div>
    </dialog>
  );
}
