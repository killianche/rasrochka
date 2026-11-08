// Кэш на телефоне магазина (D-029, цикл 13): «Сегодня» и поиск по договорам
// без сети. Хранится только то, что нужно у прилавка: номер договора, имя и
// фамилия, суммы и даты; паспорта нет вовсе, телефона в поиске — только
// последние 4 цифры (позвонить можно из «Сегодня»: там номер тем, у кого
// просрочка, как в кабинете). Кэш привязан к человеку и магазину (ключ
// userId.orgId): сотрудник двух магазинов не увидит данные одного в другом.
// Живёт OFFLINE.cacheMaxAgeHours; старше — не показываем (долги устарели).
// Выход и смена магазина стирают всё (clearAll).
import { OFFLINE } from "@rasrochka/rules";

export interface CacheStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface CacheScope {
  userId: string;
  orgId: string;
}

const PREFIX = "rasrochka.business.cache";
const INDEX = `${PREFIX}.index`;

export function createDeviceCache(storage: CacheStorage, scope: CacheScope, now = Date.now) {
  const key = (kind: string) => `${PREFIX}.${scope.userId}.${scope.orgId}.${kind}`;
  const remember = async (k: string) => {
    const list: string[] = JSON.parse((await storage.get(INDEX)) ?? "[]");
    if (!list.includes(k)) await storage.set(INDEX, JSON.stringify([...list, k]));
  };
  return {
    async save<T>(kind: string, data: T): Promise<void> {
      const k = key(kind);
      await storage.set(k, JSON.stringify({ savedAt: now(), data }));
      await remember(k);
    },
    /** Сохранённое и когда; нет или старше срока — null (старое стирается). */
    async load<T>(kind: string): Promise<{ data: T; savedAt: number } | null> {
      const raw = await storage.get(key(kind));
      if (raw === null) return null;
      try {
        const saved = JSON.parse(raw) as { data: T; savedAt: number };
        if (now() - saved.savedAt > OFFLINE.cacheMaxAgeHours * 3_600_000) {
          await storage.remove(key(kind));
          return null;
        }
        return saved;
      } catch {
        await storage.remove(key(kind));
        return null;
      }
    },
  };
}

/** Стереть кэш всех людей и магазинов на этом телефоне (выход, смена магазина). */
export async function clearDeviceCache(storage: CacheStorage): Promise<void> {
  const list: string[] = JSON.parse((await storage.get(INDEX)) ?? "[]");
  for (const k of list) await storage.remove(k);
  await storage.remove(INDEX);
}

export type DeviceCache = ReturnType<typeof createDeviceCache>;

// ---------------------------------------------------------------- что хранить

interface PersonIn {
  lastName: string;
  firstName: string;
  phone?: string | null;
  mark?: { letter: string; stop?: unknown } | null;
}

interface RowIn {
  contractId: string;
  number: string;
  client: PersonIn;
  dueKop: number;
  dueDate: string | null;
  overdueKop: number;
  overdueDays: number;
  remainingKop: number;
}

/** Строка очереди на телефоне: без паспорта и причин буквы, телефон — для «Позвонить». */
export interface DeviceRow {
  contractId: string;
  number: string;
  client: {
    lastName: string;
    firstName: string;
    phone: string | null;
    mark: { letter: string; stop: boolean } | null;
  };
  dueKop: number;
  dueDate: string | null;
  overdueKop: number;
  overdueDays: number;
  remainingKop: number;
}

export interface DeviceToday {
  date: string;
  overdue: DeviceRow[];
  dueToday: DeviceRow[];
  total: { amountKop: number; count: number };
}

const rowOf = (r: RowIn): DeviceRow => ({
  contractId: r.contractId,
  number: r.number,
  client: {
    lastName: r.client.lastName,
    firstName: r.client.firstName,
    phone: r.client.phone ?? null,
    mark: r.client.mark
      ? { letter: r.client.mark.letter, stop: Boolean(r.client.mark.stop) }
      : null,
  },
  dueKop: r.dueKop,
  dueDate: r.dueDate,
  overdueKop: r.overdueKop,
  overdueDays: r.overdueDays,
  remainingKop: r.remainingKop,
});

/** «Сегодня» для телефона: очереди и итог дня — только нужные поля. */
export function todayForDevice(t: {
  date: string;
  overdue: readonly RowIn[];
  dueToday: readonly RowIn[];
  total: { amountKop: number; count: number };
}): DeviceToday {
  return {
    date: t.date,
    overdue: t.overdue.map(rowOf),
    dueToday: t.dueToday.map(rowOf),
    total: { amountKop: t.total.amountKop, count: t.total.count },
  };
}

/** Договор для поиска без сети: телефона — только хвост. */
export interface DeviceContract {
  id: string;
  number: string;
  lastName: string;
  firstName: string;
  phoneTail: string | null;
  remainingKop: number;
  /** К оплате сейчас: просрочка или очередной платёж. */
  dueKop: number;
  overdueKop: number;
  overdueDays: number;
  nextDueDate: string | null;
}

export function contractsForDevice(
  items: readonly {
    id: string;
    number: string;
    status: string;
    client: { lastName: string; firstName: string; phone?: string | null };
    remainingKop: number;
    overdueKop: number;
    overdueDays: number;
    nextDueDate: string | null;
    nextDueKop?: number | null;
  }[],
): DeviceContract[] {
  return items
    .filter((c) => c.status === "active")
    .map((c) => ({
      id: c.id,
      number: c.number,
      lastName: c.client.lastName,
      firstName: c.client.firstName,
      phoneTail: c.client.phone ? c.client.phone.replace(/\D/g, "").slice(-4) : null,
      remainingKop: c.remainingKop,
      dueKop: c.overdueKop > 0 ? c.overdueKop : (c.nextDueKop ?? 0),
      overdueKop: c.overdueKop,
      overdueDays: c.overdueDays,
      nextDueDate: c.nextDueDate,
    }));
}

const fold = (s: string) => s.toLocaleLowerCase("ru-RU").replaceAll("ё", "е").trim();

/**
 * Поиск у прилавка без сети: по номеру договора («8» → А-000008), фамилии или
 * имени (с начала слова, ё = е) и последним цифрам телефона (3–4 цифры).
 */
export function searchContracts(list: readonly DeviceContract[], query: string): DeviceContract[] {
  const q = fold(query);
  if (q === "") return [...list];
  const digits = q.replace(/\D/g, "");
  return list.filter((c) => {
    if (digits.length > 0 && digits.length === q.replace(/[\s-]/g, "").length) {
      const own = c.number.replace(/\D/g, "");
      // «8» — это А-000008, а не А-000018; от трёх цифр — часть номера или хвост телефона.
      const byNumber = digits.length < 3 ? Number(own) === Number(digits) : own.includes(digits);
      return (
        byNumber || (digits.length >= 3 && c.phoneTail !== null && c.phoneTail.endsWith(digits))
      );
    }
    const words = `${fold(c.lastName)} ${fold(c.firstName)} ${fold(c.number)}`.split(/\s+/);
    return q.split(/\s+/).every((part) => words.some((w) => w.startsWith(part)));
  });
}
