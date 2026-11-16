import { colors } from "@rasrochka/tokens";
import { fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Money } from "../rasrochka/Money";
import { propOf } from "../testing/propsOf";
import { NB, renderWithTheme } from "../testing/renderWithTheme";
import { cssRgb as rgb } from "../testing/rgb";
import { Chip } from "./Chip";
import { ListRow } from "./ListRow";

describe("ListRow: подпись для читалки", () => {
  it("сумма справа попадает в подпись строки (trailingLabel)", () => {
    const r = renderWithTheme(
      <ListRow
        title="Ещё 1 покупатель"
        trailing={<Money kop={120000n} />}
        trailingLabel={`1${NB}200${NB}₽`}
        onPress={() => {}}
      />,
    );
    expect(r.getByRole("button").getAttribute("aria-label")).toBe("Ещё 1 покупатель, 1200 рублей");
  });

  it("суммы во второй строке читаются словами", () => {
    const r = renderWithTheme(
      <ListRow title="Луиза Аушева" subtitle={`7${NB}100${NB}₽, 9${NB}дней`} onPress={() => {}} />,
    );
    expect(r.getByRole("button").getAttribute("aria-label")).toBe(
      `Луиза Аушева, 7100 рублей, 9${NB}дней`,
    );
  });

  it("сумма-элемент без подписи — предупреждение разработчику", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    renderWithTheme(<ListRow title="Без подписи" trailing={<Money kop={120000n} />} />);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("trailingLabel"));
    warn.mockRestore();
  });
});

describe("ListRow: действие внутри строки", () => {
  it("строка — один элемент, а «Позвонить» доступно из действий читалки", () => {
    const call = vi.fn();
    const r = renderWithTheme(
      <ListRow
        title="Ахмед Мальсагов"
        subtitle={`5${NB}900${NB}₽, 3${NB}дня`}
        trailing={<Chip label="Позвонить" variant="outline" onPress={call} />}
        actions={[{ name: "call", label: "Позвонить", onPress: call }]}
      />,
    );
    // Testing Library не сводит неразрывный пробел в строке запроса — поэтому шаблон.
    const row = r.getByLabelText(/^Ахмед Мальсагов, 5900 рублей, 3\sдня$/);
    expect(propOf(row, "accessible")).toBe(true);
    expect(propOf(row, "accessibilityActions")).toEqual([{ name: "call", label: "Позвонить" }]);
    const onAction = propOf(row, "onAccessibilityAction") as (e: unknown) => void;
    onAction({ nativeEvent: { actionName: "call" } });
    expect(call).toHaveBeenCalledTimes(1);
  });
});

describe("ListRow: нажатие", () => {
  it("нажатая строка — фон surfacePressed (09 §2.2); при уменьшении движения — только он", async () => {
    const r = renderWithTheme(<ListRow title="Samsung Galaxy A55" onPress={() => {}} />, {
      initialReduceMotion: true,
    });
    const face = r.getByTestId("list-row-face");
    expect(getComputedStyle(face).backgroundColor).not.toBe(rgb(colors.nebo.surfacePressed));
    fireEvent.mouseDown(r.getByRole("button"), { button: 0, buttons: 1 });
    await waitFor(() =>
      expect(getComputedStyle(face).backgroundColor).toBe(rgb(colors.nebo.surfacePressed)),
    );
    expect(face.style.transform ?? "").not.toContain("0.97");
    fireEvent.mouseUp(r.getByRole("button"), { button: 0 });
  });
});
