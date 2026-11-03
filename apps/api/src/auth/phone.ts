// Телефон для входа: только мобильные номера РФ +79XXXXXXXXX (docs/10 §7) —
// в той же форме, что users.phone в базе. Ввод бывает любым: 8 928 …, +7 (928) …
const MOBILE_RU = /^9\d{9}$/;

/** Каноническая форма +79XXXXXXXXX или null, если это не мобильный номер РФ. */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");
  let national: string;
  if (trimmed.startsWith("+")) {
    // С плюсом — только +7: «+9280000001» — это не Россия, а чужой код страны.
    if (digits.length !== 11 || !digits.startsWith("7")) return null;
    national = digits.slice(1);
  } else if (digits.length === 11 && (digits.startsWith("7") || digits.startsWith("8"))) {
    national = digits.slice(1);
  } else if (digits.length === 10) {
    national = digits;
  } else {
    return null;
  }
  return MOBILE_RU.test(national) ? `+7${national}` : null;
}

/** Последние цифры для логов: номер целиком в лог не пишем. */
export function phoneTail(phone: string): string {
  return phone.slice(-2);
}
