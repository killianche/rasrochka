// Проверка справки «Долга нет» по коду (цикл 11, Д-8) — открытая страница без
// входа: адрес …/proverka печатается на справке. Показывает только магазин,
// номер договора и даты — имя и суммы есть на самой справке.
import { formatDate, t } from "@rasrochka/texts";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { checkCertificate } from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { CircleCheck, SearchX } from "@/components/ui/icons";
import { AuthLayout, StepHeader } from "@/features/auth/auth-layout";
import { FormAlert } from "@/features/auth/form-alert";

const K = t.contracts.payoff.check;
/** 16 знаков Crockford base32 — дефисы и пробелы не считаются (как на сервере). */
const CODE = /^[0-9A-HJKMNP-TV-Z]{16}$/i;

export function PayoffCheckPage() {
  const [code, setCode] = useState("");
  const [tried, setTried] = useState(false);
  const plain = code
    .replace(/[\s-]/g, "")
    .replace(/[oO]/g, "0")
    .replace(/[iIlL]/g, "1");
  const valid = CODE.test(plain);
  const check = useMutation({ mutationFn: () => checkCertificate(plain) });
  const r = check.data;
  return (
    <AuthLayout>
      <StepHeader title={K.title}>{K.lead}</StepHeader>
      <form
        className="flex flex-col gap-lg"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (valid) check.mutate();
        }}
      >
        <TextField
          id="payoff-code"
          label={K.label}
          value={code}
          placeholder={K.placeholder}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          {...(tried && !valid ? { error: K.invalidFormat } : {})}
          onChange={(v) => {
            setCode(v);
            check.reset();
          }}
        />
        <Button type="submit" disabled={check.isPending}>
          {check.isPending ? <Spinner /> : null}
          {K.submit}
        </Button>
      </form>
      {check.error ? (
        <FormAlert>
          {check.error instanceof ApiFailure ? check.error.message : t.common.somethingWrongRetry}
        </FormAlert>
      ) : null}
      {r === null || r === "revoked" ? (
        <section role="status" className="flex items-start gap-md rounded-lg bg-surface p-lg">
          <SearchX className="size-icon-lg shrink-0 text-tone-danger-ink" aria-hidden="true" />
          <p className="text-body">{r === null ? K.notFound : K.revoked}</p>
        </section>
      ) : r ? (
        <section role="status" className="flex flex-col gap-md rounded-lg bg-surface p-lg">
          <p className="flex items-center gap-sm text-heading text-tone-good-ink">
            <CircleCheck className="size-icon-lg shrink-0" aria-hidden="true" />
            {K.valid}
          </p>
          <dl className="flex flex-col gap-xs">
            {(
              [
                [K.store, r.store],
                [K.contract, r.number],
                [K.closed, formatDate(r.closedOn)],
                [K.issued, formatDate(r.issuedOn)],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-md">
                <dt className="text-body text-mute">{label}</dt>
                <dd className="text-right text-body-strong tabular">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-small text-mute">{K.privacy}</p>
        </section>
      ) : null}
    </AuthLayout>
  );
}
