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
      <Pressable testID="dark" onPress={() => t.setMode("dark")} />
      <Pressable testID="light" onPress={() => t.setMode("light")} />
      <Pressable testID="system" onPress={() => t.setMode("system")} />
      <Pressable testID="large" onPress={() => t.setLargeText(!t.largeText)} />
      <Pressable testID="calm" onPress={() => t.setForceReduceMotion(!t.forceReduceMotion)} />
    </View>
  );
}

/** Ожидаемая строка пробы: значения — из токенов, а не литералы (D-098 сменил палитру). */
const probe = (mode: string, scheme: "light" | "dark", scale = 1, calm = false) =>
  [mode, scheme, colors[scheme].canvas, colors[scheme].brand, scale, calm].join("|");

function Layout() {
  return <Text testID="layout">{String(useLargeTextLayout())}</Text>;
}

describe("ThemeProvider", () => {
  it("по умолчанию как в системе (в jsdom система светлая)", () => {
    const r = renderWithTheme(<Probe />);
    expect(r.getByTestId("probe").textContent).toBe(probe("system", "light"));
  });

  it("ручной режим переключает значения токенов", () => {
    const r = renderWithTheme(<Probe />);
    fireEvent.click(r.getByTestId("dark"));
    expect(r.getByTestId("probe").textContent).toBe(probe("dark", "dark"));
    fireEvent.click(r.getByTestId("light"));
    expect(r.getByTestId("probe").textContent).toBe(probe("light", "light"));
    fireEvent.click(r.getByTestId("system"));
    expect(r.getByTestId("probe").textContent).toBe(probe("system", "light"));
  });

  it("начальный режим задаётся снаружи", () => {
    const r = renderWithTheme(<Probe />, { initialMode: "dark" });
    expect(r.getByTestId("probe").textContent).toBe(probe("dark", "dark"));
  });

  it("dev-переключатели: крупный шрифт ×2 и уменьшение движения", () => {
    const r = renderWithTheme(<Probe />);
    fireEvent.click(r.getByTestId("large"));
    fireEvent.click(r.getByTestId("calm"));
    expect(r.getByTestId("probe").textContent).toBe(probe("system", "light", 2, true));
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
