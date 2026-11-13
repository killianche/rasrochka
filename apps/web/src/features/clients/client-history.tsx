// «История платежей» в карточке клиента (E2.1, D-116; 05 §3): с согласия
// клиента — сводка по всем магазинам платформы без их названий. Одна главная
// кнопка «Запросить историю»: у клиента есть приложение — запрос там (ждём
// ответа, опрашиваем), нет — звонок или код с его телефона (как подтверждение
// договора). Сводка — крупно нагрузка в месяц, ниже факты; водяной знак
// «Запросил: магазин, сотрудник, время» (D-047). Что в сводке — packages/views.
import { HISTORY } from "@rasrochka/rules";
import { formatDate, formatDateTime, t } from "@rasrochka/texts";
import { type HistoryFact, historySummaryView } from "@rasrochka/views";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { useCan, useRoleCan } from "@/access/can";
import {
  type HistoryCheck,
  type HistoryState,
  historyStateQueryOptions,
  historySummaryQueryOptions,
  requestHistory,
  verifyHistory,
} from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Phone } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { FormAlert, failureText } from "@/features/auth/form-alert";

const H = t.history;
/** Сколько ждём между вопросами «ответил ли клиент в приложении», мс. */
const APP_POLL_MS = 3_000;

export function ClientHistoryBlock({ personId }: { personId: string }) {
  const roleCan = useRoleCan("clients.history");
  const can = useCan("clients.history");
  if (!roleCan) return null;
  return (
    <section className="flex flex-col gap-md card p-lg" aria-labelledby="history-title">
      <div className="flex flex-col gap-xxs">
        <h2 id="history-title" className="text-heading">
          {H.title}
        </h2>
        <p className="text-small text-mute">{H.lead}</p>
      </div>
      {can ? <HistoryBody personId={personId} /> : <p className="text-body">{H.onlyActive}</p>}
    </section>
  );
}

function HistoryBody({ personId }: { personId: string }) {
  const queryClient = useQueryClient();
  const [check, setCheck] = useState<HistoryCheck | null>(null);
  const state = useQuery({
    ...historyStateQueryOptions(personId),
    refetchInterval: (q) =>
      q.state.data?.status === "pending" && q.state.data.method === "app" ? APP_POLL_MS : false,
  });
  const ask = useMutation({
    mutationFn: (method: "app" | "phone") => requestHistory(personId, method),
    onSuccess: (r) => {
      queryClient.setQueryData(historyStateQueryOptions(personId).queryKey, r.state);
      setCheck(r.check);
    },
  });

  if (state.data === undefined) {
    return state.isError ? <FormAlert>{failureText(state.error, 0)}</FormAlert> : <Spinner />;
  }
  const s = state.data;
  if (s.status === "approved") return <Summary personId={personId} />;
  if (check) {
    return (
      <PhoneCheck
        personId={personId}
        check={check}
        onDone={(next) => {
          setCheck(null);
          queryClient.setQueryData(historyStateQueryOptions(personId).queryKey, next);
        }}
        onAgain={() => ask.mutate("phone")}
      />
    );
  }
  if (s.status === "pending" && s.method === "app") {
    return (
      <div className="flex flex-col gap-sm">
        <p className="flex items-center gap-sm text-body-strong" aria-live="polite">
          <Spinner />
          {H.waitApp}
        </p>
        {s.expiresAt ? (
          <p className="text-small text-mute">{H.waitAppHint(formatDateTime(s.expiresAt))}</p>
        ) : null}
      </div>
    );
  }
  // По телефону — только человеку без приложения и на номер, который он
  // подтвердил сам (D-116): иначе код ушёл бы тому, кого вписал магазин.
  if (!s.hasApp && !s.phoneAllowed) {
    return (
      <div className="flex flex-col gap-sm">
        {s.status === "denied" ? <p className="text-body-strong">{H.denied}</p> : null}
        <p className="text-body">{H.noWay}</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-sm">
      {s.status === "denied" ? <p className="text-body-strong">{H.denied}</p> : null}
      {s.status === "expired" ? <p className="text-body-strong">{H.expired}</p> : null}
      <Button
        className="self-start"
        disabled={ask.isPending || s.leftToday === 0}
        onClick={() => ask.mutate(s.hasApp ? "app" : "phone")}
      >
        {ask.isPending ? H.requesting : s.status === "none" ? H.request : H.again}
      </Button>
      {s.leftToday <= HISTORY.perOrgDay / 3 ? (
        <p className="text-small text-mute">{H.leftToday(s.leftToday)}</p>
      ) : null}
      {ask.isError ? <FormAlert>{failureText(ask.error, 0)}</FormAlert> : null}
    </div>
  );
}

/** Звонок клиента (опрос, сервер отвечает 202) или код у провайдера dev. */
function PhoneCheck({
  personId,
  check,
  onDone,
  onAgain,
}: {
  personId: string;
  check: HistoryCheck;
  onDone: (state: HistoryState) => void;
  onAgain: () => void;
}) {
  const id = useId();
  const [code, setCode] = useState("");
  const verify = useMutation({
    mutationFn: (value?: string) => verifyHistory(personId, check.otpId, value),
    onSuccess: (r) => {
      if (r.status !== "waiting") onDone(r as HistoryState);
    },
  });
  const { mutate: poll, isPending: polling, data: last } = verify;
  useEffect(() => {
    if (check.method !== "call" || polling || verify.error) return;
    const wait = last?.status === "waiting" ? last.retryInSec * 1000 : 1500;
    const timer = setTimeout(() => poll(undefined), wait);
    return () => clearTimeout(timer);
  }, [check, polling, last, poll, verify.error]);

  const failure = verify.error ? (
    <div className="flex flex-col gap-sm">
      <FormAlert>{failureText(verify.error, 0)}</FormAlert>
      <Button variant="outline" className="self-start" onClick={onAgain}>
        {H.again}
      </Button>
    </div>
  ) : null;

  if (check.method === "call") {
    return (
      <div className="flex flex-col gap-md">
        <p className="text-body">{H.callLead(check.clientPhoneMasked)}</p>
        <a
          href={`tel:+${check.callPhone}`}
          className="flex items-center gap-md text-display tabular text-brand"
        >
          <Phone className="size-icon-lg" aria-hidden="true" />
          {check.callPhonePretty}
        </a>
        <p className="flex items-center gap-sm text-small text-mute" aria-live="polite">
          <Spinner />
          {H.waitCall}
        </p>
        {failure}
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-md"
      onSubmit={(e) => {
        e.preventDefault();
        verify.mutate(code);
      }}
    >
      <p className="text-body">{H.codeLead(check.clientPhoneMasked)}</p>
      {check.devCode ? <FormAlert tone="info">{H.codeDemo(check.devCode)}</FormAlert> : null}
      <div className="flex flex-col gap-xs">
        <Label htmlFor={`${id}-code`}>{H.codeLabel}</Label>
        <Input
          id={`${id}-code`}
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          maxLength={8}
          aria-invalid={verify.error ? true : undefined}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          className="tabular"
        />
      </div>
      {verify.error ? <FormAlert>{failureText(verify.error, 0)}</FormAlert> : null}
      <Button type="submit" className="self-start" disabled={code.length < 4 || verify.isPending}>
        {H.codeSubmit}
      </Button>
    </form>
  );
}

const TONE_INK: Record<HistoryFact["tone"], string> = {
  good: "text-tone-good-ink",
  danger: "text-tone-danger-ink",
  warning: "text-tone-warning-ink",
  neutral: "",
};

/**
 * Сводка: открывается только кнопкой — каждый просмотр пишется в журнал и
 * виден клиенту в «Кто смотрел» (D-047); просто открыть карточку — не просмотр.
 * Дальше — нагрузка крупно, факты строками, водяной знак и срок согласия.
 */
function Summary({ personId }: { personId: string }) {
  const [opened, setOpened] = useState(false);
  const summary = useQuery({ ...historySummaryQueryOptions(personId), enabled: opened });
  if (!opened) {
    return (
      <div className="flex flex-col gap-sm">
        <Button className="self-start" onClick={() => setOpened(true)}>
          {H.open}
        </Button>
        <p className="text-small text-mute">{H.openHint}</p>
      </div>
    );
  }
  if (summary.data === undefined) {
    return summary.isError ? <FormAlert>{failureText(summary.error, 0)}</FormAlert> : <Spinner />;
  }
  const s = summary.data;
  const view = historySummaryView(s);
  return (
    <div className="flex flex-col gap-md" data-testid="history-summary">
      {view.empty ? (
        <p className="text-body">{H.empty}</p>
      ) : (
        <>
          <div className="flex flex-col gap-xxs">
            <span className="text-small text-mute">{view.hero.label}</span>
            <span className="text-display tabular">{view.hero.amount}</span>
          </div>
          <dl className="flex flex-col">
            {view.facts.map((f) => (
              <div
                key={f.id}
                className="flex items-baseline justify-between gap-lg border-b border-hairline py-sm last:border-b-0"
              >
                <dt className="text-small text-mute">{f.label}</dt>
                <dd className={`text-body-strong tabular ${TONE_INK[f.tone]}`}>{f.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <p className="text-small text-mute">
        {H.watermark(s.watermark.store, s.watermark.staff, formatDateTime(s.watermark.at))}
        {" · "}
        {s.byContract ? H.consentByContract : H.consentUntil(formatDate(s.consentUntil))}
      </p>
    </div>
  );
}
