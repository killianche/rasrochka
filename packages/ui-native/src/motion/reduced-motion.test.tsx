// Поведенческий контракт 09 §6: при уменьшении движения каждый анимированный
// компонент сразу в конечном виде; без него — действительно анимируется.
// Новый анимированный компонент обязан быть импортирован и проверен здесь
// (это проверяет contracts.test.ts: в jsdom у import.meta.url нет пути к файлу).

import { fireEvent, waitFor } from "@testing-library/react";
import { Text } from "react-native";
import { describe, expect, it } from "vitest";
import { Details } from "../components/Details";
import { Sheet } from "../components/Sheet";
import { Skeleton } from "../components/Skeleton";
import { StatusPill } from "../components/StatusPill";
import { SuccessScreen } from "../components/SuccessScreen";
import { CountUpMoney } from "../rasrochka/CountUpMoney";
import { ProgressLine } from "../rasrochka/ProgressLine";
import { renderWithTheme } from "../testing/renderWithTheme";
import { Appear } from "./Appear";
import { Float } from "./Float";
import { PressableScale } from "./PressableScale";

const calm = { initialReduceMotion: true };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("уменьшение движения: сразу конечный вид", () => {
  it("Appear: блок виден без сдвига", () => {
    const r = renderWithTheme(
      <Appear index={3}>
        <Text>Блок</Text>
      </Appear>,
      calm,
    );
    expect(getComputedStyle(r.getByTestId("appear")).opacity).toBe("1");
  });

  it("SuccessScreen: картинка сразу видна; без уменьшения — проявляется из 0", () => {
    const calmScreen = renderWithTheme(<SuccessScreen title="Готово" onDone={() => {}} />, calm);
    expect(getComputedStyle(calmScreen.getByTestId("success-art")).opacity).toBe("1");
    calmScreen.unmount();
    const moving = renderWithTheme(<SuccessScreen title="Готово" onDone={() => {}} />);
    expect(getComputedStyle(moving.getByTestId("success-art")).opacity).toBe("0");
    moving.unmount();
  });

  it("Float: картинка стоит на месте; без уменьшения — парит", async () => {
    const still = renderWithTheme(
      <Float>
        <Text>Картинка</Text>
      </Float>,
      calm,
    );
    await sleep(600);
    expect(getComputedStyle(still.getByTestId("float")).transform).toMatch(
      /^(none|)$|translateY\(0(px)?\)|-0/,
    );
    still.unmount();
    const moving = renderWithTheme(
      <Float>
        <Text>Картинка</Text>
      </Float>,
    );
    await waitFor(
      () =>
        expect(getComputedStyle(moving.getByTestId("float")).transform).toMatch(
          /translateY\(-[0-9.]*[1-9]/,
        ),
      { timeout: 2000 },
    );
    moving.unmount();
  });

  it("Details: содержимое сразу видно при раскрытии", () => {
    const r = renderWithTheme(
      <Details>
        <Text>Внутри</Text>
      </Details>,
      calm,
    );
    expect(r.queryByText("Внутри")).toBeNull();
    fireEvent.click(r.getByRole("button"));
    expect(r.getByText("Внутри")).toBeTruthy();
  });

  it("StatusPill: при смене статуса — сразу новый вид", () => {
    const r = renderWithTheme(<StatusPill status="next" />, calm);
    r.rerender(<StatusPill status="paid" />);
    expect(r.getByTestId("status-paid").textContent).toBe("Оплачен");
  });

  it("CountUpMoney: итог без счёта", () => {
    const r = renderWithTheme(<CountUpMoney kop={710000n} />, calm);
    expect(r.queryByTestId("count-live")).toBeNull();
  });

  it("ProgressLine: заливка сразу на доле оплаченного; без уменьшения — растёт из 0", () => {
    const calmBar = renderWithTheme(<ProgressLine paidKop={1n} totalKop={3n} />, calm);
    expect(calmBar.getByTestId("progress-fill").style.transform).toContain("scaleX(1)");
    calmBar.unmount();
    const moving = renderWithTheme(<ProgressLine paidKop={1n} totalKop={3n} delay={5000} />);
    expect(moving.getByTestId("progress-fill").style.transform).toContain("scaleX(0)");
    moving.unmount();
  });

  it("Sheet: панель на месте и затемнение сразу; без уменьшения — выезжает снизу", () => {
    const calmSheet = renderWithTheme(
      <Sheet visible title="Сообщить об оплате" onClose={() => {}}>
        <Text>Содержимое</Text>
      </Sheet>,
      calm,
    );
    expect(calmSheet.getByTestId("sheet-panel").style.transform).toContain("translateY(0px)");
    expect(getComputedStyle(calmSheet.getByTestId("sheet-scrim")).opacity).toBe("1");
    calmSheet.unmount();
    const moving = renderWithTheme(
      <Sheet visible title="Сообщить об оплате" onClose={() => {}}>
        <Text>Содержимое</Text>
      </Sheet>,
    );
    expect(moving.getByTestId("sheet-panel").style.transform).not.toContain("translateY(0px)");
    moving.unmount();
  });

  it("PressableScale: при нажатии нет сжатия; без уменьшения — сжатие до 0,97 и обратно", async () => {
    const face = (pressed: boolean) => ({ opacity: pressed ? 0.5 : 1 });
    const calmPress = renderWithTheme(
      <PressableScale role="button" aria-label="Кнопка" faceStyle={face} faceTestID="face">
        <Text>Кнопка</Text>
      </PressableScale>,
      calm,
    );
    fireEvent.mouseDown(calmPress.getByRole("button"), { button: 0, buttons: 1 });
    await sleep(300);
    expect(calmPress.getByTestId("face").style.transform ?? "").not.toContain("0.97");
    fireEvent.mouseUp(calmPress.getByRole("button"), { button: 0 });
    calmPress.unmount();

    const moving = renderWithTheme(
      <PressableScale role="button" aria-label="Кнопка" faceStyle={face} faceTestID="face">
        <Text>Кнопка</Text>
      </PressableScale>,
    );
    fireEvent.mouseDown(moving.getByRole("button"), { button: 0, buttons: 1 });
    await waitFor(() =>
      expect(moving.getByTestId("face").style.transform).toContain("scale(0.97)"),
    );
    fireEvent.mouseUp(moving.getByRole("button"), { button: 0 });
    await waitFor(() => expect(moving.getByTestId("face").style.transform).toContain("scale(1)"));
    moving.unmount();
  });

  it("Skeleton: стоит на месте; без уменьшения — «дышит» прозрачностью", async () => {
    const calmSkeleton = renderWithTheme(<Skeleton width={100} height={16} testID="sk" />, calm);
    await sleep(300);
    expect(getComputedStyle(calmSkeleton.getByTestId("sk")).opacity).toBe("1");
    calmSkeleton.unmount();
    const moving = renderWithTheme(<Skeleton width={100} height={16} testID="sk" />);
    await waitFor(() =>
      expect(Number(getComputedStyle(moving.getByTestId("sk")).opacity)).toBeLessThan(1),
    );
    moving.unmount();
  });
});
