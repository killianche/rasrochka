// Фото к товарам по именам файлов и чтение ZIP в браузере.
import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { isPhotoName, lookupKeys, matchPhotos, skuCandidates } from "./photo-names";
import { readZipEntry, zipEntries } from "./zip";

describe("имена файлов → артикулы", () => {
  it("SKU.jpg — главное, SKU_2 и SKU-3 — следующие, папка — артикул", () => {
    expect(skuCandidates("SM-A556.jpg")).toEqual([{ sku: "SM-A556", order: 1 }]);
    expect(skuCandidates("Фото/SM-A556_2.JPG")).toEqual([
      { sku: "SM-A556_2", order: 1 },
      { sku: "SM-A556", order: 2 },
      { sku: "Фото", order: 2 },
    ]);
    expect(skuCandidates("ATL-4625/3.jpg").at(-1)).toEqual({ sku: "ATL-4625", order: 3 });
  });

  it("служебные файлы и не фото — мимо", () => {
    expect(isPhotoName("a.jpg")).toBe(true);
    expect(isPhotoName("__MACOSX/._a.jpg")).toBe(false);
    expect(isPhotoName("опись.xlsx")).toBe(false);
    expect(isPhotoName("a.heic")).toBe(false);
  });

  it("сопоставление: точный артикул важнее «_2»; без учёта регистра; ненайденные — отдельно", () => {
    const photos = [
      "sm-a556.jpg",
      "SM-A556_2.jpg",
      "ATL-25.jpg",
      "нет-такого.jpg",
      "ATL/1.jpg",
    ].map((path) => ({ path }));
    expect(lookupKeys(photos.map((p) => p.path))).toContain("SM-A556");
    const known = new Map([
      ["sm-a556", { id: "p1", photos: 0 }],
      ["atl-25", { id: "p2", photos: 0 }],
      ["atl", { id: "p3", photos: 0 }],
    ]);
    const { matched, unmatched } = matchPhotos(photos, known);
    expect(matched.get("p1")?.map((m) => [m.photo.path, m.order])).toEqual([
      ["sm-a556.jpg", 1],
      ["SM-A556_2.jpg", 2],
    ]);
    expect(matched.get("p2")?.map((m) => m.photo.path)).toEqual(["ATL-25.jpg"]);
    expect(matched.get("p3")?.map((m) => m.photo.path)).toEqual(["ATL/1.jpg"]);
    expect(unmatched.map((u) => u.path)).toEqual(["нет-такого.jpg"]);
  });
});

describe("ревью 03.11: имена из WhatsApp и латинская T", () => {
  it("длинное имя (не бывает артикулом) не попадает в запрос к серверу", () => {
    const keys = lookupKeys(["KT-1.jpg", "WhatsApp Image 2026-11-03 at 12.34.56 (1).jpeg"]);
    expect(keys.every((k) => [...k].length <= 40)).toBe(true);
    expect(keys).toContain("KT-1");
  });

  it("«T-000124.jpg» латинской T находит автоартикул «Т-000124»", () => {
    const keys = lookupKeys(["T-000124.jpg"]);
    expect(keys).toContain("Т-000124");
    const { matched } = matchPhotos(
      [{ path: "T-000124.jpg" }],
      new Map([["т-000124", { id: "p1", photos: 0 }]]),
    );
    expect(matched.get("p1")?.length).toBe(1);
  });
});

describe("ZIP по одному файлу", () => {
  it("оглавление и содержимое: сжатые и несжатые, русские имена в UTF-8", async () => {
    const zip = zipSync({
      "SM-A556.jpg": [new Uint8Array([1, 2, 3, 4]), { level: 0 }],
      "Холодильник/2.png": new Uint8Array(1000).fill(7),
    });
    const blob = new Blob([zip as BlobPart]);
    const entries = await zipEntries(blob);
    expect(entries.map((e) => e.name)).toEqual(["SM-A556.jpg", "Холодильник/2.png"]);
    expect([...(await readZipEntry(blob, entries[0] as (typeof entries)[number]))]).toEqual([
      1, 2, 3, 4,
    ]);
    const big = await readZipEntry(blob, entries[1] as (typeof entries)[number]);
    expect(big.length).toBe(1000);
    expect(big[999]).toBe(7);
  });

  it("не архив — понятная ошибка", async () => {
    await expect(zipEntries(new Blob(["просто текст"]))).rejects.toThrow(/не архив ZIP/);
  });
});
