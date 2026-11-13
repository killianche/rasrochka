// Пример тетради для владельца и демо (E2.5): deploy/demo/samples/import-sample.xlsx.
//   pnpm --filter @rasrochka/api exec tsx scripts/client-import-sample.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { businessToday } from "@rasrochka/rules";
import { sampleBook } from "../src/client-import/sample";

const out = join(import.meta.dirname, "../../../deploy/demo/samples/import-sample.xlsx");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, sampleBook(businessToday()));
console.log(`образец: ${out}`);
