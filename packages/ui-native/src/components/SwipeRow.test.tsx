import { fireEvent, waitFor } from "@testing-library/react";
import { Pressable, Text } from "react-native";
import { describe, expect, it, vi } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { drag } from "../testing/swipe";
import { Archive, Trash } from "./icons";
import { SwipeRow } from "./SwipeRow";

const actions = (onArchive = vi.fn(), onDelete = vi.fn()) => [
  { label: "В архив", icon: Archive, color: "mute" as const, onPress: onArchive },
  { label: "Удалить", icon: Trash, color: "dangerInk" as const, onPress: onDelete },
];

describe("SwipeRow", () => {
  it("свайп влево открывает кнопки; нажатие — действие и закрытие", () => {
    const onArchive = vi.fn();
    const r = renderWithTheme(
      <SwipeRow actions={actions(onArchive)}>
        <Text>Холодильник</Text>
      </SwipeRow>,
    );
    expect(r.queryByTestId("swipe-В архив")).toBeNull();
    drag(r.getByText("Холодильник"), -200);
    fireEvent.click(r.getByTestId("swipe-В архив"));
    expect(onArchive).toHaveBeenCalledTimes(1);
  });

  it("клик мыши сразу после свайпа не открывает карточку; обычный клик — открывает", () => {
    const open = vi.fn();
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000);
    const r = renderWithTheme(
      <SwipeRow actions={actions()}>
        <Pressable onPress={open}>
          <Text>Холодильник</Text>
        </Pressable>
      </SwipeRow>,
    );
    drag(r.getByText("Холодильник"), -200);
    fireEvent.click(r.getByText("Холодильник"));
    expect(open).not.toHaveBeenCalled();
    now.mockReturnValue(5_000);
    fireEvent.click(r.getByText("Холодильник"));
    expect(open).toHaveBeenCalledTimes(1);
    now.mockRestore();
  });

  it("тап по открытой карточке закрывает её, а не открывает товар", async () => {
    const open = vi.fn();
    const r = renderWithTheme(
      <SwipeRow actions={actions()}>
        <Pressable onPress={open}>
          <Text>Холодильник</Text>
        </Pressable>
      </SwipeRow>,
    );
    drag(r.getByText("Холодильник"), -200);
    expect(r.getByTestId("swipe-В архив")).toBeTruthy();
    drag(r.getByText("Холодильник"), 0);
    fireEvent.click(r.getByText("Холодильник"));
    expect(open).not.toHaveBeenCalled();
    await waitFor(() => expect(r.queryByTestId("swipe-В архив")).toBeNull());
  });

  it("кнопки скрыты от диктора и Tab: дубль действий из «⋯»", () => {
    const r = renderWithTheme(
      <SwipeRow actions={actions()}>
        <Text>Холодильник</Text>
      </SwipeRow>,
    );
    drag(r.getByText("Холодильник"), -200);
    const button = r.getByTestId("swipe-Удалить");
    expect(button.closest("[aria-hidden='true']")).not.toBeNull();
    expect(button.getAttribute("tabindex")).not.toBe("0");
  });

  it("прокрутка вверх-вниз — не свайп; без действий — просто карточка", () => {
    const r = renderWithTheme(
      <SwipeRow actions={actions()}>
        <Text>Холодильник</Text>
      </SwipeRow>,
    );
    drag(r.getByText("Холодильник"), -20, -200);
    expect(r.queryByTestId("swipe-В архив")).toBeNull();
    r.unmount();
    const bare = renderWithTheme(
      <SwipeRow actions={[]}>
        <Text>Диван</Text>
      </SwipeRow>,
    );
    drag(bare.getByText("Диван"), -200);
    expect(bare.queryByTestId("swipe-В архив")).toBeNull();
  });
});
