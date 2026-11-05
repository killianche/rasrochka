// «Как вам платят» (E1.6): реквизиты, которые покупатель видит в приложении
// в «Как оплатить» — СБП (номер, банк, получатель), карта, наличные (адрес,
// часы), подсказка. Меняет владелец (org.paymentDetails.edit), остальные
// сотрудники только смотрят. Правка — в аудит (функция базы, 0019).
import { formatDateTime, t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useRef, useState } from "react";
import { useCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  type PaymentDetailsBody,
  type PaymentDetailsState,
  paymentDetailsKey,
  paymentDetailsQueryOptions,
  savePaymentDetails,
} from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { OfflineBanner } from "@/components/states/offline-banner";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button } from "@/components/ui/button";
import { FormFooter, focusFirstInvalid, TextField } from "@/components/ui/field";
import { FormAlert, failureText } from "@/features/auth/form-alert";

const K = t.paymentDetails;
const FIELDS = [
  "sbpPhone",
  "sbpBank",
  "recipient",
  "cardNumber",
  "cashAddress",
  "cashHours",
  "note",
] as const;
type Field = (typeof FIELDS)[number];
type Form = Record<Field, string>;

const toForm = (state: PaymentDetailsState): Form =>
  Object.fromEntries(FIELDS.map((f) => [f, state.details?.[f] ?? ""])) as Form;

const toBody = (form: Form): PaymentDetailsBody =>
  Object.fromEntries(
    FIELDS.map((f) => [f, form[f].trim() === "" ? null : form[f].trim()]),
  ) as never;

export function PaymentDetailsPage() {
  const query = useQuery(paymentDetailsQueryOptions());
  const section = sectionById("payment-details");
  return (
    <Page title={section.title}>
      {query.data === undefined ? (
        query.isError ? (
          <ErrorState
            error={query.error}
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
          />
        ) : (
          <PageSkeleton />
        )
      ) : (
        <div className="flex flex-col gap-xl">
          {query.isError ? <OfflineBanner dataUpdatedAt={query.dataUpdatedAt} /> : null}
          <PaymentDetailsForm state={query.data} />
        </div>
      )}
    </Page>
  );
}

function PaymentDetailsForm({ state }: { state: PaymentDetailsState }) {
  const canEdit = useCan("org.paymentDetails.edit");
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<Form>(() => toForm(state));
  const [sbpError, setSbpError] = useState<string | undefined>();
  const save = useMutation({
    mutationFn: savePaymentDetails,
    onSuccess: (next) => {
      queryClient.setQueryData(paymentDetailsKey, next);
      setForm(toForm(next));
    },
  });
  const set = (field: Field) => (value: string) => {
    save.reset();
    setSbpError(undefined);
    setForm((f) => ({ ...f, [field]: value }));
  };

  if (!canEdit && state.details === null) {
    return (
      <StateCard
        icon={sectionById("payment-details").icon}
        title={t.sections["payment-details"].empty.title}
      >
        {K.emptyReadOnly}
      </StateCard>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const sbp = [form.sbpPhone, form.sbpBank, form.recipient].map((v) => v.trim() !== "");
    if (sbp.some(Boolean) && !sbp.every(Boolean)) {
      setSbpError(K.sbpIncomplete);
      focusFirstInvalid(formRef.current);
      return;
    }
    save.mutate(toBody(form));
  };
  const field = (f: Field, label: string, hint?: string, extra: object = {}) => (
    <TextField
      id={`pd-${f}`}
      label={label}
      value={form[f]}
      onChange={set(f)}
      readOnly={!canEdit}
      optional={f !== "sbpPhone" && f !== "sbpBank" && f !== "recipient"}
      {...(hint ? { hint } : {})}
      {...(sbpError && f === "sbpPhone" ? { error: sbpError } : {})}
      {...extra}
    />
  );

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex max-w-form flex-col gap-xl">
      <p className="text-mute">{canEdit ? K.lead : K.readOnly}</p>
      <fieldset className="flex flex-col gap-lg">
        <legend className="mb-md text-heading">{K.sbp}</legend>
        {field("sbpPhone", K.sbpPhone, undefined, { inputMode: "tel", autoComplete: "off" })}
        {field("sbpBank", K.sbpBank, K.sbpBankHint)}
        {field("recipient", K.recipient, K.recipientHint)}
      </fieldset>
      <fieldset className="flex flex-col gap-lg">
        <legend className="mb-md text-heading">{K.card}</legend>
        {field("cardNumber", K.card, K.cardHint, { inputMode: "numeric", autoComplete: "off" })}
      </fieldset>
      <fieldset className="flex flex-col gap-lg">
        <legend className="mb-md text-heading">{K.cash}</legend>
        {field("cashAddress", K.cashAddress, K.cashAddressHint)}
        {field("cashHours", K.cashHours, K.cashHoursHint)}
      </fieldset>
      {field("note", K.note, K.noteHint)}
      {save.isError ? <FormAlert>{failureText(save.error, 0)}</FormAlert> : null}
      {save.isSuccess ? <p role="status">{K.saved}</p> : null}
      {canEdit ? (
        <FormFooter className="sm:flex-row sm:items-center">
          <Button type="submit" disabled={save.isPending} className="w-full sm:w-auto">
            {save.isPending ? K.saving : K.save}
          </Button>
          {state.updatedAt ? (
            <span className="text-small text-mute">
              {K.updatedAt(formatDateTime(state.updatedAt))}
            </span>
          ) : null}
        </FormFooter>
      ) : null}
    </form>
  );
}
