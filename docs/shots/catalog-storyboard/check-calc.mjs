// Сверка расчёта макета каталога с эталоном: node docs/shots/catalog-storyboard/check-calc.mjs
import { quote as ref } from "../../spec/installments.reference.mjs";
import { MAIN, q } from "../../prototype/catalog/assets/calc.js";

const cases = [
  [45990, 6, 10000],
  [45990, 12, null],
  [45990, 3, null],
  [120000, 12, 24000],
  [3000, 10, null],
  [89990, 10, null],
];
let bad = 0;
for (const [p, n, d] of cases) {
  const mine = q(MAIN, p, n, d);
  const theirs = ref({ ...MAIN, mode: "table", price: p * 100, down: mine.down, termMonths: n });
  const same = ["markup", "total", "regular", "last", "remaining"].every((k) => mine[k] === theirs[k]);
  if (!same) bad++;
  console.log(same ? "совпадает" : "РАСХОЖДЕНИЕ", p, n, "взнос", mine.down / 100, "→", mine.regular / 100, "×", n - 1, "+", mine.last / 100, "наценка", mine.markup / 100, "итого", mine.total / 100);
}
process.exit(bad ? 1 : 0);
