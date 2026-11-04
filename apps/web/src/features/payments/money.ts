// Сумма платежа из поля: «7 100», «7100,50», «7 100 ₽» → копейки. null — не сумма.
export function parseMoneyKop(text: string): number | null {
  const value = text.replace(/[\s  ₽]/g, "").replace(".", ",");
  const m = /^(\d{1,9})(?:,(\d{1,2}))?$/.exec(value);
  if (m === null) return null;
  const kop = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return kop > 0 ? kop : null;
}

/** 710000 → «7 100», 710050 → «7 100,50» — значение поля без знака ₽. */
export function moneyText(kop: number): string {
  const rub = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(
    Math.floor(kop / 100),
  );
  const rest = kop % 100;
  return rest === 0 ? rub : `${rub},${String(rest).padStart(2, "0")}`;
}
