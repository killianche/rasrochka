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
   * Можно принимать оплаты клиентов и сторнировать
   * (E1.5, D-076). Приостановленный — да: деньги, которые клиент принёс,
   * должны попасть в учёт, иначе у клиента ложная просрочка. Новых договоров
   * у него нет (write: false). Передумали — строка suspended ниже.
   */
  paymentsRecord: boolean;
  /**
   * Открыть паспорт клиента целиком: только проверенному работающему магазину
   * (ревью E1.3, В-2) — на проверке, отклонённый и приостановленный не открывают.
   */
  passportReveal: boolean;
  /**
   * Запрашивать и смотреть историю клиента на платформе (E2.1, D-116): только
   * проверенному работающему магазину (05 §7 «до проверки — не может»).
   */
  history: boolean;
}

export const ORG_STATUS_RULES = {
  pending: {
    read: true,
    write: true,
    lookup: true,
    photoByPhone: true,
    paymentsRecord: true,
    passportReveal: false,
    history: false,
  },
  active: {
    read: true,
    write: true,
    lookup: true,
    photoByPhone: true,
    paymentsRecord: true,
    passportReveal: true,
    history: true,
  },
  suspended: {
    read: true,
    write: false,
    lookup: false,
    photoByPhone: false,
    paymentsRecord: true,
    passportReveal: false,
    history: false,
  },
  blocked: {
    read: false,
    write: false,
    lookup: false,
    photoByPhone: false,
    paymentsRecord: false,
    passportReveal: false,
    history: false,
  },
  rejected: {
    read: true,
    write: false,
    lookup: false,
    photoByPhone: false,
    paymentsRecord: false,
    passportReveal: false,
    history: false,
  },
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
