// Размер картинки по заголовку (логотип магазина, D-128): PNG, JPEG, WebP
// (VP8, VP8L, VP8X); битый или чужой формат — null.
import { describe, expect, it } from "vitest";
import { imageSize } from "./image-size";

function png(width: number, height: number): Buffer {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}

function jpeg(width: number, height: number): Buffer {
  // SOI, APP0 (16 байт), SOF0.
  const app0 = Buffer.from([
    0xff,
    0xe0,
    0x00,
    0x10,
    ...Buffer.from("JFIF\0"),
    1,
    1,
    0,
    0,
    1,
    0,
    1,
    0,
    0,
  ]);
  const sof = Buffer.alloc(19);
  sof.writeUInt16BE(0xffc0, 0);
  sof.writeUInt16BE(17, 2);
  sof[4] = 8;
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof]);
}

function webp(kind: "VP8 " | "VP8L" | "VP8X", width: number, height: number): Buffer {
  const b = Buffer.alloc(40);
  b.write("RIFF", 0, "ascii");
  b.writeUInt32LE(32, 4);
  b.write("WEBP", 8, "ascii");
  b.write(kind, 12, "ascii");
  b.writeUInt32LE(20, 16);
  if (kind === "VP8 ") {
    Buffer.from([0x9d, 0x01, 0x2a]).copy(b, 23);
    b.writeUInt16LE(width, 26);
    b.writeUInt16LE(height, 28);
  } else if (kind === "VP8L") {
    b[20] = 0x2f;
    b.writeUInt32LE(((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14), 21);
  } else {
    b.writeUIntLE(width - 1, 24, 3);
    b.writeUIntLE(height - 1, 27, 3);
  }
  return b;
}

describe("imageSize", () => {
  it("PNG, JPEG и три вида WebP", () => {
    expect(imageSize(png(512, 512))).toEqual({ width: 512, height: 512 });
    expect(imageSize(jpeg(640, 480))).toEqual({ width: 640, height: 480 });
    expect(imageSize(webp("VP8 ", 300, 200))).toEqual({ width: 300, height: 200 });
    expect(imageSize(webp("VP8L", 512, 511))).toEqual({ width: 512, height: 511 });
    expect(imageSize(webp("VP8X", 1024, 1024))).toEqual({ width: 1024, height: 1024 });
  });

  it("обрезанный, пустой и чужой файл — null", () => {
    expect(imageSize(Buffer.alloc(0))).toBeNull();
    expect(imageSize(png(10, 10).subarray(0, 20))).toBeNull();
    expect(imageSize(jpeg(10, 10).subarray(0, 24))).toBeNull();
    expect(imageSize(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(imageSize(png(0, 10))).toBeNull();
  });

  it("JPEG с длиной сегмента, уходящей за конец, — null, без бесконечного цикла", () => {
    const b = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 0x00]);
    expect(imageSize(b)).toBeNull();
  });
});
