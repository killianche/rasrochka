// Слова журнала (цикл 11, угол Б, Б-3): каждый код действия, который пишут
// миграции и API в audit_log, имеет подпись в t.domain.auditAction — журнал
// админки и магазина не показывает «admin.person_search» кодом.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ADMIN_ORG_ACTIONS } from "@rasrochka/contracts";
import { t } from "@rasrochka/texts";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "../../..");

function files(dir: string, ext: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? files(join(dir, e.name), ext)
      : e.name.endsWith(ext)
        ? [join(dir, e.name)]
        : [],
  );
}

/** Коды из `insert into [public.]audit_log … values (…, 'код', …)` — до конца выражения. */
function writtenCodes(): Set<string> {
  const out = new Set<string>();
  const sources = [
    ...files(join(ROOT, "db/migrations"), ".sql"),
    ...files(join(ROOT, "apps/api/src"), ".ts"),
  ];
  for (const f of sources) {
    const text = readFileSync(f, "utf8");
    for (const m of text.matchAll(/insert into (?:public\.)?audit_log[\s\S]{0,400}?(?:;|`\))/g)) {
      for (const c of m[0].matchAll(/'([a-z_]+\.[a-z_]+)'/g)) out.add(c[1] as string);
    }
  }
  // 'org.' || p_action — действия проверки магазина (review_org).
  for (const action of ADMIN_ORG_ACTIONS) out.add(`org.${action}`);
  return out;
}

describe("слова журнала аудита", () => {
  it("у каждого кода, который пишется в audit_log, есть подпись", () => {
    const codes = writtenCodes();
    expect(codes.size).toBeGreaterThan(20);
    const missing = [...codes].filter((c) => !(c in t.domain.auditAction)).sort();
    expect(missing).toEqual([]);
  });
});
