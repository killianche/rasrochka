// Скан паспорта (фаза 4 п. 2, D-136): окно и движок грузятся по нажатию;
// прочитанное встаёт в форму с подсветкой «Сверьте с паспортом»; фото уходит
// только в локальный движок — ни в один запрос к серверу.
import * as api from "@rasrochka/api-client";
import type { PassportScan } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

// Движок распознавания — подмена: считаем загрузки куска и что ему отдали.
const ocr = vi.hoisted(() => ({
  imported: 0,
  result: {} as PassportScan,
  /** Пока не null — разбор «идёт», ответ ждёт этого обещания. */
  gate: null as Promise<void> | null,
  read: [] as unknown[],
  closed: 0,
}));
vi.mock("./ocr", () => {
  ocr.imported += 1;
  return {
    createPassportReader: async () => ({
      read: async (source: unknown) => {
        ocr.read.push(source);
        if (ocr.gate) await ocr.gate;
        return ocr.result;
      },
      close: async () => {
        ocr.closed += 1;
      },
    }),
  };
});

const S = t.clients.passport.scan;
const SLOW = { timeout: 3000 };
/** Длинный сценарий (поиск номера → форма → окно → сохранение) под нагрузкой pnpm check. */
const LONG = { timeout: 20_000 };
const SCAN: PassportScan = {
  lastName: "Картоев",
  firstName: "Адам",
  middleName: "Магомедович",
  birthDate: "1991-04-07",
  series: "2611",
  number: "482731",
  issuedBy: "ОТДЕЛОМ УФМС РОССИИ ПО РЕСПУБЛИКЕ ИНГУШЕТИЯ В Г. НАЗРАНЬ",
  issuedAt: "2011-05-21",
  divisionCode: "060-002",
};
const PHOTO = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])], "passport.png", {
  type: "image/png",
});

beforeEach(() => {
  session.signIn(TOKENS);
  ocr.result = {};
  ocr.gate = null;
  ocr.read = [];
  ocr.closed = 0;
});

async function openNewClientForm() {
  vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
  vi.mocked(api.lookupPerson).mockReturnValue(sdkOk({ found: false, person: null, leftToday: 49 }));
  const view = renderApp("/clients/new");
  await view.user.type(
    await screen.findByLabelText("Телефон покупателя", undefined, SLOW),
    "9381234567",
  );
  await view.user.click(screen.getByRole("button", { name: "Найти" }));
  await screen.findByLabelText("Фамилия", undefined, SLOW);
  return view;
}

/** Все значения аргументов (вглубь) — чтобы найти в запросе фото. */
function* deep(value: unknown, seen = new Set<unknown>()): Generator<unknown> {
  yield value;
  if (value === null || typeof value !== "object" || seen.has(value)) return;
  seen.add(value);
  for (const inner of Object.values(value)) yield* deep(inner, seen);
}

describe("скан паспорта", () => {
  it(
    "движок грузится по нажатию; поля встают с подсветкой; фото не уходит на сервер",
    LONG,
    async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      vi.mocked(api.createClient).mockReturnValue(
        sdkOk(
          {
            client: {
              id: "0190a000-0000-7000-8000-0000000000e1",
              lastName: "Картоев",
              firstName: "Адам",
              middleName: "Магомедович",
              phone: "+79381234567",
              passportMasked: "•••• ••2731",
              createdAt: "2026-11-14T10:00:00.000Z",
            },
          },
          201,
        ),
      );
      const { user } = await openNewClientForm();

      // Окно и движок ещё не загружены.
      expect(ocr.imported).toBe(0);
      await user.click(screen.getByRole("button", { name: S.open }));
      const dialog = await screen.findByRole("dialog", { name: S.title }, SLOW);
      await waitFor(() => expect(ocr.imported).toBe(1));
      expect(within(dialog).getByText(S.privacy)).toBeInTheDocument();

      ocr.result = SCAN;
      await user.upload(within(dialog).getByLabelText(S.pickFile), PHOTO);
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      // Фото отдали только локальному движку, движок закрыли вместе с окном.
      expect(ocr.read).toEqual([PHOTO]);
      await waitFor(() => expect(ocr.closed).toBe(1));

      expect(screen.getByLabelText("Фамилия")).toHaveValue("Картоев");
      expect(screen.getByLabelText("Имя")).toHaveValue("Адам");
      expect(screen.getByLabelText("Отчество", { exact: false })).toHaveValue("Магомедович");
      expect(screen.getByLabelText("Серия")).toHaveValue("2611");
      expect(screen.getByLabelText("Номер")).toHaveValue("482731");
      expect(screen.getByLabelText("Кем выдан")).toHaveValue(SCAN.issuedBy);
      expect(screen.getByLabelText("Код подразделения")).toHaveValue("060-002");
      expect(screen.getByRole("status")).toHaveTextContent("С фото заполнено: 9 полей");
      expect(screen.getAllByText(S.check)).toHaveLength(9);
      expect(screen.getByLabelText("Фамилия")).toHaveAttribute("data-scanned", "true");

      // Поправил поле — подсветка с него снята.
      await user.type(screen.getByLabelText("Имя"), "а");
      expect(screen.getByLabelText("Имя")).not.toHaveAttribute("data-scanned");
      expect(screen.getAllByText(S.check)).toHaveLength(8);

      await user.click(screen.getByRole("button", { name: "Сохранить покупателя" }));
      await waitFor(() => expect(api.createClient).toHaveBeenCalled());
      expect(api.createClient).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            lastName: "Картоев",
            firstName: "Адама",
            middleName: "Магомедович",
            birthDate: "1991-04-07",
            passport: {
              series: "2611",
              number: "482731",
              issuedBy: SCAN.issuedBy,
              issuedAt: "2011-05-21",
              divisionCode: "060-002",
            },
          }),
        }),
      );

      // Ни один запрос (fetch кабинета — живые обновления) и ни один вызов API не
      // несёт фото: ни файла, ни Blob, ни FormData, ни data:-адреса, ни длинной строки.
      const calls = [
        ...fetchSpy.mock.calls,
        ...Object.values(api).flatMap((fn) => (vi.isMockFunction(fn) ? fn.mock.calls : [])),
      ];
      expect(calls.length).toBeGreaterThan(0);
      for (const call of calls) {
        for (const value of deep(call)) {
          expect(value instanceof Blob || value instanceof FormData).toBe(false);
          if (typeof value === "string") {
            expect(value.startsWith("data:")).toBe(false);
            expect(value.length).toBeLessThan(1000);
          }
        }
      }
    },
  );

  it("не прочиталось — спокойный текст, форма не тронута", LONG, async () => {
    const { user } = await openNewClientForm();
    await user.type(screen.getByLabelText("Фамилия"), "Котиев");
    await user.click(screen.getByRole("button", { name: S.open }));
    const dialog = await screen.findByRole("dialog", { name: S.title }, SLOW);
    ocr.result = {};
    await user.upload(within(dialog).getByLabelText(S.pickFile), PHOTO);
    expect(await within(dialog).findByText(S.failed)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: S.close }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Фамилия")).toHaveValue("Котиев");
    expect(screen.queryByText(S.check)).not.toBeInTheDocument();
  });

  it("повторный скан: подсветка прошлого остаётся на непрочитанных полях", LONG, async () => {
    const { user } = await openNewClientForm();
    ocr.result = { lastName: "Картоев", series: "2611", number: "482731" };
    await user.click(screen.getByRole("button", { name: S.open }));
    await user.upload(
      within(await screen.findByRole("dialog", undefined, SLOW)).getByLabelText(S.pickFile),
      PHOTO,
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    ocr.result = { firstName: "Адам" };
    await user.click(screen.getByRole("button", { name: S.open }));
    await user.upload(
      within(await screen.findByRole("dialog", undefined, SLOW)).getByLabelText(S.pickFile),
      PHOTO,
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByLabelText("Фамилия")).toHaveAttribute("data-scanned", "true");
    expect(screen.getByLabelText("Имя")).toHaveAttribute("data-scanned", "true");
    expect(screen.getAllByText(S.check)).toHaveLength(4);
  });

  it("закрыли окно посреди разбора — поздний ответ в форму не попадает", LONG, async () => {
    const { user } = await openNewClientForm();
    let finish = () => undefined as void;
    ocr.gate = new Promise<void>((resolve) => {
      finish = resolve;
    });
    ocr.result = SCAN;
    await user.click(screen.getByRole("button", { name: S.open }));
    const dialog = await screen.findByRole("dialog", { name: S.title }, SLOW);
    await user.upload(within(dialog).getByLabelText(S.pickFile), PHOTO);
    expect(await within(dialog).findByText(S.reading, { exact: false })).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: S.close }));
    await waitFor(() => expect(ocr.closed).toBe(1));
    finish();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByLabelText("Фамилия")).toHaveValue("");
    expect(screen.queryByText(S.check)).not.toBeInTheDocument();
  });
});
