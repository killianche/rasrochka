// Контраст по WCAG 2.x и список пар, которые обязаны его держать (09 §2.2).
// Изменили токен — тест пройдётся по всем парам во всех темах: «Небо», «Тетрадь»
// и «Сейф» веб-кабинета (D-144).

import { type ColorToken, type WebThemeName, webColors } from "./colors";
import { LATE_INVERSE_THEMES } from "./late";

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGBA = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i;

/** `#RGB`, `#RRGGBB`, `rgb()` и `rgba()` → каналы 0–255 и альфа 0–1. */
export function parseColor(value: string): Rgba {
  const hex = HEX.exec(value);
  if (hex?.[1]) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((d) => d + d).join("") : hex[1];
    return {
      r: Number.parseInt(digits.slice(0, 2), 16),
      g: Number.parseInt(digits.slice(2, 4), 16),
      b: Number.parseInt(digits.slice(4, 6), 16),
      a: 1,
    };
  }
  const rgba = RGBA.exec(value);
  if (rgba) {
    return {
      r: Number(rgba[1]),
      g: Number(rgba[2]),
      b: Number(rgba[3]),
      a: rgba[4] === undefined ? 1 : Number(rgba[4]),
    };
  }
  throw new Error(`Не цвет: ${value}`);
}

/** Полупрозрачный цвет поверх непрозрачной подложки. */
function over(fg: Rgba, bg: Rgba): Rgba {
  return {
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  };
}

function hex(n: number): string {
  return Math.round(n).toString(16).padStart(2, "0").toUpperCase();
}

/** Полупрозрачный `fg` поверх непрозрачного `bg` → итоговый цвет `#RRGGBB`. */
export function composite(fg: string, bg: string): string {
  const { r, g, b } = over(parseColor(fg), parseColor(bg));
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/** Самая светлая точка материальной карточки: блик `materialGlow` поверх начала градиента. */
export function glowPeak(theme: WebThemeName): string {
  return composite(webColors[theme].materialGlow, webColors[theme].materialFrom);
}

/** Ссылка на самую светлую точку материала: подставляется по теме в resolvePair. */
export const GLOW_PEAK = "glowPeak";

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance({ r, g, b }: Rgba): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/**
 * Отношение контраста 1–21. Полупрозрачный `fg` сначала накладывается на `bg`;
 * сама подложка должна быть непрозрачной — иначе контраст не определён.
 */
export function contrast(fg: string, bg: string): number {
  const back = parseColor(bg);
  if (back.a !== 1) throw new Error(`Подложка должна быть непрозрачной: ${bg}`);
  const front = over(parseColor(fg), back);
  const [hi, lo] = [luminance(front), luminance(back)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Токен темы, `glowPeak` или литерал цвета, одинаковый в обеих темах. */
export type ColorRef = ColorToken | (string & {});

export interface ContrastPair {
  fg: ColorRef;
  bg: ColorRef;
  /** 4,5 — текст; 3 — иконки, края полей, полосы. */
  min: 4.5 | 3;
  /** Где пара встречается в интерфейсе. */
  use: string;
  /** Пара есть только в этой теме (например, контур «Тетради»). */
  only?: WebThemeName;
  /** Пары нет в этих темах (там просрочка тёмная, её цвета проверяет late.test.ts). */
  except?: readonly WebThemeName[];
}

const TEXT = 4.5;
const NON_TEXT = 3;

export const contrastPairs: readonly ContrastPair[] = [
  // Текст ≥ 4,5
  { fg: "ink", bg: "canvas", min: TEXT, use: "основной текст и суммы на фоне экрана" },
  { fg: "ink", bg: "surface", min: TEXT, use: "текст в карточке" },
  { fg: "ink", bg: "sheet", min: TEXT, use: "текст в шторке" },
  { fg: "mute", bg: "canvas", min: TEXT, use: "вторичный текст на фоне экрана" },
  { fg: "mute", bg: "surface", min: TEXT, use: "вторичный текст в карточке" },
  { fg: "mute", bg: "sheet", min: TEXT, use: "вторичный текст в шторке" },
  { fg: "onBrand", bg: "brand", min: TEXT, use: "текст на бренде: выбранный чип, значок раздела" },
  { fg: "onBrand", bg: "brandPressed", min: TEXT, use: "текст на нажатом бренде" },
  // Главная кнопка (D-151): свой цвет action — в «Сейфе · день» чёрная, в других темах = brand.
  { fg: "onBrand", bg: "action", min: TEXT, use: "текст главной кнопки" },
  { fg: "onBrand", bg: "actionPressed", min: TEXT, use: "текст нажатой главной кнопки" },
  { fg: "brand", bg: "canvas", min: TEXT, use: "ссылка, активная вкладка" },
  { fg: "brand", bg: "surface", min: TEXT, use: "ссылка в карточке" },
  { fg: "brandSoftInk", bg: "brandSoft", min: TEXT, use: "выбранный сегмент" },
  { fg: "brand", bg: "brandSoft", min: TEXT, use: "ссылка или иконка бренда на выбранном" },
  { fg: "ink", bg: "surfacePressed", min: TEXT, use: "нажатая строка, мягкая кнопка, чип" },
  { fg: "mute", bg: "surfacePressed", min: TEXT, use: "вторая строка нажатой строки" },
  { fg: "mute", bg: "badge", min: TEXT, use: "вторичный текст рядом с бейджем" },
  { fg: "badgeInk", bg: "badge", min: TEXT, use: "бейдж «через 3 дня», «Закрыта»" },
  { fg: "dangerInk", bg: "canvas", min: TEXT, use: "«Просрочка» на фоне экрана" },
  { fg: "dangerInk", bg: "surface", min: TEXT, use: "«Просрочка» в карточке" },
  { fg: "dangerInk", bg: "dangerSoft", min: TEXT, use: "плашка просрочки" },
  { fg: "warningInk", bg: "warningSoft", min: TEXT, use: "«Проверяется магазином»" },
  { fg: "warningInk", bg: "canvas", min: TEXT, use: "«Оплачено 3 000 из 7 100» на фоне экрана" },
  { fg: "warningInk", bg: "surface", min: TEXT, use: "частичная оплата в карточке" },
  { fg: "materialInk", bg: "materialFrom", min: TEXT, use: "текст материальной карточки" },
  { fg: "materialInk", bg: "materialTo", min: TEXT, use: "текст в конце градиента" },
  {
    fg: "materialInkSecondary",
    bg: "materialFrom",
    min: TEXT,
    use: "вторичный текст материальной карточки",
  },
  { fg: "materialInk", bg: GLOW_PEAK, min: TEXT, use: "текст материала под бликом" },
  {
    fg: "materialInkSecondary",
    bg: GLOW_PEAK,
    min: TEXT,
    use: "вторичный текст материала под бликом",
  },
  // Не-текст ≥ 3
  { fg: "fieldEdge", bg: "canvas", min: NON_TEXT, use: "край поля ввода" },
  { fg: "danger", bg: "canvas", min: NON_TEXT, use: "знак просрочки на фоне экрана" },
  { fg: "danger", bg: "surface", min: NON_TEXT, use: "знак просрочки в карточке" },
  { fg: "danger", bg: "dangerSoft", min: NON_TEXT, use: "знак просрочки на плашке" },
  { fg: "brand", bg: "canvas", min: NON_TEXT, use: "полоса оплаты, край выбранного сегмента" },
  // Картинки циклов 10–12 (разбор цикла 12, угол Б): знак графика на карточке ≥ 3.
  {
    fg: "brand",
    bg: "surface",
    min: NON_TEXT,
    use: "столбик прогноза, контур невыбранного столбика, линия плитки",
  },
  { fg: "brand", bg: "surfacePressed", min: NON_TEXT, use: "выбранный столбик на подложке" },
  { fg: "warningInk", bg: "surface", min: NON_TEXT, use: "полоса возраста долга: 1–7 дней" },
  // Знак тона warning (D-151): полоса «с опозданием», точка, возраст долга до 2 недель.
  { fg: "warning", bg: "surface", min: NON_TEXT, use: "полоса и точка «с опозданием» в карточке" },
  { fg: "warning", bg: "canvas", min: NON_TEXT, use: "полоса «с опозданием» на фоне экрана" },
  { fg: "canvas", bg: "warning", min: NON_TEXT, use: "галочка на точке «оплачено с опозданием»" },
  { fg: "danger", bg: "surface", min: NON_TEXT, use: "полоса возраста долга: 8–30 дней" },
  { fg: "dangerInk", bg: "surface", min: NON_TEXT, use: "полоса возраста долга: 31–90 дней" },
  { fg: "ink", bg: "surface", min: NON_TEXT, use: "полоса возраста долга: больше 90 дней" },
  { fg: "mute", bg: "surface", min: NON_TEXT, use: "пунктир прошлого периода" },
  // Редизайн 10.11.2026: белые карточки на холсте, плитки surface2, мятная полоса героя.
  { fg: "ink", bg: "surface2", min: TEXT, use: "текст чипа, сегмента, плитки" },
  { fg: "mute", bg: "surface2", min: TEXT, use: "подпись в чипе и плитке" },
  { fg: "brandSoftInk", bg: "surface2", min: TEXT, use: "выбранное в сегменте на плитке" },
  { fg: "brandSoftInk", bg: "brandSoft", min: TEXT, use: "аватар «А», выбранная строка" },
  { fg: "fieldEdge", bg: "surface", min: NON_TEXT, use: "край поля в карточке" },
  { fg: "heat", bg: "surface", min: NON_TEXT, use: "полоса дней просрочки на «Сегодня»: начало" },
  { fg: "aging1", bg: "surface", min: NON_TEXT, use: "полоса возраста долга: 8–30 дней" },
  { fg: "aging2", bg: "surface", min: NON_TEXT, use: "полоса возраста долга: 31–90 дней" },
  { fg: "materialFill", bg: "materialFrom", min: NON_TEXT, use: "полоса оплаты на герое" },
  // Первый взнос (D-103): часть полосы, плитка даты и подпись.
  { fg: "down", bg: "surface", min: NON_TEXT, use: "взнос на полосе" },
  { fg: "downInk", bg: "downSoft", min: TEXT, use: "дата и знак на плитке взноса" },
  { fg: "downInk", bg: "surface", min: TEXT, use: "подпись «Взнос» в строке" },
  { fg: "materialDown", bg: "materialFrom", min: NON_TEXT, use: "взнос на полосе героя" },
  // «Оплачено вовремя» (тон good): свой токен — в «Сейфе» шалфей, а не бренд (D-144).
  { fg: "good", bg: "surface", min: NON_TEXT, use: "знак «оплачено вовремя», буква А" },
  { fg: "good", bg: "canvas", min: NON_TEXT, use: "оплаченная часть полосы на фоне экрана" },
  { fg: "goodInk", bg: "goodSoft", min: TEXT, use: "плашка «Оплачено вовремя»" },
  { fg: "onBrand", bg: "good", min: NON_TEXT, use: "галочка в круге «Уже заплатили» (D-153)" },
  { fg: "goodInk", bg: "surface", min: TEXT, use: "«Оплачено» в карточке" },
  // Стопка карточек кабинета (этап 3 «Сейфа»): шапка и раскрытая карточка — на подложке состояния.
  ...(
    ["stackLate", "stackBlue", "stackGreen", "stackViolet", "stackPending", "stackClosed"] as const
  ).flatMap((bg): ContrastPair[] => {
    const except = bg === "stackLate" ? LATE_INVERSE_THEMES : undefined;
    return [
      { fg: "ink", bg, min: TEXT, use: "имя и сумма в карточке стопки", except },
      { fg: "mute", bg, min: TEXT, use: "товар и подпись к сумме в карточке стопки", except },
      {
        fg: "brand",
        bg,
        min: TEXT,
        use: "ссылка «Карточка покупателя» в раскрытой карточке",
        except,
      },
    ];
  }),
  {
    fg: "dangerInk",
    bg: "stackLate",
    min: TEXT,
    use: "«просрочено» и дни в карточке просрочки",
    except: LATE_INVERSE_THEMES,
  },
  {
    fg: "warningInk",
    bg: "stackLate",
    min: TEXT,
    use: "обещание оплатить в карточке просрочки",
    except: LATE_INVERSE_THEMES,
  },
  { fg: "warningInk", bg: "stackPending", min: TEXT, use: "«ждёт подписи» в янтарной карточке" },
  // «Тетрадь» (D-104): контур карточек и кнопок различим на холсте и на карточке.
  {
    fg: "line",
    bg: "canvas",
    min: NON_TEXT,
    use: "контур карточки и кнопки",
    only: "tetrad",
  },
];

function resolve(ref: ColorRef, theme: WebThemeName): string {
  if (ref === GLOW_PEAK) return glowPeak(theme);
  const palette = webColors[theme];
  return ref in palette ? palette[ref as ColorToken] : ref;
}

/** Пара с подставленными значениями темы. */
export function resolvePair(pair: ContrastPair, theme: WebThemeName): { fg: string; bg: string } {
  return { fg: resolve(pair.fg, theme), bg: resolve(pair.bg, theme) };
}
