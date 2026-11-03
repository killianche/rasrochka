/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Адрес API без /v1; по умолчанию — тот же источник (прокси Vite). */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "virtual:tokens.css";
