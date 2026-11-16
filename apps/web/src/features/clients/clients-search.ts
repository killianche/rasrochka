// Адрес «Покупателей»: ?find=pay — пришли из «Принять платёж» (разбор «Сейфа» 5б):
// поле поиска в фокусе, найденный человек — карточка с «Принять».

export interface ClientsSearch {
  find?: "pay";
}

export function validateClientsSearch(raw: Record<string, unknown>): ClientsSearch {
  return raw.find === "pay" ? { find: "pay" } : {};
}
