import { colors } from "@rasrochka/tokens";
import { fireEvent, render } from "@testing-library/react";
import { Pressable, Text, View } from "react-native";
import { describe, expect, it } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { useLargeTextLayout, useTheme } from "./ThemeProvider";

function Probe() {
  const t = useTheme();
  return (
    <View>
      <Text testID="probe">
        {[t.mode, t.scheme, t.colors.canvas, t.colors.brand, t.textScale, t.reduceMotion].join("|")}
      </Text>
      <Pressable testID="tetrad" onPress={() => t.setMode("tetrad")} />
      <Pressable testID="nebo" onPress={() => t.setMode("nebo")} />
      <Pressable testID="large" onPress={() => t.setLargeText(!t.largeText)} />
      <Pressable testID="calm" onPress={() => t.setForceReduceMotion(!t.forceReduceMotion)} />
    </View>
  );
}

/** Ожидаемая строка пробы: значения — из токенов, а не литералы (D-098 сменил палитру). */
const probe = (mode: string, scheme: "nebo" | "tetrad", scale = 1, calm = false) =>
  [mode, scheme, colors[scheme].canvas, colors[scheme].brand, scale, calm].join("|");

function Layout() {
  return <Text testID="layout">{String(useLargeTextLayout())}</Text>;
}

describe("ThemeProvider", () => {
  it("по умолчанию — «Небо»", () => {
    const r = renderWithTheme(<Probe />);
    expect(r.getByTestId("probe").textContent).toBe(probe("nebo", "nebo"));
  });

  it("переключатель меняет «Небо» на «Тетрадь» и обратно", () => {
    const r = renderWithTheme(<Probe />);
    fireEvent.click(r.getByTestId("tetrad"));
    expect(r.getByTestId("probe").textContent).toBe(probe("tetrad", "tetrad"));
    fireEvent.click(r.getByTestId("nebo"));
    expect(r.getByTestId("probe").textContent).toBe(probe("nebo", "nebo"));
  });

  it("начальная тема задаётся снаружи", () => {
    const r = renderWithTheme(<Probe />, { initialMode: "tetrad" });
    expect(r.getByTestId("probe").textContent).toBe(probe("tetrad", "tetrad"));
  });

  it("dev-переключатели: крупный шрифт ×2 и уменьшение движения", () => {
    const r = renderWithTheme(<Probe />);
    fireEvent.click(r.getByTestId("large"));
    fireEvent.click(r.getByTestId("calm"));
    expect(r.getByTestId("probe").textContent).toBe(probe("nebo", "nebo", 2, true));
  });

  it("раскладка для крупного шрифта включается от множителя 1,3", () => {
    expect(renderWithTheme(<Layout />).getByTestId("layout").textContent).toBe("false");
  });

  it("крупный шрифт галереи включает раскладку для крупного шрифта", () => {
    const r = renderWithTheme(<Layout />, { initialLargeText: true });
    expect(r.getByTestId("layout").textContent).toBe("true");
  });

  it("без провайдера — понятная ошибка", () => {
    expect(() => render(<Probe />)).toThrow(/ThemeProvider/);
  });
});
