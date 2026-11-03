import { describe, expect, it } from "vitest";
import { staleContainers } from "./docker-cleanup";

describe("staleContainers: контейнеры прерванных прогонов", () => {
  it("процесс-хозяин умер — контейнер лишний; жив — не трогаем (параллельный прогон)", () => {
    const ps = "aaa111 4242\nbbb222 5151\n";
    expect(staleContainers(ps, (pid) => pid === 5151)).toEqual(["aaa111"]);
  });

  it("без метки pid (старый прогон) — лишний; пустой вывод — ничего", () => {
    expect(staleContainers("ccc333 \n", () => true)).toEqual(["ccc333"]);
    expect(staleContainers("", () => true)).toEqual([]);
  });
});
