// Поле формы: подпись (с «· необязательно»), ввод, подсказка или ошибка под
// ним — одно на все формы кабинета (регистрация магазина, клиент).
import { t } from "@rasrochka/texts";
import type * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormAlert } from "@/features/auth/form-alert";

export function FieldLabel({
  htmlFor,
  label,
  optional,
}: {
  htmlFor: string;
  label: string;
  optional?: boolean;
}) {
  return (
    <Label htmlFor={htmlFor}>
      {label}
      {optional ? <span className="font-normal text-mute">{t.common.optional}</span> : null}
    </Label>
  );
}

export function FieldMessage({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (error) {
    return (
      <div id={id}>
        <FormAlert live={false}>{error}</FormAlert>
      </div>
    );
  }
  return hint ? (
    <p id={id} className="text-small text-mute">
      {hint}
    </p>
  ) : null;
}

export function TextField({
  id,
  label,
  hint,
  optional,
  required,
  value,
  error,
  onChange,
  className,
  ...input
}: {
  id: string;
  label: string;
  hint?: string;
  optional?: boolean;
  required?: boolean;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  className?: string;
} & Omit<React.ComponentProps<"input">, "id" | "value" | "onChange" | "className" | "required">) {
  const messageId = `${id}-message`;
  const described = error !== undefined || hint !== undefined;
  return (
    <div className="flex flex-col gap-sm">
      <FieldLabel htmlFor={id} label={label} {...(optional ? { optional } : {})} />
      <Input
        id={id}
        name={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-required={required ? true : undefined}
        aria-describedby={described ? messageId : undefined}
        {...(className ? { className } : {})}
        {...input}
      />
      <FieldMessage id={messageId} {...(error ? { error } : {})} {...(hint ? { hint } : {})} />
    </div>
  );
}

/**
 * После отправки с ошибками — фокус на первое поле с ошибкой: диктор прочитает
 * поле и его ошибку (aria-describedby), клавиатура сразу там (разбор
 * 2026-11-04, угол 2, п. 5; GOV.UK «Error summary», HIG). Ошибки приходят из
 * состояния — фокус ставим после отрисовки.
 */
export function focusFirstInvalid(form: HTMLFormElement | null): void {
  requestAnimationFrame(() => {
    form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}
