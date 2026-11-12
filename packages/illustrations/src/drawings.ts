// Рисунки «Рисунок» (ink) — перенос из дизайн-студии (docs/prototype/studio/core/ill.js,
// выбор владельца 12.11.2026: «Премиум» + «Рисунок»). Поле 120×120. Каждый рисунок собран
// из фигур с ролями, вид задаёт ink.ts (inkLayers):
//   body   — основное тело: графитовый контур + сдвинутая мягкая заливка бренда;
//   soft   — вторая поверхность: контур + совсем светлая заливка;
//   accent — акцент: контур + сдвинутая заливка фирменным сине-голубым (одна на рисунок);
//   line   — линии на теле, onAccent — линии на акценте (графит, без заливки);
//   spark  — искры и росчерки фирменным цветом.
// Рисунки, которых не было в студии (предметы товаров, чек, замок…), нарисованы здесь
// в том же стиле: тонкий контур, одна заливка бренда, мягкая подложка.
import type { IllustrationName } from "./index";

export type InkRole = "body" | "soft" | "accent" | "line" | "onAccent" | "spark";

export type InkGeometry =
  | { readonly kind: "path"; readonly d: string }
  | {
      readonly kind: "rect";
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
      readonly rx: number;
    }
  | { readonly kind: "circle"; readonly cx: number; readonly cy: number; readonly r: number };

export interface InkShape {
  readonly role: InkRole;
  readonly geometry: InkGeometry;
  /** Поворот вокруг точки, «rotate(угол cx cy)». */
  readonly transform?: string;
  /** Линия толще (галочка «готово», крестик «нет связи»). */
  readonly bold?: boolean;
}

const path = (role: InkRole, d: string, bold = false): InkShape =>
  bold ? { role, geometry: { kind: "path", d }, bold } : { role, geometry: { kind: "path", d } };
const rect = (
  role: InkRole,
  x: number,
  y: number,
  width: number,
  height: number,
  rx = 0,
  rotate?: readonly [number, number, number],
): InkShape => ({
  role,
  geometry: { kind: "rect", x, y, width, height, rx },
  ...(rotate ? { transform: `rotate(${rotate[0]} ${rotate[1]} ${rotate[2]})` } : {}),
});
const circle = (role: InkRole, cx: number, cy: number, r: number): InkShape => ({
  role,
  geometry: { kind: "circle", cx, cy, r },
});

/** Клетки месяцев календаря: первые acc — оплачены (акцент). */
const cells = (xs: readonly number[], y: number, acc: number) =>
  xs.map((x, i) => rect(i < acc ? "accent" : "soft", x, y, 11, 9, 2));
/** Фестоны навеса магазина. */
const scallops = Array.from({ length: 6 }, () => "a6.333 6.333 0 0 0 12.667 0").join("");
/** Галочка в кружке-акценте (чек, договор, календарь). */
const tick = (cx: number, cy: number, r = 14) => [
  circle("accent", cx, cy, r),
  path("onAccent", `M${cx - 6} ${cy}l4 4 8-8`),
];

export const DRAWINGS: Record<IllustrationName, readonly InkShape[]> = {
  // Готово: галочка и лучи (студия «done»).
  check: [
    circle("accent", 60, 58, 28),
    path("onAccent", "M47 58l9 9 18-18", true),
    path("spark", "M60 14v8M60 94v8M16 58h8M96 58h8M29 27l5 5M91 27l-5 5M29 89l5-5M91 89l-5-5"),
    rect("soft", 17, 36, 7, 7, 1.5, [20, 20.5, 39.5]),
    circle("body", 100, 80, 4),
    circle("soft", 102, 36, 3),
  ],
  // Договор: листы, строки, подпись и печать (студия «contract»).
  contract: [
    rect("soft", 40, 16, 54, 72, 6, [8, 67, 52]),
    rect("body", 26, 22, 56, 76, 6),
    path("line", "M36 38h36M36 47h36M36 56h22"),
    path("spark", "M36 80c4-7 8-9 10-4s2 7 6 2 6-5 8-1 3 4 6 1"),
    ...tick(84, 84),
  ],
  // Пока пусто / покупка: открытая коробка (студия «empty»).
  box: [
    path("body", "M30 52l30-12-10-14-32 12zM90 52L60 40l10-14 32 12z"),
    path("soft", "M30 52l30-12 30 12-30 12z"),
    path("body", "M30 52l30 12v34L30 86z"),
    path("soft", "M90 52L60 64v34l30-12z"),
    circle("accent", 60, 18, 6),
    path("spark", "M46 14l-5-4M74 14l5-4"),
  ],
  // Чек с зубчатым краем и галочкой: платёж принят.
  receipt: [
    path("body", "M32 16h52v80l-6.5-5-6.5 5-6.5-5-6.5 5-6.5-5-6.5 5-6.5-5-6.5 5z"),
    path("line", "M42 32h32M42 42h32M42 52h20M42 66h14"),
    ...tick(86, 78, 13),
    path("spark", "M100 24l5-5M104 36h6"),
  ],
  // Спокойно, сумма не растёт: щит с галочкой (студия «shield»).
  shield: [
    path("body", "M60 16l32 11v23c0 23-14 38-32 46-18-8-32-23-32-46V27z"),
    circle("accent", 60, 56, 16),
    path("onAccent", "M53 56l5 5 10-10"),
    path("spark", "M100 24l4-4M104 34h6M20 26l-4-4"),
  ],
  // Пакеты покупок: задний светлый, передний с ярлыком.
  bags: [
    path("line", "M68 40c0-10 4-15 10-15s10 5 10 15"),
    rect("soft", 58, 38, 40, 54, 4, [6, 78, 65]),
    path("line", "M34 48c0-11 5-16 11-16s11 5 11 16"),
    path("body", "M22 46h46l4 50H18z"),
    rect("accent", 31, 64, 28, 11, 5.5),
    path("spark", "M102 22l5-5M108 34h6"),
  ],
  // График платежей: календарь, оплаченные месяцы закрашены (студия «calendar»).
  calendar: [
    rect("body", 22, 28, 76, 66, 9),
    path("accent", "M22 46V37a9 9 0 0 1 9-9h58a9 9 0 0 1 9 9v9z"),
    path("line", "M42 20v14M78 20v14"),
    ...cells([32, 48, 64, 80], 56, 3),
    ...cells([32, 48, 64], 71, 0),
    ...tick(90, 88),
  ],
  // Смартфон (вид товара; «Как оплатить» — перевод).
  phone: [
    rect("body", 37, 14, 46, 86, 10),
    rect("soft", 43, 24, 34, 62, 4),
    path("line", "M50 38h20M50 46h12M56 93h8"),
    rect("accent", 49, 68, 22, 9, 4.5),
    path("spark", "M94 28l5-5M98 40h6"),
  ],
  // Ноутбук.
  laptop: [
    rect("body", 26, 26, 68, 48, 5),
    rect("soft", 32, 32, 56, 36, 2),
    rect("accent", 40, 40, 24, 8, 4),
    path("line", "M40 56h36"),
    path("body", "M14 78h92l-6 12H20z"),
    path("line", "M52 84h16"),
    path("spark", "M100 18l5-5M104 30h6"),
  ],
  // Покупка частями: телевизор, на экране — месяцы (студия «tv»).
  tv: [
    path("line", "M50 94h20M60 82v12"),
    rect("body", 16, 24, 88, 58, 7),
    rect("soft", 23, 31, 74, 44, 3),
    path("line", "M32 43h26"),
    rect("accent", 32, 56, 13, 8, 2),
    rect("accent", 48, 56, 13, 8, 2),
    rect("body", 64, 56, 13, 8, 2),
    rect("body", 80, 56, 13, 8, 2),
    path("spark", "M104 16l4-4M110 26h6"),
  ],
  // Диван с подушкой.
  couch: [
    rect("soft", 28, 42, 64, 30, 9),
    path("body", "M18 62a8 8 0 0 1 16 0v6h52v-6a8 8 0 0 1 16 0v22a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4z"),
    path("line", "M34 78h52M28 88v6M92 88v6"),
    rect("accent", 40, 48, 18, 15, 5, [-8, 49, 55.5]),
    path("spark", "M100 26l5-5M104 38h6"),
  ],
  // Кровать: изголовье, подушка, одеяло.
  bed: [
    rect("body", 16, 34, 14, 58, 4),
    rect("body", 16, 64, 88, 18, 4),
    rect("soft", 48, 50, 56, 16, 5),
    rect("accent", 30, 50, 18, 13, 5),
    path("line", "M98 82v10M60 74h32"),
    path("spark", "M84 24l5-5M90 36h6"),
  ],
  // Наушники.
  headphones: [
    path("body", "M24 72V60a36 36 0 0 1 72 0v12h-8V60a28 28 0 0 0-56 0v12z"),
    rect("accent", 16, 64, 20, 34, 8),
    rect("accent", 84, 64, 20, 34, 8),
    path("onAccent", "M26 74v14M94 74v14"),
    path("spark", "M104 22l5-5M108 34h6"),
  ],
  // Часы: ремешок, корпус, циферблат.
  watch: [
    rect("soft", 46, 12, 28, 96, 8),
    rect("body", 34, 32, 52, 56, 14),
    rect("soft", 40, 38, 40, 44, 10),
    path("line", "M86 52v12"),
    circle("accent", 60, 60, 13),
    path("onAccent", "M60 53v7l5 4"),
    path("spark", "M98 22l5-5M102 34h6"),
  ],
  // Фотоаппарат.
  camera: [
    path("soft", "M40 40l6-12h28l6 12z"),
    rect("body", 16, 38, 88, 58, 10),
    circle("soft", 60, 67, 20),
    circle("accent", 60, 67, 11),
    path("onAccent", "M54 64a7 7 0 0 1 5-5"),
    path("line", "M84 50h10"),
    path("spark", "M104 22l5-5M108 34h6"),
  ],
  // Игровой джойстик.
  gamepad: [
    path(
      "body",
      "M38 44h44c12 0 20 10 22 24l3 14c2 10-8 16-15 9L82 80H38L28 91c-7 7-17 1-15-9l3-14c2-14 10-24 22-24z",
    ),
    path("line", "M36 57v16M28 65h16"),
    rect("soft", 52, 58, 16, 6, 3),
    circle("accent", 80, 60, 5),
    circle("accent", 90, 70, 5),
    path("spark", "M100 26l5-5M104 38h6"),
  ],
  // Автомобиль.
  car: [
    path(
      "body",
      "M14 80V68a6 6 0 0 1 6-6h8l10-16a8 8 0 0 1 7-4h30a8 8 0 0 1 7 4l10 16h8a6 6 0 0 1 6 6v12a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z",
    ),
    path("soft", "M38 62l8-13h12v13zM66 62V49h12l8 13z"),
    path("line", "M98 70h4M14 72h6"),
    circle("accent", 36, 84, 10),
    circle("accent", 84, 84, 10),
    path("onAccent", "M36 84h.5M84 84h.5", true),
    path("spark", "M100 30l5-5M104 42h6"),
  ],
  // Магазин с навесом (студия «shop»).
  store: [
    rect("body", 26, 50, 68, 46, 3),
    path("accent", `M22 50${scallops}l-8-20H30z`),
    path("onAccent", "M41 30l-3 20M60 30v20M79 30l3 20"),
    rect("soft", 33, 66, 11, 12, 2),
    rect("soft", 76, 66, 11, 12, 2),
    rect("soft", 50, 68, 20, 28, 2),
  ],
  // Счёты: калькулятор рассрочки.
  abacus: [
    rect("body", 18, 22, 84, 76, 6),
    rect("soft", 26, 30, 68, 60, 3),
    path("line", "M26 44h68M26 60h68M26 76h68"),
    circle("accent", 34, 44, 4.5),
    circle("accent", 44, 44, 4.5),
    circle("accent", 54, 44, 4.5),
    circle("accent", 34, 60, 4.5),
    circle("accent", 44, 60, 4.5),
    circle("accent", 34, 76, 4.5),
    circle("soft", 86, 44, 4.5),
    circle("soft", 76, 60, 4.5),
    circle("soft", 86, 60, 4.5),
    circle("soft", 66, 76, 4.5),
    circle("soft", 76, 76, 4.5),
    circle("soft", 86, 76, 4.5),
  ],
  // Ценник на нитке: условия рассрочки.
  label: [
    path("spark", "M38 38C30 24 20 18 12 22"),
    path("body", "M24 30a8 8 0 0 1 8-8h28l38 38a6 6 0 0 1 0 8.5L68.5 98a6 6 0 0 1-8.5 0L24 62z"),
    circle("accent", 40, 38, 7),
    path("line", "M54 62l16 16M62 54l16 16"),
  ],
  // Замок: подтверждение личности, нет доступа.
  lock: [
    path("body", "M36 54V40a24 24 0 0 1 48 0v14h-9V40a15 15 0 0 0-30 0v14z"),
    rect("body", 26, 52, 68, 48, 10),
    circle("accent", 60, 72, 9),
    path("onAccent", "M60 72v8"),
    path("spark", "M100 26l5-5M104 38h6M18 30l-4-4"),
  ],
  // Кошелёк: первый вход, «покупайте частями» (студия «wallet»).
  wallet: [
    rect("soft", 30, 20, 46, 30, 4, [-10, 53, 35]),
    path("line", "M42 30l20-4"),
    rect("body", 16, 38, 82, 58, 10),
    rect("accent", 72, 56, 34, 22, 7),
    circle("onAccent", 83, 67, 3),
    path("spark", "M100 22l5-5M106 34h6"),
  ],
  // Подарок: рассрочка закрыта (студия «gift»).
  gift: [
    rect("body", 26, 52, 68, 44, 5),
    rect("soft", 20, 38, 80, 16, 4),
    rect("accent", 54, 38, 12, 58, 0),
    path("line", "M60 38c-6-12-22-14-22-4 0 6 12 4 22 4zM60 38c6-12 22-14 22-4 0 6-12 4-22 4z"),
    path("spark", "M16 22l4 4M106 20l-4 4M108 46h7"),
  ],
  // Нет связи: облако зачёркнуто (студия «offline»).
  offline: [
    path("body", "M36 84h48a18 18 0 0 0 3-35.8A24 24 0 0 0 42 50a17 17 0 0 0-6 34z"),
    path("line", "M32 34l56 56", true),
    circle("accent", 90, 88, 12),
    path("onAccent", "M90 82v6M90 94v.5", true),
    path("spark", "M20 40l-4-4M102 28l4-4"),
  ],
  // Ничего не нашли: лупа (студия «search»).
  search: [
    path("body", "M70 72l8-8 22 22a5.66 5.66 0 0 1-8 8z"),
    circle("soft", 50, 50, 27),
    path("line", "M37 46a14 14 0 0 1 12-11"),
    circle("accent", 96, 30, 7),
    path("spark", "M14 28l5 3M20 86l-5 3"),
  ],
};
