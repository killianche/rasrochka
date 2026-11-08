// Страница «Удаление аккаунта» без приложения (Google Play: «web link resource»):
// номер → код входа (как в приложении) → что будет (долги у магазинов) → код
// удаления → «Аккаунт удалён». Те же маршруты API, что у приложения; слова — из
// каталога текстов (встроены в страницу при сборке, #texts). Ключ повтора —
// один на страницу: повтор после обрыва связи не удалит «второй раз». Суммы —
// formatRub ядра (одна функция денег на всё), сборка — esbuild (build.ts).
import { formatRub } from "@rasrochka/core";
import type { deletionTexts } from "./render";

type Json = Record<string, unknown>;
const T = JSON.parse(document.getElementById("texts")?.textContent ?? "{}") as ReturnType<
  typeof deletionTexts
>;
const $ = <E extends HTMLElement = HTMLInputElement>(id: string) =>
  document.getElementById(id) as E;
const key = crypto.randomUUID();
let token: string | null = null;
let deletion: Json | null = null;

const fill = (template: string, values: Record<string, string>) =>
  Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), template);

/** Пока идёт запрос — кнопки шага заняты: двойное нажатие не шлёт второй запрос. */
async function busy(form: HTMLElement, run: () => Promise<void>) {
  const buttons = [...form.querySelectorAll<HTMLButtonElement>("button")];
  if (buttons.some((b) => b.disabled)) return;
  for (const b of buttons) b.disabled = true;
  try {
    await run();
  } finally {
    for (const b of buttons) b.disabled = false;
  }
}

function show(id: string) {
  for (const el of document.querySelectorAll<HTMLElement>(".step")) el.hidden = el.id !== id;
  $("error").hidden = true;
}
function fail(message?: string) {
  $("error").textContent = message || T.failed;
  $("error").hidden = false;
}
async function api(
  method: string,
  path: string,
  body?: unknown,
  extra: Record<string, string> = {},
): Promise<{ status: number; json: Json }> {
  // Нет сети — понятные слова, а не «Failed to fetch» браузера (разбор цикла 13).
  // Удаление (DELETE) могло дойти — повтор с тем же ключом безопасен.
  let res: Response;
  try {
    res = await fetch(`/v1${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...extra,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error(!navigator.onLine ? T.offline : method === "DELETE" ? T.unknown : T.failed);
  }
  const json = (await res.json().catch(() => ({}))) as Json;
  const message = (json.error as { message?: string } | undefined)?.message;
  if (!res.ok) throw new Error(message || T.failed);
  return { status: res.status, json };
}

let login: Json = {};
$("step-phone").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.currentTarget as HTMLElement;
  await busy(form, async () => {
    try {
      login = (await api("POST", "/auth/otp/start", { phone: $("phone").value })).json;
      // Вход по звонку (провайдер «звонок», ревью цикла 9): номер для звонка, кода нет.
      const call = login.method === "call";
      $("login-sent").textContent = call
        ? fill(T.callTo, { phone: String(login.callPhonePretty) })
        : login.devCode
          ? `${T.devCode} ${login.devCode}`
          : "";
      $("login-code").required = !call;
      $("login-code").hidden = call;
      const label = document.querySelector<HTMLElement>('label[for="login-code"]');
      if (label) label.hidden = call;
      show("step-login");
    } catch (err) {
      fail((err as Error).message);
    }
  });
});

$("step-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.currentTarget as HTMLElement;
  await busy(form, async () => {
    try {
      const { status, json } = await api("POST", "/auth/otp/verify", {
        otpId: login.otpId,
        ...(login.method === "call" ? {} : { code: $("login-code").value.trim() }),
        app: "client",
      });
      // 202 — звонка ещё нет: не вход, а «позвоните и нажмите ещё раз».
      if (status === 202) {
        fail(T.callNotYet);
        return;
      }
      token = String(json.accessToken);
      const info = (await api("GET", "/me/deletion")).json;
      const box = $("debts");
      box.replaceChildren();
      const line = (text: string, tag = "p") => {
        const el = document.createElement(tag);
        el.textContent = text;
        box.append(el);
      };
      if (info.blocked === "staff") {
        line(T.blockedStaff);
        $("get-code").hidden = true;
      } else if ((info.debts as Json[]).length === 0) {
        line(info.debtsKnown === true ? T.noDebt : T.debtUnknown);
      } else {
        line(T.debtTitle, "h2");
        for (const d of info.debts as Json[]) {
          line(
            fill(T.debtLine, {
              amount: formatRub(BigInt(Number(d.remainingKop))),
              store: String(d.store),
            }),
          );
        }
        line(T.debtText);
      }
      show("step-info");
    } catch (err) {
      fail((err as Error).message);
    }
  });
});

$("get-code").addEventListener("click", async () => {
  await busy($("step-info"), async () => {
    try {
      const d = (await api("POST", "/me/deletion/code")).json;
      deletion = d;
      $("code-sent").textContent =
        d.method === "call"
          ? fill(T.callTo, { phone: String(d.callPhonePretty) })
          : `${fill(T.codeSent, { phone: String(d.phoneMasked) })}${d.devCode ? ` · ${T.devCode} ${d.devCode}` : ""}`;
      $("delete-code").required = d.method === "code";
      $("delete-code").hidden = d.method !== "code";
      const label = document.querySelector<HTMLElement>('label[for="delete-code"]');
      if (label) label.hidden = d.method !== "code";
      show("step-code");
    } catch (err) {
      fail((err as Error).message);
    }
  });
});

$("step-code").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.currentTarget as HTMLElement;
  await busy(form, async () => {
    try {
      const code = $("delete-code").value.trim();
      if (deletion === null) return;
      const { status } = await api(
        "DELETE",
        "/me",
        { otpId: deletion.otpId, ...(deletion.method === "code" ? { code } : {}) },
        { "idempotency-key": key },
      );
      if (status === 202) {
        fail(T.callNotYet);
        return;
      }
      token = null;
      show("step-done");
    } catch (err) {
      fail((err as Error).message);
    }
  });
});

show("step-phone");
