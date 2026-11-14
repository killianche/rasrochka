// «Новый клиент» (08 §4.1 шаг 1, D-072, D-074): сначала номер → поиск на
// платформе. Уже ваш клиент — открыть карточку; человек платформы — добавить
// по паспорту (доказательство, что документ в руках); нет — короткая форма с
// подставленным номером. Нажатий до заведённого клиента — четыре.
import { type PassportScan, webPath } from "@rasrochka/rules";
import { formatPhoneE164, t } from "@rasrochka/texts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { useCan } from "@/access/can";
import {
  type ClientCard,
  createNewClient,
  linkExistingClient,
  lookupPersonByPhone,
  type PersonLookup,
} from "@/api/adapter";
import { Page } from "@/components/page";
import { Spinner } from "@/components/spinner";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DateField,
  Field,
  FieldLabel,
  FieldMessage,
  FormFooter,
  focusFirstInvalid,
  Textarea,
  TextField,
} from "@/components/ui/field";
import { ArrowLeft, Lock, UserCheck } from "@/components/ui/icons";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { PhoneField } from "@/features/auth/phone-field";
import { useMe } from "@/features/shell/me-context";
import { isMobileNational, toE164 } from "@/lib/phone";
import {
  buildClient,
  type ClientErrors,
  type ClientField,
  type ClientValues,
  EMPTY_CLIENT,
  passportErrors,
  prefillFromQuery,
} from "./client-form";
import { PassportScanButton } from "./passport-scan/passport-scan-button";

const SCAN = t.clients.passport.scan;
/** Поле, подставленное сканом, — подсвечено, пока продавец его не поправил (D-136). */
const SCANNED_FIELD = "bg-warning-soft";

/** Поля скана, которые есть в форме, — без пустых. */
function scannedValues<K extends string>(
  scan: PassportScan,
  keys: readonly K[],
): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  for (const key of keys) {
    const value = (scan as Record<string, string | undefined>)[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/** Подсветка и подпись «Сверьте с паспортом» у подставленного поля. */
const scanMark = (scanned: ReadonlySet<string>, field: string) =>
  scanned.has(field) ? { hint: SCAN.check, className: SCANNED_FIELD, "data-scanned": "true" } : {};

function ScanSummary({ count }: { count: number }) {
  return count > 0 ? (
    <p role="status" className="rounded-md bg-warning-soft p-md text-small text-warning-ink">
      {SCAN.filled(count)}
    </p>
  ) : null;
}

/** Адреса разделов — из списка SECTIONS, у них тип string (как в «Товарах»). */
const CLIENTS_PATH: string = webPath("clients");

/**
 * `query` — что набрали в поиске договора (номер и/или ФИО); `onChosen` — из
 * мастера договора: клиент сохранён или уже ваш — обратно в договор с ним.
 */
export function ClientNewPage({
  query = "",
  onChosen,
  onBack,
}: {
  query?: string;
  onChosen?: (personId: string) => void;
  onBack?: () => void;
} = {}) {
  const canCreate = useCan("clients.create");
  const me = useMe();
  // Свой предел поиска (М-5): у магазина на проверке он меньше.
  const pendingOrg = me.orgs.find((o) => o.orgId === me.activeOrg?.orgId)?.status === "pending";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [prefill] = useState(() => prefillFromQuery(query));
  const [national, setNational] = useState(prefill.phone);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [found, setFound] = useState<{ phone: string; result: PersonLookup } | null>(null);

  const lookup = useMutation({
    mutationFn: (phone: string) => lookupPersonByPhone(phone).then((result) => ({ phone, result })),
    onSuccess: setFound,
  });

  const opened = async (client: ClientCard) => {
    await queryClient.invalidateQueries({ queryKey: ["clients"] });
    if (onChosen) onChosen(client.id);
    else await navigate({ to: webPath("client"), params: { personId: client.id } });
  };

  if (!canCreate) {
    return (
      <StateCard
        icon={Lock}
        art="lock"
        title={t.clients.find.title}
        titleLevel={1}
        action={<BackToList onBack={onBack} />}
      >
        <p>{t.clients.noAccessCreate()}</p>
      </StateCard>
    );
  }

  const onFind = (event: FormEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    if (national.length < 10) {
      setPhoneError(t.auth.phone.incomplete);
      return focusFirstInvalid(form);
    }
    if (!isMobileNational(national)) {
      setPhoneError(t.auth.phone.notMobile);
      return focusFirstInvalid(form);
    }
    setPhoneError(null);
    lookup.mutate(toE164(national));
  };

  const reset = () => {
    setFound(null);
    lookup.reset();
  };

  return (
    <Page title={t.clients.find.title} subtitle={found ? undefined : t.clients.find.lead}>
      <div className="flex max-w-content flex-col gap-xl">
        <BackToList onBack={onBack} />
        {found === null ? (
          <form onSubmit={onFind} noValidate className="flex max-w-form flex-col gap-lg">
            <div className="flex flex-col gap-sm">
              <FieldLabel htmlFor="client-phone" label={t.clients.find.phoneLabel} />
              <PhoneField
                id="client-phone"
                name="phone"
                autoFocus
                value={national}
                onValueChange={setNational}
                aria-invalid={phoneError ? true : undefined}
                aria-describedby="client-phone-message"
              />
              <FieldMessage
                id="client-phone-message"
                {...(phoneError
                  ? { error: phoneError }
                  : { hint: t.clients.find.limitHint(pendingOrg) })}
              />
            </div>
            {lookup.isError ? <FormAlert>{failureText(lookup.error, 0)}</FormAlert> : null}
            <Button
              type="submit"
              disabled={lookup.isPending}
              className="w-full sm:w-auto sm:self-start"
            >
              {lookup.isPending ? <Spinner /> : null}
              {lookup.isPending ? t.clients.find.searching : t.clients.find.submit}
            </Button>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-md">
              <span className="text-body-strong">{formatPhoneE164(found.phone)}</span>
              <Button variant="link" onClick={reset}>
                {t.clients.find.changePhone}
              </Button>
              <span className="text-small text-mute">
                {t.clients.find.leftToday(found.result.leftToday)}
              </span>
            </div>
            {found.result.person?.isClient && found.result.person.id ? (
              <StateCard
                icon={UserCheck}
                title={t.clients.own.title(found.result.person.displayName)}
                action={
                  onChosen ? (
                    <Button onClick={() => onChosen(found.result.person?.id ?? "")}>
                      {t.clients.forContract.pick}
                    </Button>
                  ) : (
                    <Link
                      to={webPath("client")}
                      params={{ personId: found.result.person.id }}
                      className={buttonVariants({ variant: "primary" })}
                    >
                      {t.clients.own.open}
                    </Link>
                  )
                }
              >
                <p>{t.clients.find.lead}</p>
              </StateCard>
            ) : found.result.person ? (
              <LinkByPassport
                phone={found.phone}
                name={found.result.person.displayName}
                onDone={opened}
              />
            ) : (
              <NewClientForm phone={found.phone} initial={prefill.values} onDone={opened} />
            )}
          </>
        )}
      </div>
    </Page>
  );
}

function BackToList({ onBack }: { onBack?: (() => void) | undefined }) {
  if (onBack) {
    return (
      <Button variant="link" className="self-start" onClick={onBack}>
        <ArrowLeft className="size-icon-md" aria-hidden="true" />
        {t.clients.forContract.back}
      </Button>
    );
  }
  return (
    <Link
      to={CLIENTS_PATH}
      className={buttonVariants({ variant: "link", className: "self-start" })}
    >
      <ArrowLeft className="size-icon-md" aria-hidden="true" />
      {t.clients.card.toList}
    </Link>
  );
}

function LinkByPassport({
  phone,
  name,
  onDone,
}: {
  phone: string;
  name: string;
  onDone: (client: ClientCard) => Promise<void>;
}) {
  const [lastName, setLastName] = useState("");
  const [series, setSeries] = useState("");
  const [number, setNumber] = useState("");
  const [errors, setErrors] = useState<ClientErrors>({});
  const [scanned, setScanned] = useState<ReadonlySet<string>>(new Set());
  const edited = (field: string, apply: (v: string) => void) => (value: string) => {
    apply(value);
    setScanned((s) => (s.has(field) ? new Set([...s].filter((f) => f !== field)) : s));
  };
  const onScan = (scan: PassportScan) => {
    const found = scannedValues(scan, ["lastName", "series", "number"] as const);
    if (found.lastName !== undefined) setLastName(found.lastName);
    if (found.series !== undefined) setSeries(found.series);
    if (found.number !== undefined) setNumber(found.number);
    setScanned((s) => new Set([...s, ...Object.keys(found)]));
  };
  const link = useMutation({
    mutationFn: () => linkExistingClient(phone, lastName.trim(), { series, number }),
    onSuccess: onDone,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = passportErrors(series, number);
    if (lastName.trim() === "") found.lastName = t.clients.form.required;
    setErrors(found);
    if (Object.keys(found).length === 0) link.mutate();
    else focusFirstInvalid(event.currentTarget as HTMLFormElement);
  };
  return (
    <form onSubmit={submit} noValidate className="flex max-w-form flex-col gap-lg card p-xl">
      <h2 className="text-heading">{t.clients.existing.title(name)}</h2>
      <p className="text-body text-mute">{t.clients.existing.lead}</p>
      <PassportScanButton onScan={onScan} />
      <ScanSummary count={scanned.size} />
      <TextField
        id="link-last-name"
        label={t.clients.existing.lastName}
        value={lastName}
        autoComplete="off"
        error={errors.lastName}
        onChange={edited("lastName", setLastName)}
        {...scanMark(scanned, "lastName")}
      />
      <div className="grid gap-md sm:grid-cols-2">
        <TextField
          id="link-series"
          label={t.clients.passport.series}
          value={series}
          inputMode="numeric"
          autoComplete="off"
          maxLength={5}
          error={errors.series}
          onChange={edited("series", setSeries)}
          {...scanMark(scanned, "series")}
        />
        <TextField
          id="link-number"
          label={t.clients.passport.number}
          value={number}
          inputMode="numeric"
          autoComplete="off"
          maxLength={7}
          error={errors.number}
          onChange={edited("number", setNumber)}
          {...scanMark(scanned, "number")}
        />
      </div>
      {link.isError ? <FormAlert>{failureText(link.error, 0)}</FormAlert> : null}
      <Button type="submit" disabled={link.isPending} className="w-full sm:w-auto sm:self-start">
        {link.isPending ? <Spinner /> : null}
        {link.isPending ? t.clients.existing.submitting : t.clients.existing.submit}
      </Button>
    </form>
  );
}

/** Что скан заполняет в «Новом клиенте». */
const SCAN_FIELDS = [
  "lastName",
  "firstName",
  "middleName",
  "birthDate",
  "series",
  "number",
  "issuedBy",
  "issuedAt",
  "divisionCode",
] as const satisfies readonly ClientField[];

function NewClientForm({
  phone,
  initial = EMPTY_CLIENT,
  onDone,
}: {
  phone: string;
  initial?: ClientValues;
  onDone: (client: ClientCard) => Promise<void>;
}) {
  const [values, setValues] = useState<ClientValues>(initial);
  const [errors, setErrors] = useState<ClientErrors>({});
  const [scanned, setScanned] = useState<ReadonlySet<string>>(new Set());
  const create = useMutation({ mutationFn: createNewClient, onSuccess: onDone });
  const set = (field: ClientField) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    setScanned((s) => (s.has(field) ? new Set([...s].filter((f) => f !== field)) : s));
  };
  const err = (field: ClientField) => (errors[field] ? { error: errors[field] } : {});
  // Скан подставляет только прочитанное; остальное, что уже вписано, не трогает.
  const onScan = (scan: PassportScan) => {
    const found = scannedValues(scan, SCAN_FIELDS);
    setValues((v) => ({ ...v, ...found }));
    setScanned((s) => new Set([...s, ...Object.keys(found)]));
  };
  const mark = (field: ClientField) => scanMark(scanned, field);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const built = buildClient(values, phone);
    setErrors(built.errors);
    if (built.body) create.mutate(built.body);
    else focusFirstInvalid(event.currentTarget as HTMLFormElement);
  };

  return (
    <form onSubmit={submit} noValidate className="flex max-w-form flex-col gap-lg">
      <div className="flex flex-col gap-xs">
        <h2 className="text-heading">{t.clients.form.title}</h2>
        <p className="text-body text-mute">{t.clients.form.lead}</p>
      </div>
      {/* Скан заполняет и ФИО, и паспорт — кнопка над всеми полями (D-136). */}
      <PassportScanButton onScan={onScan} />
      <ScanSummary count={scanned.size} />
      <TextField
        id="lastName"
        label={t.clients.form.lastName}
        required
        autoFocus
        autoComplete="family-name"
        value={values.lastName}
        onChange={set("lastName")}
        {...err("lastName")}
        {...mark("lastName")}
      />
      <TextField
        id="firstName"
        label={t.clients.form.firstName}
        required
        autoComplete="given-name"
        value={values.firstName}
        onChange={set("firstName")}
        {...err("firstName")}
        {...mark("firstName")}
      />
      <TextField
        id="middleName"
        label={t.clients.form.middleName}
        optional
        autoComplete="additional-name"
        value={values.middleName}
        onChange={set("middleName")}
        {...err("middleName")}
        {...mark("middleName")}
      />
      <DateField
        id="birthDate"
        label={t.clients.form.birthDate}
        optional
        value={values.birthDate}
        onChange={set("birthDate")}
        {...err("birthDate")}
        {...mark("birthDate")}
      />
      <div className="flex flex-col gap-sm">
        <div className="flex items-center justify-between gap-md">
          <FieldLabel htmlFor="whatsapp" label={t.clients.form.whatsapp} optional />
          {values.whatsapp === "" ? (
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={() => set("whatsapp")(phone.slice(2))}
            >
              {t.clients.form.samePhone}
            </Button>
          ) : null}
        </div>
        <PhoneField
          id="whatsapp"
          name="whatsapp"
          autoComplete="off"
          value={values.whatsapp}
          onValueChange={set("whatsapp")}
          aria-invalid={errors.whatsapp ? true : undefined}
          aria-describedby="whatsapp-message"
        />
        <FieldMessage id="whatsapp-message" {...err("whatsapp")} />
      </div>
      <fieldset aria-labelledby="passport-title" className="flex flex-col gap-md card p-lg">
        <h3 id="passport-title" className="text-body-strong">
          {t.clients.passport.legend}
          <span className="font-normal text-mute"> {t.common.optional}</span>
        </h3>
        <p className="text-small text-mute">{t.clients.passport.privacy}</p>
        <div className="grid gap-md sm:grid-cols-2">
          <TextField
            id="series"
            label={t.clients.passport.series}
            inputMode="numeric"
            autoComplete="off"
            maxLength={5}
            value={values.series}
            onChange={set("series")}
            {...err("series")}
            {...mark("series")}
          />
          <TextField
            id="number"
            label={t.clients.passport.number}
            inputMode="numeric"
            autoComplete="off"
            maxLength={7}
            value={values.number}
            onChange={set("number")}
            {...err("number")}
            {...mark("number")}
          />
        </div>
        <TextField
          id="issuedBy"
          label={t.clients.passport.issuedBy}
          autoComplete="off"
          value={values.issuedBy}
          onChange={set("issuedBy")}
          {...err("issuedBy")}
          {...mark("issuedBy")}
        />
        <div className="grid gap-md sm:grid-cols-2">
          <DateField
            id="issuedAt"
            label={t.clients.passport.issuedAt}
            value={values.issuedAt}
            onChange={set("issuedAt")}
            {...err("issuedAt")}
            {...mark("issuedAt")}
          />
          <TextField
            id="divisionCode"
            label={t.clients.passport.divisionCode}
            inputMode="numeric"
            autoComplete="off"
            maxLength={7}
            value={values.divisionCode}
            onChange={set("divisionCode")}
            {...err("divisionCode")}
            {...mark("divisionCode")}
          />
        </div>
      </fieldset>
      <TextField
        id="address"
        label={t.clients.form.address}
        optional
        autoComplete="street-address"
        value={values.address}
        onChange={set("address")}
        {...err("address")}
      />
      <Field
        id="note"
        label={t.clients.form.note}
        optional
        hint={t.clients.form.noteHint}
        error={errors.note}
      >
        <Textarea value={values.note} onChange={(e) => set("note")(e.target.value)} />
      </Field>
      <FormFooter>
        {create.isError ? <FormAlert>{failureText(create.error, 0)}</FormAlert> : null}
        <Button
          type="submit"
          disabled={create.isPending}
          className="w-full lg:w-auto lg:self-start"
        >
          {create.isPending ? <Spinner /> : null}
          {create.isPending ? t.clients.form.submitting : t.clients.form.submit}
        </Button>
      </FormFooter>
    </form>
  );
}
