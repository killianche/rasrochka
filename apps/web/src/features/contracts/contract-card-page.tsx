// Карточка договора (08 §3 «Договор»): шапка (номер, статус, клиент, итог),
// график, товары, поручители, документы (PDF на 5 минут, «Распечатать»),
// платежи и журнал. Черновик и «на подтверждении» — «Продолжить оформление»;
// отмена — по правилам базы (черновик, на подписи или сутки без платежей).
// Редизайн 10.11.2026 (docs/reviews/2026-11-10-redesign.md §5.1, макет
// web-contract-390): шапка «назад · номер · ⋯», товар с картинкой вида и
// статусом, клиент карточкой со звонком, герой «Осталось» с сегментной полосой
// графика и чипом просрочки, лента графика, платежи строками; условия и «Товар,
// поручители, документы» — строками, открывают лист снизу (ничего не пропало).
// Главная кнопка — одна, в доке снизу.
import {
  type ContractVisualState,
  formatRub,
  monthlyKop,
  nextDueRow,
  type PaymentDot,
  paymentDots,
  paymentProgress,
  RIBBON_MAX,
  type RibbonPart,
} from "@rasrochka/core";
import { goodsArt } from "@rasrochka/illustrations";
import {
  ACTION_ICON,
  businessDay,
  businessToday,
  CONTRACTS,
  daysBetween,
  PAYOFF_CERTIFICATE,
  webPath,
} from "@rasrochka/rules";
import {
  formatDate,
  formatDateNear,
  formatDateTime,
  formatPhoneE164,
  nameOrPhone,
  t,
} from "@rasrochka/texts";
import { contractHero, paymentView } from "@rasrochka/views";
import {
  type UseQueryResult,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import { can, useCan } from "@/access/can";
import {
  type ContractCard,
  cancelContractWithReason,
  clientQueryOptions,
  contractKey,
  contractQueryOptions,
  contractsQueryOptions,
  openPayoffCertificate,
  type Payment,
  paymentsQueryOptions,
  requestConfirm,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { PaymentProgress } from "@/components/charts/payment-progress";
import { ClientMark } from "@/components/client-mark";
import { Illustration } from "@/components/illustration";
import { ModalDialog } from "@/components/modal-dialog";
import { RowMenu } from "@/components/row-menu";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { SectionTitle, Card as Surface } from "@/components/ui/card";
import { Count } from "@/components/ui/count";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import {
  ArrowLeft,
  Banknote,
  CalendarClock,
  Check,
  ChevronRight,
  CreditCard,
  Ellipsis,
  FileCheck,
  FileText,
  Globe,
  ICON_BY_NAME,
  Landmark,
  Phone,
  Smartphone,
  TriangleAlert,
  Wallet,
} from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { Fact, List, ListRow } from "@/components/ui/list-row";
import { HeroAmount, MoneyHero } from "@/components/ui/money-hero";
import { StatusPill } from "@/components/ui/status-pill";
import { type TabOption, TabPanel, TabStrip } from "@/components/ui/tabs";
import { Tag } from "@/components/ui/tag";
import { WhatsAppButton } from "@/components/whatsapp-button";
import { FormAlert } from "@/features/auth/form-alert";
import { fullName } from "@/features/clients/client-form";
import { AcceptDialog } from "@/features/payments/accept-dialog";
import { ReverseDialog } from "@/features/payments/reverse-dialog";
import { useMe } from "@/features/shell/me-context";
import { cn } from "@/lib/utils";
import { type DelinquencyEdit, DelinquencySection, useDelinquencyRights } from "./delinquency";
import { OPERATION_SCREENS, SCREEN_ACTION } from "./operations/screens";
import { openDocument, TotalsBlock } from "./parts";
import { useReminder } from "./remind";

const CONTRACTS_PATH: string = webPath("contracts");
const C = t.contracts.card;

export function ContractCardPage({ id }: { id: string }) {
  const contract = useQuery(contractQueryOptions(id));
  const back = (
    <IconButton asChild tone="raised" label={t.sections.contracts.tab}>
      <Link to={CONTRACTS_PATH}>
        <ArrowLeft aria-hidden="true" />
      </Link>
    </IconButton>
  );
  if (contract.data === undefined) {
    if (contract.error instanceof ApiFailure && contract.error.status === 404) {
      return (
        <StateCard icon={FileText} title={t.api.contracts.notFound} titleLevel={1} action={back}>
          <p>{t.contracts.list.notFoundText}</p>
        </StateCard>
      );
    }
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
  return <Card card={contract.data} back={back} />;
}

type Tab = "payments" | "contract" | "client" | "history";

function Card({ card, back }: { card: ContractCard; back: React.ReactNode }) {
  const canCreate = useCan("contracts.create");
  const canSign = useCan("contracts.sign");
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const canDocs = useCan("contracts.documents");
  const canRemind = useCan("contracts.remind");
  const canAccept = useCan("payments.accept");
  const canPayoff = useCan("contracts.payoffCertificate");
  const delinquency = useDelinquencyRights(card);
  const [docError, setDocError] = useState<unknown>(null);
  const [cancelling, setCancelling] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [marking, setMarking] = useState<DelinquencyEdit>(null);
  const next = card.schedule.find((r) => r.openKop > 0);
  const pdf = card.documents.findLast((d) => d.kind === "contract_pdf");
  const inProgress = card.status === "draft" || card.status === "awaiting_signature";
  // «Тихий статус» (D-142): клиент ещё не подтвердил — метка под именем, запрос
  // в приложение ушёл сам при фиксации условий; повтор и код — в «⋯». После
  // «Это не я» не просим: у карточки своя плашка спора.
  const unconfirmed =
    card.status === "awaiting_signature" &&
    !card.confirmedByClient &&
    card.confirmationMethod !== "paper";
  const awaitingClient = unconfirmed && !card.clientDispute;
  // Главная кнопка мастера — только когда шаг за магазином: черновик или взнос.
  const resume = canCreate && inProgress && !unconfirmed;
  const confirmRequest = useMutation({
    mutationFn: () => requestConfirm(card.id),
    onSuccess: (r) => {
      if (r === "confirmed") void queryClient.invalidateQueries({ queryKey: contractKey(card.id) });
    },
  });
  const confirmNote = confirmRequest.isError
    ? C.confirmResult.failed
    : confirmRequest.data
      ? C.confirmResult[confirmRequest.data]
      : null;
  const reminder = useReminder(card.id);
  const year = businessToday().slice(0, 4);
  const payments = useQuery(paymentsQueryOptions(card.id));
  const lastPaid = payments.data?.items.find((p) => p.status === "confirmed");
  const P = t.payments;
  const monthly = monthlyKop(card.schedule);
  const regular = BigInt(monthly ?? 0);
  const firstItem = card.items[0];
  const visual = card.status as ContractVisualState;
  const shown = card.schedule.length > 0 && !inProgress;
  const progress = shown ? paymentProgress(card.schedule, visual) : null;
  const dots = shown ? paymentDots(card.schedule, visual) : [];
  const taken = card.signedOn ?? (card.activatedAt ? businessDay(card.activatedAt) : null);
  // Что в герое: просрочка (с самой ранней просроченной строки), «Оплачено … из …»,
  // лента, «Следующий платёж» (только впереди: просроченный — в красной карточке) —
  // одна функция с приложениями покупателя и магазина (@rasrochka/views).
  const hero = contractHero(
    {
      status: card.status,
      schedule: card.schedule,
      overdueKop: card.overdueKop,
      down: card.downKop > 0 ? { paidOn: taken ?? "", amountKop: card.downKop } : null,
    },
    { today: businessToday(), audience: "store" },
  );
  const overdue = hero.overdue;
  const upcoming = hero.next;

  // Разделы (редизайн 11.11.2026): сверху — кто взял, что, другие его рассрочки
  // и долг; ниже четыре вкладки. Первая — «Платежи»: взнос, график по порядку и
  // принятые деньги одной лентой — где просрочил, видно сразу.
  const hasSchedule = card.schedule.length > 0;
  const tabs: TabOption<Tab>[] = [
    ...(hasSchedule || !inProgress
      ? [
          {
            key: "payments" as const,
            label: C.tab.payments,
            count: dots.filter((d) => d.kind === "overdue").length,
            danger: true,
          },
        ]
      : []),
    { key: "contract", label: C.tab.contract },
    { key: "client", label: C.tab.client },
    { key: "history", label: C.tab.history },
  ];
  const name = fullName(card.client);
  // Взнос — первый платёж договора: в «оплачено» и в последнем платеже он есть.
  const [picked, setPicked] = useState<Tab | null>(null);
  const tab = tabs.find((o) => o.key === picked)?.key ?? (tabs[0]?.key as Tab);
  const base = useId();

  return (
    <div className="flex max-w-content flex-col gap-lg">
      {/* Шапка: назад · номер тихо · «⋯» (печать, напоминание, операции, отмена). */}
      <div className="flex items-center gap-md">
        {back}
        <h1 className="min-w-0 flex-1 text-center text-body text-mute">
          <span className="sr-only">{C.title(card.number)}</span>
          <span aria-hidden="true">{card.number}</span>
        </h1>
        <MoreMenu
          card={card}
          onPrint={
            pdf && canDocs
              ? () => {
                  setDocError(null);
                  openDocument(card.id, pdf.id).catch(setDocError);
                }
              : null
          }
          onRemind={
            card.status === "active" && canRemind && card.client.phone ? reminder.start : null
          }
          remindPending={reminder.pending}
          onCancel={() => setCancelling(true)}
          onConfirmResend={
            awaitingClient && canSign
              ? () => {
                  confirmRequest.reset();
                  confirmRequest.mutate();
                }
              : null
          }
          confirmPending={confirmRequest.isPending}
          onConfirmCode={
            awaitingClient && canSign && CONTRACTS.confirm.call
              ? () =>
                  void navigate({
                    to: webPath("contract-new"),
                    search: { draft: card.id, step: "confirm", method: "call" },
                  })
              : null
          }
          onMarkOverdue={
            delinquency.canSet && card.delinquency.status === "none"
              ? () => {
                  // Окно отметки живёт во вкладке «Платежи» — открываем её.
                  setPicked("payments");
                  setMarking("set");
                }
              : null
          }
        />
      </div>

      {/* Кто взял (голос владельца 11.11.2026): имя клиента — главное, крупно, со
          звонком; номер — тихо в шапке. Товар — ниже героя (макет «А1», 12.11.2026). */}
      <header className="rise flex flex-col gap-md">
        <div className="flex items-center gap-md">
          <Avatar name={name} mark={card.client.mark} size="lg" />
          <div className="flex min-w-0 flex-1 flex-col items-start gap-xxs">
            <h2 className="text-heading wrap-break-word">
              <Link
                to={webPath("client")}
                params={{ personId: card.client.id }}
                aria-label={C.clientLink(name)}
                className="rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand"
              >
                {name}
              </Link>
            </h2>
            <ClientMark mark={card.client.mark} size="sm" />
            {awaitingClient ? (
              <p className="flex items-center gap-xxs text-small text-mute" aria-live="polite">
                <Icon name="hourglass" size="sm" />
                <span>
                  {C.notConfirmed}
                  {confirmNote ? ` · ${confirmNote}` : null}
                </span>
              </p>
            ) : null}
          </div>
          {card.client.phone ? (
            <IconButton
              asChild
              label={t.today.callLabel(`${name} ${formatPhoneE164(card.client.phone)}`)}
            >
              <a href={`tel:${card.client.phone}`}>
                <Phone aria-hidden="true" />
              </a>
            </IconButton>
          ) : null}
          <WhatsAppButton phone={card.client.whatsapp} label={t.today.whatsappLabel(name)} />
        </div>
      </header>

      {card.imported ? (
        <FormAlert tone="info" live={false}>
          {t.clientImport.badgeHint}
        </FormAlert>
      ) : null}
      {card.clientDispute && !card.confirmedByClient ? (
        <FormAlert live={false}>
          {C.disputed(
            t.contracts.disputeReason[
              card.clientDispute.reason as keyof typeof t.contracts.disputeReason
            ] ?? card.clientDispute.reason,
          )}
          {card.clientDispute.comment ? ` «${card.clientDispute.comment}». ` : ". "}
          {C.disputedNext}
        </FormAlert>
      ) : null}

      {/* Долг — своей красной карточкой над героем, с главной кнопкой внутри
          (макет «А1», выбор владельца 12.11.2026). */}
      {overdue ? (
        <OverdueCard
          className="rise [--rise-step:1]"
          title={overdue.title}
          since={overdue.since}
          kop={BigInt(card.overdueKop)}
          action={
            canAccept ? (
              <Button variant="alert" onClick={() => setAccepting(true)}>
                <Wallet aria-hidden="true" />
                {P.accept.openFull}
              </Button>
            ) : null
          }
        />
      ) : null}

      {card.status === "active" && progress ? (
        // Главное: сколько осталось и из скольких; лента — части графика; внизу — следующий.
        <MoneyHero
          className="rise [--rise-step:2]"
          label={C.heroRemaining}
          kop={BigInt(card.remainingKop)}
          pill={<span className="pt-xs text-body text-material-ink-2 tabular">{hero.paidOf}</span>}
          bar={
            <ScheduleBar
              parts={hero.ribbon}
              label={[
                `${progress.countText}. ${hero.paidLine}`,
                upcoming ? `${C.heroNext} ${upcoming.date}` : null,
              ]
                .filter(Boolean)
                .join(". ")}
            />
          }
          {...(upcoming
            ? {
                footer: (
                  // Когда платить (голос владельца 10.11.2026): дата слева, сумма справа;
                  // не как в месяц — под суммой «в месяц …» (12.11.2026).
                  <dl>
                    <HeroDue
                      icon={<CalendarClock className="size-icon-md" aria-hidden="true" />}
                      label={C.heroNext}
                      value={`${upcoming.date} · ${C.seqOf(upcoming.position, upcoming.count)}`}
                      amount={upcoming.amount}
                      note={upcoming.note}
                    />
                  </dl>
                ),
              }
            : {})}
        />
      ) : (
        <PaymentsGlance card={card} lastPaid={lastPaid} />
      )}

      {/* Одна главная кнопка — сразу под героем, в потоке: не закреплена внизу (голос владельца 12.11.2026). */}
      {(canAccept && card.status === "active" && !overdue) ||
      resume ||
      (canPayoff && PAYOFF_CERTIFICATE.contractStatuses.includes(card.status)) ? (
        <div className="flex flex-col gap-sm sm:flex-row max-sm:[&>*]:w-full">
          {canAccept && card.status === "active" && !overdue ? (
            <Button onClick={() => setAccepting(true)}>
              <Wallet aria-hidden="true" />
              {P.accept.openFull}
            </Button>
          ) : null}
          {resume ? (
            <Link
              to={webPath("contract-new")}
              search={{ draft: card.id }}
              className={buttonVariants({ variant: "primary" })}
            >
              {card.status === "draft" ? C.continueDraft : C.continueStart}
            </Link>
          ) : null}
          {canPayoff && PAYOFF_CERTIFICATE.contractStatuses.includes(card.status) ? (
            // Справка «Долга нет» (цикл 11): закрытый договор — главное, что о нём спросят.
            <Button
              aria-label={t.contracts.payoff.openLabel(card.number)}
              onClick={() => {
                setDocError(null);
                openPayoffCertificate(card.id).catch(setDocError);
              }}
            >
              <FileCheck aria-hidden="true" />
              {t.contracts.payoff.open}
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Что взял: товар со статусом и датой. */}
      <div className="rise flex items-center gap-md card rounded-lg p-md [--rise-step:3]">
        <span className="grid size-product-art shrink-0 place-items-center rounded-md bg-surface-2">
          <Illustration name={goodsArt(firstItem?.name)} size="sm" className="float" />
        </span>
        <div className="flex min-w-0 flex-col items-start gap-xs">
          <p className="text-body-strong wrap-break-word">
            {firstItem ? firstItem.name : C.goods}
            {card.items.length > 1 ? (
              <span className="block text-small text-mute">
                {C.moreGoods(card.items.length - 1)}
              </span>
            ) : null}
          </p>
          <span className="flex flex-wrap items-center gap-x-sm gap-y-xxs">
            <StatusPill kind="contract" status={card.status} />
            {taken ? (
              <span className="text-small text-mute">{C.takenOn(formatDateNear(taken, year))}</span>
            ) : null}
          </span>
        </div>
      </div>

      <OtherContracts card={card} />

      {/* Отметка просрочки — первой во вкладке «Платежи» (не отодвигает разделы вниз). */}
      {hasSchedule ? null : (
        <DelinquencySection card={card} editing={marking} onEdit={setMarking} />
      )}
      {reminder.dialog}
      {docError ? (
        <FormAlert>
          {docError instanceof ApiFailure ? docError.message : t.common.somethingWrongRetry}
        </FormAlert>
      ) : null}

      <TabStrip label={C.tabsLabel} base={base} options={tabs} value={tab} onChange={setPicked} />
      <TabPanel base={base} value={tab}>
        {tab === "payments" ? (
          <>
            {hasSchedule ? (
              <>
                <DelinquencySection card={card} editing={marking} onEdit={setMarking} />
                <p className="px-xxs text-small text-mute tabular">
                  {C.planSummary(
                    card.downKop > 0 ? formatRub(BigInt(card.downKop)) : null,
                    formatRub(regular),
                    card.schedule.length,
                  )}
                </p>
                <ScheduleTimeline card={card} dots={dots} taken={taken} />
              </>
            ) : null}
            {inProgress ? null : (
              <Section title={C.received}>
                <PaymentsList payments={payments} />
              </Section>
            )}
          </>
        ) : null}
        {tab === "contract" ? (
          <>
            <GoodsTab card={card} />
            <TermsTab card={card} regular={regular} onError={setDocError} canDocs={canDocs} />
          </>
        ) : null}
        {tab === "client" ? <ClientTab card={card} /> : null}
        {tab === "history" ? <HistoryTab card={card} /> : null}
      </TabPanel>

      {cancelling ? <CancelDialog card={card} onClose={() => setCancelling(false)} /> : null}

      {accepting ? (
        <AcceptDialog
          target={{
            contractId: card.id,
            number: card.number,
            clientName: fullName(card.client),
            dueKop: card.overdueKop > 0 ? card.overdueKop : next ? next.openKop : 0,
            remainingKop: card.remainingKop,
          }}
          onClose={() => setAccepting(false)}
        />
      ) : null}
    </div>
  );
}

/**
 * Другие рассрочки клиента (голос владельца 11.11.2026): сразу под шапкой —
 * карточками в ряд (товар, остаток, просрочка или следующий платёж), каждая
 * ведёт в свой договор; «Все рассрочки клиента» — в карточку клиента.
 * Черновики и отменённые не показываем: это не долг.
 */
function OtherContracts({ card }: { card: ContractCard }) {
  const list = useInfiniteQuery(contractsQueryOptions({ personId: card.client.id }));
  const id = useId();
  const others = (list.data?.pages.flatMap((p) => p.items) ?? []).filter(
    (c) => c.id !== card.id && c.status !== "draft" && c.status !== "cancelled",
  );
  if (others.length === 0) return null;
  const O = C.others;
  const year = businessToday().slice(0, 4);
  const late = others.some((c) => c.overdueKop > 0);
  return (
    <section aria-labelledby={id} className="rise flex flex-col gap-sm [--rise-step:1]">
      <div className="flex items-center justify-between gap-md px-xxs">
        <h2 id={id} className="flex items-center gap-sm text-label text-mute">
          {O.title}
          <Count value={others.length} tone={late ? "danger" : "neutral"} />
        </h2>
        <Link
          to={webPath("client")}
          params={{ personId: card.client.id }}
          className="flex min-h-touch items-center gap-xxs rounded-sm text-small-strong text-brand outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {O.all}
          <ChevronRight className="size-icon-sm" aria-hidden="true" />
        </Link>
      </div>
      <ul className="-mx-xxs flex snap-x gap-sm overflow-x-auto px-xxs pb-xxs">
        {others.map((c) => {
          const goods = c.goods?.name ?? c.number;
          const overdue = c.overdueKop > 0;
          const active = c.status === "active";
          const state = overdue
            ? t.today.overduePill(c.overdueDays)
            : active && c.nextDueDate
              ? O.next(formatDateNear(c.nextDueDate, year))
              : t.status.contract[c.status as keyof typeof t.status.contract];
          return (
            <li key={c.id} className="w-64 shrink-0 snap-start">
              <Link
                to={webPath("contract")}
                params={{ contractId: c.id }}
                aria-label={O.spoken(
                  goods,
                  active ? `${O.left(formatRub(BigInt(c.remainingKop)))}, ${state}` : state,
                )}
                className={cn(
                  "flex h-full items-center gap-md card rounded-lg p-md outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand",
                  overdue && "ring-1 ring-danger ring-inset",
                )}
              >
                <Illustration name={goodsArt(c.goods?.name)} size="sm" className="shrink-0" />
                <span className="flex min-w-0 flex-col gap-xxs">
                  <span className="truncate text-body-strong">{goods}</span>
                  {active ? (
                    <span className="text-small text-mute tabular">
                      {O.left(formatRub(BigInt(c.remainingKop)))}
                    </span>
                  ) : null}
                  <span
                    className={cn(
                      "text-small tabular",
                      overdue ? "text-small-strong text-danger-ink" : "text-mute",
                    )}
                  >
                    {state}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Строка «подпись — значение» во вкладке (условия, клиент). */
function FactRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-md">
      <dt className="text-body text-mute">{label}</dt>
      <dd className="text-right text-body tabular wrap-break-word">{children}</dd>
    </div>
  );
}

/** Вкладка «Товар»: что взял — строками, с серийным номером и ценой. */
function GoodsTab({ card }: { card: ContractCard }) {
  return (
    <>
      <List>
        {card.items.map((i, n) => (
          <ListRow
            key={i.id}
            step={n}
            leading={<Illustration name={goodsArt(i.name)} size="sm" className="shrink-0" />}
            title={`${i.name}${i.qty > 1 ? ` × ${i.qty}` : ""}`}
            fact={i.serial ? <Fact>{i.serial}</Fact> : null}
            amount={formatRub(BigInt(i.amountKop))}
          />
        ))}
      </List>
      {card.goodsInspectedAt ? (
        <p className="px-xxs text-small text-mute">
          {C.goodsSeen(
            formatDateNear(businessDay(card.goodsInspectedAt), businessToday().slice(0, 4)),
          )}
        </p>
      ) : null}
    </>
  );
}

/** Вкладка «Условия»: итог (цена зафиксирована), как подписан, документы. */
function TermsTab({
  card,
  regular,
  canDocs,
  onError,
}: {
  card: ContractCard;
  regular: bigint;
  canDocs: boolean;
  onError: (e: unknown) => void;
}) {
  const totals = {
    priceKop: BigInt(card.priceKop),
    downKop: BigInt(card.downKop),
    markupKop: BigInt(card.markupKop),
    totalKop: BigInt(card.totalKop),
    remainingKop: BigInt(card.remainingKop),
    // По действующему графику, а не по первой строке и сроку подписи:
    // после нового графика (старые записи) платежей другое число и первая строка бывает частью.
    regularKop: regular,
    lastKop: BigInt(card.schedule.at(-1)?.amountKop ?? 0),
    termMonths: card.schedule.length || card.termMonths,
    markupShareBp: card.markupShareBp,
  };
  return (
    <>
      <Surface>
        <TotalsBlock totals={totals} />
      </Surface>
      <Surface>
        <dl className="flex flex-col gap-xs">
          {card.tariffName ? <FactRow label={C.tariff}>{card.tariffName}</FactRow> : null}
          <FactRow label={C.payDay}>{C.payDayValue(card.paymentDay)}</FactRow>
          {card.signedOn ? (
            <FactRow label={C.signedOn}>
              {formatDateNear(card.signedOn, businessToday().slice(0, 4))}
            </FactRow>
          ) : null}
        </dl>
        {card.confirmationMethod || card.createdByName ? (
          <p className="mt-md text-small text-mute">
            {[
              card.confirmationMethod ? C.signedBy[card.confirmationMethod] : null,
              card.createdByName ? C.createdBy(nameOrPhone(card.createdByName)) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        ) : null}
      </Surface>
      {canDocs && card.documents.length > 0 ? (
        <Section title={C.documents} count={card.documents.length}>
          <List>
            {card.documents.map((d, n) => (
              <ListRow
                key={d.id}
                step={n}
                onClick={() => {
                  onError(null);
                  openDocument(card.id, d.id).catch(onError);
                }}
                leading={<Avatar name="" square icon={FileText} />}
                title={C.document[d.kind]}
                fact={<Fact>{formatDateTime(d.createdAt)}</Fact>}
                action={<ChevronRight className="size-icon-md text-mute" aria-hidden="true" />}
              />
            ))}
          </List>
        </Section>
      ) : null}
    </>
  );
}

/**
 * Вкладка «Клиент»: телефон, паспорт (маска), заметка магазина
 * о клиенте, поручители; всё остальное — в карточке клиента.
 */
function ClientTab({ card }: { card: ContractCard }) {
  const canView = useCan("clients.view");
  const client = useQuery({ ...clientQueryOptions(card.client.id), enabled: canView });
  const note = client.data?.note?.trim();
  return (
    <>
      {/* Имя, знак и звонок — в шапке карточки; здесь — данные и заметка. */}
      <Surface className="flex flex-col gap-lg">
        <dl className="flex flex-col gap-xs">
          {card.client.phone ? (
            <FactRow label={C.phone}>{formatPhoneE164(card.client.phone)}</FactRow>
          ) : null}
          {card.client.passportMasked ? (
            <FactRow label={C.passport}>{card.client.passportMasked}</FactRow>
          ) : null}
        </dl>
        {note ? (
          <div className="flex flex-col gap-xxs">
            <p className="text-small text-mute">{C.clientNote}</p>
            <p className="text-body whitespace-pre-line wrap-break-word">{note}</p>
          </div>
        ) : null}
        <Link
          to={webPath("client")}
          params={{ personId: card.client.id }}
          className={buttonVariants({ variant: "outline", className: "self-start" })}
        >
          {C.openClient}
        </Link>
      </Surface>
      <Section title={C.guarantors} count={card.guarantors.length}>
        {card.guarantors.length === 0 ? (
          <p className="px-xxs text-body text-mute">{C.noGuarantors}</p>
        ) : (
          <List>
            {card.guarantors.map((g, n) => (
              <ListRow
                key={g.personId}
                step={n}
                leading={<Avatar name={fullName(g)} />}
                title={fullName(g)}
                fact={
                  <Fact>
                    {[g.relation, g.phone ? formatPhoneE164(g.phone) : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </Fact>
                }
                sub={<StatusPill kind="guarantor" status={g.status} />}
                action={
                  g.phone || g.whatsapp ? (
                    <>
                      {g.phone ? (
                        <IconButton
                          asChild
                          label={t.today.callLabel(`${fullName(g)} ${formatPhoneE164(g.phone)}`)}
                        >
                          <a href={`tel:${g.phone}`}>
                            <Phone aria-hidden="true" />
                          </a>
                        </IconButton>
                      ) : null}
                      <WhatsAppButton
                        phone={g.whatsapp}
                        label={t.today.whatsappLabel(fullName(g))}
                      />
                    </>
                  ) : null
                }
              />
            ))}
          </List>
        )}
      </Section>
    </>
  );
}

/** Вкладка «История»: журнал договора — что и кто делал, новые сверху. */
function HistoryTab({ card }: { card: ContractCard }) {
  if (card.events.length === 0) return <p className="px-xxs text-body text-mute">{C.noHistory}</p>;
  return (
    <ol className="card flex flex-col gap-md px-lg py-md">
      {[...card.events].reverse().map((e) => (
        <li key={e.id} className="flex flex-col">
          <span className="text-body">
            {t.contracts.events[e.type] ?? t.contracts.events.other}
          </span>
          <span className="text-small text-mute">
            {formatDateTime(e.createdAt)}
            {e.actorName ? ` · ${nameOrPhone(e.actorName)}` : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Лента месяцев на герое (12.11.2026, голос владельца «следующий выделить»): по
 * части на взнос и платёж (`paymentRibbon` в @rasrochka/core — тот же расчёт, что в
 * приложениях): взнос сиреневый, оплачено голубым (частично — долей), просрочка
 * красная, следующий — белой рамкой на светлой подложке и жирной подписью. Под
 * частью — месяц. Частей больше RIBBON_MAX — сплошная полоса без подписей.
 */
function ScheduleBar({ parts, label }: { parts: readonly RibbonPart[]; label: string }) {
  if (parts.length > RIBBON_MAX) {
    const share = parts.reduce((s, p) => s + p.fraction, 0) / parts.length;
    return (
      <div
        role="img"
        aria-label={label}
        className="relative h-progress-bar overflow-hidden rounded-full bg-material-track"
      >
        <span
          className="bar-fill absolute inset-y-0 left-0 rounded-full bg-material-fill"
          style={{ width: `${share * 100}%` }}
        />
      </div>
    );
  }
  const labels = parts.some((p) => p.label !== null);
  return (
    <div role="img" aria-label={label} className="flex gap-xxs">
      {parts.map((p, i) => {
        const next = p.kind === "next";
        const fraction = p.kind === "overdue" ? 1 : p.fraction;
        return (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: части — по порядку графика, не переставляются
            key={i}
            className="flex min-w-0 flex-1 flex-col items-center gap-xxs"
            data-testid={next ? "ribbon-next" : "ribbon-part"}
          >
            <span
              className={cn(
                "relative w-full overflow-hidden",
                labels ? "h-ribbon rounded-sm" : "h-progress-bar rounded-full",
                next ? "bg-material-chip ring-2 ring-material-ink ring-inset" : "bg-material-track",
              )}
            >
              {fraction > 0 ? (
                <span
                  className={cn(
                    "bar-fill absolute inset-y-0 left-0 min-w-progress-bar",
                    p.kind === "down"
                      ? "bg-material-down"
                      : p.kind === "overdue"
                        ? "bg-danger"
                        : "bg-material-fill",
                  )}
                  style={{ width: `${fraction * 100}%` }}
                />
              ) : null}
              {labels ? <RibbonMark kind={p.kind} fraction={p.fraction} /> : null}
            </span>
            {labels ? (
              <span
                className={cn(
                  "max-w-full truncate text-caption",
                  next ? "font-semibold text-material-ink" : "text-material-ink-2",
                )}
              >
                {p.label ?? "\u00a0"}
              </span>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Знак в части ленты (голос владельца 15.11.2026: «непонятно по цветам, что
 * оплачено»): галочка — взнос и оплаченный платёж, треугольник — просрочка. Цвет
 * знака — цвет подложки героя, как прорезь в заливке. Тот же знак — MonthRibbon в
 * packages/ui-native.
 */
function RibbonMark({ kind, fraction }: { kind: RibbonPart["kind"]; fraction: number }) {
  const Mark =
    kind === "overdue"
      ? TriangleAlert
      : kind === "down" || (kind === "paid" && fraction >= 1)
        ? Check
        : null;
  if (!Mark) return null;
  return (
    <span aria-hidden="true" className="absolute inset-0 grid place-items-center text-material-to">
      <Mark className="size-icon-sm" strokeWidth={3} />
    </span>
  );
}

/**
 * Лента графика (редизайн 11.11.2026): по порядку, сверху вниз — взнос при
 * оформлении, затем платежи с номером в кружке. Знак слева на соединительной
 * линии: галочка — оплачен, «!» — просрочен, кольцо brand и метка «Следующий» —
 * ближайший, номер — впереди. Дата, «оплачено …» / «списано …», сумма справа.
 * Для диктора — номер платежа и подпись точки.
 */
function ScheduleTimeline({
  card,
  dots,
  taken,
}: {
  card: ContractCard;
  dots: readonly PaymentDot[];
  /** День оформления — дата взноса. */
  taken: string | null;
}) {
  const today = businessToday();
  const year = today.slice(0, 4);
  const nextSeq = nextDueRow(card.schedule)?.seq;
  const kinds = new Map(dots.map((d) => [d.seq, d]));
  const total = card.schedule.length;
  return (
    <ol className="card flex flex-col px-lg py-md">
      {card.downKop > 0 ? (
        <TimelineRow step={0} last={total === 0} mark="down">
          <span className="flex min-w-0 grow basis-24 flex-col">
            <span className="text-body text-down-ink">{C.downPayment}</span>
            {taken ? (
              <span className="text-small text-mute tabular">
                {C.downPaidOn(formatDateNear(taken, year))}
              </span>
            ) : null}
          </span>
          <span className="ml-auto whitespace-nowrap text-body tabular">
            {formatRub(BigInt(card.downKop))}
          </span>
        </TimelineRow>
      ) : null}
      {card.schedule.map((r, i) => {
        const dot = kinds.get(r.seq);
        const kind = dot?.kind ?? "upcoming";
        const overdue = kind === "overdue";
        const done = kind === "paid" || kind === "paidLate" || kind === "forgiven";
        const isNext = r.seq === nextSeq;
        const extra = [
          r.paidKop > 0 && r.openKop > 0 ? C.paid(formatRub(BigInt(r.paidKop))) : "",
          r.waivedKop > 0 ? C.waived(formatRub(BigInt(r.waivedKop))) : "",
        ]
          .filter(Boolean)
          .join(", ");
        return (
          <TimelineRow
            key={r.seq}
            step={i + 1}
            last={i === total - 1}
            mark={overdue ? "overdue" : done ? "done" : isNext ? "next" : "ahead"}
            number={i + 1}
          >
            <span className="flex min-w-0 grow basis-24 flex-col">
              <span className="flex flex-wrap items-center gap-x-sm gap-y-xxs">
                <span
                  className={cn(
                    "text-body tabular",
                    overdue && "text-body-strong text-danger-ink",
                    isNext && "text-body-strong",
                    !overdue && !isNext && !done && "text-mute",
                  )}
                >
                  {formatDateNear(r.dueDate, year)}
                </span>
                {isNext ? <Tag tone="brand">{C.awaitingPay}</Tag> : null}
                {overdue ? (
                  <Tag tone="danger">{C.overdueDays(daysBetween(r.dueDate, today))}</Tag>
                ) : null}
              </span>
              {extra ? <span className="text-small text-mute tabular">{extra}</span> : null}
              {/* Где были задержки (голос владельца 11.11.2026): дни — из базы, после льготных. */}
              {done && r.lateDays ? (
                <span className="text-small text-warning-ink tabular">
                  {C.paidLate(r.lateDays)}
                </span>
              ) : null}
              <span className="sr-only">
                {C.seqSpoken(i + 1, total)}
                {dot ? `. ${dot.label}` : ""}
              </span>
            </span>
            <span
              className={cn(
                "ml-auto whitespace-nowrap tabular",
                overdue || isNext ? "text-body-strong" : "text-body",
                // Впереди — серым, оплаченные — обычным цветом (12.11.2026).
                !overdue && !isNext && !done && "text-mute",
              )}
            >
              {formatRub(BigInt(r.amountKop))}
            </span>
          </TimelineRow>
        );
      })}
    </ol>
  );
}

/** Строка ленты: знак на линии слева и содержимое справа. */
function TimelineRow({
  step,
  last,
  mark,
  number,
  children,
}: {
  step: number;
  last: boolean;
  mark: "done" | "overdue" | "next" | "ahead" | "down";
  /** Номер платежа в кружке у будущих; у взноса номера нет. */
  number?: number;
  children: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        "row-rise relative flex min-h-row-lg items-start gap-md py-xs",
        // Следующий к оплате (12.11.2026, «выделить, что ждём оплаты»): на brand-soft в рамке.
        mark === "next" &&
          "-mx-sm my-xxs rounded-md bg-brand-soft px-sm ring-2 ring-brand ring-inset",
      )}
      data-testid={mark === "next" ? "timeline-next" : undefined}
      style={{ ["--row" as string]: Math.min(step, 10) }}
    >
      {last ? null : (
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-[calc(var(--space-xs)+var(--size-touch))] bottom-0 w-px -translate-x-1/2 bg-hairline",
            // У выделенной строки знак сдвинут на её отступ — линия вместе с ним.
            mark === "next"
              ? "left-[calc(var(--space-sm)+var(--size-touch)/2)]"
              : "left-[calc(var(--size-touch)/2)]",
          )}
        />
      )}
      <span
        aria-hidden="true"
        className={cn(
          "relative grid size-touch max-w-avatar-cap max-h-avatar-cap shrink-0 place-items-center rounded-full text-small-strong tabular",
          mark === "overdue" && "bg-danger-soft text-danger",
          mark === "done" && "bg-brand-soft text-brand-soft-ink",
          mark === "down" && "bg-down-soft text-down-ink",
          mark === "next" && "bg-brand text-on-brand",
          mark === "ahead" && "bg-surface text-mute ring-1 ring-hairline ring-inset",
        )}
      >
        {mark === "overdue" ? <TriangleAlert className="size-icon-md" /> : null}
        {mark === "done" ? <Check className="size-icon-md" /> : null}
        {mark === "down" ? <Wallet className="size-icon-md" /> : null}
        {mark === "next" || mark === "ahead" ? number : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-md gap-y-xxs pt-xs">
        {children}
      </span>
    </li>
  );
}

/**
 * Вкладка «Платежи» (E1.5): строки с тем, кто принял, разнесением и сторно
 * («Принять платёж» — главная кнопка в доке, цикл 11) (сторно — только если этому
 * сотруднику можно: правила PAYMENTS.reverse, решает сервер, canReverse).
 */
function PaymentsList({ payments }: { payments: UseQueryResult<{ items: Payment[] }> }) {
  const canReverse = useCan("payments.reverse");
  const [reversing, setReversing] = useState<Payment | null>(null);
  const P = t.payments;
  const items = payments.data?.items ?? [];
  return (
    <>
      {payments.isError ? (
        <ErrorState
          error={payments.error}
          onRetry={() => void payments.refetch()}
          retrying={payments.isFetching}
        />
      ) : payments.data === undefined ? (
        <p className="text-body text-mute">{t.common.loading}</p>
      ) : items.length === 0 ? (
        <p className="px-xxs text-body text-mute">—</p>
      ) : (
        <List>
          {items.map((p, i) => {
            // Вид взноса, способ, статус и почему сторно — @rasrochka/views (как в приложениях).
            const v = paymentView(p, "store");
            return (
              <ListRow
                key={p.id}
                step={i}
                leading={
                  // Принятый взнос — сиреневым кошельком (D-103).
                  v.down ? (
                    <Avatar name="" square tone="down" icon={Wallet} />
                  ) : (
                    <Avatar
                      name=""
                      square
                      tone="good"
                      icon={METHOD_ICON[p.method as keyof typeof METHOD_ICON] ?? Wallet}
                    />
                  )
                }
                title={
                  v.downKind
                    ? P.kind.down_payment
                    : formatDateNear(p.paidOn, businessToday().slice(0, 4))
                }
                fact={
                  <>
                    <Fact>
                      {[v.channel, p.receivedByName ? shortPerson(p.receivedByName) : null]
                        .filter(Boolean)
                        .join(", ")}
                      {p.receivedByName ? (
                        <span className="sr-only">. {P.receivedBy(p.receivedByName)}</span>
                      ) : null}
                    </Fact>
                    {v.confirmed ? null : <StatusPill kind="payment" status={p.status} />}
                    {v.note ? <Fact>{v.note}</Fact> : null}
                  </>
                }
                amount={
                  <span className={v.struck ? "text-mute line-through" : undefined}>
                    {formatRub(BigInt(p.amountKop))}
                  </span>
                }
                action={
                  <>
                    {/* Сторно — необратимое: в «⋯» строки, как возврат у Stripe (цикл 12, А-4). */}
                    <RowMenu
                      who={`${formatRub(BigInt(p.amountKop))} · ${formatDate(p.paidOn)}`}
                      actions={
                        canReverse && p.canReverse
                          ? [
                              {
                                key: "reverse",
                                label: P.reverse.open,
                                icon: ICON_BY_NAME[ACTION_ICON.reverse],
                                onSelect: () => setReversing(p),
                              },
                            ]
                          : []
                      }
                    />
                  </>
                }
              />
            );
          })}
        </List>
      )}
      {reversing ? <ReverseDialog payment={reversing} onClose={() => setReversing(null)} /> : null}
    </>
  );
}

/** Раздел: заголовок над карточкой (28 сверху, 12 снизу), счётчик бейджем, справа — итог. */
function Section({
  title,
  count,
  after,
  children,
}: {
  title: string;
  count?: number;
  after?: React.ReactNode;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-md pt-sm">
      <SectionTitle
        id={id}
        after={after}
        count={
          count === undefined ? null : (
            <span aria-hidden="true">
              <Count value={count} />
            </span>
          )
        }
      >
        {title}
      </SectionTitle>
      {children}
    </section>
  );
}

/**
 * «Ещё» (08 §3 «Договор»): операции после подписи — по правам роли
 * (OPERATION_ACTION) и состоянию договора; отмена — черновик, «на подписи» или
 * до срока с сервера (cancelUntil), после — пункт серым с причиной.
 */
function MoreMenu({
  card,
  onCancel,
  onConfirmCode,
  onConfirmResend,
  confirmPending,
  onMarkOverdue,
  onPrint,
  onRemind,
  remindPending,
}: {
  card: ContractCard;
  onCancel: () => void;
  /** «Отправить запрос ещё раз» (D-142): push в приложение покупателя; null — нечего. */
  onConfirmResend: (() => void) | null;
  /** Запрос уходит — пункт закрыт, второй не уйдёт. */
  confirmPending: boolean;
  /** «Ввести код клиента» (D-142): клиент рядом — шаг подтверждения мастера. */
  onConfirmCode: (() => void) | null;
  /** «Распечатать договор» (цикл 12): было кнопкой рядом с главной. */
  onPrint: (() => void) | null;
  /** «Напомнить» (цикл 12): было кнопкой рядом с главной. */
  onRemind: (() => void) | null;
  /** Текст напоминания ещё готовится — пункт закрыт, второй запрос не уйдёт. */
  remindPending: boolean;
  /** «Отметить просрочку» (цикл 11, А-7) — редкое действие, в меню; null — нельзя. */
  onMarkOverdue: (() => void) | null;
}) {
  const me = useMe();
  const navigate = useNavigate();
  const M = t.operations.menu;
  const active = card.status === "active";
  const screens = active ? OPERATION_SCREENS.filter((s) => can(me, SCREEN_ACTION[s])) : [];
  const canCancel = can(me, "contracts.cancel");
  const early = card.status === "draft" || card.status === "awaiting_signature";
  const cancelOpen = canCancel && (early || card.cancelUntil !== null);
  const cancelShown = canCancel && (early || active);
  if (
    screens.length === 0 &&
    !cancelShown &&
    !onMarkOverdue &&
    !onPrint &&
    !onRemind &&
    !onConfirmResend &&
    !onConfirmCode
  )
    return null;
  const paid = card.schedule.some((r) => r.paidKop > 0);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton tone="raised" label={M.label}>
          <Ellipsis aria-hidden="true" />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onConfirmResend ? (
          <DropdownMenuItem onSelect={onConfirmResend} disabled={confirmPending}>
            <Icon name={ACTION_ICON.remind} size="md" />
            {C.confirmResend}
          </DropdownMenuItem>
        ) : null}
        {onConfirmCode ? (
          <DropdownMenuItem onSelect={onConfirmCode}>
            <Icon name={ACTION_ICON.confirm} size="md" />
            {C.confirmCode}
          </DropdownMenuItem>
        ) : null}
        {onPrint ? (
          <DropdownMenuItem onSelect={onPrint}>
            <Icon name={ACTION_ICON.print} size="md" />
            {C.printMenu}
          </DropdownMenuItem>
        ) : null}
        {onRemind ? (
          <DropdownMenuItem
            onSelect={onRemind}
            disabled={remindPending}
            aria-label={t.reminders.buttonLabel(fullName(card.client))}
          >
            <Icon name={ACTION_ICON.message} size="md" />
            {t.reminders.button}
          </DropdownMenuItem>
        ) : null}
        {screens.map((s) => (
          <DropdownMenuItem
            key={s}
            onSelect={() =>
              void navigate({
                to: webPath("contract-operation"),
                params: { contractId: card.id, screen: s },
              })
            }
          >
            {M[s]}
          </DropdownMenuItem>
        ))}
        {onMarkOverdue ? (
          <DropdownMenuItem onSelect={onMarkOverdue}>{t.delinquency.set}</DropdownMenuItem>
        ) : null}
        {cancelShown ? (
          <>
            <DropdownMenuItem disabled={!cancelOpen} onSelect={onCancel} className="text-danger">
              {M.cancel}
            </DropdownMenuItem>
            <DropdownMenuLabel>
              {cancelOpen
                ? card.cancelUntil
                  ? M.cancelUntil(formatDateTime(card.cancelUntil))
                  : null
                : paid
                  ? M.cancelPaid
                  : M.cancelLate}
            </DropdownMenuLabel>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Отмена с причиной: черновик, «на подписи» или до срока с сервера (решает база). */
function CancelDialog({ card, onClose }: { card: ContractCard; onClose: () => void }) {
  const queryClient = useQueryClient();
  const me = useMe();
  const [reason, setReason] = useState("");
  const id = useId();
  const cancel = useMutation({
    mutationFn: () => cancelContractWithReason(card.id, reason.trim()),
    onSuccess: (next) => {
      queryClient.setQueryData(contractKey(next.id), next);
      void queryClient.invalidateQueries({ queryKey: ["contracts"] });
      onClose();
    },
  });
  const W = t.contracts.wizard;
  return (
    <ModalDialog title={W.cancelTitle} onClose={onClose}>
      {() => (
        <form
          className="flex flex-col gap-lg"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim()) cancel.mutate();
          }}
        >
          <div className="flex flex-col gap-xs">
            <Label htmlFor={`${id}-reason`}>{W.cancelReason}</Label>
            <Textarea
              id={`${id}-reason`}
              value={reason}
              required
              maxLength={CONTRACTS.reasonMax}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          {cancel.error ? (
            <FormAlert>
              {cancel.error instanceof ApiFailure
                ? cancel.error.message
                : t.common.somethingWrongRetry}
            </FormAlert>
          ) : null}
          {cancel.error instanceof ApiFailure &&
          cancel.error.code === "contract.cancel_too_late" &&
          can(me, "contracts.return") ? (
            <Link
              to={webPath("contract-operation")}
              params={{ contractId: card.id, screen: "return" }}
              className={buttonVariants({ variant: "outline", className: "self-start" })}
            >
              {t.operations.menu.return}
            </Link>
          ) : null}
          <div className="flex flex-wrap justify-end gap-sm">
            <Button variant="ghost" type="button" onClick={onClose}>
              {W.cancelKeep}
            </Button>
            <Button type="submit" variant="danger" disabled={!reason.trim() || cancel.isPending}>
              {W.cancelConfirm}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

/**
 * «На каком этапе оплата» (цикл 10, угол Б): полоса «оплачено 1 из 3 · 10 000 из
 * 22 000 ₽» и лента точек — сверху, до графика текстом. Логика — ядро.
 */
function PaymentsGlance({ card, lastPaid }: { card: ContractCard; lastPaid?: Payment }) {
  if (
    card.schedule.length === 0 ||
    card.status === "draft" ||
    card.status === "awaiting_signature"
  ) {
    return null;
  }
  const state = card.status as ContractVisualState;
  return (
    <section
      aria-label={C.schedule}
      className="rise flex flex-col gap-md card p-lg"
      style={{ ["--rise-step" as string]: 1 }}
    >
      <PaymentProgress progress={paymentProgress(card.schedule, state)} />
      {/* Ленту кружков с легендой убрали: владелец не понял её (10.11.2026), подробно — в графике ниже. */}
      <p className="text-small text-mute tabular">
        {lastPaid
          ? C.lastPaidLine(
              formatDateNear(lastPaid.paidOn, businessToday().slice(0, 4)),
              formatRub(BigInt(lastPaid.amountKop)),
            )
          : C.noPaymentsYet}
      </p>
    </section>
  );
}

/**
 * Строка подвала героя (12.11.2026): значок, подпись и дата слева, сумма справа
 * жирно, пометка под ней. Тот же вид в приложениях — HeroDue в packages/ui-native.
 */
/**
 * Карточка долга над героем (макет «А1», 12.11.2026): danger-soft, слева «Просрочено
 * 20 дней» и «с 23 октября», справа сумма; ниже — главная кнопка, если можно принять.
 */
function OverdueCard({
  title,
  since,
  kop,
  action,
  className,
}: {
  title: string;
  since: string;
  kop: bigint;
  action: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      data-testid="contract-overdue"
      className={cn(
        "flex flex-col gap-md rounded-lg bg-danger-soft p-lg text-danger-ink",
        className,
      )}
    >
      <div className="flex flex-wrap items-end justify-between gap-x-md gap-y-xs">
        <div className="flex min-w-0 flex-col gap-xxs">
          <p className="text-label">{title}</p>
          <p className="text-body tabular">{since}</p>
        </div>
        <HeroAmount kop={kop} size="stat" />
      </div>
      {action ? (
        <div className="flex flex-col max-sm:[&>*]:w-full sm:flex-row">{action}</div>
      ) : null}
    </section>
  );
}

function HeroDue({
  icon,
  label,
  value,
  amount,
  note,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  amount: string | null;
  note: string | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-md gap-y-xxs">
      <span className="text-material-ink">{icon}</span>
      <div className="flex min-w-0 flex-1 flex-col">
        <dt className="text-small text-material-ink-2">{label}</dt>
        <dd className="text-body-strong text-material-ink tabular">{value}</dd>
      </div>
      {amount ? (
        <dd className="ml-auto flex flex-col items-end">
          <span className="text-heading text-material-ink tabular">{amount}</span>
          {note ? <span className="text-small text-material-ink-2 tabular">{note}</span> : null}
        </dd>
      ) : null}
    </div>
  );
}

/** Знак способа оплаты в квадрате слева у платежа. */
const METHOD_ICON = {
  cash: Banknote,
  card_transfer: Smartphone,
  bank_transfer: Landmark,
  terminal: CreditCard,
  /** Онлайн-оплата покупателя через ЮKassa магазина (D-135). */
  online: Globe,
} as const;

/** «Хадижат Белхароева» → «Хадижат Б.»: в строке коротко, полное — для диктора. */
function shortPerson(name: string): string {
  const [first, last] = name.trim().split(/\s+/);
  return last ? `${first} ${last.charAt(0)}.` : (first ?? name);
}
