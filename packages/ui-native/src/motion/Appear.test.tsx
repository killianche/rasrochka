import { waitFor } from "@testing-library/react";
import { Text } from "react-native";
import { describe, expect, it } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { Appear } from "./Appear";

const opacityOf = (el: HTMLElement) => getComputedStyle(el).opacity;

describe("Appear", () => {
  it("при уменьшении движения блок сразу в конечном виде", () => {
    const r = renderWithTheme(
      <Appear index={2}>
        <Text>Мои рассрочки</Text>
      </Appear>,
      { initialReduceMotion: true },
    );
    const box = r.getByTestId("appear");
    expect(opacityOf(box)).toBe("1");
    expect(box.style.transform).not.toContain("12px");
  });

  it("без уменьшения движения появляется из прозрачности и приходит к 1", async () => {
    const r = renderWithTheme(
      <Appear index={0}>
        <Text>Мои рассрочки</Text>
      </Appear>,
    );
    const box = r.getByTestId("appear");
    expect(opacityOf(box)).toBe("0");
    await waitFor(() => expect(opacityOf(box)).toBe("1"), { timeout: 2000 });
  });
});
