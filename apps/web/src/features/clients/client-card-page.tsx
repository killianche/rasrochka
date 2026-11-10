// Карточка клиента (08 §3 «Клиент»): инициалы вместо фото (D-049), ФИО,
// телефон, паспорт маской — целиком по кнопке и с записью в журнал, заметка
// магазина, договоры (появятся в E1.4). Чужих телефонов и адресов нет.
//
// Цикл 12 (разбор А-5): главное — сколько клиент должен в этом магазине (с
// пилюлей просрочки и следующим платежом), буква и «Не оформлять» — на виду;
// паспорт, адрес, дата рождения и заметка — в «Подробнее» (раскрыто, если
// заметка есть). Главное действие — «Новый договор». Фото документов (E1.3б,
// D-049) — там же, рядом с паспортом: размытые превью, целиком — с журналом.
import { formatRub } from "@rasrochka/core";
import { businessToday } from "@rasrochka/rules";
import { formatDate, formatDayMonthShort, formatPhoneE164, t } from "@rasrochka/texts";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useEffect, useState } from "react";
import { useCan, useRoleCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  clientQueryOptions,
  contractsQueryOptions,
  type PassportFull,
  revealPassport,
  saveClientNote,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { HistoryDots } from "@/components/charts/history-dots";
import { ClientMark } from "@/components/client-mark";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Details } from "@/components/ui/details";
import { FieldMessage, Textarea } from "@/components/ui/field";
import { ArrowLeft, ChevronRight, FileText, Plus, UserX } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { MoneyHero } from "@/components/ui/money-hero";
import { StatusPill } from "@/components/ui/status-pill";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { ClientDocumentsBlock } from "./client-documents";
import { fullName, initials } from "./client-form";
import { MarkBlock, StopBlock } from "./client-stop";

/** Адреса разделов — из списка SECTIONS, у них тип string (как в «Товарах»). */
const CLIENTS_PATH: string = sectionById("clients").path;

export function ClientCardPage({ id }: { id: string }) {
  const client = useQuery(clientQueryOptions(id));

  const back = (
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
        <StateCard icon={UserX} title={t.clients.card.notFound} titleLevel={1} action={back}>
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

  const c = client.data;
  return (
    <div className="flex max-w-content flex-col gap-xl">
      {back}
      <header className="rise flex items-center gap-lg">
        <span
          className="grid size-touch shrink-0 place-items-center rounded-full bg-brand-soft text-body-strong text-brand-soft-ink"
          aria-hidden="true"
        >
          {initials(c)}
        </span>
        <div className="flex min-w-0 flex-col gap-xxs">
          <h1 className="flex flex-wrap items-center gap-sm text-title">
            {fullName(c)}
            <ClientMark mark={c.mark} />
          </h1>
          <p className="text-body text-mute">{t.clients.card.since(formatDate(c.createdAt))}</p>
        </div>
      </header>

      {c.debt.activeContracts > 0 ? (
        <MoneyHero
          label={t.clients.card.debt}
          kop={BigInt(c.debt.remainingKop)}
          {...(c.debt.overdueKop > 0
            ? {
                pill: (
                  <StatusPill
                    kind="installment"
                    status="overdue"
                    label={t.clients.list.overdue(formatRub(BigInt(c.debt.overdueKop)))}
                  />
                ),
              }
            : {})}
          {...(c.debt.next && c.debt.next.date >= businessToday()
            ? {
                sub: t.clients.card.nextPayment(
                  formatDayMonthShort(c.debt.next.date),
                  formatRub(BigInt(c.debt.next.amountKop)),
                ),
              }
            : {})}
        />
      ) : null}

      <dl className="flex flex-col overflow-hidden rounded-lg bg-surface">
        <Fact label={t.clients.card.phone}>
          {c.phone ? (
            <a
              href={`tel:${c.phone}`}
              className="text-brand tabular underline-offset-4 hover:underline"
            >
              {formatPhoneE164(c.phone)}
            </a>
          ) : null}
        </Fact>
      </dl>

      <MarkBlock mark={c.mark} history={<HistoryDots items={c.history} />} />
      <StopBlock client={c} />

      <ClientContracts personId={c.id} />

      {/* Подробнее (цикл 12, А-5): справочное — не пропало, а не занимает пол-экрана. */}
      <Details hint={t.clients.card.detailsHint} defaultOpen={c.note !== null}>
        <dl className="flex flex-col overflow-hidden rounded-lg bg-canvas">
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
        <NoteBlock id={c.id} note={c.note} />
      </Details>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === null || children === undefined) return null;
  return (
    <div className="flex flex-col gap-xxs border-b border-hairline px-lg py-md last:border-b-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-lg">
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

/** Договоры клиента в этом магазине и «Новый договор» (клиент уже выбран). */
function ClientContracts({ personId }: { personId: string }) {
  const canCreate = useCan("contracts.create");
  const contracts = useInfiniteQuery(contractsQueryOptions({ personId }));
  const items = contracts.data?.pages.flatMap((p) => p.items);
  return (
    <section className="flex flex-col gap-md" aria-labelledby="contracts-title">
      <div className="flex flex-wrap items-center justify-between gap-md">
        <h2 id="contracts-title" className="text-heading">
          {t.clients.card.contracts}
        </h2>
        {canCreate ? (
          <Link
            to="/contracts/new"
            search={{ client: personId, step: "goods" }}
            className={buttonVariants({ variant: "primary" })}
          >
            <Plus className="size-icon-md" aria-hidden="true" />
            {t.contracts.newContract}
          </Link>
        ) : null}
      </div>
      {items === undefined ? (
        contracts.isError ? (
          <ErrorState
            error={contracts.error}
            onRetry={() => void contracts.refetch()}
            retrying={contracts.isFetching}
          />
        ) : (
          <Spinner />
        )
      ) : items.length === 0 ? (
        <StateCard icon={FileText} title={t.sections.contracts.empty.title} art="contract">
          <p>{t.clients.card.contractsEmpty}</p>
        </StateCard>
      ) : (
        <ul className="flex flex-col overflow-hidden rounded-lg bg-surface">
          {items.map((k) => (
            <li key={k.id} className="border-b border-hairline last:border-b-0">
              <Link
                to="/contracts/$contractId"
                params={{ contractId: k.id }}
                className="flex min-h-row items-center gap-md px-lg py-md hover:bg-surface-pressed"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-xxs">
                  <span className="flex flex-wrap items-center gap-sm">
                    <span className="text-body-strong tabular">{k.number}</span>
                    <StatusPill kind="contract" status={k.status} />
                  </span>
                  {k.overdueKop > 0 ? (
                    <StatusPill
                      kind="installment"
                      status="overdue"
                      label={t.contracts.list.overdue(formatRub(BigInt(k.overdueKop)))}
                      className="self-start"
                    />
                  ) : (
                    <span className="text-small text-mute tabular">
                      {t.contracts.list.total_(formatRub(BigInt(k.totalKop)))}
                    </span>
                  )}
                </span>
                <ChevronRight className="size-icon-md shrink-0 text-mute" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
