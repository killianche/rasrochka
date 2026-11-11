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
import { businessToday, statusLook } from "@rasrochka/rules";
import { formatDate, formatDateNear, formatPhoneE164, t } from "@rasrochka/texts";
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
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { SectionTitle } from "@/components/ui/card";
import { Count } from "@/components/ui/count";
import { Details } from "@/components/ui/details";
import { FieldMessage, Textarea } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import {
  ArrowLeft,
  CircleCheck,
  FileText,
  ICON_BY_NAME,
  Phone,
  Plus,
  TriangleAlert,
  UserX,
} from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { List, ListRow, Fact as RowFact } from "@/components/ui/list-row";
import { HeroChip, HeroFact, MoneyHero } from "@/components/ui/money-hero";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { ClientDocumentsBlock } from "./client-documents";
import { fullName } from "./client-form";
import { MarkBlock, StopMenu, StopPlate } from "./client-stop";

/** Адреса разделов — из списка SECTIONS, у них тип string (как в «Товарах»). */
const CLIENTS_PATH: string = sectionById("clients").path;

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
  const next = c.debt.next && c.debt.next.date >= businessToday() ? c.debt.next : null;
  const year = businessToday().slice(0, 4);
  return (
    <div className="flex max-w-content flex-col gap-lg">
      {/* Редизайн 10.11.2026 (§5.1 «Клиент», как договор): назад кружком · «⋯»;
          шапка — аватар 56 с буквой, имя, телефон и звонок; ниже — главный ответ
          «сколько должен» одной цифрой. «Клиент с …» — в «Подробнее». */}
      <div className="flex items-center justify-between gap-md">
        {back}
        <StopMenu client={c} />
      </div>
      <header className="rise flex items-center gap-lg">
        <Avatar name={fullName(c)} mark={c.mark} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-xxs">
          <h1 className="text-title wrap-break-word">{fullName(c)}</h1>
          {/* Телефон — без табличных цифр: у Inter они раздвигают дефисы. */}
          {c.phone ? (
            <span className="text-small text-mute">
              <span className="sr-only">{t.clients.card.phone}: </span>
              {formatPhoneE164(c.phone)}
            </span>
          ) : null}
        </div>
        {c.phone ? (
          <IconButton
            asChild
            label={t.today.callLabel(`${fullName(c)} ${formatPhoneE164(c.phone)}`)}
          >
            <a href={`tel:${c.phone}`}>
              <Phone aria-hidden="true" />
            </a>
          </IconButton>
        ) : null}
      </header>

      <StopPlate client={c} />

      {c.debt.activeContracts > 0 ? (
        <MoneyHero
          className="rise [--rise-step:1]"
          label={t.clients.card.debt}
          kop={BigInt(c.debt.remainingKop)}
          {...(c.debt.overdueKop > 0
            ? {
                pill: (
                  <HeroChip
                    tone="danger"
                    icon={<TriangleAlert className="size-icon-sm text-danger" aria-hidden="true" />}
                  >
                    {t.clients.list.overdue(formatRub(BigInt(c.debt.overdueKop)))}
                  </HeroChip>
                ),
              }
            : {})}
          footer={
            <dl className="grid grid-cols-2 gap-md">
              <HeroFact
                label={t.contracts.card.heroNext}
                amount={next ? formatRub(BigInt(next.amountKop)) : null}
                date={next ? formatDateNear(next.date, year) : null}
              />
              <HeroFact
                label={t.clients.card.activeLabel}
                amount={String(c.debt.activeContracts)}
                date={null}
              />
            </dl>
          }
        />
      ) : (
        <p className="rise flex items-center gap-sm card px-lg py-md text-body-strong text-tone-good-ink">
          <CircleCheck className="size-icon-md shrink-0 text-tone-good" aria-hidden="true" />
          {t.clients.card.noDebt}
        </p>
      )}

      <MarkBlock mark={c.mark} history={<HistoryDots items={c.history} />} />

      <ClientContracts personId={c.id} year={year} />

      {/* Подробнее (цикл 12, А-5): справочное — не пропало, а не занимает пол-экрана. */}
      <Details hint={t.clients.card.detailsHint} defaultOpen={c.note !== null}>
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
        <NoteBlock id={c.id} note={c.note} />
      </Details>
    </div>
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
function ClientContracts({ personId, year }: { personId: string; year: string }) {
  const canCreate = useCan("contracts.create");
  const contracts = useInfiniteQuery(contractsQueryOptions({ personId }));
  const items = contracts.data?.pages.flatMap((p) => p.items);
  const L = t.contracts.list;
  return (
    <section className="flex flex-col gap-md pt-sm" aria-labelledby="contracts-title">
      <SectionTitle
        id="contracts-title"
        count={
          items && items.length > 0 ? (
            <span aria-hidden="true">
              <Count value={items.length} />
            </span>
          ) : null
        }
        after={
          canCreate ? (
            <Link
              to="/contracts/new"
              search={{ client: personId, step: "goods" }}
              className={buttonVariants({ variant: "soft", size: "sm" })}
            >
              <Plus className="size-icon-md" aria-hidden="true" />
              {t.contracts.newContract}
            </Link>
          ) : null
        }
      >
        {t.clients.card.contracts}
      </SectionTitle>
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
        // Строка как в «Рассрочках»: номер · один факт · остаток справа (номер — без табличных цифр).
        <List>
          {items.map((k, i) => {
            const active = k.status === "active";
            const look = statusLook("contract", k.status);
            return (
              <ListRow
                key={k.id}
                step={i}
                link={{ to: "/contracts/$contractId", params: { contractId: k.id } }}
                leading={
                  <span className="grid size-icon-button shrink-0 place-items-center rounded-md bg-surface-2 text-mute">
                    <FileText className="size-icon-md" aria-hidden="true" />
                  </span>
                }
                title={k.number}
                fact={
                  k.overdueKop > 0 ? (
                    <RowFact tone="danger">
                      {L.overdueFact(formatRub(BigInt(k.overdueKop)))}
                    </RowFact>
                  ) : active ? (
                    k.nextDueDate ? (
                      <RowFact>{L.nextDue(formatDateNear(k.nextDueDate, year))}</RowFact>
                    ) : null
                  ) : (
                    <RowFact
                      tone={
                        look.tone === "good" ? "good" : look.tone === "danger" ? "danger" : "mute"
                      }
                      icon={ICON_BY_NAME[look.icon as keyof typeof ICON_BY_NAME]}
                    >
                      {t.contracts.status[k.status]}
                    </RowFact>
                  )
                }
                amount={
                  <>
                    <span className="sr-only">{active ? L.leftLabel : L.totalLabel} </span>
                    {formatRub(BigInt(active ? k.remainingKop : k.totalKop))}
                  </>
                }
                amountMute={!active}
              />
            );
          })}
        </List>
      )}
    </section>
  );
}
