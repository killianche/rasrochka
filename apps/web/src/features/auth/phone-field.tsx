// Поле телефона (09 §7.2 PhoneInput): маска +7 (928) 123-45-67, вставка из
// буфера в любом формате. Значение — 10 национальных цифр.
import type * as React from "react";
import { Input } from "@/components/ui/field";
import { formatPhone, parsePhoneInput } from "@/lib/phone";

type InputProps = Omit<React.ComponentProps<"input">, "value" | "onChange" | "type">;

export function PhoneField({
  value,
  onValueChange,
  ...props
}: InputProps & { value: string; onValueChange: (national: string) => void }) {
  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    let next = parsePhoneInput(event.target.value);
    // Стёрли скобку, пробел или дефис — цифр не убавилось: стираем цифру перед ними.
    const inputType = (event.nativeEvent as InputEvent).inputType;
    if (inputType === "deleteContentBackward" && next === value) next = value.slice(0, -1);
    onValueChange(next);
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    // Вставку разбираем отдельно, иначе она смешается с уже набранным «+7 (».
    event.preventDefault();
    onValueChange(parsePhoneInput(event.clipboardData.getData("text/plain")));
  };

  return (
    <Input
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      placeholder="+7 (928) 123-45-67"
      className="tabular"
      value={formatPhone(value)}
      onChange={handleChange}
      onPaste={handlePaste}
      {...props}
    />
  );
}
