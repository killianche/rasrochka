// Админка → «Люди» (03 1.20, 08 §3; разбор цикла 8, угол 2): найти человека по
// номеру или ФИО (Ӏ = I = 1 = l) — звонки «мне пришёл договор, это не я» и «не
// пришло SMS». Карточка: в каких магазинах, договоры (только чтение), входы,
// коды подтверждения из журнала без самих кодов. Каждый поиск и просмотр
// сервер пишет в аудит; объяснения «трудно платить» здесь нет — только факт.
import { formatRub } from "@rasrochka/core";
import { formatDate, formatDateTime, formatPhoneE164, t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, Search, UserSearch } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { type AdminPerson, adminPeopleOptions, adminPersonOptions } from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Input } from "@/components/ui/input";
import { Tag } from "@/components/ui/tag";
import { PEOPLE_PATH } from "./words";

const P = t.admin.people;
const name = (p: { lastName: string; firstName: string; middleName: string | null }) =>
  [p.lastName, p.firstName, p.middleName].filter(Boolean).join(" ");

export function AdminPeoplePage() {
  const search = useSearch({ strict: false }) as { q?: string };
  const navigate = useNavigate();
  const [text, setText] = useState(search.q ?? "");
  const q = (search.q ?? "").trim();
  // Запрос — в адресе после паузы ввода: «назад» из карточки возвращает к тем же результатам.
  useEffect(() => {
    const id = setTimeout(() => {
      const next = text.trim();
      if (next !== q)
        void navigate({ to: PEOPLE_PATH, search: next ? { q: next } : {}, replace: true });
    }, 400);
    return () => clearTimeout(id);
  }, [text, q, navigate]);
  const people = useQuery(adminPeopleOptions(q));

  return (
    <Page title={P.title}>
      <div className="flex flex-col gap-lg">
        <p className="text-small text-mute">{P.lead}</p>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-lg size-icon-md -translate-y-1/2 text-mute"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label={P.search}
            placeholder={P.searchPlaceholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="pl-xxxl"
          />
        </div>
        {q.length < 2 ? (
          <StateCard icon={UserSearch} title={P.startTitle}>
            <p>{q.length === 1 ? P.tooShort : P.startText}</p>
          </StateCard>
        ) : people.data === undefined ? (
          people.isError ? (
            <ErrorState
              error={people.error}
              onRetry={() => void people.refetch()}
              retrying={people.isFetching}
            />
          ) : (
            <PageSkeleton />
          )
        ) : people.data.items.length === 0 ? (
          <StateCard icon={UserSearch} title={P.emptyTitle}>
            <p>{P.emptyText}</p>
          </StateCard>
        ) : (
          <ul className="flex flex-col overflow-hidden rounded-lg bg-surface">
            {people.data.items.map((p) => (
              <li key={p.id} className="border-b border-hairline last:border-b-0">
                <Link
                  to="/admin/people/$personId"
                  params={{ personId: p.id }}
                  className="flex min-h-row items-center gap-md px-lg py-md hover:bg-surface-pressed"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-xxs">
                    <span className="text-body-strong">{name(p)}</span>
                    <span className="text-small text-mute tabular">
                      {[
                        p.birthYear ? P.born(p.birthYear) : null,
                        p.phones.map(formatPhoneE164).join(", ") || null,
                        P.row(p.stores, p.contracts),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <ChevronRight className="size-icon-md shrink-0 text-mute" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Page>
  );
}

export function AdminPersonPage({ id }: { id: string }) {
  const person = useQuery(adminPersonOptions(id));
  const back = (
    <Link
      to={PEOPLE_PATH}
      className="flex min-h-touch items-center gap-xs self-start text-small text-mute hover:text-ink"
    >
      <ArrowLeft className="size-icon-sm" aria-hidden="true" />
      {P.back}
    </Link>
  );
  if (person.data === undefined) {
    return (
      <div className="flex flex-col gap-lg">
        {back}
        {person.isError ? (
          <ErrorState
            error={person.error}
            onRetry={() => void person.refetch()}
            retrying={person.isFetching}
          />
        ) : (
          <PageSkeleton />
        )}
      </div>
    );
  }
  return <PersonCard p={person.data} back={back} />;
}

function Section({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-sm rounded-lg bg-surface p-xl">
      <h2 id={id} className="text-heading">
        {title}
      </h2>
      {lead ? <p className="text-small text-mute">{lead}</p> : null}
      {children}
    </section>
  );
}

function PersonCard({ p, back }: { p: AdminPerson; back: React.ReactNode }) {
  return (
    <div className="flex max-w-content flex-col gap-lg">
      {back}
      <header className="flex flex-col gap-xs">
        <h1 className="text-title">{name(p)}</h1>
        <p className="text-body text-mute tabular">
          {[
            p.birthYear ? P.born(p.birthYear) : null,
            p.phones.map(formatPhoneE164).join(", "),
            p.hasApp ? P.hasApp : P.noApp,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </header>
      <div className="grid items-start gap-lg lg:grid-cols-2">
        <Section title={P.contracts} lead={P.readOnly}>
          {p.contracts.length === 0 ? (
            <p className="text-body text-mute">{P.noContracts}</p>
          ) : (
            <ul className="flex flex-col">
              {p.contracts.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-col gap-xxs border-b border-hairline py-sm last:border-b-0"
                >
                  <span className="flex flex-wrap items-center gap-sm">
                    <span className="text-body-strong">{`${c.number} · ${c.store}`}</span>
                    {c.clientDisputed ? <Tag tone="danger">{P.disputed}</Tag> : null}
                    {!c.clientConfirmed && c.status === "awaiting_signature" ? (
                      <Tag tone="warning">{P.notConfirmed}</Tag>
                    ) : null}
                    {c.hardshipOpen ? <Tag>{P.hardshipOpen}</Tag> : null}
                    {c.delinquency !== "none" ? (
                      <Tag tone="mute">
                        {t.hardship.delinquency.status[
                          c.delinquency as keyof typeof t.hardship.delinquency.status
                        ] ?? c.delinquency}
                      </Tag>
                    ) : null}
                  </span>
                  <span className="text-small text-mute tabular">
                    {[
                      t.contracts.status[c.status as keyof typeof t.contracts.status] ?? c.status,
                      formatRub(BigInt(c.remainingKop)),
                      c.overdueKop > 0
                        ? t.contracts.list.overdue(formatRub(BigInt(c.overdueKop)))
                        : null,
                      formatDate(c.createdAt),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title={P.codes} lead={P.codesLead}>
          {p.codes.length === 0 ? (
            <p className="text-body text-mute">{P.noCodes}</p>
          ) : (
            <ul className="flex flex-col">
              {p.codes.map((c, i) => (
                <li
                  // Коды одного номера могут совпасть по времени — ключ по месту.
                  key={`${i}-${c.at}`}
                  className="flex flex-col gap-xxs border-b border-hairline py-sm last:border-b-0"
                >
                  <span className="text-body">
                    {`${formatDateTime(c.at)} · ${P.purpose[c.purpose] ?? c.purpose}`}
                  </span>
                  <span
                    className={
                      c.state === "used" ? "text-small text-mute" : "text-small text-danger-ink"
                    }
                  >
                    {[formatPhoneE164(c.phone), P.codeState[c.state], P.attempts(c.attempts)].join(
                      " · ",
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title={P.stores}>
          {p.stores.length === 0 ? (
            <p className="text-body text-mute">{P.noStores}</p>
          ) : (
            <ul className="flex flex-col gap-xs">
              {p.stores.map((s) => (
                <li key={s.orgId}>
                  <Link
                    to="/admin/orgs/$orgId"
                    params={{ orgId: s.orgId }}
                    className="text-body text-brand hover:underline"
                  >
                    {s.name}
                  </Link>
                  <span className="text-small text-mute"> · {formatDate(s.since)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title={P.logins}>
          {p.logins.length === 0 ? (
            <p className="text-body text-mute">{P.noLogins}</p>
          ) : (
            <ul className="flex flex-col gap-xs">
              {p.logins.map((l, i) => (
                <li key={`${i}-${l.at}`} className="text-small">
                  <span className="text-body">{`${formatDateTime(l.at)} · ${P.appName[l.app] ?? l.app}`}</span>
                  <span className="text-mute">
                    {[
                      l.identityVerified ? P.loginVerified : null,
                      l.revoked ? P.loginRevoked : null,
                    ]
                      .filter(Boolean)
                      .map((x) => ` · ${x}`)
                      .join("")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
