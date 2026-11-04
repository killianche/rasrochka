// Что можно магазину в каждом статусе (D-070). Одна таблица на базу и веб:
// база читает её через app_rule('orgStatus') в app_org_open(), app_org_writable()
// и функциях поиска людей и фото по ссылке; веб — через orgCan().
import type { OrgStatus } from "./roles";

export interface OrgStatusRule {
  /** Сотрудники видят данные магазина. */
  read: boolean;
  /** Можно менять: товары, условия, клиентов. */
  write: boolean;
  /** Можно искать людей и заводить клиентов (D-072). */
  lookup: boolean;
  /** Работает «снять телефоном» по QR (D-059). */
  photoByPhone: boolean;
  /**
   * Можно отмечать оплаты клиентов. Приём платежей появится в E1.5: тогда
   * этот признак проверят маршрут и политика платежей. Вопрос владельцу
   * «отмечать ли оплаты приостановленному» — строка suspended ниже.
   */
  paymentsRecord: boolean;
}

export const ORG_STATUS_RULES = {
  pending: { read: true, write: true, lookup: true, photoByPhone: true, paymentsRecord: true },
  active: { read: true, write: true, lookup: true, photoByPhone: true, paymentsRecord: true },
  suspended: {
    read: true,
    write: false,
    lookup: false,
    photoByPhone: false,
    paymentsRecord: false,
  },
  blocked: { read: false, write: false, lookup: false, photoByPhone: false, paymentsRecord: false },
  rejected: { read: true, write: false, lookup: false, photoByPhone: false, paymentsRecord: false },
} as const satisfies Record<OrgStatus, OrgStatusRule>;

export type OrgCapability = keyof OrgStatusRule;

/** Можно ли магазину в этом статусе; неизвестный статус — нельзя. */
export function orgCan(status: OrgStatus | null | undefined, capability: OrgCapability): boolean {
  return status != null && (ORG_STATUS_RULES[status]?.[capability] ?? false);
}

/** Статусы, в которых возможность есть (для SQL и подсказок). */
export function statusesWith(capability: OrgCapability): OrgStatus[] {
  return (Object.keys(ORG_STATUS_RULES) as OrgStatus[]).filter(
    (s) => ORG_STATUS_RULES[s][capability],
  );
}
