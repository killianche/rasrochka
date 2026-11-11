import { describe, expect, it } from "vitest";
import { CoreError } from "../src/errors";
import { bpToBigInt, divCeil, divFloor, divRound, RUB, sumKop } from "../src/money";

describe("sumKop", () => {
  it("складывает копейки числом и bigint, пустой список — 0", () => {
    expect(sumKop([710_000, 210_000n, 1])).toBe(920_001n);
    expect(sumKop([])).toBe(0n);
  });
});

describe("RUB", () => {
  it("рубль — 100 копеек", () => {
    expect(7n * RUB).toBe(700n);
  });
});

describe("divFloor", () => {
  it("округляет вниз неотрицательные", () => {
    expect(divFloor(7n, 2n)).toBe(3n);
    expect(divFloor(8n, 2n)).toBe(4n);
    expect(divFloor(0n, 5n)).toBe(0n);
  });
  it("округляет вниз и отрицательные (как Math.floor, а не к нулю)", () => {
    expect(divFloor(-7n, 2n)).toBe(-4n);
    expect(divFloor(-8n, 2n)).toBe(-4n);
  });
  it("делитель ≤ 0 — ошибка invalid_argument", () => {
    expect(() => divFloor(1n, 0n)).toThrowError(
      expect.objectContaining({ code: "invalid_argument" }),
    );
    expect(() => divFloor(1n, -3n)).toThrow(CoreError);
  });
});

describe("divCeil", () => {
  it("округляет вверх", () => {
    expect(divCeil(7n, 2n)).toBe(4n);
    expect(divCeil(8n, 2n)).toBe(4n);
    expect(divCeil(1n, 100n)).toBe(1n);
    expect(divCeil(0n, 100n)).toBe(0n);
    expect(divCeil(-7n, 2n)).toBe(-3n);
  });
});

describe("divRound", () => {
  it("половина — вверх", () => {
    expect(divRound(5n, 2n)).toBe(3n);
    expect(divRound(551880n, 100n)).toBe(5519n);
    expect(divRound(551849n, 100n)).toBe(5518n);
    expect(divRound(551850n, 100n)).toBe(5519n);
    expect(divRound(-5n, 2n)).toBe(-2n);
  });
});

describe("bpToBigInt", () => {
  it("целые базисные пункты переводит в bigint", () => {
    expect(bpToBigInt(1801)).toBe(1801n);
    expect(bpToBigInt(0)).toBe(0n);
  });
  it("дробные и небезопасные числа — ошибка invalid_argument", () => {
    for (const bad of [12.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53]) {
      expect(() => bpToBigInt(bad)).toThrowError(
        expect.objectContaining({ code: "invalid_argument" }),
      );
    }
  });
});

describe("CoreError", () => {
  it("несёт код, текст и имя класса", () => {
    const e = new CoreError("split_failed", "не удалось разделить остаток");
    expect(e).toBeInstanceOf(Error);
    expect(e.code).toBe("split_failed");
    expect(e.message).toBe("не удалось разделить остаток");
    expect(e.name).toBe("CoreError");
  });
});
