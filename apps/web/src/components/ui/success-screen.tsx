// Экран успеха (цикл 12): объёмная картинка, одна фраза, одна кнопка «Готово»
// и тихая ссылка на следующий шаг. Картинка проявляется с лёгким увеличением
// за --duration-chart-fill (300 мс), при уменьшении движения — сразу. Диктор
// слышит фразу сразу (role="status"). Тот же экран в приложениях — ui-native
// SuccessScreen.
import type { IllustrationName } from "@rasrochka/illustrations";
import { t } from "@rasrochka/texts";
import type { ReactNode } from "react";
import { Illustration } from "@/components/illustration";
import { Button } from "./button";

export function SuccessScreen({
  art = "check",
  title,
  text,
  onDone,
  doneLabel = t.common.done,
  next,
}: {
  art?: IllustrationName;
  title: string;
  text?: ReactNode;
  onDone: () => void;
  doneLabel?: string;
  /** Тихий следующий шаг: ссылка или кнопка-ссылка. */
  next?: ReactNode;
}) {
  return (
    <section className="mx-auto flex w-full max-w-form flex-col items-center gap-xl px-lg py-xxl text-center">
      <Illustration name={art} size="lg" className="success-in" />
      {/* Объявляется только фраза — узкая область, без кнопки (ревью цикла 12). */}
      <div role="status" className="flex flex-col gap-xs">
        <h2 className="text-title">{title}</h2>
        {text ? <p className="text-body text-mute">{text}</p> : null}
      </div>
      <Button className="w-full sm:w-auto sm:px-xxxl" onClick={onDone}>
        {doneLabel}
      </Button>
      {next}
    </section>
  );
}
