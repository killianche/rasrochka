import { fireEvent, waitFor } from "@testing-library/react";
import { useState } from "react";
import { Pressable, Text } from "react-native";
import { describe, expect, it, vi } from "vitest";
import { propOf } from "../testing/propsOf";
import { NB, renderWithTheme } from "../testing/renderWithTheme";
import { CountUpMoney } from "./CountUpMoney";

/** Родитель, который перерисовывается по нажатию, а onDone каждый раз новый. */
function Parent({ onDone }: { onDone: () => void }) {
  const [n, setN] = useState(0);
  return (
    <>
      <CountUpMoney kop={710000n} onDone={() => onDone()} />
      <Pressable testID="rerender" onPress={() => setN(n + 1)}>
        <Text>{n}</Text>
      </Pressable>
    </>
  );
}

const FINAL = `84${NB}968${NB}₽`;

describe("CountUpMoney", () => {
  it("при уменьшении движения сразу показывает итог, без счёта", () => {
    const r = renderWithTheme(<CountUpMoney kop={8496800n} variant="display" />, {
      initialReduceMotion: true,
    });
    expect(r.getByLabelText("84968 рублей").textContent).toBe(FINAL);
    expect(r.queryByTestId("count-live")).toBeNull();
  });

  it("во время счёта читалка сразу слышит итог, живые цифры от неё скрыты", () => {
    const r = renderWithTheme(<CountUpMoney kop={8496800n} variant="display" />);
    expect(r.getByLabelText("84968 рублей")).toBeTruthy();
    const live = r.getByTestId("count-live");
    expect(live.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("ширину строки держит итог: он в разметке с первого кадра", () => {
    const r = renderWithTheme(<CountUpMoney kop={8496800n} variant="display" />);
    expect(r.getByTestId("count-final").textContent).toBe(FINAL);
  });

  it("после счёта остаётся только итог", async () => {
    const r = renderWithTheme(<CountUpMoney kop={8496800n} variant="display" />);
    await waitFor(() => expect(r.queryByTestId("count-live")).toBeNull(), { timeout: 3000 });
    expect(r.getByLabelText("84968 рублей").textContent).toBe(FINAL);
  });

  it("onDone — один раз, даже если родитель перерисовывается", () => {
    const onDone = vi.fn();
    const r = renderWithTheme(<Parent onDone={onDone} />, { initialReduceMotion: true });
    for (let i = 0; i < 3; i++) fireEvent.click(r.getByTestId("rerender"));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("главная сумма в одну строку: оба слоя ужимаются одинаково, а не переносятся", () => {
    const r = renderWithTheme(<CountUpMoney kop={8496800n} variant="display" />);
    for (const id of ["count-final", "count-live"]) {
      const layer = r.getByTestId(id);
      expect({ id, lines: propOf(layer, "numberOfLines") }).toEqual({ id, lines: 1 });
      expect(propOf(layer, "adjustsFontSizeToFit")).toBe(true);
      expect(propOf(layer, "minimumFontScale")).toBe(
        propOf(r.getByTestId("count-final"), "minimumFontScale"),
      );
    }
  });
});
