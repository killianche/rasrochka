// Тексты: imports — загрузка товаров из Excel: файл, колонки, проверка,
// результат и отмена. Кто может загружать — из матрицы прав (@rasrochka/rules).
import { groupNumber, plural } from "../format";
import { common } from "./common";
import { domain } from "./domain";

/** «строка» при числе: «1 строка», «3 строки», «5 строк». */
const linesWord = (n: number) => plural(n, "строка", "строки", "строк");

export const imports = {
  title: "Загрузить товары из Excel",
  /** Поля в словах магазина — для шага «Колонки» (без общих: название, цена…). */
  field: {
    stock: common.fields.stock,
    installment: common.fields.installment,
    description: common.fields.description,
    photos: "Ссылки на фото",
  },
  readOnly: {
    title: "Магазин только для просмотра",
    text: "Пока магазин отклонён или приостановлен, товары можно смотреть, но не загружать.",
  },
  ownerOnly: {
    title: "Загрузка файлом — у владельца",
    text: "Загружать товары из Excel может только владелец магазина: это меняет много цен сразу. Добавить товар по одному можно в разделе «Товары».",
  },
  step: {
    file: "Шаг: выбор файла",
    columns: "Шаг: что в какой колонке",
    check: "Шаг: проверка файла",
    done: "Шаг: результат загрузки",
  },
  file: {
    checking: "Проверяем файл…",
    pick: "Выберите файл Excel",
    checkingHint: "Ничего не записываем — сначала покажем, что загрузится",
    /** «… .csv до 20 МБ» */
    pickHint: (mb: number) =>
      `Или перетащите его сюда. Подойдут .xlsx, .xls, .ods и .csv до ${mb} МБ`,
    tooBig: (mb: number) => `Файл больше ${mb} МБ. Разделите его на части и загрузите по очереди`,
    uploadFailed: "Файл не загрузился. Повторите",
    downloadFailed: common.fileDownloadFailed,
  },
  /** «Как подготовить файл»: два слова выделены жирным — частями. */
  prepare: {
    title: "Как подготовить файл",
    lead: "Нужны две колонки:",
    name: "название",
    and: "и",
    price: "цена",
    rest: "при оплате сразу. Остальное — по желанию: артикул, наличие, рассрочка, штрихкод, описание, ссылки на фото. Наценку и сроки писать не нужно — они в ваших условиях рассрочки.",
    template: "Скачать образец",
    export: "Выгрузить мои товары",
    bulkHint:
      "Чтобы поменять цены у многих сразу: выгрузите товары, поправьте в Excel и загрузите обратно — обновятся те же товары по артикулу.",
  },
  columns: {
    title: "Что в какой колонке",
    needsMapping:
      "Мы узнали не всё сами. Для каждой колонки выберите, что в ней, — или «Не загружать».",
    fix: "Поправьте, если мы ошиблись с колонкой.",
    remember: "Выбор запомним: такой же файл в следующий раз пойдёт сразу на проверку.",
    emptySamples: "пусто в первых строках",
    /** Подпись списка для чтения с экрана: «Что в колонке «Цена»» */
    selectLabel: (header: string) => `Что в колонке «${header}»`,
    skip: "Не загружать",
    missingTitle: "колонку с названием",
    missingPrice: "колонку с ценой",
    /** «Выберите колонку с названием и колонку с ценой.» */
    missing: (items: readonly string[]) => `Выберите ${items.join(" и ")}.`,
    otherFile: "Другой файл",
    checking: common.checking,
    check: "Проверить",
  },
  check: {
    /** «Проверили «товары.xlsx»» */
    title: (file: string) => `Проверили «${file}»`,
    nothingWritten: "Ничего ещё не записано. Посмотрите, что загрузится, и нажмите кнопку внизу.",
    changeColumns: "Поменять колонки",
    created: "Новых",
    updated: "Обновятся",
    unchanged: "Без изменений",
    errors: "С ошибками",
    issues: "Что проверить",
    /** « — 5 строк» после текста замечания. */
    issueCount: (n: number) => ` — ${groupNumber(n)} ${linesWord(n)}`,
    /** «Строка 4», «Строки 4, 7 и ещё 12». */
    rows: (rows: readonly number[], count: number, shownMax: number) => {
      if (rows.length === 0) return "";
      if (count === 1) return `Строка ${rows[0]}`;
      const shown = rows.slice(0, shownMax).join(", ");
      return count > shownMax
        ? `Строки ${shown} и ещё ${groupNumber(count - shownMax)}`
        : `Строки ${shown}`;
    },
    priceJumps: (n: number) => `Цены верные — загрузить и эти ${groupNumber(n)}`,
    sameTitle: (n: number) => `Всё равно загрузить как новые (${groupNumber(n)})`,
    errorsHint:
      "Строки с ошибками не загрузятся, остальные — да. Скачайте их, исправьте в Excel и загрузите этот файл: уже загруженное не задвоится.",
    downloadErrors: "Скачать строки с ошибками",
    uploading: common.loading,
    /** «Загрузить 12 товаров» — слово «товаров» приходит готовым. */
    upload: (n: number, productsWord: string) => `Загрузить ${groupNumber(n)} ${productsWord}`,
    nothing: "Загружать нечего",
    canLeave: "Можно уйти со страницы — загрузка не прервётся",
    failed: common.notLoadedRetry,
  },
  done: {
    running: "Загружаем товары… Можно уйти со страницы — загрузка не прервётся.",
    undone: domain.importJob.undone,
    broken: "Загрузка прервалась",
    loaded: "Товары загружены",
    /** «Успели записать: новых — 3, обновлено — 5. » */
    partial: (created: number, updated: number) =>
      `Успели записать: новых — ${groupNumber(created)}, обновлено — ${groupNumber(updated)}. `,
    resumeHint: "Нажмите «Продолжить» — допишем остальное с того же места.",
    undoneText:
      "Новые товары убраны в архив, у остальных вернулись прежние значения. Что вы поправили руками после загрузки — осталось как есть.",
    /** «Новых — 3, обновлено — 5, не загружено — 1.» */
    result: (created: number, updated: number, skipped: number) =>
      `Новых — ${groupNumber(created)}, обновлено — ${groupNumber(updated)}${skipped > 0 ? `, не загружено — ${groupNumber(skipped)}` : ""}.`,
    /** «Фото по ссылкам: 3 из 10» */
    photos: (done: number, total: number) =>
      `Фото по ссылкам: ${groupNumber(done)} из ${groupNumber(total)}`,
    photosFailed: (n: number) => ` · не загрузилось ${groupNumber(n)}`,
    photosLabel: "Фото по ссылкам",
    photosBackground: "Фото скачиваются в фоне — товары уже можно смотреть.",
    /** «Фото лежат на компьютере? [Добавьте их папкой или архивом]: имя файла — артикул товара.» */
    photosOnComputer: "Фото лежат на компьютере?",
    photosLink: "Добавьте их папкой или архивом",
    photosTail: ": имя файла — артикул товара.",
    undoFailed: "Не получилось отменить. Повторите",
    resumeFailed: "Не получилось продолжить. Повторите",
    undoConfirm:
      "Отменить загрузку? Новые товары уйдут в архив, у остальных вернутся прежние цены и значения.",
    undoing: "Отменяем…",
    undo: "Отменить загрузку",
    resuming: "Продолжаем…",
    resume: "Продолжить загрузку",
    /** «Отменить можно до 5 ноября в 14:00.» */
    undoUntil: (at: string) => `Отменить можно до ${at}.`,
    /** «Строки с ошибками не загрузились — 3.» */
    errors: (n: number) => `Строки с ошибками не загрузились — ${groupNumber(n)}.`,
  },
} as const;
