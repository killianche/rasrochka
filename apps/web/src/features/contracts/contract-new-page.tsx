// Мастер «Новый договор» (E1.4, 08 §4.1, раскадровка плана E1.4, D-075):
// клиент → товар → условия → поручитель → проверка → подтверждение → взнос →
// «Договор оформлен». До черновика выбор — в адресе страницы, после «Условий» —
// черновик на сервере (переживает перезагрузку). Итог считает ядро тем же
// расчётом, что сервер. «Зафиксировать условия» замораживает договор и делает
// PDF; подтверждает клиент со своего телефона или подписью на бумаге.
import { formatRub, quoteAllTerms, tariffFromKop } from "@rasrochka/core";
import {
  addDays,
  businessToday,
  CONTRACT_CLAUSES,
  CONTRACT_CONFIRM_METHODS,
  CONTRACTS,
  type ContractClause,
  type ContractConfirmMethod,
  rolesFor,
  webPath,
} from "@rasrochka/rules";
import { formatDate, formatPhoneE164, t } from "@rasrochka/texts";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  activate,
  type ContractCard,
  clientQueryOptions,
  clientsQueryOptions,
  contractKey,
  contractQueryOptions,
  contractsQueryOptions,
  type DownPaymentMethod,
  markGoodsInspected,
  removeGuarantor,
  saveContractDraft,
  setGuarantor,
  signOnPaper,
  startConfirm,
  startSigning,
  type TariffDto,
  tariffsQueryOptions,
  verifyConfirm,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { ClientMark } from "@/components/client-mark";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Checkbox,
  DateInput,
  Field,
  FileInput,
  Input,
  Radio,
  SearchInput,
} from "@/components/ui/field";
import { Check, CircleAlert, FileText, Phone, Plus, Printer, Trash2 } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { StatusPill } from "@/components/ui/status-pill";
import { StopSign } from "@/components/ui/stop-sign";
import { SuccessScreen } from "@/components/ui/success-screen";
import { FormAlert } from "@/features/auth/form-alert";
import { Chips, DownField, ProductPicker, parseDown } from "@/features/calculator/fields";
import { fullName } from "@/features/clients/client-form";
import { applicableTariffs } from "@/features/products/from-payment";
import { PhotoError, resizePhoto } from "@/features/products/photos";
import { parsePrice, rubles } from "@/features/products/product-form";
import { NoAccess } from "@/features/sections/no-access";
import { useOnline } from "@/lib/online";
import { cn } from "@/lib/utils";
import {
  draftBody,
  dueValid,
  forbiddenItem,
  type Item,
  itemsTotalKop,
  type LiveQuote,
  liveQuote,
  resumeStep,
  STEPS,
  type Step,
  searchFromState,
  stateFromCard,
  stateFromSearch,
  type WizardSearch,
  type WizardState,
} from "./contract-form";
import { openDocument, ScheduleTable, type Totals, TotalsBlock } from "./parts";

const W = t.contracts.wizard;
const errorText = (error: unknown) =>
  error instanceof ApiFailure ? error.message : error ? t.common.somethingWrongRetry : null;

export function ContractNewPage({ search }: { search: WizardSearch }) {
  // Прямая ссылка у кассира и наблюдателя: сразу «нет доступа», а не на шаге «Условия».
  if (!useCan("contracts.create")) {
    return (
      <NoAccess
        section={sectionById("contracts")}
        reason={t.shell.noAccess.actionOnlyFor(
          t.contracts.newContract,
          t.domain.rolesDative(rolesFor("contracts.create")),
        )}
      />
    );
  }
  return <ContractWizard search={search} />;
}

function ContractWizard({ search }: { search: WizardSearch }) {
  const draftId = search.draft ?? null;
  const contract = useQuery({ ...contractQueryOptions(draftId ?? ""), enabled: draftId !== null });
  const tariffs = useQuery(tariffsQueryOptions());

  if (draftId !== null && contract.data === undefined) {
    return contract.isError ? (
      <ErrorState
        error={contract.error}
        onRetry={() => void contract.refetch()}
        retrying={contract.isFetching}
      />
    ) : (
      <PageSkeleton />
    );
  }
  if (tariffs.data === undefined) {
    return tariffs.isError ? (
      <ErrorState
        error={tariffs.error}
        onRetry={() => void tariffs.refetch()}
        retrying={tariffs.isFetching}
      />
    ) : (
      <PageSkeleton />
    );
  }
  return (
    <Wizard
      key={draftId ?? "new"}
      search={search}
      card={contract.data ?? null}
      tariffs={tariffs.data.filter((x) => x.isActive)}
    />
  );
}

function Wizard({
  search,
  card,
  tariffs,
}: {
  search: WizardSearch;
  card: ContractCard | null;
  tariffs: TariffDto[];
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnline();
  // Черновик — источник истины; до черновика — адрес страницы.
  const [local, setLocal] = useState<WizardState>(() =>
    card ? stateFromCard(card) : stateFromSearch(search),
  );
  const [override, setOverride] = useState("");
  const state = card ? local : stateFromSearch(search);
  const frozen = card !== null && card.status !== "draft";
  const step: Step = frozen
    ? search.step && STEPS.indexOf(search.step) >= STEPS.indexOf(resumeStep(card))
      ? search.step
      : resumeStep(card)
    : (search.step ??
      (card
        ? resumeStep(card)
        : state.personId
          ? state.items.length > 0
            ? "terms"
            : "goods"
          : "client"));

  const go = (next: Step, extra: Partial<WizardSearch> = {}) =>
    void navigate({
      to: webPath("contract-new"),
      search: card
        ? {
            draft: card.id,
            step: next,
            ...(search.method ? { method: search.method } : {}),
            ...extra,
          }
        : { ...searchFromState(state), step: next, ...extra },
      replace: true,
    });

  const update = (patch: Partial<WizardState>) => {
    const next = { ...state, ...patch };
    if (card) setLocal(next);
    else
      void navigate({
        to: webPath("contract-new"),
        search: { ...searchFromState(next), step },
        replace: true,
      });
  };

  const price = itemsTotalKop(state.items);
  const pool = applicableTariffs(tariffs, price);
  const chosen = tariffs.find((x) => x.id === state.tariffId);
  // Особые условия товара (из калькулятора) — тоже в списке, если цена подходит.
  const available =
    chosen && !pool.includes(chosen) && price >= chosen.priceMinKop && price <= chosen.priceMaxKop
      ? [chosen, ...pool]
      : pool;
  const tariff = available.find((x) => x.id === state.tariffId) ?? available[0];
  // Срок не выбран (пришли из карточки клиента) — первый подходящий: тот же,
  // что подсвечен в «Условиях», иначе итог не считался бы и «Дальше» молчала.
  const terms =
    tariff && price > 0
      ? quoteAllTerms(tariffFromKop(tariff), BigInt(price))
          .filter((o) => o.ok)
          .map((o) => o.termMonths)
      : [];
  const effective: WizardState = {
    ...state,
    tariffId: tariff?.id ?? null,
    termMonths:
      state.termMonths !== null && terms.includes(state.termMonths)
        ? state.termMonths
        : (terms[0] ?? null),
  };
  const live = liveQuote(tariff, effective);

  const save = useMutation({
    mutationFn: () => {
      if (!live?.ok || !tariff) throw new Error("нет расчёта");
      return saveContractDraft(
        card?.id ?? null,
        draftBody(effective, live.value.quote, override.trim() || null),
      );
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(contractKey(saved.id), saved);
      void queryClient.invalidateQueries({ queryKey: ["contracts"] });
      void navigate({
        to: webPath("contract-new"),
        search: { draft: saved.id, step: "guarantors" },
        replace: true,
      });
    },
  });

  const setCard = (next: ContractCard) => {
    queryClient.setQueryData(contractKey(next.id), next);
    void queryClient.invalidateQueries({ queryKey: ["contracts"] });
  };

  const totals: Totals | null = card
    ? {
        priceKop: BigInt(card.priceKop),
        downKop: BigInt(card.downKop),
        markupKop: BigInt(card.markupKop),
        totalKop: BigInt(card.totalKop),
        remainingKop: BigInt(card.remainingKop),
        regularKop: BigInt(card.schedule[0]?.amountKop ?? 0),
        lastKop: BigInt(card.schedule.at(-1)?.amountKop ?? 0),
        termMonths: card.termMonths,
        markupShareBp: card.markupShareBp,
      }
    : live?.ok
      ? {
          priceKop: live.value.quote.price,
          downKop: live.value.quote.down,
          markupKop: live.value.quote.markup,
          totalKop: live.value.quote.total,
          remainingKop: live.value.quote.remaining,
          regularKop: live.value.quote.regular,
          lastKop: live.value.quote.last,
          termMonths: live.value.quote.termMonths,
          markupShareBp: null,
        }
      : null;
  // На шагах до «Условий» правка ещё не сохранена: итог — по выбору, не по черновику.
  const shownTotals =
    card && !frozen && live?.ok && ["client", "goods", "terms"].includes(step)
      ? { ...(totals as Totals), ...fromLive(live.value), markupShareBp: card.markupShareBp }
      : totals;
  const rows = card
    ? card.schedule.map((r) => ({ seq: r.seq, dueDate: r.dueDate, amountKop: BigInt(r.amountKop) }))
    : live?.ok
      ? live.value.rows.map((r) => ({ seq: r.seq, dueDate: r.due, amountKop: r.amount }))
      : [];

  const index = STEPS.indexOf(step);
  const heading = useRef<HTMLHeadingElement>(null);
  // Новый шаг — фокус на его заголовок: клавиатура и VoiceOver начинают сверху.
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current !== step) {
      shown.current = step;
      heading.current?.focus();
    }
  }, [step]);

  return (
    <div data-wide className="flex flex-col gap-xl">
      <header className="rise flex flex-col gap-xxs">
        <p className="text-small text-mute xl:hidden">
          {t.contracts.steps.progress(index + 1, STEPS.length)}
        </p>
        <h1 className="text-title">{card ? W.titleNumber(card.number) : W.title}</h1>
      </header>
      {!online ? <FormAlert tone="info">{W.offlineStep}</FormAlert> : null}
      <div className="grid items-start gap-lg lg:grid-cols-calculator lg:gap-x-xl xl:grid-cols-contract">
        <Steps current={step} frozen={frozen} hasDraft={card !== null} onPick={(s) => go(s)} />
        <section className="flex min-w-0 flex-col gap-lg card p-xl">
          <h2 ref={heading} tabIndex={-1} className="text-heading outline-none">
            {t.contracts.steps[step]}
          </h2>
          {step !== "client" && !frozen && state.personId ? (
            <ClientStep
              compact
              personId={state.personId}
              override={override}
              onOverride={setOverride}
              onPick={() => go("client")}
              onNext={() => undefined}
            />
          ) : null}
          {step === "client" ? (
            <ClientStep
              personId={state.personId}
              // Новый клиент из поиска — с возвратом сюда же; у черновика выбор уже сохранён.
              createSearch={card ? undefined : searchFromState({ ...state, personId: null })}
              override={override}
              onOverride={setOverride}
              onPick={(id) => update({ personId: id })}
              onNext={() => go(state.items.length > 0 ? "terms" : "goods")}
            />
          ) : step === "goods" ? (
            <GoodsStep
              items={state.items}
              onChange={(items) => update({ items })}
              onBack={() => go("client")}
              onNext={() => go("terms")}
            />
          ) : step === "terms" ? (
            <TermsStep
              state={state}
              tariffs={available}
              tariff={tariff}
              live={live}
              onChange={update}
              onBack={() => go("goods")}
              saving={save.isPending}
              error={save.error}
              onNext={() => save.mutate()}
            />
          ) : step === "guarantors" && card ? (
            <GuarantorsStep
              card={card}
              onCard={setCard}
              onBack={() => go("terms")}
              onNext={() => go("review")}
            />
          ) : step === "review" && card ? (
            <ReviewStep
              card={card}
              onCard={setCard}
              onBack={() => go("guarantors")}
              onSigned={(next, method) => {
                setCard(next);
                go("confirm", { method });
              }}
            />
          ) : step === "confirm" && card ? (
            <ConfirmStep
              card={card}
              method={search.method ?? (CONTRACTS.confirm.call ? "call" : "paper")}
              onMethod={(method) => go("confirm", { method })}
              onConfirmed={(next) => {
                setCard(next);
                go("down");
              }}
            />
          ) : step === "down" && card ? (
            <DownStep
              card={card}
              onDone={(next) => {
                setCard(next);
                go("done");
              }}
            />
          ) : step === "done" && card ? (
            <DoneStep card={card} />
          ) : (
            <PageSkeleton />
          )}
        </section>
        <aside
          aria-label={t.contracts.summary.schedule}
          className="hidden flex-col gap-lg card p-xl lg:sticky lg:top-xl lg:flex"
        >
          {shownTotals ? (
            <>
              <TotalsBlock totals={shownTotals} />
              {rows.length > 0 ? (
                <div className="flex flex-col gap-sm">
                  <h2 className="text-small-strong">{t.contracts.summary.schedule}</h2>
                  <ScheduleTable rows={rows} />
                </div>
              ) : null}
            </>
          ) : (
            <p className="text-small text-mute">{t.contracts.summary.empty}</p>
          )}
        </aside>
      </div>
      {shownTotals && step !== "done" ? <SummaryBar totals={shownTotals} /> : null}
    </div>
  );
}

function fromLive(v: LiveQuote) {
  return {
    priceKop: v.quote.price,
    downKop: v.quote.down,
    markupKop: v.quote.markup,
    totalKop: v.quote.total,
    remainingKop: v.quote.remaining,
    regularKop: v.quote.regular,
    lastKop: v.quote.last,
    termMonths: v.quote.termMonths,
  };
}

/** Телефон: итог прилипает снизу над нижним меню — «7 100 ₽ × 6 · итого 52 468 ₽». */
function SummaryBar({ totals }: { totals: Totals }) {
  const s = t.contracts.summary;
  return (
    <div
      className="sticky bottom-(--bottom-bar) z-10 -mx-lg border-t border-hairline bg-chrome backdrop-blur-xl px-lg py-md sm:-mx-xxl sm:px-xxl lg:hidden"
      aria-live="polite"
    >
      <p className="text-body-strong tabular">
        {s.regular(formatRub(totals.regularKop), totals.termMonths)}
        <span className="font-normal text-mute"> · {s.total(formatRub(totals.totalKop))}</span>
      </p>
    </div>
  );
}

function Steps({
  current,
  frozen,
  hasDraft,
  onPick,
}: {
  current: Step;
  frozen: boolean;
  hasDraft: boolean;
  onPick: (step: Step) => void;
}) {
  const at = STEPS.indexOf(current);
  return (
    <nav aria-label={t.contracts.steps.stepsLabel} className="hidden xl:block">
      <ol className="flex flex-col gap-xxs">
        {STEPS.map((s, i) => {
          const done = i < at;
          // До фиксации условий можно вернуться к пройденному шагу; после — нет.
          const clickable = done && !frozen && (hasDraft || i < 3);
          const label = (
            <>
              <span
                className={cn(
                  "grid size-icon-lg shrink-0 place-items-center rounded-full text-caption",
                  i === at
                    ? "bg-brand text-on-brand"
                    : done
                      ? "bg-brand-soft text-brand-soft-ink"
                      : "bg-surface text-mute",
                )}
                aria-hidden="true"
              >
                {done ? <Check className="size-icon-sm" /> : i + 1}
              </span>
              <span className={i === at ? "text-body-strong" : "text-body text-mute"}>
                {t.contracts.steps[s]}
              </span>
            </>
          );
          return (
            <li key={s}>
              {clickable ? (
                <button
                  type="button"
                  onClick={() => onPick(s)}
                  className="flex min-h-touch w-full cursor-pointer items-center gap-md rounded-md px-sm text-left hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  {label}
                </button>
              ) : (
                <div
                  className="flex min-h-touch items-center gap-md px-sm"
                  aria-current={i === at ? "step" : undefined}
                >
                  {label}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Actions({ onBack, next }: { onBack?: () => void; next: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-md pt-sm">
      {onBack ? (
        <Button variant="ghost" onClick={onBack}>
          {W.back}
        </Button>
      ) : (
        <span />
      )}
      {next}
    </div>
  );
}

// ------------------------------------------------------------------ 1. Клиент

function ClientStep({
  personId,
  override,
  onOverride,
  onPick,
  onNext,
  compact = false,
  createSearch,
}: {
  personId: string | null;
  /** Выбор мастера для возврата из «Нового клиента»; нет — обычная страница клиента. */
  createSearch?: WizardSearch | undefined;
  override: string;
  onOverride: (text: string) => void;
  onPick: (id: string | null) => void;
  onNext: () => void;
  /**
   * Только предупреждения (⊘ «Не оформлять», просрочка) над другими шагами:
   * клиент пришёл в адресе (из калькулятора, по ссылке) — шаг «Клиент» пропущен,
   * а предупреждение и причина владельца должны быть видны (снимки цикла 10).
   */
  compact?: boolean;
}) {
  const client = useQuery({ ...clientQueryOptions(personId ?? ""), enabled: personId !== null });
  const contracts = useInfiniteQuery({
    ...contractsQueryOptions({ status: "active", personId: personId ?? undefined }),
    enabled: personId !== null,
  });
  const canOverride = useCan("contracts.overrideOverdue");
  const canOverrideStop = useCan("contracts.overrideStop");
  const canCreate = useCan("clients.create");
  const overdue = (contracts.data?.pages ?? [])
    .flatMap((p) => p.items)
    .reduce((s, c) => s + c.overdueKop, 0);
  const id = useId();

  if (compact && (personId === null || client.data === undefined)) return null;
  if (personId === null) {
    return (
      <div className="flex flex-col gap-md">
        <p className="text-body text-mute">{W.clientLead}</p>
        <PersonSearch
          label={W.clientSearch}
          onPick={(p) => onPick(p)}
          create={
            canCreate
              ? (q, none) => {
                  // У черновика возврата нет — обычная кнопка, без «Добавить «…»».
                  const from = none && createSearch !== undefined;
                  return (
                    <Link
                      to={webPath("client-new")}
                      search={
                        createSearch
                          ? { ...createSearch, for: "contract", ...(from ? { q } : {}) }
                          : {}
                      }
                      className={buttonVariants({
                        variant: from ? "outline" : "link",
                        className: "self-start",
                      })}
                    >
                      <Plus className="size-icon-md" aria-hidden="true" />
                      {from ? W.clientCreateFrom(q) : W.clientAddNew}
                    </Link>
                  );
                }
              : undefined
          }
        />
      </div>
    );
  }
  if (client.data === undefined) {
    return client.isError ? (
      <ErrorState
        error={client.error}
        onRetry={() => void client.refetch()}
        retrying={client.isFetching}
      />
    ) : (
      <Spinner />
    );
  }
  const c = client.data;
  const noPassport = CONTRACTS.passportRequired && c.passportMasked === null;
  const stop = c.mark.stop;
  const blocked =
    (overdue > 0 && (!canOverride || override.trim() === "")) ||
    (stop !== null && (!canOverrideStop || override.trim() === ""));
  if (compact && !stop && overdue === 0) return null;
  return (
    <div className="flex flex-col gap-lg">
      {compact ? null : (
        <div className="flex items-center gap-md rounded-md bg-surface-2 px-lg py-md">
          <div className="flex min-w-0 flex-1 flex-col gap-xxs">
            <span className="flex flex-wrap items-center gap-x-sm gap-y-xxs text-body-strong">
              {fullName(c)}
              <ClientMark mark={c.mark} size="sm" />
            </span>
            <span className="text-small text-mute">
              {[c.phone ? formatPhoneE164(c.phone) : null, c.passportMasked]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onPick(null)}>
            {W.clientChange}
          </Button>
        </div>
      )}
      {noPassport && !compact ? (
        <div
          className="flex flex-col gap-sm rounded-md bg-warning-soft px-lg py-md text-warning-ink"
          role="alert"
        >
          <p className="text-small">{W.clientNoPassport}</p>
          <Link
            to={webPath("client")}
            params={{ personId: c.id }}
            className={buttonVariants({
              variant: "link",
              className: "self-start text-warning-ink",
            })}
          >
            {W.clientOpenCard}
          </Link>
        </div>
      ) : null}
      {stop ? (
        // «Не оформлять» (D-091): заметно, с причиной; продолжить — только владелец с причиной.
        <div
          className="flex flex-col gap-sm rounded-md bg-tone-stop-soft px-lg py-md text-tone-stop-ink"
          role="alert"
        >
          <p className="flex items-center gap-sm text-body-strong">
            <StopSign className="size-mark-stop" />
            {t.clientMark.contract.title}
          </p>
          <p className="text-small">
            {t.clientMark.stop.reasons[stop.reason]}
            {stop.comment ? ` — ${stop.comment}` : ""}
          </p>
          <p className="text-caption opacity-80">
            {t.clientMark.stop.since(stop.setByName ?? "—", formatDate(stop.setAt))}
          </p>
          {canOverrideStop ? (
            overdue > 0 ? null : (
              <Field
                id={`${id}-stop-reason`}
                label={t.clientMark.contract.overrideReason}
                labelClassName="text-tone-stop-ink"
              >
                <Input
                  value={override}
                  maxLength={CONTRACTS.reasonMax}
                  onChange={(e) => onOverride(e.target.value)}
                />
              </Field>
            )
          ) : (
            <p className="text-small-strong">{t.clientMark.contract.ownerOnly}</p>
          )}
        </div>
      ) : null}
      {overdue > 0 ? (
        <div
          className="flex flex-col gap-sm rounded-md bg-warning-soft px-lg py-md text-warning-ink"
          role="alert"
        >
          <p className="flex items-center gap-sm text-body-strong">
            <CircleAlert className="size-icon-md" aria-hidden="true" />
            {W.overdueTitle}
          </p>
          <p className="text-small">{W.overdueText(formatRub(BigInt(overdue)))}</p>
          {canOverride ? (
            <div className="flex flex-col gap-xs">
              <Label htmlFor={`${id}-reason`}>{W.overdueReason}</Label>
              <Input
                id={`${id}-reason`}
                value={override}
                maxLength={CONTRACTS.reasonMax}
                onChange={(e) => onOverride(e.target.value)}
              />
            </div>
          ) : (
            <p className="text-small">{W.overdueOwnerOnly}</p>
          )}
        </div>
      ) : null}
      {compact ? null : (
        <Actions
          next={
            <Button onClick={onNext} disabled={noPassport || blocked}>
              {W.next}
            </Button>
          }
        />
      )}
    </div>
  );
}

/** Поиск среди своих клиентов (ФИО или цифры телефона). */
function PersonSearch({
  label,
  exclude = [],
  onPick,
  create,
}: {
  label: string;
  exclude?: string[];
  onPick: (id: string) => void;
  /** Кнопка нового клиента под списком; `none` — по набранному никого нет. */
  create?: (query: string, none: boolean) => ReactNode;
}) {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text]);
  const found = useInfiniteQuery(clientsQueryOptions(q));
  const items = (found.data?.pages[0]?.items ?? [])
    .filter((c) => !exclude.includes(c.id))
    .slice(0, 6);
  return (
    <div className="flex flex-col gap-sm">
      <SearchInput
        aria-label={label}
        placeholder={W.clientSearchPlaceholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {found.isPending ? (
        <Spinner />
      ) : found.isError ? (
        <ErrorState
          error={found.error}
          onRetry={() => void found.refetch()}
          retrying={found.isFetching}
        />
      ) : items.length === 0 ? (
        <p className="text-small text-mute">{t.common.nothingFound}</p>
      ) : (
        <ul className="flex flex-col" aria-label={label}>
          {items.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onPick(c.id)}
                className="flex min-h-touch w-full cursor-pointer flex-col justify-center gap-xxs rounded-md px-md py-xs text-left hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <span className="flex flex-wrap items-center gap-x-sm gap-y-xxs text-body">
                  {fullName(c)}
                  <ClientMark mark={c.mark} size="sm" interactive={false} />
                </span>
                <span className="text-small text-mute">
                  {[
                    c.phone ? formatPhoneE164(c.phone) : null,
                    c.passportMasked ?? t.clients.list.noPassport,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {create ? create(q, q !== "" && found.isSuccess && items.length === 0) : null}
    </div>
  );
}

// ------------------------------------------------------------------ 2. Товар

function GoodsStep({
  items,
  onChange,
  onBack,
  onNext,
}: {
  items: Item[];
  onChange: (items: Item[]) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const id = useId();
  const [manual, setManual] = useState(false);
  const [name, setName] = useState("");
  const [priceText, setPriceText] = useState("");
  const [tried, setTried] = useState(false);
  const priceKop = parsePrice(priceText);
  const forbidden = forbiddenItem(items);
  const nameForbidden = forbiddenItem([
    { productId: null, name, serial: null, qty: 1, unitPriceKop: 1 },
  ]);
  const full = items.length >= CONTRACTS.itemsMax;

  const add = (item: Item) => onChange([...items, item]);
  const patch = (i: number, p: Partial<Item>) =>
    onChange(items.map((item, j) => (j === i ? { ...item, ...p } : item)));

  const addManual = () => {
    setTried(true);
    if (name.trim() === "" || priceKop === null || nameForbidden) return;
    add({ productId: null, name: name.trim(), serial: null, qty: 1, unitPriceKop: priceKop });
    setName("");
    setPriceText("");
    setTried(false);
    setManual(false);
  };

  return (
    <div className="flex flex-col gap-lg">
      {items.length > 0 ? (
        <ul className="flex flex-col gap-sm">
          {items.map((item, i) => (
            <li
              key={`${item.productId ?? "manual"}-${i}`}
              className="flex flex-col gap-sm rounded-md bg-surface-2 p-lg"
            >
              <div className="flex items-start gap-md">
                <div className="flex min-w-0 flex-1 flex-col gap-xxs">
                  <span className="text-body-strong">{item.name}</span>
                  <span className="text-small text-mute tabular">
                    {formatRub(BigInt(item.unitPriceKop))}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={W.goodsRemove(item.name)}
                  onClick={() => onChange(items.filter((_, j) => j !== i))}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
              <div className="grid gap-sm sm:grid-cols-2">
                <div className="flex flex-col gap-xs">
                  <Label htmlFor={`${id}-qty-${i}`}>{W.goodsQty}</Label>
                  <Input
                    id={`${id}-qty-${i}`}
                    inputMode="numeric"
                    value={String(item.qty)}
                    onChange={(e) => {
                      const qty = Number(e.target.value.replace(/\D/g, ""));
                      patch(i, { qty: Math.min(Math.max(qty || 1, 1), 99) });
                    }}
                    className="tabular"
                  />
                </div>
                <div className="flex flex-col gap-xs">
                  <Label htmlFor={`${id}-serial-${i}`}>
                    {W.goodsSerial}
                    <span className="font-normal text-mute">{t.common.optional}</span>
                  </Label>
                  <Input
                    id={`${id}-serial-${i}`}
                    value={item.serial ?? ""}
                    maxLength={CONTRACTS.serialMax}
                    aria-describedby={`${id}-serial-hint-${i}`}
                    onChange={(e) => patch(i, { serial: e.target.value || null })}
                  />
                  <p id={`${id}-serial-hint-${i}`} className="text-caption text-mute">
                    {W.goodsSerialHint}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body text-mute">{W.goodsEmpty}</p>
      )}
      {forbidden ? <FormAlert>{W.goodsForbidden}</FormAlert> : null}
      {full ? null : manual ? (
        <div className="flex flex-col gap-md rounded-md bg-surface-2 p-lg">
          <div className="flex flex-col gap-xs">
            <Label htmlFor={`${id}-name`}>{W.goodsName}</Label>
            <Input
              id={`${id}-name`}
              value={name}
              autoFocus
              maxLength={CONTRACTS.itemNameMax}
              aria-invalid={(tried && name.trim() === "") || nameForbidden ? true : undefined}
              aria-describedby={`${id}-name-error`}
              onChange={(e) => setName(e.target.value)}
            />
            <div id={`${id}-name-error`}>
              {nameForbidden ? <FormAlert>{W.goodsForbidden}</FormAlert> : null}
              {tried && name.trim() === "" ? (
                <FormAlert>{t.clients.form.required}</FormAlert>
              ) : null}
            </div>
          </div>
          <div className="flex flex-col gap-xs">
            <Label htmlFor={`${id}-price`}>{W.goodsPrice}</Label>
            <Input
              id={`${id}-price`}
              inputMode="numeric"
              value={priceText}
              aria-invalid={tried && priceKop === null ? true : undefined}
              aria-describedby={`${id}-price-error`}
              onChange={(e) => setPriceText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addManual();
                }
              }}
              className="tabular"
            />
            <div id={`${id}-price-error`}>
              {tried && priceKop === null ? (
                <FormAlert>{t.calculator.price.invalid}</FormAlert>
              ) : null}
            </div>
          </div>
          <div className="flex gap-sm">
            <Button onClick={addManual}>{W.goodsAdd}</Button>
            <Button variant="ghost" onClick={() => setManual(false)}>
              {t.common.cancel}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-sm">
          <ProductPicker
            product={null}
            onPick={(p) =>
              add({
                productId: p.id,
                name: p.title,
                serial: null,
                qty: 1,
                unitPriceKop: p.priceKop,
              })
            }
            onClear={() => undefined}
          />
          <Button variant="link" className="self-start" onClick={() => setManual(true)}>
            <Plus className="size-icon-md" aria-hidden="true" />
            {items.length > 0 ? W.goodsAddMore : W.goodsManual}
          </Button>
        </div>
      )}
      {items.length > 0 ? (
        <p className="text-small text-mute tabular">
          {W.goodsTotal(formatRub(BigInt(itemsTotalKop(items))))}
        </p>
      ) : null}
      <Actions
        onBack={onBack}
        next={
          <Button onClick={onNext} disabled={items.length === 0 || forbidden !== null}>
            {W.next}
          </Button>
        }
      />
    </div>
  );
}

// ------------------------------------------------------------------ 3. Условия

function TermsStep({
  state,
  tariffs,
  tariff,
  live,
  onChange,
  onBack,
  onNext,
  saving,
  error,
}: {
  state: WizardState;
  tariffs: TariffDto[];
  tariff: TariffDto | undefined;
  live: ReturnType<typeof liveQuote>;
  onChange: (patch: Partial<WizardState>) => void;
  onBack: () => void;
  onNext: () => void;
  saving: boolean;
  error: unknown;
}) {
  const id = useId();
  const [downText, setDownText] = useState(state.downKop === null ? "" : rubles(state.downKop));
  if (!tariff) {
    return (
      <div className="flex flex-col gap-lg">
        <FormAlert tone="info">{W.termsNoTariffs}</FormAlert>
        <Actions onBack={onBack} next={null} />
      </div>
    );
  }
  const price = BigInt(itemsTotalKop(state.items));
  const options = quoteAllTerms(tariffFromKop(tariff), price).filter((o) => o.ok);
  const term =
    options.find((o) => o.termMonths === state.termMonths)?.termMonths ?? options[0]?.termMonths;
  const base = options.find((o) => o.termMonths === term);
  const minDown = base?.ok ? base.quote.minDown : 0n;
  const maxDown = base?.ok ? base.quote.maxDown : 0n;
  const dueOk = dueValid(state.firstDueDate);
  const downError =
    downText.trim() !== "" && parseDown(downText) === null
      ? t.calculator.down.invalid
      : live && !live.ok
        ? live.message
        : null;

  return (
    <div className="flex flex-col gap-lg">
      {tariffs.length > 1 ? (
        <Chips
          legend={W.termsTariff}
          items={tariffs.map((x) => ({ key: x.id, label: x.name }))}
          value={tariff.id}
          onChange={(key) => onChange({ tariffId: key, termMonths: null, downKop: null })}
        />
      ) : null}
      <Chips
        legend={W.termsTerm}
        items={options.map((o) => ({
          key: String(o.termMonths),
          label: W.termsMonths(o.termMonths),
          sub: o.ok ? t.calculator.perMonth(formatRub(o.quote.regular)) : "",
        }))}
        value={String(term)}
        onChange={(key) => onChange({ tariffId: tariff.id, termMonths: Number(key) })}
      />
      <DownField
        value={downText}
        onChange={(text) => {
          setDownText(text);
          const kop = text.trim() === "" ? null : parseDown(text);
          if (text.trim() === "" || kop !== null)
            onChange({ tariffId: tariff.id, termMonths: term ?? null, downKop: kop });
        }}
        error={downError}
        minDown={minDown}
        maxDown={maxDown}
        price={price}
      />
      <Field
        id={`${id}-due`}
        label={W.termsFirstDue}
        {...(dueOk ? { hint: W.termsFirstDueHint } : { error: W.termsFirstDueHint })}
      >
        <DateInput
          min={addDays(businessToday(), CONTRACTS.firstDue.minDaysAhead)}
          max={addDays(businessToday(), CONTRACTS.firstDue.maxDaysAhead)}
          value={state.firstDueDate}
          onValueChange={(v) => onChange({ firstDueDate: v })}
        />
      </Field>
      <fieldset className="flex flex-col gap-sm">
        <legend className="mb-xs text-small-strong">{W.termsClauses}</legend>
        <p className="text-small text-mute">{W.termsClausesHint}</p>
        {CONTRACT_CLAUSES.map((key: ContractClause) => (
          <label
            key={key}
            className="flex min-h-touch cursor-pointer items-start gap-md rounded-md px-xs py-xs"
          >
            <Checkbox
              className="mt-xxs size-icon-md accent-brand"
              checked={state.clauses.includes(key)}
              onChange={(e) =>
                onChange({
                  clauses: e.target.checked
                    ? [...state.clauses, key]
                    : state.clauses.filter((c) => c !== key),
                })
              }
            />
            <span className="flex flex-col gap-xxs">
              <span className="text-body-strong">{t.contracts.clauses[key].title}</span>
              <span className="text-small text-mute">{t.contracts.clauses[key].text}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {error ? <FormAlert>{errorText(error)}</FormAlert> : null}
      <Actions
        onBack={onBack}
        next={
          <Button onClick={onNext} disabled={saving || !live?.ok || !dueOk || downError !== null}>
            {saving ? W.saving : W.next}
          </Button>
        }
      />
    </div>
  );
}

// ------------------------------------------------------------------ 4. Поручитель

function GuarantorsStep({
  card,
  onCard,
  onBack,
  onNext,
}: {
  card: ContractCard;
  onCard: (c: ContractCard) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const id = useId();
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [relation, setRelation] = useState("");
  const add = useMutation({
    mutationFn: () => setGuarantor(card.id, picked as string, relation.trim() || null),
    onSuccess: (next) => {
      onCard(next);
      setAdding(false);
      setPicked(null);
      setRelation("");
    },
  });
  const remove = useMutation({
    mutationFn: (personId: string) => removeGuarantor(card.id, personId),
    onSuccess: onCard,
  });
  const full = card.guarantors.length >= CONTRACTS.guarantorsMax;
  return (
    <div className="flex flex-col gap-lg">
      <p className="text-body text-mute">{W.guarantorsLead}</p>
      {card.guarantors.length === 0 ? (
        <p className="text-body">{W.guarantorsNone}</p>
      ) : (
        <ul className="flex flex-col gap-sm">
          {card.guarantors.map((g) => (
            <li
              key={g.personId}
              className="flex items-center gap-md rounded-md bg-surface-2 px-lg py-sm"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-xxs">
                <span className="text-body-strong">{fullName(g)}</span>
                <span className="text-small text-mute">
                  {[g.relation, g.status === "invited" ? t.guarantees.web.beforeFix : null]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={W.guarantorsRemove(fullName(g))}
                disabled={remove.isPending}
                onClick={() => remove.mutate(g.personId)}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <div className="flex flex-col gap-md rounded-md bg-surface-2 p-lg">
          {picked === null ? (
            <PersonSearch
              label={W.guarantorsSearch}
              exclude={[card.client.id, ...card.guarantors.map((g) => g.personId)]}
              onPick={setPicked}
            />
          ) : (
            <div className="flex flex-col gap-xs">
              <Label htmlFor={`${id}-relation`}>
                {W.guarantorsRelation}
                <span className="font-normal text-mute">{t.common.optional}</span>
              </Label>
              <Input
                id={`${id}-relation`}
                autoFocus
                value={relation}
                placeholder={W.guarantorsRelationPlaceholder}
                maxLength={CONTRACTS.relationMax}
                onChange={(e) => setRelation(e.target.value)}
              />
            </div>
          )}
          {add.error ? <FormAlert>{errorText(add.error)}</FormAlert> : null}
          <div className="flex gap-sm">
            {picked ? (
              <Button onClick={() => add.mutate()} disabled={add.isPending}>
                {add.isPending ? W.saving : W.goodsAdd}
              </Button>
            ) : null}
            <Button variant="ghost" onClick={() => setAdding(false)}>
              {t.common.cancel}
            </Button>
          </div>
        </div>
      ) : full ? (
        <p className="text-small text-mute">{W.guarantorsMax()}</p>
      ) : (
        <Button variant="outline" className="self-start" onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" />
          {W.guarantorsAdd}
        </Button>
      )}
      {remove.error ? <FormAlert>{errorText(remove.error)}</FormAlert> : null}
      <Actions onBack={onBack} next={<Button onClick={onNext}>{W.next}</Button>} />
    </div>
  );
}

// ------------------------------------------------------------------ 5. Проверка

function ReviewStep({
  card,
  onCard,
  onBack,
  onSigned,
}: {
  card: ContractCard;
  onCard: (c: ContractCard) => void;
  onBack: () => void;
  onSigned: (c: ContractCard, method: ContractConfirmMethod) => void;
}) {
  const methods = CONTRACT_CONFIRM_METHODS.filter((m) => CONTRACTS.confirm[m]);
  const [method, setMethod] = useState<ContractConfirmMethod>(methods[0] ?? "paper");
  const inspectedRequired = card.shariaProfile !== "aaoifi";
  const inspect = useMutation({ mutationFn: () => markGoodsInspected(card.id), onSuccess: onCard });
  const sign = useMutation({
    mutationFn: () => startSigning(card.id),
    onSuccess: (next) => onSigned(next, method),
  });
  const name = useId();
  const ready = !inspectedRequired || card.goodsInspectedAt !== null;
  return (
    <div className="flex flex-col gap-lg">
      <p className="text-body text-mute">{W.reviewLead}</p>
      <dl className="flex flex-col gap-xs rounded-md bg-surface-2 p-lg">
        <dt className="text-small text-mute">{t.contracts.card.client}</dt>
        <dd className="text-body-strong">{fullName(card.client)}</dd>
        <dt className="mt-sm text-small text-mute">{t.contracts.card.goods}</dt>
        {card.items.map((i) => (
          <dd key={i.id} className="flex justify-between gap-md text-body">
            <span>
              {i.name}
              {i.qty > 1 ? ` × ${i.qty}` : ""}
              {i.serial ? <span className="block text-small text-mute">{i.serial}</span> : null}
            </span>
            <span className="tabular">{formatRub(BigInt(i.amountKop))}</span>
          </dd>
        ))}
        <dt className="mt-sm text-small text-mute">{t.contracts.card.guarantors}</dt>
        <dd className="text-body">
          {card.guarantors.length === 0
            ? t.contracts.card.noGuarantors
            : card.guarantors.map(fullName).join(", ")}
        </dd>
      </dl>
      {/* На телефоне итога справа нет — показываем здесь. */}
      <div className="flex flex-col gap-md lg:hidden">
        <TotalsBlock
          totals={{
            priceKop: BigInt(card.priceKop),
            downKop: BigInt(card.downKop),
            markupKop: BigInt(card.markupKop),
            totalKop: BigInt(card.totalKop),
            remainingKop: BigInt(card.remainingKop),
            regularKop: BigInt(card.schedule[0]?.amountKop ?? 0),
            lastKop: BigInt(card.schedule.at(-1)?.amountKop ?? 0),
            termMonths: card.termMonths,
            markupShareBp: card.markupShareBp,
          }}
        />
        <ScheduleTable
          rows={card.schedule.map((r) => ({
            seq: r.seq,
            dueDate: r.dueDate,
            amountKop: BigInt(r.amountKop),
          }))}
        />
      </div>
      <p className="text-small text-mute">{t.contracts.summary.noLateFees}</p>
      {inspectedRequired || card.goodsInspectedAt ? (
        <label className="flex min-h-touch cursor-pointer items-start gap-md">
          <Checkbox
            className="mt-xxs size-icon-md accent-brand"
            checked={card.goodsInspectedAt !== null}
            disabled={card.goodsInspectedAt !== null || inspect.isPending}
            onChange={() => inspect.mutate()}
          />
          <span className="flex flex-col gap-xxs">
            <span className="text-body-strong">{W.reviewInspected}</span>
            {inspectedRequired ? (
              <span className="text-small text-mute">{W.reviewInspectedHint}</span>
            ) : null}
          </span>
        </label>
      ) : null}
      {inspect.error ? <FormAlert>{errorText(inspect.error)}</FormAlert> : null}
      <fieldset className="flex flex-col gap-sm">
        <legend className="mb-xs text-small-strong">{W.reviewConfirmMethod}</legend>
        {methods.map((m) => (
          <label
            key={m}
            className={cn(
              "flex min-h-touch cursor-pointer items-start gap-md rounded-md border p-lg has-focus-visible:ring-2 has-focus-visible:ring-brand",
              method === m ? "border-brand bg-brand-soft" : "border-hairline bg-surface",
            )}
          >
            <Radio
              name={name}
              className="mt-xxs size-icon-md accent-brand"
              checked={method === m}
              onChange={() => setMethod(m)}
            />
            <span className="flex flex-col gap-xxs">
              <span className="text-body-strong">{W.reviewBy[m]}</span>
              <span className="text-small text-mute">{W.reviewByHint[m]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {sign.error ? <FormAlert>{errorText(sign.error)}</FormAlert> : null}
      <Actions
        onBack={onBack}
        next={
          <Button onClick={() => sign.mutate()} disabled={!ready || sign.isPending}>
            {sign.isPending ? W.reviewSending : W.reviewSend}
          </Button>
        }
      />
    </div>
  );
}

// ------------------------------------------------------------------ 6. Подтверждение

function PrintButton({
  card,
  variant = "outline",
}: {
  card: ContractCard;
  variant?: "outline" | "primary" | "link";
}) {
  const doc = card.documents.findLast((d) => d.kind === "contract_pdf");
  const [error, setError] = useState<unknown>(null);
  // В PDF паспорт клиента — открывают те, кому матрица это разрешает.
  const canOpen = useCan("contracts.documents");
  if (!doc || !canOpen) return null;
  return (
    <div className="flex flex-col gap-xs">
      <Button
        variant={variant}
        className={variant === "link" ? "min-h-touch self-center text-center" : "self-start"}
        onClick={() => {
          setError(null);
          openDocument(card.id, doc.id).catch(setError);
        }}
      >
        <Printer aria-hidden="true" />
        {W.confirmPaperPrint}
      </Button>
      {error ? <FormAlert>{errorText(error)}</FormAlert> : null}
    </div>
  );
}

function ConfirmStep({
  card,
  method,
  onMethod,
  onConfirmed,
}: {
  card: ContractCard;
  method: ContractConfirmMethod;
  onMethod: (m: ContractConfirmMethod) => void;
  onConfirmed: (c: ContractCard) => void;
}) {
  if (method === "app" && CONTRACTS.confirm.app) {
    return (
      <AppConfirm
        card={card}
        onConfirmed={onConfirmed}
        onPaper={CONTRACTS.confirm.paper ? () => onMethod("paper") : null}
      />
    );
  }
  return method === "call" && CONTRACTS.confirm.call ? (
    <CallConfirm
      card={card}
      onConfirmed={onConfirmed}
      onPaper={CONTRACTS.confirm.paper ? () => onMethod("paper") : null}
    />
  ) : (
    <PaperConfirm
      card={card}
      onConfirmed={onConfirmed}
      onCall={CONTRACTS.confirm.call ? () => onMethod("call") : null}
    />
  );
}

function CallConfirm({
  card,
  onConfirmed,
  onPaper,
}: {
  card: ContractCard;
  onConfirmed: (c: ContractCard) => void;
  onPaper: (() => void) | null;
}) {
  const id = useId();
  const [code, setCode] = useState("");
  const start = useMutation({ mutationFn: () => startConfirm(card.id) });
  const challenge = start.data;
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      start.mutate();
    }
  }, [start]);
  const verify = useMutation({
    mutationFn: (value?: string) => verifyConfirm(card.id, challenge?.otpId as string, value),
    onSuccess: (r) => {
      if (r.status === "confirmed") onConfirmed(r.contract);
    },
  });
  // Звонок: опрашиваем сервер, пока клиент не позвонит (сервер сам отвечает 202).
  const { mutate: poll, isPending: polling, data: pollResult } = verify;
  useEffect(() => {
    if (challenge?.method !== "call" || polling || verify.error) return;
    const wait = pollResult?.status === "waiting" ? pollResult.retryInSec * 1000 : 1500;
    const timer = setTimeout(() => poll(undefined), wait);
    return () => clearTimeout(timer);
  }, [challenge, polling, pollResult, poll, verify.error]);

  return (
    <div className="flex flex-col gap-lg">
      {start.isPending ? <Spinner /> : null}
      {start.error ? (
        <div className="flex flex-col gap-sm">
          <FormAlert>{errorText(start.error)}</FormAlert>
          <Button variant="outline" className="self-start" onClick={() => start.mutate()}>
            {W.confirmCallAgain}
          </Button>
        </div>
      ) : null}
      {challenge?.method === "call" ? (
        <div className="flex flex-col gap-md">
          <p className="text-body">{W.confirmCallLead(challenge.clientPhoneMasked)}</p>
          <a
            href={`tel:+${challenge.callPhone}`}
            className="flex items-center gap-md text-display tabular text-brand"
          >
            <Phone className="size-icon-lg" aria-hidden="true" />
            {challenge.callPhonePretty}
          </a>
          <p className="flex items-center gap-sm text-small text-mute" aria-live="polite">
            <Spinner />
            {W.confirmCallWaiting}
          </p>
        </div>
      ) : challenge?.method === "code" ? (
        <form
          className="flex flex-col gap-md"
          onSubmit={(e) => {
            e.preventDefault();
            verify.mutate(code);
          }}
        >
          <p className="text-body">{W.confirmCodeLead(challenge.clientPhoneMasked)}</p>
          {challenge.devCode ? (
            <FormAlert tone="info">{W.confirmCodeDemo(challenge.devCode)}</FormAlert>
          ) : null}
          <div className="flex flex-col gap-xs">
            <Label htmlFor={`${id}-code`}>{W.confirmCodeLabel}</Label>
            <Input
              id={`${id}-code`}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              value={code}
              maxLength={8}
              aria-invalid={verify.error ? true : undefined}
              aria-describedby={`${id}-code-error`}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className="tabular"
            />
            <div id={`${id}-code-error`}>
              {verify.error ? <FormAlert>{errorText(verify.error)}</FormAlert> : null}
            </div>
          </div>
          <Button
            type="submit"
            className="self-start"
            disabled={code.length < 4 || verify.isPending}
          >
            {verify.isPending ? W.saving : W.confirmCodeSubmit}
          </Button>
        </form>
      ) : null}
      {challenge?.method === "call" && verify.error ? (
        <div className="flex flex-col gap-sm">
          <FormAlert>{errorText(verify.error)}</FormAlert>
          <Button
            variant="outline"
            className="self-start"
            onClick={() => {
              verify.reset();
              start.mutate();
            }}
          >
            {W.confirmCallAgain}
          </Button>
        </div>
      ) : null}
      <PrintButton card={card} />
      {onPaper ? (
        <Button variant="link" className="self-start" onClick={onPaper}>
          {W.confirmSwitchToPaper}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * Покупатель подтверждает в приложении (E1.6г, D-081): кабинет спрашивает
 * договор раз в CONTRACTS.appConfirmPollSec — подтвердил — к взносу; «Это не я» —
 * причина и что делать (D-081): позвонить, подписать на бумаге или отменить.
 */
function AppConfirm({
  card,
  onConfirmed,
  onPaper,
}: {
  card: ContractCard;
  onConfirmed: (c: ContractCard) => void;
  onPaper: (() => void) | null;
}) {
  const live = useQuery({
    ...contractQueryOptions(card.id),
    refetchInterval: (q) => {
      const c = q.state.data;
      return c && (c.confirmedByClient || c.clientDispute)
        ? false
        : CONTRACTS.appConfirmPollSec * 1000;
    },
  });
  const now = live.data ?? card;
  const done = useRef(false);
  useEffect(() => {
    if (now.confirmedByClient && !done.current) {
      done.current = true;
      onConfirmed(now);
    }
  }, [now, onConfirmed]);
  const phone = now.client.phone ? formatPhoneE164(now.client.phone) : "";
  return (
    <div className="flex flex-col gap-lg">
      {now.clientDispute ? (
        <FormAlert>
          {W.appDisputed(
            t.contracts.disputeReason[
              now.clientDispute.reason as keyof typeof t.contracts.disputeReason
            ] ?? now.clientDispute.reason,
          )}
          {now.clientDispute.comment ? ` «${now.clientDispute.comment}»` : ""}
        </FormAlert>
      ) : (
        <div className="flex items-start gap-md" role="status">
          <Spinner />
          <div className="flex flex-col gap-xxs">
            <p className="text-body-strong">{W.appWaiting}</p>
            <p className="text-small text-mute">{W.appWaitingHint(phone)}</p>
          </div>
        </div>
      )}
      {now.clientDispute ? <p className="text-small text-mute">{W.appDisputedNext}</p> : null}
      <div className="flex flex-wrap gap-sm">
        {onPaper ? (
          <Button
            variant="outline"
            onClick={onPaper}
            className="h-auto min-h-touch max-w-full shrink whitespace-normal"
          >
            {W.appToPaper}
          </Button>
        ) : null}
        <Link
          to={webPath("contract")}
          params={{ contractId: card.id }}
          className={buttonVariants({ variant: "ghost" })}
        >
          {W.appToCard}
        </Link>
      </div>
    </div>
  );
}

function PaperConfirm({
  card,
  onConfirmed,
  onCall,
}: {
  card: ContractCard;
  onConfirmed: (c: ContractCard) => void;
  onCall: (() => void) | null;
}) {
  const id = useId();
  const upload = useMutation({
    mutationFn: async (file: File) => signOnPaper(card.id, (await resizePhoto(file)).image),
    onSuccess: onConfirmed,
  });
  const error = upload.error instanceof PhotoError ? upload.error.message : errorText(upload.error);
  return (
    <div className="flex flex-col gap-lg">
      <p className="text-body">{W.confirmPaperLead}</p>
      <PrintButton card={card} variant="primary" />
      <div className="flex flex-col gap-xs">
        <label
          htmlFor={`${id}-photo`}
          className={buttonVariants({ variant: "outline", className: "self-start" })}
        >
          <FileText className="size-icon-md" aria-hidden="true" />
          {upload.isPending ? W.confirmPaperUploading : W.confirmPaperPhoto}
        </label>
        <FileInput
          id={`${id}-photo`}
          accept="image/*"
          capture="environment"
          className="sr-only"
          disabled={upload.isPending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) upload.mutate(file);
            e.target.value = "";
          }}
        />
        {error ? <FormAlert>{error}</FormAlert> : null}
      </div>
      {onCall ? (
        <Button variant="link" className="self-start" onClick={onCall}>
          {W.confirmSwitchToCall}
        </Button>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ 7. Взнос

/** Поручитель согласился в приложении (или старая запись «на бумаге», D-120). */
const guarantorReady = (g: ContractCard["guarantors"][number]) =>
  g.status === "confirmed" || g.status === "paper";

function DownStep({ card, onDone }: { card: ContractCard; onDone: (c: ContractCard) => void }) {
  // Ждём согласия поручителя в его приложении: карточка опрашивается, взнос — после.
  const live = useQuery({
    ...contractQueryOptions(card.id),
    refetchInterval: (q) =>
      (q.state.data ?? card).guarantors.every(guarantorReady)
        ? false
        : CONTRACTS.appConfirmPollSec * 1000,
  });
  const now = live.data ?? card;
  const waiting = !now.guarantors.every(guarantorReady);
  const go = useMutation({
    mutationFn: (method: DownPaymentMethod | null) => activate(card.id, method),
    onSuccess: onDone,
  });
  const canTake = useCan("payments.accept") && !waiting;
  return (
    <div className="flex flex-col gap-lg">
      {waiting ? <GuarantorsWait card={now} /> : null}
      {card.downKop > 0 ? (
        <>
          <p className="text-body">{W.downLead(formatRub(BigInt(card.downKop)))}</p>
          <div className="flex flex-wrap gap-sm">
            <Button onClick={() => go.mutate("cash")} disabled={go.isPending || !canTake}>
              {W.downCash}
            </Button>
            <Button
              variant="outline"
              onClick={() => go.mutate("card_transfer")}
              disabled={go.isPending || !canTake}
            >
              {W.downTransfer}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-body">{W.downNone}</p>
          <Button
            className="self-start"
            onClick={() => go.mutate(null)}
            disabled={go.isPending || waiting}
          >
            {W.downStart}
          </Button>
        </>
      )}
      {go.isPending ? <p className="text-small text-mute">{W.downSaving}</p> : null}
      {go.error ? <FormAlert>{errorText(go.error)}</FormAlert> : null}
    </div>
  );
}

/** Поручители, которые ещё не согласились: имя и статус; отказ — что делать. */
function GuarantorsWait({ card }: { card: ContractCard }) {
  const G = t.guarantees.web;
  const declined = card.guarantors.some((g) => g.status === "declined");
  return (
    <div className="flex flex-col gap-md rounded-md bg-surface-2 p-lg" role="status">
      <div className="flex items-start gap-md">
        {declined ? null : <Spinner />}
        <div className="flex flex-col gap-xxs">
          <p className="text-body-strong">{G.waitTitle}</p>
          <p className="text-small text-mute">{declined ? G.declinedHint : G.waitHint}</p>
        </div>
      </div>
      <ul className="flex flex-col gap-xs">
        {card.guarantors.map((g) => (
          <li key={g.personId} className="flex items-center justify-between gap-md">
            <span className="text-body">{fullName(g)}</span>
            <StatusPill kind="guarantor" status={g.status} />
          </li>
        ))}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------------ готово

/**
 * Договор оформлен (цикл 12, А-6): экран успеха — рисунок, одна
 * фраза, «Готово» ведёт в договор, «Распечатать договор» — тихой ссылкой.
 * «Оформить ещё» — в разделе «Договоры» («Новый договор»), здесь не дублируется.
 */
function DoneStep({ card }: { card: ContractCard }) {
  const navigate = useNavigate();
  return (
    <SuccessScreen
      art="contract"
      title={W.doneTitle}
      text={W.doneLead(card.number)}
      onDone={() => void navigate({ to: webPath("contract"), params: { contractId: card.id } })}
      next={<PrintButton card={card} variant="link" />}
    />
  );
}
