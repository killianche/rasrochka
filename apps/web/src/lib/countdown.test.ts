import { describe, expect, it } from "vitest";
import { formatWait } from "./countdown";

describe("formatWait — сколько ждать до повтора", () => {
  it.each([
    [42, "0:42"],
    [5, "0:05"],
    [60, "1:00"],
    [3599, "59:59"],
    [3600, "1 ч 00 мин"],
    [86_399, "24 ч 00 мин"],
    [0, "0:00"],
  ])("%i с → «%s»", (seconds, text) => {
    expect(formatWait(seconds)).toBe(text);
  });
});
