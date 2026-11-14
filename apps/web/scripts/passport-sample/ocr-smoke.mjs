// Распознать картинку тем же движком и моделью, что и кабинет (tesseract.js +
// rus best_int), и показать текст — ручная проверка качества (D-136).
//   node apps/web/scripts/passport-sample/ocr-smoke.mjs /tmp/passport-sample.png [угол]
// Угол — 90 или 270: повернуть картинку перед разбором (номер на кромке).
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(join(WEB, "package.json"));
const { createWorker } = require("tesseract.js");
const langPath = join(
  dirname(require.resolve("@tesseract.js-data/rus/package.json")),
  "4.0.0_best_int",
);

const file = process.argv[2] ?? "/tmp/passport-sample.png";
const angle = Number(process.argv[3] ?? 0);
const worker = await createWorker("rus", 1, {
  langPath,
  cachePath: mkdtempSync(join(tmpdir(), "ocr-")),
});
try {
  const started = Date.now();
  const { data } = await worker.recognize(
    file,
    angle ? { rotateRadians: (angle * Math.PI) / 180 } : {},
  );
  console.log(data.text);
  console.error(`— ${Date.now() - started} мс, уверенность ${Math.round(data.confidence)}`);
} finally {
  await worker.terminate();
}
