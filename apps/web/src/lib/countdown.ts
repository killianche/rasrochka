// Обратный отсчёт до повтора (429 с Retry-After, «Отправить код ещё раз»).
import { t } from "@rasrochka/texts";
import { useEffect, useState } from "react";

/** 42 → «0:42»; от часа — «1 ч 05 мин» (минуты вверх: лимит на сутки бывает долгим). */
export function formatWait(seconds: number): string {
  const sec = Math.max(0, Math.ceil(seconds));
  if (sec < 3600) {
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  }
  const minutes = Math.ceil(sec / 60);
  return t.states.wait.hoursMinutes(
    Math.floor(minutes / 60),
    String(minutes % 60).padStart(2, "0"),
  );
}

/** Секунд до момента `deadline` (мс), раз в секунду; 0 — можно. null — ждать нечего. */
export function useSecondsLeft(deadline: number | null): number {
  const left = () =>
    deadline === null ? 0 : Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  const [seconds, setSeconds] = useState(left);
  useEffect(() => {
    setSeconds(left());
    if (deadline === null) return;
    const timer = setInterval(() => {
      const next = left();
      setSeconds(next);
      if (next === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [deadline]);
  return seconds;
}
