// Компоненты приложения покупателя (E1.6): карточка-итог, плашка просрочки,
// реквизит с «Скопировать» — роли и подписи для диктора, нажатия.
import { act, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "../components/Button";
import { renderWithTheme } from "../testing/renderWithTheme";
import { CopyField } from "./CopyField";
import { NoticePlate } from "./NoticePlate";
import { OverduePlate } from "./OverduePlate";
import { SummaryCard } from "./SummaryCard";

describe("SummaryCard", () => {
  it("остаток читается целиком, ближайший платёж — кнопка к «Как оплатить»", () => {
    const onPress = vi.fn();
    const r = renderWithTheme(
      <SummaryCard
        label="Осталось"
        remainingKop={3536800n}
        next={{
          label: "Ближайший платёж",
          text: "5 декабря · 7 100 ₽",
          store: "Электроника Назрань",
          onPress,
        }}
        pending="На проверке у магазина: 7 100 ₽"
      />,
      { initialReduceMotion: true },
    );
    expect(r.getByLabelText(/^Осталось: 35368 рублей/)).toBeTruthy();
    // Имя кнопки начинается с видимого текста (WCAG 2.5.3, цикл 12).
    fireEvent.click(
      r.getByRole("button", {
        name: /^Ближайший платёж: 5 декабря · 7 100 ₽, Электроника Назрань/,
      }),
    );
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(r.getByText("На проверке у магазина: 7 100 ₽")).toBeTruthy();
  });

  it("платить нечего — подпись вместо кнопки", () => {
    const r = renderWithTheme(
      <SummaryCard label="Осталось" remainingKop={0n} note="Все рассрочки оплачены" />,
      {
        initialReduceMotion: true,
      },
    );
    expect(r.queryByRole("button")).toBeNull();
    expect(r.getByText("Все рассрочки оплачены")).toBeTruthy();
  });
});

describe("OverduePlate", () => {
  it("заголовок просрочки — заголовок для диктора, «Сумма долга не изменится» видно", () => {
    const r = renderWithTheme(
      <OverduePlate
        title="Просрочка 7 100 ₽ · 3 дня"
        calm="Сумма долга не изменится"
        text="Оплатите, как сможете."
      />,
    );
    expect(r.getByRole("heading", { name: "Просрочка 7 100 ₽ · 3 дня" })).toBeTruthy();
    expect(r.getByText("Сумма долга не изменится")).toBeTruthy();
  });
});

describe("CopyField", () => {
  it("«Скопировать» отдаёт значение и на время говорит «Скопировано»", async () => {
    vi.useFakeTimers();
    const onCopy = vi.fn();
    const r = renderWithTheme(
      <CopyField
        label="По номеру телефона (СБП)"
        value="+79280000001"
        copyTitle="Скопировать"
        copiedTitle="Скопировано"
        copyAccessibilityLabel="Скопировать: номер для перевода"
        onCopy={onCopy}
      />,
    );
    await act(async () => {
      fireEvent.click(r.getByRole("button", { name: "Скопировать" }));
    });
    expect(onCopy).toHaveBeenCalledWith("+79280000001");
    expect(r.getByRole("button", { name: "Скопировано" })).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(2100);
    });
    expect(r.getByRole("button", { name: "Скопировать" })).toBeTruthy();
    vi.useRealTimers();
  });
});

describe("NoticePlate", () => {
  it("заголовок — заголовок для диктора, текст и кнопка внутри", () => {
    const onPress = vi.fn();
    const r = renderWithTheme(
      <NoticePlate title="Ждёт вашего подтверждения" text="Проверьте условия.">
        <Button title="Посмотреть" onPress={onPress} />
      </NoticePlate>,
    );
    expect(r.getByRole("heading", { name: "Ждёт вашего подтверждения" })).toBeTruthy();
    expect(r.getByText("Проверьте условия.")).toBeTruthy();
    fireEvent.click(r.getByRole("button", { name: "Посмотреть" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("danger — без текста тоже", () => {
    const r = renderWithTheme(<NoticePlate tone="danger" title="Вы сообщили: это не я" />);
    expect(r.getByRole("heading", { name: "Вы сообщили: это не я" })).toBeTruthy();
  });
});
