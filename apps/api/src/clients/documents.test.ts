// Обработка снимков документов без базы: превью правда размыто, водяной знак
// ложится на любой снимок — маленький, вытянутый, с длинным именем магазина.
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { prepareDocument, watermark } from "./documents";

/** Снимок с крупной контрастной надписью — то, что на превью читаться не должно. */
async function documentWithText(width: number, height: number): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="100%" height="100%" fill="white"/>
    <text x="5%" y="60%" font-size="${Math.round(height / 2)}" font-family="sans-serif" fill="black">AB12</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** Сколько деталей осталось: среднее отличие соседних пикселей по яркости. */
async function detail(image: Buffer): Promise<number> {
  const { data, info } = await sharp(image).greyscale().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 1; x < info.width; x++) {
      const i = y * info.width + x;
      sum += Math.abs((data[i] as number) - (data[i - 1] as number));
    }
  }
  return sum / (info.height * (info.width - 1));
}

describe("prepareDocument", () => {
  it("превью — не больше 160 px и без читаемых деталей", async () => {
    const { full, preview } = await prepareDocument(await documentWithText(1600, 1000));
    const meta = await sharp(preview).metadata();
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBeLessThanOrEqual(160);
    // Для сравнения — чёткий снимок 160 px. Превью из 16 px глаже в 3 с лишним раза;
    // одно лишь blur по 160 px (ошибка ревью: второй resize отменял первый) — меньше чем в 2.
    const sharpPreview = await sharp(full).resize(160, 160, { fit: "inside" }).toBuffer();
    expect(await detail(preview)).toBeLessThan((await detail(sharpPreview)) / 2.5);
  });
});

describe("watermark", () => {
  const cases: Array<[number, number, string]> = [
    [300, 200, "Электроника Назрань · 09.11.2026 07:40"],
    [2000, 500, "Электроника Назрань · 09.11.2026 07:40"],
    [2000, 1500, `${"Очень длинное имя магазина ".repeat(5).slice(0, 120)} · 09.11.2026 07:40`],
    [1500, 2000, `${"Я".repeat(120)} · 09.11.2026 07:40`],
  ];
  it.each(cases)("снимок %i×%i: знак ложится, размер прежний", async (w, h, text) => {
    const full = await sharp({
      create: { width: w, height: h, channels: 3, background: { r: 240, g: 240, b: 240 } },
    })
      .webp()
      .toBuffer();
    const marked = await watermark(full, text);
    const meta = await sharp(marked).metadata();
    expect([meta.width, meta.height]).toEqual([w, h]);
    // Знак виден: однотонный снимок стал неоднотонным.
    expect(await detail(marked)).toBeGreaterThan(0);
  });
});
