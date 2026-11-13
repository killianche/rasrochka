// «История платежей» в карточке клиента (E2.1, D-116, D-119; 05 §3): сводка
// по всем магазинам платформы без их названий — только если магазин ввёл
// паспорт клиента и клиент подтвердил в приложении «Да, я дал» (вопрос уходит
// сам, когда паспорт введён; истёк — «Спросить снова»). Доступ бессрочный — пока
// клиент не закроет его в приложении. Звонка и кода нет: нет приложения — нет истории.
// Сводка — крупно нагрузка в месяц, ниже факты; водяной знак «Запросил:
// магазин, сотрудник, время» (D-047). Что в сводке — packages/views.
import { HISTORY } from "@rasrochka/rules";
import { formatDate, formatDateTime, t } from "@rasrochka/texts";
import { type HistoryFact, historySummaryView } from "@rasrochka/views";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useCan, useRoleCan } from "@/access/can";
import {
  historyStateQueryOptions,
  historySummaryQueryOptions,
  requestHistory,
} from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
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
  const state = useQuery({
    ...historyStateQueryOptions(personId),
    refetchInterval: (q) => (q.state.data?.status === "pending" ? APP_POLL_MS : false),
  });
  const ask = useMutation({
    mutationFn: () => requestHistory(personId),
    onSuccess: (r) => {
      queryClient.setQueryData(historyStateQueryOptions(personId).queryKey, r.state);
    },
  });

  if (state.data === undefined) {
    return state.isError ? <FormAlert>{failureText(state.error, 0)}</FormAlert> : <Spinner />;
  }
  const s = state.data;
  if (s.status === "approved") return <Summary personId={personId} />;
  // Историю видит только магазин, который ввёл паспорт клиента (D-119).
  if (!s.passportEntered) return <p className="text-body">{H.noPassport}</p>;
  if (s.status === "denied") return <p className="text-body-strong">{H.denied}</p>;
  // Клиент сам закрыл доступ — спросить снова нельзя (D-119).
  if (s.status === "revoked") return <p className="text-body-strong">{H.revoked}</p>;
  if (s.status === "pending") {
    return (
      <div className="flex flex-col gap-sm">
        <p className="flex items-center gap-sm text-body-strong" aria-live="polite">
          <Spinner />
          {H.waitApp}
        </p>
        <p className="text-small text-mute">
          {s.hasApp ? (s.expiresAt ? H.waitAppHint(formatDateTime(s.expiresAt)) : null) : H.noApp}
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-sm">
      {s.status === "expired" ? <p className="text-body-strong">{H.expired}</p> : null}
      <Button
        className="self-start"
        disabled={ask.isPending || !s.canAsk}
        onClick={() => ask.mutate()}
      >
        {ask.isPending ? H.requesting : H.again}
      </Button>
      {s.leftToday <= HISTORY.perOrgDay / 3 ? (
        <p className="text-small text-mute">{H.leftToday(s.leftToday)}</p>
      ) : null}
      {ask.isError ? <FormAlert>{failureText(ask.error, 0)}</FormAlert> : null}
    </div>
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
 * Дальше — нагрузка крупно, факты строками, водяной знак и когда клиент дал доступ.
 */
function Summary({ personId }: { personId: string }) {
  const [opened, setOpened] = useState(false);
  const queryClient = useQueryClient();
  const summary = useQuery({ ...historySummaryQueryOptions(personId), enabled: opened });
  // Клиент закрыл доступ, пока сводка была открыта: сервер ответил отказом —
  // перечитать состояние, блок покажет «Клиент закрыл вам доступ».
  useEffect(() => {
    if (summary.isError) {
      void queryClient.invalidateQueries({ queryKey: historyStateQueryOptions(personId).queryKey });
    }
  }, [summary.isError, queryClient, personId]);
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
        {H.consentSince(formatDate(s.consentSince))}
      </p>
    </div>
  );
}
