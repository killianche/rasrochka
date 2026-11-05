// Кольцо «Сегодня» (цикл 10): пришло сегодня и сколько ещё ждём по графику.
// Доля — packages/core dayProgress; ничего не ждали — текст, а не «0 из 0».
import { dayProgress, formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";

const R = 20;
const C = 2 * Math.PI * R;

/** receivedKop — пришло сегодня; waitingKop — ждём ещё сегодня по графику. */
export function DayRing({ receivedKop, waitingKop }: { receivedKop: number; waitingKop: number }) {
  const T = t.visual.today;
  const got = Math.max(0, receivedKop);
  const wait = Math.max(0, waitingKop);
  const p = dayProgress(got, got + wait);
  const received = formatRub(BigInt(got));
  const waiting = formatRub(BigInt(wait));
  return (
    <div className="flex items-center gap-md">
      <svg viewBox="0 0 48 48" className="size-ring shrink-0 -rotate-90" aria-hidden="true">
        <circle cx={24} cy={24} r={R} className="fill-none stroke-hairline" strokeWidth={6} />
        {p.state !== "none" ? (
          <circle
            cx={24}
            cy={24}
            r={R}
            className="ring-draw fill-none stroke-tone-good"
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray={`${C * p.fraction} ${C}`}
          />
        ) : null}
      </svg>
      <div className="flex min-w-0 flex-col gap-xxs">
        {p.state === "none" ? (
          <p className="text-body-strong">{T.nothingDue}</p>
        ) : (
          <>
            <p className="sr-only">{T.ring(received, waiting)}</p>
            <p className="text-heading tabular" aria-hidden="true">
              {T.received(received)}
            </p>
            <p className="text-small text-mute tabular">
              {p.state === "all" ? T.allIn : <span aria-hidden="true">{T.expected(waiting)}</span>}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
