// Файлы картинок: в вебе — адрес (Vite), в приложении — номер ресурса (Metro).
declare module "*.webp" {
  const src: string;
  export default src;
}
declare const require: (path: string) => number;
