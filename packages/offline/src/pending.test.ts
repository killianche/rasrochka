import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { OutboxStatus } from "./outbox";
import { contractOnPhone, type PhoneEntry } from "./pending";

const CACHE_AT = Date.parse("2026-11-10T09:00:00Z");
const at = (minutes: number) => new Date(CACHE_AT + minutes * 60_000).toISOString();

/** Запись очереди: создана и (для sent) отправлена через столько минут от сохранения кэша. */
const e = (
  contractId: string,
  amountKop: number,
  status: OutboxStatus,
  createdMin: number,
  sentMin?: number,
): PhoneEntry => ({
  contractId,
  amountKop,
  status,
  createdAt: at(createdMin),
  ...(sentMin === undefined ? {} : { sentAt: at(sentMin) }),
});

describe("договор на этом телефоне (E2.4)", () => {
  it("ждёт отправки, принят после кэша — вычитается и показывается", () => {
    const r = contractOnPhone([e("c1", 710_000, "queued", 5)], "c1", 3_536_800, CACHE_AT);
    expect(r).toEqual({
      waitingKop: 710_000,
      sentKop: 0,
      unseenKop: 710_000,
      remainingKop: 2_826_800,
    });
  });

  it("ждёт отправки, но принят до кэша (ответ сервера мог потеряться) — не вычитается, строка есть", () => {
    const r = contractOnPhone([e("c1", 710_000, "sending", -5)], "c1", 3_536_800, CACHE_AT);
    expect(r.waitingKop).toBe(710_000);
    expect(r.unseenKop).toBe(0);
    expect(r.remainingKop).toBe(3_536_800);
  });

  it("отправлен после кэша (кэш не перезапросился) — вычитается", () => {
    const r = contractOnPhone([e("c1", 500_000, "sent", -10, 3)], "c1", 3_536_800, CACHE_AT);
    expect(r.sentKop).toBe(500_000);
    expect(r.unseenKop).toBe(500_000);
    expect(r.remainingKop).toBe(3_036_800);
  });

  it("отправлен до кэша — кэш его уже учёл: не вычитается, но показывается", () => {
    const r = contractOnPhone([e("c1", 500_000, "sent", -10, -5)], "c1", 3_536_800, CACHE_AT);
    expect(r.sentKop).toBe(500_000);
    expect(r.unseenKop).toBe(0);
    expect(r.remainingKop).toBe(3_536_800);
  });

  it("отклонённое и чужой договор не считаются; ниже нуля не уходит", () => {
    const entries = [
      e("c1", 300_000, "failed", 5),
      e("c2", 900_000, "queued", 5),
      e("c1", 4_000_000, "queued", 5),
    ];
    expect(contractOnPhone(entries, "c1", 3_536_800, CACHE_AT)).toEqual({
      waitingKop: 4_000_000,
      sentKop: 0,
      unseenKop: 4_000_000,
      remainingKop: 0,
    });
  });

  const entryArb = fc
    .record({
      contractId: fc.constantFrom("c1", "c2"),
      amountKop: fc.integer({ min: 1, max: 5_000_000 }),
      status: fc.constantFrom<OutboxStatus>("queued", "sending", "sent", "failed"),
      createdMin: fc.integer({ min: -120, max: 120 }),
      sentAfter: fc.integer({ min: 0, max: 60 }),
    })
    .map((x) =>
      e(
        x.contractId,
        x.amountKop,
        x.status,
        x.createdMin,
        x.status === "sent" ? x.createdMin + x.sentAfter : undefined,
      ),
    );

  it("свойство: целые копейки, 0 ≤ остаток ≤ кэша, вычитается только то, чего кэш не видел", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100_000_000 }),
        fc.array(entryArb, { maxLength: 30 }),
        entryArb,
        (remaining, entries, extra) => {
          const r = contractOnPhone(entries, "c1", remaining, CACHE_AT);
          const mine = entries.filter((x) => x.contractId === "c1");
          const sum = (xs: PhoneEntry[]) => xs.reduce((s, x) => s + x.amountKop, 0);
          const waiting = mine.filter((x) => x.status === "queued" || x.status === "sending");
          const sent = mine.filter((x) => x.status === "sent");
          const unseen = [
            ...waiting.filter((x) => Date.parse(x.createdAt) > CACHE_AT),
            ...sent.filter((x) => Date.parse(x.sentAt ?? "") > CACHE_AT),
          ];
          expect(r.waitingKop).toBe(sum(waiting));
          expect(r.sentKop).toBe(sum(sent));
          expect(r.unseenKop).toBe(sum(unseen));
          expect(Number.isInteger(r.remainingKop)).toBe(true);
          expect(r.remainingKop).toBe(Math.max(0, remaining - sum(unseen)));
          expect(r.remainingKop).toBeGreaterThanOrEqual(0);
          expect(r.remainingKop).toBeLessThanOrEqual(remaining);
          // Вычитается не больше, чем показано строкой «уже принято».
          expect(r.unseenKop).toBeLessThanOrEqual(r.waitingKop + r.sentKop);
          // Ещё одна запись остаток не увеличивает.
          const more = contractOnPhone([...entries, extra], "c1", remaining, CACHE_AT);
          expect(more.remainingKop).toBeLessThanOrEqual(r.remainingKop);
          // Отклонённые не влияют ни на что.
          const noFailed = entries.filter((x) => x.status !== "failed");
          expect(contractOnPhone(noFailed, "c1", remaining, CACHE_AT)).toEqual(r);
        },
      ),
    );
  });
});
