// Общие типы графика платежей. Суммы — копейки (bigint).

/** Строка графика: плановый платёж и сколько по нему уже оплачено. */
export interface InstallmentRow {
  seq: number;
  /** Дата платежа, YYYY-MM-DD. */
  due: string;
  amount: bigint;
  paid: bigint;
  /** Списано магазином (скидка, прощение, возврат, D-083); нет — 0. Не уменьшается. */
  waived?: bigint;
}

/** Часть платежа, легшая на строку графика. */
export interface Allocation {
  seq: number;
  amount: bigint;
}

/** Порядок разнесения: по датам (FIFO) или «с конца графика» (D-020). */
export type AllocationOrder = "fifo" | "from_end";
