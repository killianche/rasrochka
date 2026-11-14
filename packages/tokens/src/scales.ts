// Шкалы «Строгий» (14.11.2026; раньше «Revolut Премиум»): шрифт (09 §3), форма (09 §4), движение (09 §6).

export type FontWeight = "400" | "500" | "600" | "700";

export interface TypeStyle {
  fontSize: number;
  lineHeight: number;
  fontWeight: FontWeight;
  letterSpacing: number;
  /** Подписи капителью («Строгий»): только у `label`. */
  textTransform?: "uppercase";
}

export type TypeToken =
  | "display"
  | "stat"
  | "title"
  | "heading"
  | "bodyStrong"
  | "body"
  | "small"
  | "smallStrong"
  | "caption"
  | "label";

// «Строгий» (14.11.2026): суммы и заголовки спокойнее «Премиума» — главная сумма 44,
// заголовок вкладки 24 жирный; подписи плиток и разделов — капителью 13 с разрядкой 0,08 em.
export const typography: Readonly<Record<TypeToken, TypeStyle>> = {
  /** Главная сумма экрана. */
  display: { fontSize: 44, lineHeight: 48, fontWeight: "700", letterSpacing: -1.32 },
  /** Итог в плитке: просрочено, касса, прогноз. */
  stat: { fontSize: 24, lineHeight: 28, fontWeight: "600", letterSpacing: -0.48 },
  /** Заголовок корня вкладки: меньше суммы — экран начинается с денег. */
  title: { fontSize: 24, lineHeight: 30, fontWeight: "700", letterSpacing: -0.48 },
  /** Заголовок карточки. */
  heading: { fontSize: 17, lineHeight: 22, fontWeight: "600", letterSpacing: -0.17 },
  /** Название и сумма в строке, кнопка. */
  bodyStrong: { fontSize: 16, lineHeight: 24, fontWeight: "600", letterSpacing: 0 },
  body: { fontSize: 16, lineHeight: 24, fontWeight: "400", letterSpacing: 0 },
  /** Вторая строка, подписи, «ключ — значение». */
  small: { fontSize: 14, lineHeight: 20, fontWeight: "400", letterSpacing: 0 },
  /** Чипы, сегменты. */
  smallStrong: { fontSize: 14, lineHeight: 20, fontWeight: "600", letterSpacing: 0 },
  /** Подписи вкладок и быстрых действий, бейджи. Меньше 13 не бывает. */
  caption: { fontSize: 13, lineHeight: 18, fontWeight: "400", letterSpacing: 0 },
  /** Подпись плитки и раздела капителью («Пришло сегодня», «Мои рассрочки»), цвет mute. */
  label: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: "600",
    letterSpacing: 1.04,
    textTransform: "uppercase",
  },
};

/** Знак ₽ рядом с главной суммой: доля кегля суммы и прозрачность. */
export const heroUnit = { scale: 0.58, opacity: 0.78 } as const;

/**
 * Inter по весам: статические начертания `@expo-google-fonts/inter`.
 * В приложениях вес задаётся семейством, а не `fontWeight`, иначе система
 * подставит свой шрифт или нарисует жирность сама.
 */
export const fontFamily: Readonly<Record<FontWeight, string>> = {
  "400": "Inter_400Regular",
  "500": "Inter_500Medium",
  "600": "Inter_600SemiBold",
  /** Только главная цифра «Сегодня» в приложении магазина (просьба владельца 10.11.2026). */
  "700": "Inter_700Bold",
};

/** Шрифт для веба (переменный Inter) с системным запасом. */
export const webFontStack =
  '"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';

export const space = {
  xxs: 4,
  xs: 6,
  sm: 8,
  md: 14,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

// «Строгий» (14.11.2026): малые скругления — карточка 10, плашка 12, кнопка 8, чип 6.
export const radius = {
  /** Мелкие превью, бейджи-метки. */
  sm: 4,
  /** Поля, фото, плитки. */
  md: 8,
  /** Карточки. */
  lg: 10,
  /** Верхние углы шторки. */
  xl: 16,
  /** Главная плашка с главной суммой. */
  hero: 12,
  /** Кнопки, сегменты, поле поиска. */
  control: 8,
  /** Чипы и фильтры. */
  chip: 6,
  /** Аватар с инициалами и значок раздела — скруглённый квадрат. */
  avatar: 8,
  /** Только круги: точки, кольца, круглые кнопки-иконки, ручка шторки. */
  full: 9999,
} as const;

/** Размеры элементов (09 §4, §5, §7.2), pt. */
export const size = {
  /** Минимальная цель нажатия. */
  touch: 44,
  /**
   * Колонка телефонного экрана на широком окне (веб-версия приложения на
   * компьютере, E1.6): содержимое не шире, по центру. На телефоне не действует.
   */
  phoneColumn: 560,
  /** Главная и контурная кнопки. */
  button: 48,
  /**
   * Поле: текст, сумма, телефон, выбор, дата, кнопки счётчика — одна высота на
   * всех экранах (цикл 10, «Поля и формы»; владелец: «поля узкие и некрасивые»).
   */
  input: 52,
  /** Круг быстрого действия. */
  quickAction: 48,
  /** Минимальная ширина быстрого действия вместе с подписью. */
  quickActionMinWidth: 72,
  /** Кнопка под карточкой, открытая свайпом влево (заявки, D-109): иконка и подпись. */
  swipeAction: 88,
  /** Фото товара в строке списка. */
  photo: 48,
  /** Фото товара в шапке договора. */
  photoLarge: 64,
  /** Круг с инициалами. */
  initials: 56,
  /** Круг с инициалами в строке списка — по ширине фото товара. */
  initialsRow: 48,
  /** Полоса оплаты. */
  progress: 4,
  /** Минимальная высота строки списка. */
  listRow: 52,
  /** Иконка Lucide. */
  icon: 24,
  /** Мелкая иконка в строке и бейдже. */
  iconSmall: 16,
  /** Иконка в строке графика. */
  iconMedium: 20,
  /** Ручка шторки. */
  grabberWidth: 36,
  grabberHeight: 5,
  /** Толщина линии иконок Lucide. */
  iconStroke: 2,
  /** Край выбранного сегмента. */
  selectedEdge: 2,
  /** Тонкие края: поле, контурная кнопка, разделитель, край фото. */
  hairline: 1,
  /** «Метка клиента» (цикл 10): кружок буквы и квадрат «Не оформлять». */
  mark: 24,
  markSmall: 20,
  markStop: 14,
  markStopSmall: 12,
  /** Пояснение к метке — не шире. */
  markPopover: 280,
  /** Картинки (цикл 10): точка ленты платежей, мини-точка «было / станет», значок в точке. */
  dot: 20,
  dotSmall: 14,
  dotIcon: 12,
  dotLegend: 10,
  /** Полоса оплаты договора (заметнее ProgressLine 4 pt на главной покупателя). */
  progressBar: 8,
  /**
   * Часть ленты месяцев на герое договора (12.11.2026): по платежу на часть,
   * подпись месяца под ней, следующий — рамкой.
   */
  ribbon: 24,
  /**
   * «Табло» на «Сегодня» (12.11.2026): кольцо «пришло из плана» в плитке и
   * полоса дней просрочки в строке «С кого начинать».
   */
  boardRing: 88,
  daysBar: 22,
  /** Имя и товар в строке «С кого начинать»: телефон / ПК. */
  queueName: 96,
  queueNameWide: 160,
  /** Мини-график «Пришло за 14 дней» и кольцо «Сегодня». */
  spark: 40,
  ring: 56,
  /** Столбик истории платежей клиента: вовремя — ниже, опоздание и просрочка — выше. */
  historyWidth: 6,
  historyHeight: 14,
  historyTall: 22,
  /**
   * Картинки второй очереди (цикл 11): столбики прогноза на «Сегодня» и на
   * своём экране, полоса возраста долга, полоски «кто сколько принял»,
   * мини-график плитки обзора админки.
   */
  bars: 88,
  barsTall: 160,
  agingBar: 12,
  staffBar: 6,
  tileSpark: 32,
  /**
   * Иллюстрации «Рисунок» (@rasrochka/illustrations, вектор): пустое состояние —
   * art, экран успеха — artLarge, вид товара в строке списка — artSmall, вход — artHero.
   */
  artSmall: 48,
  /** Плитка значка раздела в «Все разделы» и сам значок (11.11.2026). */
  sectionTile: 52,
  sectionGlyph: 30,
  art: 96,
  artLarge: 128,
  artHero: 160,
  /**
   * Редизайн 10.11.2026: аватар в строке и его буква-метка в углу, кольцо
   * оплаты вокруг аватара, строка списка, круглая кнопка-иконка, вид товара
   * в шапке договора.
   */
  avatar: 44,
  avatarBadge: 20,
  avatarRing: 58,
  avatarRingStroke: 3,
  row: 72,
  iconButton: 44,
  productArt: 88,
} as const;

export type CubicBezier = readonly [number, number, number, number];

export const motion = {
  /** ease-out `cubic-bezier(0.16, 1, 0.3, 1)`, без пружин. */
  ease: [0.16, 1, 0.3, 1] as CubicBezier,
  /** Появление блока: прозрачность 0 → 1 и сдвиг riseOffset → 0. */
  rise: 420,
  riseOffset: 12,
  /** Ступенька между блоками экрана. */
  step: 60,
  /** Счёт главной суммы от 0 до итога. */
  count: 800,
  /** Полоса оплаты: scaleX 0 → доля оплаченного. */
  fill: 380,
  /** Шторка снизу. */
  sheet: 420,
  /** Затемнение под шторкой. */
  scrim: 320,
  /** Нажатие: сжатие до pressScale. */
  press: 120,
  pressScale: 0.97,
  /** Экран успокаивается не позже. */
  settle: 1200,
  /** Картинки (цикл 10): заполнение полосы и кольца, появление точки — 150–300 мс. */
  chartFill: 300,
  dotIn: 180,
  /** Объёмная картинка «парит» (цикл 14): вверх-вниз на floatOffset за период float. */
  float: 4200,
  floatOffset: 6,
  /** Редизайн 10.11.2026: ступенька строк списка, рисование кольца, пульс точки «Ждём сегодня». */
  rowStep: 40,
  ringDraw: 1000,
  pulse: 2000,
  /** Карточка со свайпом (заявки, D-109) доезжает до открытой или закрытой. */
  swipe: 240,
} as const;
