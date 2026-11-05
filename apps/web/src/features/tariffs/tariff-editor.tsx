// Редактор «Условий рассрочки» (E1.2, раскадровка prototype/catalog/terms-edit):
// слева — сроки и наценка, первый взнос, круглый платёж и «другой способ
// расчёта»; справа — живой пример «Как увидит клиент» (ядро в браузере).
// Одно главное действие — «Сохранить» внизу. Введённое не теряется: ошибка
// сохранения оставляет форму как есть, уход со страницы спрашивает.
import { formatRub, TERM_MIN, type TermOption } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ChevronDown, Plus, X } from "lucide-react";
import { type FormEvent, type ReactNode, useId, useMemo, useRef, useState } from "react";
import { sectionById } from "@/access/sections";
import {
  invalidateProducts,
  saveTariff,
  saveTariffProducts,
  type TariffDto,
  type TariffProduct,
  tariffProductsOptions,
  tariffQueryOptions,
  tariffsQueryOptions,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { NoAccess } from "@/features/sections/no-access";
import { useOrgWritable } from "@/features/shell/pending-org-notice";
import { useCanEditTariffs } from "./access";
import {
  draftFromDto,
  EXAMPLE_PRICE,
  type FieldErrors,
  formatCoef,
  formatPer100,
  GENERAL,
  type MarkupMode,
  markupForTerm,
  PAYMENT_ROUNDS,
  PRESET,
  parseCoef,
  parsePer100,
  parseRubles,
  previewOptions,
  type RangeDraft,
  serverErrors,
  type TariffDraft,
  TERM_CHOICES,
  validateDraft,
} from "./tariff-form";
import { TariffProducts } from "./tariff-products";
import { monthsWord } from "./words";

const TARIFFS_PATH: string = sectionById("tariffs").path;

/** /tariffs/new и /tariffs/$id — с загрузкой, ошибкой и «нет доступа». */
export function TariffEditorPage({ id }: { id?: string }) {
  const canEdit = useCanEditTariffs();
  if (!canEdit) return <NoAccess section={sectionById("tariffs")} />;
  return id === undefined ? <TariffEditor initial={PRESET} /> : <ExistingTariff id={id} />;
}

function ExistingTariff({ id }: { id: string }) {
  const tariff = useQuery(tariffQueryOptions(id));
  // Черновик — по данным, а не на каждую перерисовку: иначе «есть несохранённое»
  // сравнивалось бы с новым объектом и уход без правок начал бы спрашивать.
  const initial = useMemo(
    () => (tariff.data === undefined ? null : draftFromDto(tariff.data)),
    [tariff.data],
  );
  if (tariff.data !== undefined && initial !== null) {
    return <TariffEditor key={tariff.data.updatedAt} id={id} initial={initial} />;
  }
  if (tariff.isError) {
    return (
      <ErrorState
        error={tariff.error}
        onRetry={() => void tariff.refetch()}
        retrying={tariff.isFetching}
      />
    );
  }
  return <PageSkeleton />;
}

const MODE_LABEL: Record<MarkupMode, { title: string; hint: string }> = t.tariffs.editor.mode;

function TariffEditor({ initial, id }: { initial: TariffDraft; id?: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const [server, setServer] = useState<FieldErrors>({});
  const [priceText, setPriceText] = useState(EXAMPLE_PRICE);
  const [downText, setDownText] = useState("");
  const [term, setTerm] = useState<number | null>(null);
  // Уйти с несохранёнными изменениями — только после вопроса (ничего не теряется).
  // Ref, а не состояние: проверка вызывается при переходе, после сохранения
  // перерисовки ещё не было, а старое значение заблокировало бы уход.
  const unsaved = useRef(false);
  const createdId = useRef<string | undefined>(undefined);
  const [base] = useState(initial);
  // Товары особых условий: у сохранённых — с сервера, у новых — пусто.
  const stored = useQuery({ ...tariffProductsOptions(id ?? ""), enabled: id !== undefined });
  const [picked, setPicked] = useState<TariffProduct[] | null>(null);
  const chosen = picked ?? stored.data ?? [];
  unsaved.current = draft !== base || picked !== null;
  useBlocker({
    shouldBlockFn: () => unsaved.current && !window.confirm(t.tariffs.editor.leaveConfirm),
    enableBeforeUnload: () => unsaved.current,
  });

  const validation = useMemo(() => validateDraft(draft), [draft]);
  const examplePrice = parseRubles(priceText);
  const exampleDown = downText.trim() === "" ? undefined : parseRubles(downText);
  const options = useMemo(
    () =>
      examplePrice === null || examplePrice === 0 || exampleDown === null
        ? null
        : previewOptions(draft, {
            priceKop: BigInt(examplePrice),
            ...(exampleDown === undefined ? {} : { downKop: BigInt(exampleDown) }),
          }),
    [draft, examplePrice, exampleDown],
  );

  const writable = useOrgWritable();
  const save = useMutation({
    mutationFn: async (input: Parameters<typeof saveTariff>[0]) => {
      // Условия уже создались, а список товаров не сохранился (связь) — повтор
      // заменяет их, а не создаёт вторые.
      const target = input.id ?? createdId.current;
      const result = await saveTariff(target ? { id: target, body: input.body } : input);
      createdId.current = result.id;
      // Особые условия — сразу и список товаров (он заменяется целиком).
      return input.body.appliesTo === "selected"
        ? saveTariffProducts(
            result.id,
            chosen.map((p) => p.id),
          )
        : result;
    },
    onSuccess: async (result: TariffDto) => {
      unsaved.current = false;
      queryClient.setQueryData(tariffQueryOptions(result.id).queryKey, result);
      await queryClient.invalidateQueries({ queryKey: tariffsQueryOptions().queryKey });
      await queryClient.invalidateQueries({ queryKey: ["tariff-products"] });
      // «от X» у товаров считается по особым условиям — списки товаров устарели.
      await invalidateProducts(queryClient);
      await navigate({ to: TARIFFS_PATH });
    },
    onError: (error) => {
      if (error instanceof ApiFailure && error.status === 400) {
        setServer(serverErrors(error.details, error.code));
      }
    },
  });

  const update = (patch: Partial<TariffDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setServer({});
    if (save.isError) save.reset();
  };

  const errors: FieldErrors = attempted ? { ...validation.errors, ...server } : server;
  // Список товаров условий ещё не пришёл с сервера — сохранять нельзя: замена
  // целиком стёрла бы ненагруженных.
  const productsLoading =
    draft.appliesTo === "selected" &&
    id !== undefined &&
    picked === null &&
    stored.data === undefined;
  const noProducts = draft.appliesTo === "selected" && !productsLoading && chosen.length === 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setAttempted(true);
    if (validation.body === null) {
      const first = Object.keys(validation.errors)[0];
      if (first !== undefined) focusField(first);
      return;
    }
    if (noProducts || productsLoading) {
      focusField("products");
      return;
    }
    save.mutate(id === undefined ? { body: validation.body } : { id, body: validation.body });
  };

  // Ошибка сервера без поля формы (неизвестный ключ) — общей строкой внизу.
  const general =
    server[GENERAL] ??
    (save.isError && Object.keys(server).length === 0 ? failureText(save.error, 0) : null);
  const priceLabel = examplePrice ? formatRub(BigInt(examplePrice)) : null;

  return (
    <form className="flex flex-col gap-xl" onSubmit={submit} noValidate>
      <div className="rise flex flex-col gap-xs">
        <Link
          to={TARIFFS_PATH}
          className="-ml-xs flex w-fit items-center gap-xs text-small text-mute hover:text-ink"
        >
          <ArrowLeft className="size-icon-sm" aria-hidden="true" />
          {t.domain.installment.tariffs}
        </Link>
        <h1 className="text-title">{draft.name.trim() || t.tariffs.editor.newTitle}</h1>
      </div>

      <div className="grid items-start gap-xl lg:grid-cols-tariff-editor">
        <div className="flex min-w-0 flex-col gap-lg">
          <Card title={t.common.fields.name}>
            <TextField
              id="name"
              label={t.tariffs.editor.name.label}
              hint={t.tariffs.editor.name.hint}
              value={draft.name}
              error={errors.name}
              maxLength={60}
              onChange={(name) => update({ name })}
            />
          </Card>

          <Card title={t.tariffs.editor.appliesTo.title}>
            <Chips
              id="appliesTo"
              label={t.tariffs.editor.appliesTo.title}
              value={draft.appliesTo}
              options={[
                { value: "all" as const, label: t.tariffs.editor.appliesTo.all },
                { value: "selected" as const, label: t.tariffs.editor.appliesTo.selected },
              ]}
              onChange={(appliesTo) => update({ appliesTo })}
            />
            {draft.appliesTo === "selected" ? (
              productsLoading ? (
                stored.isError ? (
                  <div className="flex flex-wrap items-center gap-md">
                    <FormAlert>{t.tariffs.editor.appliesTo.loadFailed}</FormAlert>
                    <Button type="button" variant="soft" onClick={() => void stored.refetch()}>
                      {t.common.retry}
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-sm text-small text-mute">
                    <Spinner /> {t.tariffs.editor.appliesTo.loading}
                  </div>
                )
              ) : (
                <TariffProducts
                  value={chosen}
                  onChange={setPicked}
                  priceMinKop={parseRubles(draft.priceMin)}
                  priceMaxKop={parseRubles(draft.priceMax)}
                  error={attempted && noProducts ? t.tariffs.editor.appliesTo.required : undefined}
                />
              )
            ) : (
              <p className="text-small text-mute">{t.tariffs.editor.appliesTo.allText}</p>
            )}
          </Card>

          <Card title={t.tariffs.editor.markup.title} text={t.tariffs.editor.markup.text}>
            <TermPicker
              terms={draft.terms}
              error={errors.terms}
              onChange={(terms) => update({ terms })}
            />
            <MarkupInputs
              draft={draft}
              errors={errors}
              options={options}
              priceLabel={priceLabel}
              update={update}
            />
            {errors.markup ? (
              <div id="markup" tabIndex={-1} className="outline-none">
                <FormAlert live={false}>{errors.markup}</FormAlert>
              </div>
            ) : null}
            <p className="text-small text-mute">{t.tariffs.editor.markup.termMin(TERM_MIN)}</p>
          </Card>

          <Card title={t.domain.installment.downPayment}>
            <div className="grid gap-md sm:grid-cols-2">
              <SuffixField
                id="downMin"
                label={t.tariffs.editor.down.min}
                suffix={t.tariffs.per100}
                value={draft.downMin}
                error={errors.downMin}
                onChange={(downMin) => update({ downMin })}
              />
              <SuffixField
                id="downMax"
                label={t.tariffs.editor.down.max}
                suffix={t.tariffs.per100}
                value={draft.downMax}
                error={errors.downMax}
                onChange={(downMax) => update({ downMax })}
              />
            </div>
            <DownHint options={options} priceLabel={priceLabel} />
            <Check
              checked={draft.allowZeroDown}
              onChange={(allowZeroDown) => update({ allowZeroDown })}
            >
              {t.tariffs.editor.down.zeroAllowed}
            </Check>
          </Card>

          <Card title={t.tariffs.editor.round.title}>
            <Chips
              id="paymentRound"
              label={t.tariffs.editor.round.label}
              value={draft.paymentRound}
              options={PAYMENT_ROUNDS.map((kop) => ({
                value: kop,
                label: t.tariffs.editor.round.option(formatRub(BigInt(kop))),
              }))}
              onChange={(paymentRound) => update({ paymentRound })}
            />
            <RoundHint options={options} term={term} />
          </Card>

          <Advanced draft={draft} errors={errors} update={update} />
        </div>

        <Preview
          options={options}
          problem={Object.values(validation.errors)[0] ?? null}
          term={term}
          onTerm={setTerm}
          priceText={priceText}
          downText={downText}
          onPrice={setPriceText}
          onDown={setDownText}
          priceInvalid={examplePrice === null || examplePrice === 0}
          downInvalid={exampleDown === null}
        />
      </div>

      <div className="sticky bottom-(--bottom-bar) z-10 -mx-lg flex flex-wrap items-center justify-between gap-md border-t border-hairline bg-canvas px-lg py-md sm:-mx-xxl sm:px-xxl">
        <div className="flex min-w-0 flex-col gap-xxs">
          <CompactExample options={options} term={term} />
          {general ? (
            <FormAlert>{general}</FormAlert>
          ) : attempted && (validation.body === null || noProducts) ? (
            <FormAlert>{t.tariffs.editor.checkFields}</FormAlert>
          ) : (
            <p className="text-small text-mute">{t.tariffs.editor.onlyNew}</p>
          )}
        </div>
        {writable ? (
          <Button type="submit" disabled={save.isPending || productsLoading} className="min-w-save">
            {save.isPending ? <Spinner /> : null}
            {save.isPending ? t.tariffs.editor.saving : t.common.save}
          </Button>
        ) : (
          <p className="text-small-strong">{t.tariffs.editor.readOnly}</p>
        )}
      </div>
    </form>
  );
}

// ------------------------------------------------------------------ части формы

/** id поля в DOM по ключу ошибки: «markup.6» → «markup-6». */
const fieldId = (key: string) => key.replace(/\./g, "-");

/**
 * Фокус на поле с ошибкой. Поле может быть в свёрнутом «Другом способе…» —
 * раскрываем его и ставим фокус после перерисовки.
 */
function focusField(key: string) {
  const el = document.getElementById(fieldId(key));
  if (el === null) return;
  const details = el.closest("details");
  if (details !== null) details.open = true;
  requestAnimationFrame(() => el.focus());
}

function Card({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-lg rounded-lg bg-surface p-xl">
      <div className="flex flex-col gap-xxs">
        <h2 className="text-heading">{title}</h2>
        {text ? <p className="text-small text-mute">{text}</p> : null}
      </div>
      {children}
    </section>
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
  value,
  error,
  onChange,
  maxLength,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  error?: string | undefined;
  onChange: (value: string) => void;
  maxLength?: number;
}) {
  const dom = fieldId(id);
  return (
    <div className="flex flex-col gap-sm">
      <Label htmlFor={dom}>{label}</Label>
      <Input
        id={dom}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${dom}-message` : undefined}
        {...(maxLength ? { maxLength } : {})}
      />
      <FieldMessage
        id={`${dom}-message`}
        {...(error ? { error } : {})}
        {...(hint ? { hint } : {})}
      />
    </div>
  );
}

/** Число с подписью справа: «18 | ₽ с каждых 100 ₽». */
function SuffixField({
  id,
  label,
  prefix,
  suffix,
  value,
  error,
  onChange,
  hint,
  srLabel,
}: {
  id: string;
  label?: string;
  prefix?: string;
  suffix: string;
  value: string;
  error?: string | undefined;
  onChange: (value: string) => void;
  hint?: ReactNode;
  /** Подпись для читалки, когда видимой подписи нет. */
  srLabel?: string;
}) {
  const dom = fieldId(id);
  const suffixId = `${dom}-suffix`;
  return (
    <div className="flex min-w-0 flex-col gap-sm">
      {label ? <Label htmlFor={dom}>{label}</Label> : null}
      <div
        className={`flex h-input items-center gap-sm rounded-md border bg-canvas px-lg focus-within:border-brand focus-within:ring-1 focus-within:ring-brand ${
          error ? "border-danger ring-1 ring-danger" : "border-field-edge"
        }`}
      >
        {prefix ? (
          <span className="text-body text-mute" aria-hidden="true">
            {prefix}
          </span>
        ) : null}
        <input
          id={dom}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-label={label ? undefined : srLabel}
          aria-describedby={[suffixId, error ? `${dom}-message` : null].filter(Boolean).join(" ")}
          className="tabular h-full w-0 min-w-digits flex-1 bg-transparent text-body text-ink outline-none"
        />
        <span id={suffixId} className="shrink-0 text-small text-mute">
          {suffix}
        </span>
      </div>
      {error ? <FieldMessage id={`${dom}-message`} error={error} /> : hint}
    </div>
  );
}

function TermPicker({
  terms,
  error,
  onChange,
}: {
  terms: number[];
  error?: string | undefined;
  onChange: (terms: number[]) => void;
}) {
  const toggle = (term: number) =>
    onChange(
      terms.includes(term)
        ? terms.filter((x) => x !== term)
        : [...terms, term].sort((a, b) => a - b),
    );
  return (
    <fieldset className="flex flex-col gap-sm" id="terms" tabIndex={-1}>
      <legend className="mb-sm text-small-strong">{t.tariffs.editor.markup.termsLegend}</legend>
      <div className="flex flex-wrap gap-sm">
        {TERM_CHOICES.map((term) => {
          const on = terms.includes(term);
          return (
            <button
              key={term}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(term)}
              className={`h-touch min-w-term cursor-pointer rounded-full border px-lg text-small-strong transition-colors ${
                on
                  ? "border-brand bg-brand-soft text-brand-soft-ink"
                  : "border-outline bg-canvas text-ink hover:bg-surface-pressed"
              }`}
            >
              {t.tariffs.monthsShort(term)}
            </button>
          );
        })}
      </div>
      {error ? <FormAlert live={false}>{error}</FormAlert> : null}
    </fieldset>
  );
}

function MarkupInputs({
  draft,
  errors,
  options,
  priceLabel,
  update,
}: {
  draft: TariffDraft;
  errors: FieldErrors;
  options: TermOption[] | null;
  priceLabel: string | null;
  update: (patch: Partial<TariffDraft>) => void;
}) {
  const per100 = t.tariffs.per100;
  switch (draft.mode) {
    case "table": {
      const coef = draft.tableInput === "coef";
      return (
        <ul className="flex flex-col divide-y divide-hairline">
          {draft.terms.map((term) => {
            const m = markupForTerm(options, term);
            return (
              <li key={term} className="grid items-start gap-sm py-md sm:grid-cols-term-row">
                <label
                  htmlFor={fieldId(`markup.${term}`)}
                  className="text-body-strong sm:flex sm:h-input sm:items-center"
                >
                  {term} {monthsWord(term)}
                </label>
                <div className="max-w-markup">
                  <SuffixField
                    id={`markup.${term}`}
                    prefix={coef ? "×" : "+"}
                    suffix={coef ? t.tariffs.editor.markup.coefSuffix : per100}
                    value={draft.table[term] ?? ""}
                    error={errors[`markup.${term}`]}
                    onChange={(text) => update({ table: { ...draft.table, [term]: text } })}
                    hint={
                      m !== null && priceLabel ? (
                        <p className="text-small text-mute tabular">
                          {t.tariffs.editor.markup.forProduct(formatRub(m), priceLabel)}
                        </p>
                      ) : undefined
                    }
                  />
                </div>
              </li>
            );
          })}
        </ul>
      );
    }
    case "per_month":
      return (
        <SuffixField
          id="perMonth"
          label={t.tariffs.editor.markup.perMonth}
          prefix="+"
          suffix={per100}
          value={draft.perMonth}
          error={errors.perMonth}
          onChange={(perMonth) => update({ perMonth })}
        />
      );
    case "linear":
      return (
        <div className="grid gap-md sm:grid-cols-2">
          <SuffixField
            id="linearBase"
            label={t.tariffs.editor.markup.linearBase}
            prefix="+"
            suffix={per100}
            value={draft.linearBase}
            error={errors.linearBase}
            onChange={(linearBase) => update({ linearBase })}
          />
          <SuffixField
            id="linearPerMonth"
            label={t.tariffs.editor.markup.linearPerMonth}
            prefix="+"
            suffix={per100}
            value={draft.linearPerMonth}
            error={errors.linearPerMonth}
            onChange={(linearPerMonth) => update({ linearPerMonth })}
          />
        </div>
      );
    case "price_ranges":
      return <RangesEditor draft={draft} errors={errors} update={update} />;
  }
}

function RangesEditor({
  draft,
  errors,
  update,
}: {
  draft: TariffDraft;
  errors: FieldErrors;
  update: (patch: Partial<TariffDraft>) => void;
}) {
  const setRange = (index: number, range: RangeDraft) =>
    update({ ranges: draft.ranges.map((r, i) => (i === index ? range : r)) });
  return (
    <div className="flex flex-col gap-md">
      {draft.ranges.map((range, i) => (
        <div
          key={i}
          className="flex flex-col gap-sm rounded-md border border-hairline bg-canvas p-lg"
        >
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-sm">
            <SuffixField
              id={`range.${i}.from`}
              label={t.tariffs.editor.markup.rangeFrom}
              suffix="₽"
              value={range.from}
              error={errors[`range.${i}.from`]}
              onChange={(from) => setRange(i, { ...range, from })}
            />
            <SuffixField
              id={`range.${i}.to`}
              label={t.tariffs.editor.markup.to}
              suffix="₽"
              value={range.to}
              error={errors[`range.${i}.to`]}
              onChange={(to) => setRange(i, { ...range, to })}
            />
            {draft.ranges.length > 1 ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t.tariffs.editor.markup.removeRange(range.from, range.to)}
                onClick={() => update({ ranges: draft.ranges.filter((_, j) => j !== i) })}
              >
                <X aria-hidden="true" />
              </Button>
            ) : null}
          </div>
          <div className="grid gap-sm sm:grid-cols-2">
            {draft.terms.map((term) => (
              <SuffixField
                key={term}
                id={`range.${i}.${term}`}
                label={`${term} ${monthsWord(term)}`}
                prefix="+"
                suffix="₽"
                value={range.amounts[term] ?? ""}
                error={errors[`range.${i}.${term}`]}
                onChange={(text) =>
                  setRange(i, { ...range, amounts: { ...range.amounts, [term]: text } })
                }
              />
            ))}
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="soft"
        className="self-start"
        onClick={() => update({ ranges: [...draft.ranges, { from: "", to: "", amounts: {} }] })}
      >
        <Plus aria-hidden="true" />
        {t.tariffs.editor.markup.addRange}
      </Button>
    </div>
  );
}

function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-touch cursor-pointer items-center gap-md text-body">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-icon-md shrink-0 accent-brand"
      />
      <span>{children}</span>
    </label>
  );
}

function Chips<T extends string | number>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id?: string;
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-sm" {...(id ? { id, tabIndex: -1 } : {})}>
      <legend className="sr-only">{label}</legend>
      <div className="flex flex-wrap gap-sm">
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex h-touch cursor-pointer items-center rounded-full border px-lg text-small-strong has-focus-visible:ring-2 has-focus-visible:ring-brand ${
              option.value === value
                ? "border-brand bg-brand-soft text-brand-soft-ink"
                : "border-outline bg-canvas text-ink hover:bg-surface-pressed"
            }`}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function DownHint({
  options,
  priceLabel,
}: {
  options: TermOption[] | null;
  priceLabel: string | null;
}) {
  const first = options?.find((o) => o.ok);
  if (!first?.ok || !priceLabel) return null;
  return (
    <p className="text-small text-mute tabular">
      {t.tariffs.editor.down.hint(
        priceLabel,
        formatRub(first.quote.minDown),
        formatRub(first.quote.maxDown),
      )}
    </p>
  );
}

function RoundHint({ options, term }: { options: TermOption[] | null; term: number | null }) {
  const option = pickOption(options, term);
  if (!option?.ok) return null;
  const { regular, last } = option.quote;
  return (
    <p className="text-small text-mute tabular">
      {regular === last
        ? t.tariffs.editor.round.equal(formatRub(regular))
        : t.tariffs.editor.round.lastSmaller(formatRub(regular), formatRub(last))}
    </p>
  );
}

function Advanced({
  draft,
  errors,
  update,
}: {
  draft: TariffDraft;
  errors: FieldErrors;
  update: (patch: Partial<TariffDraft>) => void;
}) {
  const hasError = ["priceMin", "priceMax", "minMarkup", "perMonth", "linearBase"].some(
    (key) => errors[key],
  );
  const switchInput = (coef: boolean) => {
    const parse = coef ? parsePer100 : parseCoef;
    const format = coef ? formatCoef : formatPer100;
    const table = Object.fromEntries(
      Object.entries(draft.table).map(([key, text]) => {
        const bp = parse(text);
        return [key, bp === null ? text : format(bp)];
      }),
    );
    update({ tableInput: coef ? "coef" : "per100", table });
  };
  return (
    <details className="group flex flex-col rounded-lg bg-surface" open={hasError || undefined}>
      <summary className="flex min-h-touch cursor-pointer list-none items-center gap-sm px-xl py-lg text-body-strong text-brand">
        <ChevronDown
          className="size-icon-md transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
        {t.tariffs.editor.advanced.summary}
      </summary>
      <div className="flex flex-col gap-xl px-xl pb-xl">
        <fieldset className="flex flex-col gap-sm">
          <legend className="mb-sm text-small-strong">
            {t.tariffs.editor.advanced.modeLegend}
          </legend>
          {(Object.keys(MODE_LABEL) as MarkupMode[]).map((mode) => (
            <label
              key={mode}
              className="flex min-h-touch cursor-pointer items-center gap-md rounded-md bg-canvas px-lg py-sm"
            >
              <input
                type="radio"
                name="mode"
                checked={draft.mode === mode}
                onChange={() => update({ mode })}
                className="size-icon-sm shrink-0 accent-brand"
              />
              <span className="flex flex-col">
                <span className="text-body-strong">{MODE_LABEL[mode].title}</span>
                <span className="text-small text-mute">{MODE_LABEL[mode].hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {draft.mode === "table" ? (
          <Check checked={draft.tableInput === "coef"} onChange={switchInput}>
            {t.tariffs.editor.advanced.coefInput}
          </Check>
        ) : null}

        <fieldset className="flex flex-col gap-sm">
          <legend className="mb-sm text-small-strong">
            {t.tariffs.editor.advanced.baseLegend}
          </legend>
          {(
            [
              ["financed", t.tariffs.editor.advanced.baseFinanced],
              ["price", t.tariffs.editor.advanced.basePrice],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className="flex min-h-touch cursor-pointer items-center gap-md text-body"
            >
              <input
                type="radio"
                name="markupBase"
                checked={draft.markupBase === value}
                onChange={() => {
                  if (draft.markupBase !== value) update({ markupBase: value });
                }}
                className="size-icon-md shrink-0 accent-brand"
              />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>

        <div className="grid gap-md sm:grid-cols-2">
          <SuffixField
            id="priceMin"
            label={t.tariffs.editor.advanced.priceFrom}
            suffix="₽"
            value={draft.priceMin}
            error={errors.priceMin}
            onChange={(priceMin) => update({ priceMin })}
          />
          <SuffixField
            id="priceMax"
            label={t.tariffs.editor.markup.to}
            suffix="₽"
            value={draft.priceMax}
            error={errors.priceMax}
            onChange={(priceMax) => update({ priceMax })}
          />
        </div>
        <SuffixField
          id="minMarkup"
          label={t.tariffs.editor.advanced.minMarkup}
          suffix="₽"
          value={draft.minMarkup}
          error={errors.minMarkup}
          onChange={(minMarkup) => update({ minMarkup })}
          hint={<p className="text-small text-mute">{t.tariffs.editor.advanced.minMarkupHint}</p>}
        />
        <Check
          checked={draft.equalPayments}
          onChange={(equalPayments) => update({ equalPayments })}
        >
          {t.tariffs.editor.advanced.equalPayments}
        </Check>
        <div className="grid gap-md sm:grid-cols-2">
          <NumberSelect
            id="guarantors"
            label={t.tariffs.editor.advanced.guarantors}
            value={draft.guarantors}
            options={[0, 1, 2, 3]}
            format={(n) => (n === 0 ? t.tariffs.editor.advanced.noGuarantors : String(n))}
            onChange={(guarantors) => update({ guarantors })}
          />
          <NumberSelect
            id="graceDays"
            label={t.tariffs.editor.advanced.graceDays}
            value={draft.graceDays}
            options={Array.from({ length: 16 }, (_, i) => i)}
            format={(n) => (n === 0 ? t.tariffs.editor.advanced.immediately : `${n}`)}
            onChange={(graceDays) => update({ graceDays })}
          />
        </div>
        <Check
          checked={draft.allocationOrder === "from_end"}
          onChange={(fromEnd) => update({ allocationOrder: fromEnd ? "from_end" : "fifo" })}
        >
          {t.tariffs.editor.advanced.allocationFromEnd}
        </Check>
        <Check checked={draft.isActive} onChange={(isActive) => update({ isActive })}>
          {t.tariffs.editor.advanced.active}
        </Check>
      </div>
    </details>
  );
}

function NumberSelect({
  id,
  label,
  value,
  options,
  format,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  options: number[];
  format: (n: number) => string;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex flex-col gap-sm">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-input rounded-md border border-field-edge bg-canvas px-lg text-body text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand"
      >
        {options.map((n) => (
          <option key={n} value={n}>
            {format(n)}
          </option>
        ))}
      </select>
    </div>
  );
}

// ------------------------------------------------------------------ пример

/** Выбранный срок, иначе второй посчитанный (обычно 6 мес), иначе первый. */
function pickOption(options: TermOption[] | null, term: number | null): TermOption | undefined {
  if (options === null) return undefined;
  const ok = options.filter((o) => o.ok);
  return options.find((o) => o.termMonths === term && o.ok) ?? ok[1] ?? ok[0];
}

function Preview({
  options,
  problem,
  term,
  onTerm,
  priceText,
  downText,
  onPrice,
  onDown,
  priceInvalid,
  downInvalid,
}: {
  options: TermOption[] | null;
  /** Почему примера нет: первое замечание к условиям — сразу, не дожидаясь «Сохранить». */
  problem: string | null;
  term: number | null;
  onTerm: (term: number) => void;
  priceText: string;
  downText: string;
  onPrice: (text: string) => void;
  onDown: (text: string) => void;
  priceInvalid: boolean;
  downInvalid: boolean;
}) {
  const selected = pickOption(options, term);
  const minDown = selected?.ok ? formatRub(selected.quote.minDown) : null;
  // Ни один срок не посчитан (цена или взнос вне условий) — одна причина, без таблицы повторов.
  const allFailed = options?.every((o) => !o.ok) === true;
  return (
    <aside
      aria-label={t.tariffs.editor.preview.title}
      className="flex flex-col gap-lg rounded-lg bg-surface p-xl lg:sticky lg:top-xl"
    >
      <h2 className="text-heading">{t.tariffs.editor.preview.title}</h2>
      <div className="grid grid-cols-2 gap-sm">
        <SuffixField
          id="examplePrice"
          label={t.tariffs.editor.preview.price}
          suffix="₽"
          value={priceText}
          onChange={onPrice}
          error={priceInvalid ? t.tariffs.editor.preview.priceRequired : undefined}
        />
        <SuffixField
          id="exampleDown"
          label={t.tariffs.editor.preview.down}
          suffix="₽"
          value={downText}
          onChange={onDown}
          error={downInvalid ? NUMBER_ONLY : undefined}
          hint={
            minDown ? (
              <p className="text-small text-mute tabular">
                {t.tariffs.editor.preview.downEmpty(minDown)}
              </p>
            ) : undefined
          }
        />
      </div>

      {selected?.ok && !allFailed ? (
        <div
          className="flex flex-col gap-xs rounded-lg p-lg text-(--material-ink) shadow-(--material-depth)"
          style={{ background: "var(--material-bg)" }}
          aria-live="polite"
        >
          <p className="text-small text-(--material-ink-secondary) tabular">
            {t.tariffs.editor.preview.product(
              formatRub(selected.quote.price),
              selected.termMonths,
              monthsWord(selected.termMonths),
            )}
          </p>
          <p className="text-display tabular">{formatRub(selected.quote.regular)}</p>
          <p className="text-small text-(--material-ink-secondary) tabular">
            {t.tariffs.editor.preview.perMonth(paymentsLine(selected))}
          </p>
          <dl className="mt-sm grid grid-cols-3 gap-sm border-t border-(--material-ink)/15 pt-sm text-small tabular">
            <div>
              <dt className="text-(--material-ink-secondary)">
                {t.tariffs.editor.preview.priceCol}
              </dt>
              <dd className="text-small-strong">{formatRub(selected.quote.price)}</dd>
            </div>
            <div>
              <dt className="text-(--material-ink-secondary)">
                {t.tariffs.editor.preview.markupCol}
              </dt>
              <dd className="text-small-strong">{formatRub(selected.quote.markup)}</dd>
            </div>
            <div>
              <dt className="text-(--material-ink-secondary)">{t.tariffs.editor.preview.total}</dt>
              <dd className="text-small-strong">{formatRub(selected.quote.total)}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <p className="rounded-lg bg-canvas p-lg text-small text-mute">
          {options === null
            ? (problem ?? t.tariffs.editor.preview.fillFirst)
            : ((options.find((o) => !o.ok && "message" in o) as { message?: string } | undefined)
                ?.message ?? t.tariffs.editor.preview.cannotCount)}
        </p>
      )}

      {options !== null && !allFailed ? (
        <table className="w-full text-small tabular">
          <caption className="sr-only">{t.tariffs.editor.preview.tableCaption}</caption>
          <thead>
            <tr className="text-left text-mute">
              <th className="py-xs font-normal">{t.tariffs.editor.preview.termCol}</th>
              <th className="py-xs text-right font-normal">
                {t.tariffs.editor.preview.monthlyCol}
              </th>
              <th className="py-xs text-right font-normal">{t.tariffs.editor.preview.markupCol}</th>
              <th className="py-xs text-right font-normal">{t.tariffs.editor.preview.total}</th>
            </tr>
          </thead>
          <tbody>
            {options.map((option) => {
              const active = selected?.termMonths === option.termMonths;
              return (
                <tr
                  key={option.termMonths}
                  className={`border-t border-hairline ${active ? "text-brand" : ""}`}
                >
                  <td className="py-sm">
                    <button
                      type="button"
                      onClick={() => onTerm(option.termMonths)}
                      aria-pressed={active}
                      className="min-h-touch cursor-pointer text-left underline-offset-4 hover:underline"
                    >
                      {t.tariffs.monthsShort(option.termMonths)}
                    </button>
                  </td>
                  {option.ok ? (
                    <>
                      <td className="py-sm text-right text-small-strong">
                        {formatRub(option.quote.regular)}
                      </td>
                      <td className="py-sm text-right">{formatRub(option.quote.markup)}</td>
                      <td className="py-sm text-right">{formatRub(option.quote.total)}</td>
                    </>
                  ) : (
                    <td colSpan={3} className="py-sm text-right text-mute">
                      {option.message}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
    </aside>
  );
}

const NUMBER_ONLY = t.tariffs.editor.preview.numberOnly;

function paymentsLine(option: Extract<TermOption, { ok: true }>): string {
  const { regular, last } = option.quote;
  const n = option.termMonths;
  return regular === last
    ? t.tariffs.editor.preview.paymentsEqual(n, paymentsWord(n), formatRub(regular))
    : t.tariffs.editor.preview.paymentsLast(
        n,
        paymentsWord(n),
        formatRub(regular),
        formatRub(last),
      );
}

const paymentsWord = t.domain.installment.payments;

/** На узком экране пример — далеко внизу: короткий итог в панели «Сохранить». */
function CompactExample({ options, term }: { options: TermOption[] | null; term: number | null }) {
  const option = pickOption(options, term);
  if (!option?.ok) return null;
  return (
    <p className="text-small-strong tabular lg:hidden" aria-live="polite">
      {t.tariffs.editor.preview.compact(
        formatRub(option.quote.regular),
        option.termMonths,
        monthsWord(option.termMonths),
        formatRub(option.quote.markup),
      )}
    </p>
  );
}
