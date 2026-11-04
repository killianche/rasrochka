// Таймеры systemd демо и прода из шаблонов deploy/*/systemd/*.timer: пояс и
// время — из BUSINESS_TIME (packages/rules), чтобы пояс жил в одном месте.
//   pnpm --filter @rasrochka/api exec tsx scripts/render-timers.ts <папка шаблонов> <куда>
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BUSINESS_TIME } from "@rasrochka/rules";

const [from, to] = process.argv.slice(2);
if (!from || !to) throw new Error("нужно: <папка шаблонов> <куда>");
mkdirSync(to, { recursive: true });
for (const name of readdirSync(from).filter((f) => f.endsWith(".timer"))) {
  const text = readFileSync(join(from, name), "utf8")
    .replaceAll("@BUSINESS_TZ@", BUSINESS_TIME.timeZone)
    .replaceAll("@OVERDUE_AT@", BUSINESS_TIME.overdueRecalcAt)
    .replaceAll("@DEMO_RESET_AT@", BUSINESS_TIME.demoResetAt);
  if (text.includes("@")) throw new Error(`${name}: остался неизвестный шаблон`);
  writeFileSync(join(to, name), text);
  console.log(`${name}: ${/^On[A-Za-z]+=.*/m.exec(text)?.[0]}`);
}
