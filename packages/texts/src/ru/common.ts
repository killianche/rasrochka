// Общие слова интерфейса: кнопки, состояния, поля, которые встречаются на
// многих экранах. Одно понятие — один ключ: «Повторить» меняется здесь для
// всего проекта.
import { FORBIDDEN_WORDS } from "@rasrochka/rules";

const quoted = (words: readonly string[]) => words.map((w) => `«${w}»`).join(", ");

export const common = {
  retry: "Повторить",
  close: "Закрыть",
  done: "Готово",
  cancel: "Отмена",
  save: "Сохранить",
  saving: "Сохраняем…",
  back: "Назад",
  next: "Дальше",
  confirm: "Подтвердить",
  delete: "Удалить",
  edit: "Изменить",
  add: "Добавить",
  search: "Найти",
  logout: "Выйти",
  more: "Ещё",
  /** «Показать все · 12» — длинный список на месте (components/show-more.tsx). */
  showAll: (n: number) => `Показать все · ${n}`,
  collapse: "Свернуть",
  /** «Ещё действия: Зарема А.» — меню строки (components/row-menu.tsx). */
  moreActions: (who: string) => `Ещё действия: ${who}`,
  details: "Подробнее",
  all: "Все",
  yes: "Да",
  no: "Нет",
  theme: "Тема",
  loading: "Загружаем…",
  nothingFound: "Ничего не нашли",
  failedRetry: "Не получилось. Повторите",
  notLoadedRetry: "Не загрузилось. Повторите",
  somethingWrongRetry: "Что-то пошло не так. Повторите",
  checking: "Проверяем",
  soon: "скоро",
  /** После подписи поля: «Адрес · необязательно». */
  optional: "· необязательно",
  /** Пустое поле даты (components/ui/field.tsx). */
  pickDate: "Выберите дату",
  loadingShort: "Загрузка",
  loadFailed: "Не удалось загрузить",
  uploadingPhotos: "Загружаем фото…",
  fileDownloadFailed: "Файл не скачался. Повторите",
  /** Поиск товара — в калькуляторе, списке товаров и варианте для выбранных товаров. */
  productSearch: {
    label: "Найти товар",
    placeholder: "Название, артикул или штрихкод",
    found: "Найденные товары",
  },
  /** Формы редактирования: товар, вариант рассрочки. */
  form: {
    leaveUnsaved: "Изменения не сохранены. Уйти без сохранения?",
    checkFields: "Проверьте поля, отмеченные красным",
    saving: "Сохраняем",
  },
  demo: "Демо",
  fields: {
    name: "Название",
    price: "Цена",
    sku: "Артикул",
    skuShort: "Арт.",
    barcode: "Штрихкод",
    inn: "ИНН",
    address: "Адрес",
    phone: "Номер телефона",
    storePhone: "Телефон магазина",
    reason: "Причина",
    stock: "Наличие",
    description: "Описание",
    photos: "Фото",
    installment: "Рассрочка",
  },
  /** «Причина: «…»» */
  reasonQuoted: (reason: string) => `Причина: «${reason}»`,
  /** Проверка полей — одна на форму в вебе и на сервер (contracts). */
  validation: {
    hiddenChars: "недопустимые символы",
    reasonRequired: "нужна причина",
    barcode: "Штрихкод — от 8 до 14 цифр, как под полосками на коробке",
    /** Название варианта видят клиенты: без «%» и слов, которых в рассрочке нет (D-054). */
    notForClient: () => `Название видят покупатели: без знака % и слов ${quoted(FORBIDDEN_WORDS)}`,
  },
  /** «3 из 10» */
  ofTotal: (done: number, total: number) => `${done} из ${total}`,
} as const;
