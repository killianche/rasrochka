// Таблица «статус → пилюля» (цикл 12): у каждого статуса каждого вида — ровно
// одна пилюля с тоном из общего набора и иконкой; лишних строк нет. Что списки
// совпадают со схемой базы — тест API rules-sync.test.ts.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ACTION_ICON, APP_TAB_ICON, SECTION_ICON } from "./icons";
import { STATUS_LISTS, STATUS_LOOK, type StatusKind, statusLook } from "./status-look";

const TONES = ["good", "warning", "danger", "neutral", "pending", "down"];
const KINDS = Object.keys(STATUS_LOOK) as StatusKind[];
const LUCIDE_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

describe("STATUS_LOOK: каждый статус — ровно одна пилюля", () => {
  it("строки таблицы — ровно список статусов вида, без лишних и без пропусков", () => {
    for (const kind of KINDS) {
      expect(Object.keys(STATUS_LOOK[kind]).sort()).toEqual([...STATUS_LISTS[kind]].sort());
      expect(new Set(STATUS_LISTS[kind]).size).toBe(STATUS_LISTS[kind].length);
    }
  });

  it("любой статус любого вида: тон из общего набора и имя иконки Lucide", () => {
    const pair = fc
      .constantFrom(...KINDS)
      .chain((kind) =>
        fc.constantFrom(...STATUS_LISTS[kind]).map((s) => ({ kind, status: s as string })),
      );
    fc.assert(
      fc.property(pair, ({ kind, status }) => {
        const look = statusLook(kind, status as never);
        expect(TONES).toContain(look.tone);
        expect(look.icon).toMatch(LUCIDE_NAME);
        // Ровно одна: тот же вызов — та же пилюля, ключ единственный.
        expect(statusLook(kind, status as never)).toBe(look);
        expect(Object.keys(STATUS_LOOK[kind]).filter((k) => k === status)).toHaveLength(1);
      }),
    );
  });

  it("цвета совпадают с лентой платежей и буквами: оплачен — good, просрочен — danger, частично — warning", () => {
    expect(STATUS_LOOK.installment.paid.tone).toBe("good");
    expect(STATUS_LOOK.schedule.paid.tone).toBe("good");
    expect(STATUS_LOOK.installment.overdue.tone).toBe("danger");
    expect(STATUS_LOOK.schedule.overdue.tone).toBe("danger");
    expect(STATUS_LOOK.installment.partial.tone).toBe("warning");
    expect(STATUS_LOOK.schedule.partial.tone).toBe("warning");
    expect(STATUS_LOOK.schedule.today.tone).toBe("pending");
  });

  it("опасный тон — только у просрочки, отказа и блокировки", () => {
    const danger = KINDS.flatMap((kind) =>
      Object.entries(STATUS_LOOK[kind])
        .filter(([, look]) => look.tone === "danger")
        .map(([s]) => `${kind}.${s}`),
    );
    expect(danger.sort()).toEqual(
      ["installment.overdue", "org.blocked", "payment.rejected", "schedule.overdue"].sort(),
    );
  });
});

describe("карта иконок разделов и действий", () => {
  it("имена — как у файлов Lucide", () => {
    const names = [
      ...Object.values(SECTION_ICON),
      ...Object.values(ACTION_ICON),
      ...Object.values(APP_TAB_ICON).map((x) => x.icon),
    ];
    for (const n of names) expect(n).toMatch(LUCIDE_NAME);
  });
});
