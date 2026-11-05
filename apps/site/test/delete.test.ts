// Страница удаления без приложения (Google Play): вход по звонку (провайдер
// «звонок») — номер для звонка вместо поля кода, «звонка пока не было» при 202,
// затем вход и «что будет»; паспорт в сессии не подтверждён — правило, а не
// «долгов нет» (ревью цикла 9).
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { t } from "@rasrochka/texts";
import { JSDOM } from "jsdom";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { buildSite } from "../src/build";

type Reply = { status: number; body: unknown };
const replies: Record<string, Reply[]> = {};
const calls: { method: string; path: string; body: unknown }[] = [];

beforeAll(() => {
  const out = mkdtempSync(join(tmpdir(), "site-delete-"));
  buildSite(out, { demo: true, clientUrl: "https://k.example", cabinetUrl: "https://c.example" });
  const html = readFileSync(join(out, "delete", "index.html"), "utf8");
  // Разметка страницы без её скрипта — скрипт подключаем исходником ниже.
  const dom = new JSDOM(html.replace(/<script(?![^>]*id="texts")[\s\S]*?<\/script>/g, ""));
  vi.stubGlobal("document", dom.window.document);
  vi.stubGlobal("Event", dom.window.Event);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const path = url.replace(/^\/v1/, "");
      const key = `${init.method} ${path}`;
      calls.push({
        method: String(init.method),
        path,
        body: init.body ? JSON.parse(String(init.body)) : undefined,
      });
      const next = replies[key]?.shift() ?? { status: 500, body: {} };
      return new Response(JSON.stringify(next.body), { status: next.status });
    }),
  );
});

const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
const submit = (id: string) =>
  document.getElementById(id)?.dispatchEvent(new Event("submit", { cancelable: true }));
const text = (id: string) => document.getElementById(id)?.textContent ?? "";

describe("удаление на сайте", () => {
  it("вход по звонку: номер для звонка, без поля кода; 202 — «позвоните и нажмите ещё раз»; затем «что будет»", async () => {
    replies["POST /auth/otp/start"] = [
      {
        status: 200,
        body: {
          method: "call",
          otpId: "00000000-0000-4000-8000-000000000001",
          expiresInSec: 300,
          callPhone: "78000000000",
          callPhonePretty: "8 800 000-00-00",
        },
      },
    ];
    replies["POST /auth/otp/verify"] = [
      { status: 202, body: { status: "waiting", retryInSec: 5 } },
      { status: 200, body: { accessToken: "token-1" } },
    ];
    replies["GET /me/deletion"] = [
      { status: 200, body: { blocked: null, debtsKnown: false, debts: [] } },
    ];
    await import("../src/delete");

    (document.getElementById("phone") as HTMLInputElement).value = "+79000000000";
    submit("step-phone");
    await flush();
    expect(text("login-sent")).toBe(t.account.callTo("8 800 000-00-00"));
    const codeInput = document.getElementById("login-code") as HTMLInputElement;
    expect(codeInput.hidden).toBe(true);
    expect(codeInput.required).toBe(false);

    submit("step-login");
    await flush();
    expect(calls.at(-1)?.body).toEqual({
      otpId: "00000000-0000-4000-8000-000000000001",
      app: "client",
    });
    expect(text("error")).toBe(t.auth.call.notYet);
    expect(document.getElementById("step-info")?.hidden).toBe(true);

    submit("step-login");
    await flush();
    expect(document.getElementById("step-info")?.hidden).toBe(false);
    expect(text("debts")).toBe(t.account.debtUnknown);
    expect(text("debts")).not.toContain(t.account.noDebt);
  });
});
