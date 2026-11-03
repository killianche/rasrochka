import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { SignedFileUrls, sniffImage } from "./signed-url";
import { DiskStorage } from "./storage";

const ID = "0190a000-0000-7000-8000-0000000000f1";
const SECRET = "synthetic-test-jwt-secret-0123456789abcdef";

describe("подписанные ссылки", () => {
  it("ссылка внутри часа одна и та же; подпись проверяется", () => {
    const t0 = Date.parse("2026-11-03T10:05:00Z");
    const a = new SignedFileUrls(SECRET, () => t0).url(ID);
    const b = new SignedFileUrls(SECRET, () => t0 + 40 * 60_000).url(ID);
    expect(a).toBe(b);
    const params = new URL(a, "http://x").searchParams;
    const urls = new SignedFileUrls(SECRET, () => t0);
    expect(urls.verify(ID, Number(params.get("exp")), params.get("sig") ?? "")).toBe(true);
  });

  it("чужой файл, подделка, другой секрет и истёкший срок — отказ", () => {
    const t0 = Date.parse("2026-11-03T10:05:00Z");
    const urls = new SignedFileUrls(SECRET, () => t0);
    const params = new URL(urls.url(ID), "http://x").searchParams;
    const exp = Number(params.get("exp"));
    const sig = params.get("sig") ?? "";
    expect(urls.verify("0190a000-0000-7000-8000-0000000000f2", exp, sig)).toBe(false);
    expect(urls.verify(ID, exp + 1, sig)).toBe(false);
    expect(urls.verify(ID, exp, `${sig.slice(0, -1)}A`)).toBe(false);
    expect(new SignedFileUrls(`${SECRET}x`, () => t0).verify(ID, exp, sig)).toBe(false);
    expect(new SignedFileUrls(SECRET, () => exp * 1000 + 1).verify(ID, exp, sig)).toBe(false);
    expect(urls.verify(ID, Number.NaN, sig)).toBe(false);
  });
});

describe("тип картинки по байтам", () => {
  it("jpeg, png, webp — да; остальное и подмена расширения — нет", () => {
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe("image/jpeg");
    expect(sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe(
      "image/png",
    );
    expect(sniffImage(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1"))).toBe("image/webp");
    expect(sniffImage(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffImage(Buffer.from("GIF89a"))).toBeNull();
    expect(sniffImage(Buffer.alloc(0))).toBeNull();
  });
});

describe("хранилище на диске", () => {
  const roots: string[] = [];
  afterAll(async () => {
    await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
  });

  it("кладёт и отдаёт байты; нет файла — null; ключ за пределы папки — отказ", async () => {
    const root = await mkdtemp(join(tmpdir(), "rasrochka-files-"));
    roots.push(root);
    const storage = new DiskStorage(root);
    await storage.put("catalog/org/abc.webp", Buffer.from("x"));
    expect((await storage.get("catalog/org/abc.webp"))?.toString()).toBe("x");
    expect(await storage.get("catalog/org/none.webp")).toBeNull();
    await expect(storage.put("../evil", Buffer.from("x"))).rejects.toThrow();
    await expect(storage.put("a/../../evil", Buffer.from("x"))).rejects.toThrow();
    await expect(storage.get("/etc/passwd")).rejects.toThrow();
  });
});
