// Картинки из assets/: Metro отдаёт номер ресурса, Vite в тестах — адрес.
declare module "*.jpg" {
  const source: number;
  export default source;
}
