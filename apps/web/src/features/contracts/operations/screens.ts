// Экраны операций над договором (E1.9): адрес /contracts/:id/change/:screen.
// Отдельным модулем — роутер и меню «Ещё» не тянут страницу операции (она
// грузится лениво). Возврат — один экран на «весь товар» и «уменьшить цену».
// Нового графика нет (D-097).
import type { OrgAction } from "@rasrochka/rules";
import { OPERATION_ACTION } from "@rasrochka/rules";

export const OPERATION_SCREENS = ["early_payoff", "return", "forgive"] as const;
export type OperationScreen = (typeof OPERATION_SCREENS)[number];

/** Право экрана — из правил (packages/rules, OPERATION_ACTION). */
export const SCREEN_ACTION: Record<OperationScreen, OrgAction> = {
  early_payoff: OPERATION_ACTION.early_payoff,
  return: OPERATION_ACTION.return_full,
  forgive: OPERATION_ACTION.forgive,
};
