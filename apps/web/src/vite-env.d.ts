/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Адрес API без /v1; по умолчанию — тот же источник (прокси Vite). */
  readonly VITE_API_URL?: string;
  /** "1" — сборка демо: вход по ссылке /demo/<кто>. В рабочей сборке страницы нет. */
  readonly VITE_DEMO_LOGIN?: string;
  /** Где лежат файлы распознавания паспорта (плагин ocrAssets, D-136). */
  readonly VITE_OCR_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "virtual:tokens.css";
