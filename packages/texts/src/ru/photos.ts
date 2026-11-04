// Тексты: photos — фото товаров: уменьшение в браузере, архив ZIP и загрузка
// «Фото к товарам» папкой или архивом. Предел фото у товара — параметром из
// PRODUCTS.photosPerProduct (@rasrochka/rules).
import { groupNumber, plural } from "../format";
import { common } from "./common";

/** «файл» при числе: «1 файл», «3 файла», «5 файлов». */
const filesWord = (n: number) => plural(n, "файл", "файла", "файлов");
/** После «для»: «для 1 файла», «для 5 файлов». */
const filesGenitive = (n: number) => plural(n, "файла", "файлов", "файлов");

export const photos = {
  words: { files: filesWord, filesGenitive },
  /** Ошибки обработки снимка в браузере (PhotoError). */
  errors: {
    browser: "Не получилось обработать фото в этом браузере",
    notImage: "Это не фото. Подойдут снимки JPEG, PNG или WebP",
    cannotOpen: "Не получилось открыть фото. Попробуйте снимок JPEG или PNG",
  },
  /** Ошибки чтения архива (ZipError). */
  zip: {
    notZip: "Это не архив ZIP или он повреждён",
    /** «Архив больше 4 ГБ…» — предел формата ZIP без расширения ZIP64. */
    tooBig: (gb: number) => `Архив больше ${gb} ГБ. Разделите фото на несколько архивов`,
    broken: "Архив повреждён. Создайте его заново",
    encrypted: "Файл в архиве защищён паролем",
    photoTooBig: (mb: number) => `Фото в архиве больше ${mb} МБ — такое не загрузим`,
    method: "Архив сжат способом, который мы не читаем. Сохраните его как обычный ZIP",
  },
  /** Страница «Фото к товарам». */
  bulk: {
    title: "Фото к товарам",
    leaveConfirm: "Фото ещё загружаются. Уйти и остановить загрузку?",
    heicOnly:
      "Это фото HEIC с iPhone — браузер их не читает. Сохраните их как JPEG (или в настройках камеры выберите «Наиболее совместимый») и выберите снова",
    noneFound: "Фото не нашли. Подойдут снимки JPEG, PNG и WebP — в папке или архиве ZIP",
    readFailed: "Не получилось прочитать фото. Повторите",
    /** Причина у снимка в списке неудачных. */
    notUploaded: "не загрузилось",
    howTo: {
      title: "Назовите фото артикулом товара",
      text: "«SM-A556.jpg» добавится к товару с артикулом SM-A556, «SM-A556_2.jpg» — следом за ним. Если у товара фото ещё не было, первое станет главным. Можно и папками: папка «SM-A556» с любыми снимками внутри.",
    },
    searching: "Ищем товары по именам файлов…",
    drop: "Перетащите сюда архив ZIP или фото — или выберите",
    pickFolder: "Выбрать папку",
    pickFiles: "Выбрать архив или фото",
    plan: {
      /** «Нашли товары для 12 фото — это 3 товара». */
      found: (photos: number, products: number, productsWord: string) =>
        `Нашли товары для ${groupNumber(photos)} фото — это ${groupNumber(products)} ${productsWord}`,
      nothing: "Ни одно фото не подошло к товарам",
      /** «Не нашли товар для 3 файлов — имя должно совпадать с артикулом:» */
      unmatched: (n: number) =>
        `Не нашли товар для ${groupNumber(n)} ${filesGenitive(n)} — имя должно совпадать с артикулом:`,
      /** « и ещё 5» — после списка имён. */
      andMore: (n: number) => ` и ещё ${groupNumber(n)}`,
      /** «2 фото пропустим: у товара не больше 10 фото.» */
      over: (n: number, max: number) =>
        `${groupNumber(n)} фото пропустим: у товара не больше ${max} фото.`,
      heic: (n: number) =>
        `${groupNumber(n)} фото в формате HEIC (с iPhone) пропустим: браузер их не читает. Сохраните их как JPEG и добавьте снова.`,
      /** «Не фото, пропустим: 2 файла.» */
      notPhotos: (n: number) => `Не фото, пропустим: ${groupNumber(n)} ${filesWord(n)}.`,
      upload: (n: number) => `Загрузить ${groupNumber(n)} фото`,
    },
    progress: {
      running: common.uploadingPhotos,
      stopped: "Загрузка остановлена",
      partial: "Загружено не всё",
      /** «Загружено 3 из 10» */
      done: (done: number, total: number) =>
        `Загружено ${groupNumber(done)} из ${groupNumber(total)}`,
      failed: (n: number) => ` · не загрузилось ${groupNumber(n)}`,
      notStarted: (n: number) => ` · не начинали ${groupNumber(n)}`,
      label: "Загрузка фото",
      keepTab: "Не закрывайте вкладку, пока идёт загрузка.",
      stop: "Остановить",
      /** «и ещё 5» — последней строкой списка неудачных. */
      andMore: (n: number) => `и ещё ${groupNumber(n)}`,
      /** «SM-A556.jpg — не загрузилось» */
      failedItem: (path: string, reason: string) => `${path} — ${reason}`,
      retryFailed: "Повторить неудачные",
      toProducts: "Перейти к товарам",
      pickOther: "Выбрать другие фото",
    },
  },
} as const;
