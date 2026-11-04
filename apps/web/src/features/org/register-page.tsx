// Регистрация магазина (E1.1, 03 US-02, D-051): тип, название и по желанию
// ИНН, адрес, телефон. После отправки магазин «на проверке», вы — владелец,
// кабинет сразу открывает его. Ошибки — у поля; сеть, 409 и прочее — под формой.
import { t } from "@rasrochka/texts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { type FormEvent, useState } from "react";
import { meQueryOptions, registerStore } from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { Spinner } from "@/components/spinner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthLayout, StepHeader } from "@/features/auth/auth-layout";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { PhoneField } from "@/features/auth/phone-field";
import { cn } from "@/lib/utils";
import {
  EMPTY_VALUES,
  FIELD_ORDER,
  type FieldErrors,
  LIMITS,
  type RegisterField,
  type RegisterValues,
  serverFieldErrors,
  toRequest,
  validate,
} from "./register-form";

const KINDS: Array<{ value: RegisterValues["kind"]; title: string; hint: string }> = (
  ["store", "installment_company"] as const
).map((value) => ({
  value,
  title: t.domain.orgKind[value],
  hint: t.org.register.kindHint[value],
}));

export function RegisterStorePage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [values, setValues] = useState<RegisterValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<FieldErrors>({});

  const register = useMutation({
    mutationFn: registerStore,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: meQueryOptions().queryKey });
      await navigate({ to: "/" });
    },
    onError: (error) => showErrors(serverFieldErrors(error)),
  });

  /** Ошибки у полей и фокус на первое неверное — клавиатуре и читалке не искать. */
  const showErrors = (found: FieldErrors) => {
    setErrors(found);
    const first = FIELD_ORDER.find((field) => found[field] !== undefined);
    if (first !== undefined) document.getElementById(first)?.focus();
  };

  const set = <K extends keyof RegisterValues>(key: K, value: RegisterValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    if (key !== "kind") setErrors((current) => ({ ...current, [key]: undefined }));
    // Ответ сервера устарел, как только поле поправили.
    if (register.isError) register.reset();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = validate(values);
    showErrors(found);
    if (Object.keys(found).length > 0) return;
    register.mutate(toRequest(values));
  };

  const hasFieldError = Object.values(errors).some(Boolean);
  const error = register.error;
  // 429: отсчёта на этом экране нет — называем время из Retry-After.
  const waitSec = error instanceof ApiFailure ? (error.retryAfterSec ?? 60) : 0;
  const message = hasFieldError ? null : failureText(error, waitSec);

  return (
    <AuthLayout>
      <form className="flex flex-col gap-xl" onSubmit={submit} noValidate>
        <Link
          to="/"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-md self-start")}
        >
          <ArrowLeft aria-hidden="true" />
          {t.common.back}
        </Link>
        <StepHeader title={t.org.register.title}>{t.org.register.lead}</StepHeader>

        <fieldset className="rise flex flex-col gap-sm [--rise-step:1]">
          <legend className="mb-sm text-small text-mute">{t.org.register.kindLegend}</legend>
          <div className="flex flex-col overflow-hidden rounded-lg bg-surface">
            {KINDS.map((kind) => (
              <label
                key={kind.value}
                className="flex min-h-row cursor-pointer items-center gap-md border-b border-hairline px-lg py-md last:border-b-0 hover:bg-surface-pressed"
              >
                <input
                  type="radio"
                  name="kind"
                  value={kind.value}
                  checked={values.kind === kind.value}
                  onChange={() => set("kind", kind.value)}
                  className="size-icon-sm shrink-0 accent-brand"
                />
                <span className="flex min-w-0 flex-col">
                  <span className="text-body-strong">{kind.title}</span>
                  <span className="text-small text-mute">{kind.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <TextField
          id="name"
          label={t.common.fields.name}
          required
          hint={t.org.register.nameHint}
          value={values.name}
          error={errors.name}
          maxLength={LIMITS.nameMax}
          autoComplete="organization"
          onChange={(value) => set("name", value)}
        />
        <TextField
          id="inn"
          label={t.common.fields.inn}
          optional
          value={values.inn}
          error={errors.inn}
          inputMode="numeric"
          className="tabular"
          // Без maxLength: браузер обрезал бы вставку «0601 0123 4567» до
          // разбора и 12 цифр ИП молча стали бы 10. Режем уже цифры.
          onChange={(value) => set("inn", value.replace(/\D/g, "").slice(0, 12))}
        />
        <TextField
          id="address"
          label={t.common.fields.address}
          optional
          value={values.address}
          error={errors.address}
          maxLength={LIMITS.addressMax}
          autoComplete="street-address"
          onChange={(value) => set("address", value)}
        />
        <div className="flex flex-col gap-sm">
          <FieldLabel htmlFor="phone" label={t.common.fields.storePhone} optional />
          <PhoneField
            id="phone"
            name="phone"
            value={values.phone}
            onValueChange={(next) => set("phone", next)}
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={errors.phone ? "phone-message" : undefined}
          />
          <FieldMessage id="phone-message" error={errors.phone} />
        </div>

        {message ? <FormAlert>{message}</FormAlert> : null}
        <Button type="submit" disabled={register.isPending} className="w-full">
          {register.isPending ? <Spinner /> : null}
          {register.isPending ? t.org.register.submitting : t.org.register.submit}
        </Button>
      </form>
    </AuthLayout>
  );
}

function FieldLabel({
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
      {optional ? <span className="font-normal text-mute">{t.org.register.optional}</span> : null}
    </Label>
  );
}

function FieldMessage({ id, error, hint }: { id: string; error?: string; hint?: string }) {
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

function TextField({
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
  id: RegisterField;
  label: string;
  hint?: string;
  optional?: boolean;
  required?: boolean;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  className?: string;
  maxLength?: number;
  inputMode?: "numeric" | "text";
  autoComplete?: string;
}) {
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
