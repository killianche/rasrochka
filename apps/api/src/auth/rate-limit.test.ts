import { describe, expect, it } from "vitest";
import { normalizeIp, PHONE_LIMITS, retryAfterSec } from "./rate-limit";

const NOW = 1_000_000;

describe("retryAfterSec: через сколько секунд можно снова", () => {
  it("попыток не было — можно сразу", () => {
    expect(retryAfterSec([], NOW, PHONE_LIMITS)).toBeNull();
  });

  it("код на номер не чаще раза в 60 секунд", () => {
    expect(retryAfterSec([NOW - 10], NOW, PHONE_LIMITS)).toBe(50);
    expect(retryAfterSec([NOW - 61], NOW, PHONE_LIMITS)).toBeNull();
  });

  it("не больше 3 в час: ждать, пока самый старый из трёх выйдет из окна", () => {
    const times = [NOW - 100, NOW - 200, NOW - 300];
    expect(retryAfterSec(times, NOW, PHONE_LIMITS)).toBe(3300);
  });

  it("не больше 5 в сутки", () => {
    const hour = 3600;
    const times = [NOW - 2 * hour, NOW - 3 * hour, NOW - 4 * hour, NOW - 5 * hour, NOW - 6 * hour];
    expect(retryAfterSec(times, NOW, PHONE_LIMITS)).toBe(86400 - 6 * hour);
  });

  it("два нарушенных окна — ждать по самому долгому", () => {
    const times = [NOW - 5, NOW - 100, NOW - 200];
    expect(retryAfterSec(times, NOW, PHONE_LIMITS)).toBe(3400);
  });

  it("дробные секунды округляются вверх, минимум 1", () => {
    expect(retryAfterSec([NOW - 59.9], NOW, PHONE_LIMITS)).toBe(1);
  });
});

describe("normalizeIp", () => {
  it("IPv4, записанный как IPv6 (::ffff:…), считается обычным IPv4", () => {
    expect(normalizeIp("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(normalizeIp("203.0.113.7")).toBe("203.0.113.7");
    expect(normalizeIp("2001:db8::1")).toBe("2001:db8::1");
  });
});
