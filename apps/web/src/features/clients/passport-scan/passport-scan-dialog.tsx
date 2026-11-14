// Окно «Скан паспорта» (фаза 4 п. 2, D-136): камера компьютера или планшета
// («Снять») либо фото из файла (на телефоне — сразу камера). Распознавание —
// в этой вкладке (./ocr), фото не сохраняется и на сервер не уходит: окно
// отдаёт форме только поля, сохраняет их продавец сам, после сверки.
// Отдельный кусок сборки — грузится по нажатию «Сканировать паспорт».
import type { PassportScan } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { type ChangeEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { ModalDialog } from "@/components/modal-dialog";
import { Spinner } from "@/components/spinner";
import { Button, buttonVariants } from "@/components/ui/button";
import { FileInput } from "@/components/ui/field";
import { Camera, ImagePlus, ShieldCheck } from "@/components/ui/icons";
import { FormAlert } from "@/features/auth/form-alert";
import { cn } from "@/lib/utils";
import type { PassportReader } from "./ocr";

const S = t.clients.passport.scan;

type CameraState = "starting" | "on" | "off" | "denied";
type Phase = "aim" | "reading" | "failed" | "engineFailed";

export function PassportScanDialog({
  onResult,
  onClose,
}: {
  /** Хоть одно поле прочитано — окно закрывается само. */
  onResult: (scan: PassportScan) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const reader = useRef<Promise<PassportReader> | null>(null);
  const fileId = useId();
  const [camera, setCamera] = useState<CameraState>("starting");
  const [phase, setPhase] = useState<Phase>("aim");
  const [ready, setReady] = useState(false);
  // Окно закрыто — ответ движка, пришедший позже, в форму не идёт.
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const attach = useCallback((element: HTMLVideoElement | null) => {
    video.current = element;
    if (element && stream.current && element.srcObject !== stream.current) {
      element.srcObject = stream.current;
      void element.play().catch(() => undefined);
    }
  }, []);

  // Движок — сразу при открытии: пока продавец наводит камеру, модель качается.
  useEffect(() => {
    const loading = import("./ocr").then((m) => m.createPassportReader());
    reader.current = loading;
    let alive = true;
    loading.then(
      () => alive && setReady(true),
      () => alive && setPhase("engineFailed"),
    );
    return () => {
      alive = false;
      void loading.then((r) => r.close()).catch(() => undefined);
    };
  }, []);

  // Камера: задняя, если есть; нет или запретили — остаётся «Выбрать фото».
  useEffect(() => {
    const media = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
    if (media?.getUserMedia === undefined) {
      setCamera("off");
      return;
    }
    let stopped = false;
    media
      .getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      })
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

  const read = async (source: HTMLVideoElement | Blob) => {
    setPhase("reading");
    let engine: PassportReader;
    try {
      engine = await (reader.current ?? Promise.reject(new Error("passport-scan: нет движка")));
    } catch {
      if (open.current) setPhase("engineFailed");
      return;
    }
    try {
      const scan = await engine.read(source);
      if (!open.current) return;
      if (Object.keys(scan).length === 0) {
        setPhase("failed");
        return;
      }
      onResult(scan);
      onClose();
    } catch {
      if (open.current) setPhase("failed");
    }
  };

  const shoot = () => {
    if (video.current && video.current.videoWidth > 0) void read(video.current);
  };

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Сразу отпускаем файл из поля: ссылка на фото не живёт дольше разбора.
    event.target.value = "";
    if (file) void read(file);
  };

  const busy = phase === "reading";

  return (
    <ModalDialog title={S.title} onClose={onClose}>
      {() => (
        <>
          <p className="text-body text-mute">{S.lead}</p>
          {camera === "on" || camera === "starting" ? (
            // Без звука: кадр камеры только для наведения, никуда не пишется.
            <video
              ref={attach}
              muted
              playsInline
              aria-label={S.camera}
              className="aspect-[4/3] w-full rounded-md bg-surface-2 object-cover"
            />
          ) : (
            <p className="text-small text-mute">
              {camera === "denied" ? S.cameraDenied : S.cameraOff}
            </p>
          )}
          <p className="flex items-start gap-sm text-small text-mute">
            <ShieldCheck className="size-icon-md shrink-0 text-brand" aria-hidden="true" />
            {S.privacy}
          </p>
          <div role="status" aria-live="polite" className="flex flex-col gap-sm">
            {busy ? (
              <p className="flex items-center gap-sm text-body">
                <Spinner />
                {ready ? S.reading : S.preparing}
              </p>
            ) : null}
            {phase === "failed" ? <FormAlert live={false}>{S.failed}</FormAlert> : null}
            {phase === "engineFailed" ? <FormAlert live={false}>{S.engineFailed}</FormAlert> : null}
          </div>
          <div className="flex flex-wrap gap-sm">
            {camera === "on" ? (
              <Button type="button" onClick={shoot} disabled={busy || phase === "engineFailed"}>
                <Camera className="size-icon-md" aria-hidden="true" />
                {phase === "failed" ? S.again : S.shoot}
              </Button>
            ) : null}
            <label
              htmlFor={fileId}
              aria-disabled={busy || phase === "engineFailed" ? true : undefined}
              className={cn(
                buttonVariants({ variant: "soft" }),
                "cursor-pointer aria-disabled:pointer-events-none aria-disabled:opacity-50",
              )}
            >
              <ImagePlus className="size-icon-md" aria-hidden="true" />
              {S.pickFile}
            </label>
            <FileInput
              id={fileId}
              accept="image/*"
              // На телефоне — сразу задняя камера, на компьютере — выбор файла.
              capture="environment"
              disabled={busy || phase === "engineFailed"}
              onChange={pick}
            />
          </div>
          <Button type="button" variant="ghost" className="self-center" onClick={onClose}>
            {S.close}
          </Button>
        </>
      )}
    </ModalDialog>
  );
}
