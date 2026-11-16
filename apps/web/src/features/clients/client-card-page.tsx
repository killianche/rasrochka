// Карточка клиента (08 §3 «Клиент»): инициалы вместо фото (D-049), ФИО,
// телефон, паспорт маской — целиком по кнопке и с записью в журнал, заметка
// магазина, договоры (появятся в E1.4). Чужих телефонов и адресов нет.
//
// Этап 6 «Сейфа» (D-144/D-146, FINANCE.md §3): первым — ответ «давать ли ещё
// товар», «Получить сейчас» с «Принять X ₽», подсказка «сколько можно дать» и
// договоры стопкой (buyer-panels.tsx); буква — в «Подробнее» вместе с паспортом,
// адресом, датой рождения и заметкой (раскрыто, если заметка есть). Фото документов (E1.3б,
// D-049) — там же, рядом с паспортом: размытые превью, целиком — с журналом.
import { ACTION_ICON, businessToday, webPath, whatsappUrl } from "@rasrochka/rules";
import { formatDate, formatPhoneE164, t } from "@rasrochka/texts";
import { buyerView, shortGoodsName } from "@rasrochka/views";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { useCan, useRoleCan } from "@/access/can";
import {
  type ClientCard,
  clientQueryOptions,
  contractsQueryOptions,
  type PassportFull,
  revealPassport,
  saveClientNote,
  saveClientWhatsapp,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { lazyPart } from "@/components/lazy-page";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Details } from "@/components/ui/details";
import { FieldMessage, Textarea } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { ArrowLeft, FileText, Phone, Plus, UserX } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { PhoneField } from "@/features/auth/phone-field";
import type { AcceptTarget } from "@/features/payments/accept-dialog";
import { isMobileNational, parsePhoneInput, toE164 } from "@/lib/phone";
import { ContractsStack, LimitPanel, NowPanel, VerdictPanel } from "./buyer-panels";
import { ClientDocumentsBlock } from "./client-documents";
import { fullName } from "./client-form";
import { ClientHistoryBlock } from "./client-history";
import { MarkBlock, StopMenu, StopPlate } from "./client-stop";

const AcceptDialog = lazyPart(() => import("@/features/payments/accept-dialog"), "AcceptDialog");

/** Адреса разделов — из списка SECTIONS, у них тип string (как в «Товарах»). */
const CLIENTS_PATH: string = webPath("clients");

export function ClientCardPage({ id }: { id: string }) {
  const client = useQuery(clientQueryOptions(id));

  const backLink = (
    <Link
      to={CLIENTS_PATH}
      className={buttonVariants({ variant: "link", className: "self-start" })}
    >
      <ArrowLeft className="size-icon-md" aria-hidden="true" />
      {t.clients.card.toList}
    </Link>
  );

  if (client.data === undefined) {
    if (client.error instanceof ApiFailure && client.error.status === 404) {
      return (
        <StateCard icon={UserX} title={t.clients.card.notFound} titleLevel={1} action={backLink}>
          <p>{t.clients.card.notFoundText}</p>
        </StateCard>
      );
    }
    return client.isError ? (
      <ErrorState
        error={client.error}
        onRetry={() => void client.refetch()}
        retrying={client.isFetching}
      />
    ) : (
      <PageSkeleton />
    );
  }

  const back = (
    <IconButton asChild tone="raised" label={t.clients.card.toList}>
      <Link to={CLIENTS_PATH}>
        <ArrowLeft aria-hidden="true" />
      </Link>
    </IconButton>
  );
  const c = client.data;
  const year = c.createdAt.slice(0, 4);
  return (
    <div className="flex max-w-content flex-col gap-lg">
      {/* Этап 6 «Сейфа» (FINANCE.md §3, макет ux2/smes/3-person): назад · «⋯»; имя,
          телефон и «покупает с …»; «Позвонить» и WhatsApp — широкими кнопками; ниже —
          ответ «давать ли ещё товар», «Получить сейчас», подсказка и договоры стопкой. */}
      <div className="flex items-center justify-between gap-md">
        {back}
        <StopMenu client={c} />
      </div>
      <header className="rise flex flex-col gap-md">
        <div className="flex items-center gap-lg">
          <Avatar name={fullName(c)} mark={c.mark} size="lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-xxs">
            <h1 className="text-title wrap-break-word">{fullName(c)}</h1>
            {/* Телефон — без табличных цифр: у Inter они раздвигают дефисы. */}
            <span className="text-small text-mute">
              {c.phone ? (
                <>
                  <span className="sr-only">{t.clients.card.phone}: </span>
                  {formatPhoneE164(c.phone)} ·{" "}
                </>
              ) : null}
              {t.clients.buyer.since(year)}
            </span>
          </div>
        </div>
        {c.phone || c.whatsapp ? (
          <div className={c.phone && c.whatsapp ? "grid grid-cols-2 gap-sm" : "grid gap-sm"}>
            {c.phone ? (
              <a
                href={`tel:${c.phone}`}
                aria-label={t.today.callLabel(`${fullName(c)} ${formatPhoneE164(c.phone)}`)}
                className={buttonVariants({ variant: "soft" })}
              >
                <Phone className="size-icon-md" aria-hidden="true" />
                {t.clients.buyer.call}
              </a>
            ) : null}
            {c.whatsapp ? (
              <a
                href={whatsappUrl(c.whatsapp)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t.today.whatsappLabel(fullName(c))}
                className={buttonVariants({ variant: "soft" })}
              >
                <Icon name={ACTION_ICON.whatsapp} size="md" />
                WhatsApp
              </a>
            ) : null}
          </div>
        ) : null}
      </header>

      <StopPlate client={c} />

      <BuyerMoney client={c} />

      {/* История на платформе с согласия покупателя (E2.1, D-116). */}
      <ClientHistoryBlock personId={c.id} />

      {/* Подробнее (цикл 12, А-5): справочное — не пропало, а не занимает пол-экрана.
          Буква и её причины — здесь же (этап 6: первым идёт ответ «давать ли ещё»). */}
      <Details hint={t.clients.card.detailsHint} defaultOpen={c.note !== null}>
        <MarkBlock mark={c.mark} plain />
        <dl className="flex flex-col">
          <Fact label={t.clients.card.sinceLabel}>{formatDate(c.createdAt)}</Fact>
          {c.birthDate ? (
            <Fact label={t.clients.card.birthDate}>{formatDate(c.birthDate)}</Fact>
          ) : null}
          <Fact label={t.clients.card.address}>
            {c.address ??
              (c.createdHere ? null : (
                <span className="text-mute">{t.clients.card.addressOther}</span>
              ))}
          </Fact>
          <PassportFact id={c.id} masked={c.passportMasked} own={c.createdHere} />
        </dl>
        <ClientDocumentsBlock personId={c.id} />
        <WhatsappBlock id={c.id} whatsapp={c.whatsapp} phone={c.phone} />
        <NoteBlock id={c.id} note={c.note} />
      </Details>
    </div>
  );
}

/**
 * Деньги покупателя (этап 6): ответ «давать ли ещё», «Получить сейчас», подсказка и
 * договоры. Договоры — все страницы списка (у человека их немного); цифры — buyerView.
 */
function BuyerMoney({ client: c }: { client: ClientCard }) {
  const canCreate = useCan("contracts.create");
  const canAccept = useCan("payments.accept");
  const contracts = useInfiniteQuery(contractsQueryOptions({ personId: c.id }));
  const [accepting, setAccepting] = useState<AcceptTarget | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = contracts;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  const items = contracts.data?.pages.flatMap((p) => p.items);
  const today = businessToday();
  const view = useMemo(
    () =>
      items === undefined || hasNextPage
        ? null
        : buyerView({
            today,
            letter: c.mark.letter,
            history: c.history,
            contracts: items.map((k) => ({
              id: k.id,
              status: k.status,
              goodsName: k.goods?.name ?? null,
              totalKop: k.totalKop,
              remainingKop: k.remainingKop,
              overdueKop: k.overdueKop,
              overdueDays: k.overdueDays,
              monthlyKop: k.monthlyKop,
              dueNowKop: k.dueNowKop,
              todayKop: k.todayKop,
              after: k.after,
              lastPaidOn: k.lastPaidOn,
              lastPaidKop: k.lastPaidKop,
              onTime: k.onTime,
            })),
          }),
    [items, hasNextPage, today, c.mark.letter, c.history],
  );

  const newContract = canCreate ? (
    <Link
      to={webPath("contract-new")}
      search={{ client: c.id, step: "goods" }}
      className={buttonVariants({ variant: "soft", size: "sm" })}
    >
      <Plus className="size-icon-md" aria-hidden="true" />
      {t.contracts.newContract}
    </Link>
  ) : null;

  if (items === undefined || view === null) {
    return contracts.isError ? (
      <ErrorState
        error={contracts.error}
        onRetry={() => void contracts.refetch()}
        retrying={contracts.isFetching}
      />
    ) : (
      <Spinner />
    );
  }
  if (items.length === 0) {
    return (
      <StateCard
        icon={FileText}
        title={t.sections.contracts.empty.title}
        art="contract"
        action={newContract}
      >
        <p>{t.clients.card.contractsEmpty}</p>
      </StateCard>
    );
  }
  const byId = new Map(items.map((k) => [k.id, k]));
  const goodsOf = (id: string) => {
    const k = byId.get(id);
    return k?.goods ? shortGoodsName(k.goods.name) : (k?.number ?? "");
  };
  const stopped = c.mark.stop !== null;
  return (
    <>
      {stopped ? null : <VerdictPanel view={view} />}
      <NowPanel
        view={view}
        goodsOf={goodsOf}
        onAccept={
          canAccept
            ? (ask) => {
                const k = byId.get(ask.contractId);
                if (!k) return;
                setAccepting({
                  contractId: k.id,
                  number: k.number,
                  clientName: `${c.lastName} ${c.firstName}`,
                  goods: k.goods?.name ?? null,
                  dueKop: ask.kop,
                  remainingKop: k.remainingKop,
                });
              }
            : null
        }
      />
      {stopped ? null : <LimitPanel view={view} />}
      <ContractsStack contracts={items} view={view} today={today} />
      {newContract ? <div className="-mt-sm">{newContract}</div> : null}
      {accepting ? <AcceptDialog target={accepting} onClose={() => setAccepting(null)} /> : null}
    </>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === null || children === undefined) return null;
  return (
    <div className="flex flex-col gap-xxs border-b border-hairline py-md last:border-b-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-lg">
      <dt className="text-small text-mute">{label}</dt>
      <dd className="text-body sm:text-right">{children}</dd>
    </div>
  );
}

function PassportFact({ id, masked, own }: { id: string; masked: string | null; own: boolean }) {
  const canReveal = useCan("clients.passportReveal");
  const roleCanReveal = useRoleCan("clients.passportReveal");
  const [shown, setShown] = useState<PassportFull | null>(null);
  const reveal = useMutation({ mutationFn: () => revealPassport(id), onSuccess: setShown });
  // Ушли со страницы или открыли другого клиента — паспорт снова скрыт.
  useEffect(() => () => setShown(null), []);

  if (masked === null) {
    return (
      <Fact label={t.clients.card.passport}>
        <span className="text-mute">{t.clients.passport.none}</span>
      </Fact>
    );
  }
  return (
    <Fact label={t.clients.card.passport}>
      <span className="flex flex-col items-start gap-xs sm:items-end">
        {shown ? (
          <>
            <span className="tabular">{`${shown.series} ${shown.number}`}</span>
            {shown.issuedBy || shown.issuedAt || shown.divisionCode ? (
              <span className="text-small text-mute">
                {[
                  shown.issuedBy,
                  shown.issuedAt ? formatDate(shown.issuedAt) : null,
                  shown.divisionCode,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            ) : null}
            <span className="text-small text-mute" role="status">
              {t.clients.passport.logged}
            </span>
            <Button variant="link" onClick={() => setShown(null)}>
              {t.clients.passport.hide}
            </Button>
          </>
        ) : (
          <>
            <span className="tabular">{masked}</span>
            {!roleCanReveal ? null : !own ? (
              <span className="text-small text-mute">{t.clients.passport.otherStore}</span>
            ) : canReveal ? (
              <Button variant="link" onClick={() => reveal.mutate()} disabled={reveal.isPending}>
                {reveal.isPending ? t.clients.passport.showing : t.clients.passport.show}
              </Button>
            ) : (
              <span className="text-small text-mute">{t.clients.passport.pendingStore}</span>
            )}
            {reveal.isError ? <FormAlert>{failureText(reveal.error, 0)}</FormAlert> : null}
          </>
        )}
      </span>
    </Fact>
  );
}

/** WhatsApp клиента (D-101): необязательный номер; пусто — кнопки WhatsApp нет. */
function WhatsappBlock({
  id,
  whatsapp,
  phone,
}: {
  id: string;
  whatsapp: string | null;
  phone: string | null;
}) {
  const canEdit = useCan("clients.edit");
  const queryClient = useQueryClient();
  const [national, setNational] = useState(whatsapp ? parsePhoneInput(whatsapp) : "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: () => saveClientWhatsapp(id, national === "" ? null : toE164(national)),
    onSuccess: (card) => {
      queryClient.setQueryData(clientQueryOptions(id).queryKey, card);
      setSaved(true);
    },
  });
  if (!canEdit) return null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    if (national !== "" && !isMobileNational(national)) {
      setError(national.length < 10 ? t.auth.phone.incomplete : t.auth.phone.notMobile);
      return;
    }
    setError(null);
    save.mutate();
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-sm" noValidate>
      <Label htmlFor="client-whatsapp" className="text-heading">
        {t.clients.card.whatsapp}
      </Label>
      <PhoneField
        id="client-whatsapp"
        name="whatsapp"
        autoComplete="off"
        value={national}
        onValueChange={(v) => {
          setNational(v);
          setSaved(false);
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby="client-whatsapp-message"
      />
      <FieldMessage
        id="client-whatsapp-message"
        {...(error ? { error } : saved ? { hint: t.clients.card.whatsappSaved } : {})}
      />
      {save.isError ? <FormAlert>{failureText(save.error, 0)}</FormAlert> : null}
      <div className="flex flex-wrap items-center gap-sm">
        <Button type="submit" variant="soft" disabled={save.isPending}>
          {save.isPending ? <Spinner /> : null}
          {t.clients.card.whatsappSave}
        </Button>
        {phone && national === "" ? (
          <Button type="button" variant="link" onClick={() => setNational(parsePhoneInput(phone))}>
            {t.clients.form.samePhone}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function NoteBlock({ id, note }: { id: string; note: string | null }) {
  const canEdit = useCan("clients.edit");
  const queryClient = useQueryClient();
  const [text, setText] = useState(note ?? "");
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: () => saveClientNote(id, text.trim() === "" ? null : text.trim()),
    onSuccess: (card) => {
      queryClient.setQueryData(clientQueryOptions(id).queryKey, card);
      void queryClient.invalidateQueries({ queryKey: ["clients", "list"] });
      setSaved(true);
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    save.mutate();
  };
  if (!canEdit) {
    return (
      <section className="flex flex-col gap-sm">
        <h2 className="text-heading">{t.clients.card.note}</h2>
        <p className={note ? "text-body" : "text-body text-mute"}>
          {note ?? t.clients.card.noteEmpty}
        </p>
      </section>
    );
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-sm" noValidate>
      <Label htmlFor="client-note" className="text-heading">
        {t.clients.card.note}
      </Label>
      <Textarea
        id="client-note"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setSaved(false);
        }}
        aria-describedby="client-note-message"
      />
      <FieldMessage
        id="client-note-message"
        hint={saved ? t.clients.card.noteSaved : t.clients.card.noteHint()}
      />
      {save.isError ? <FormAlert>{failureText(save.error, 0)}</FormAlert> : null}
      <Button type="submit" variant="soft" disabled={save.isPending} className="self-start">
        {save.isPending ? <Spinner /> : null}
        {t.clients.card.noteSave}
      </Button>
    </form>
  );
}
