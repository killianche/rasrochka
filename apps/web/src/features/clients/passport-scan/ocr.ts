// Распознавание паспорта в браузере (фаза 4 п. 2, D-136). Отдельный кусок
// сборки: грузится, только когда продавец открыл «Сканировать паспорт».
//
// Фото никуда не уходит: кадр рисуется на холст в памяти вкладки, холст
// отдаётся воркеру tesseract.js (тоже в этой вкладке), текст разбирает
// parsePassportText. Воркер, ядро и модель — с нашего сервера (`/ocr/…`,
// плагин ocrAssets в vite.config.ts); сеть нужна только чтобы их скачать.
import {
  mergePassportScans,
  PASSPORT_SCAN,
  type PassportScan,
  parsePassportText,
} from "@rasrochka/rules";
import Tesseract from "tesseract.js";

const BASE = import.meta.env.VITE_OCR_BASE ?? "/ocr";

/**
 * Проходы: кадр как есть, повёрнутый против часовой (номер на правой кромке
 * читается сверху вниз) и по часовой (разворот сняли «боком»). Поворачиваем
 * холстом с переставленными сторонами — поворот внутри tesseract обрезает углы.
 */
type Turn = "none" | "ccw" | "cw";
/** Меньше стольких полей после двух проходов — пробуем третий поворот. */
const ENOUGH_FIELDS = 5;

export interface PassportReader {
  /** Кадр камеры или выбранное фото → поля, прошедшие строгую проверку. */
  read(source: HTMLVideoElement | Blob): Promise<PassportScan>;
  /** Закрыть воркер (вместе с окном скана). */
  close(): Promise<void>;
}

/**
 * Сколько ждём движок (первый раз — ≈ 6,5 МБ) и разбор кадра. Если браузер не
 * дал WebAssembly (CSP, старый браузер), воркер молчит, а не падает — без
 * предела окно «готовилось» бы вечно.
 */
const ENGINE_TIMEOUT_MS = 120_000;
const READ_TIMEOUT_MS = 90_000;

function timeout<T>(work: Promise<T>, ms: number, onLate?: (value: T) => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let late = false;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      late = true;
      reject(new Error("passport-scan: не дождались"));
    }, ms);
  });
  void work.then((value) => late && onLate?.(value)).catch(() => undefined);
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

export async function createPassportReader(): Promise<PassportReader> {
  const creating = Tesseract.createWorker("rus", Tesseract.OEM.LSTM_ONLY, {
    workerPath: `${BASE}/worker.min.js`,
    corePath: `${BASE}/core`,
    langPath: `${BASE}/lang`,
    // Воркер — файлом со своего адреса, не blob: (CSP worker-src 'self').
    workerBlobURL: false,
    gzip: true,
  });
  // Опоздавший воркер (окно уже сказало «не загрузилось») — закрываем.
  const worker = await timeout(creating, ENGINE_TIMEOUT_MS, (late) => void late.terminate());
  let closed: Promise<void> | null = null;
  // Окно закрыли посреди разбора: terminate() не отклоняет задания воркера —
  // отклоняем чтения сами и сразу обнуляем их холсты, кадр не ждёт таймаута.
  const reading = new Set<{
    canvas: HTMLCanvasElement | null;
    turned: HTMLCanvasElement | null;
    reject: (e: Error) => void;
  }>();

  const pass = async (
    canvas: HTMLCanvasElement,
    turn: Turn,
    job: { canvas: HTMLCanvasElement | null; turned: HTMLCanvasElement | null },
  ): Promise<PassportScan> => {
    const image = turn === "none" ? canvas : rotate(canvas, turn);
    job.turned = image === canvas ? null : image;
    try {
      const { data } = await worker.recognize(image);
      return parsePassportText(data.text);
    } finally {
      if (image !== canvas) clear(image);
      job.turned = null;
    }
  };

  return {
    read(source) {
      if (closed) return Promise.reject(new Error("passport-scan: движок закрыт"));
      const job: {
        canvas: HTMLCanvasElement | null;
        turned: HTMLCanvasElement | null;
        reject: (e: Error) => void;
      } = {
        canvas: null,
        turned: null,
        reject: () => undefined,
      };
      const cancelled = new Promise<never>((_, reject) => {
        job.reject = reject;
      });
      reading.add(job);
      return timeout(Promise.race([readAll(source, job), cancelled]), READ_TIMEOUT_MS).finally(
        () => {
          reading.delete(job);
          clear(job.canvas);
          clear(job.turned);
        },
      );
    },
    close() {
      for (const job of reading) {
        clear(job.canvas);
        clear(job.turned);
        job.reject(new Error("passport-scan: окно закрыто"));
      }
      reading.clear();
      closed ??= worker.terminate().then(() => undefined);
      return closed;
    },
  };

  async function readAll(
    source: HTMLVideoElement | Blob,
    job: { canvas: HTMLCanvasElement | null; turned: HTMLCanvasElement | null },
  ): Promise<PassportScan> {
    const canvas = await toCanvas(source);
    job.canvas = canvas;
    try {
      const scans = [await pass(canvas, "none", job), await pass(canvas, "ccw", job)];
      let merged = mergePassportScans(scans);
      if (merged.series === undefined || Object.keys(merged).length < ENOUGH_FIELDS) {
        scans.push(await pass(canvas, "cw", job));
        merged = mergePassportScans(scans);
      }
      return merged;
    } finally {
      clear(canvas);
    }
  }
}

/** Холст, повёрнутый на 90°: стороны меняются местами, ничего не обрезано. */
function rotate(source: HTMLCanvasElement, turn: "ccw" | "cw"): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.height;
  canvas.height = source.width;
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new Error("passport-scan: нет 2d-контекста");
  if (turn === "cw") {
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
  } else {
    ctx.translate(0, canvas.height);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(source, 0, 0);
  return canvas;
}

/** Кадр больше не нужен — освобождаем пиксели сразу, не ждём сборщика. */
function clear(canvas: HTMLCanvasElement | null) {
  if (canvas === null) return;
  canvas.width = 0;
  canvas.height = 0;
}

/** Кадр → холст не больше frameMaxSide по длинной стороне (фото телефона 4000 px читается дольше, а не лучше). */
async function toCanvas(source: HTMLVideoElement | Blob): Promise<HTMLCanvasElement> {
  const bitmap =
    source instanceof Blob
      ? // Поворот снимка телефона (EXIF) — как его видит человек.
        await createImageBitmap(source, { imageOrientation: "from-image" })
      : null;
  try {
    const width = bitmap ? bitmap.width : (source as HTMLVideoElement).videoWidth;
    const height = bitmap ? bitmap.height : (source as HTMLVideoElement).videoHeight;
    if (width === 0 || height === 0) throw new Error("passport-scan: пустой кадр");
    const scale = Math.min(1, PASSPORT_SCAN.frameMaxSide / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d");
    if (ctx === null) throw new Error("passport-scan: нет 2d-контекста");
    ctx.drawImage(bitmap ?? (source as HTMLVideoElement), 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    bitmap?.close();
  }
}
