// Значки разделов (просьба владельца 11.11.2026): свой набор для меню — у
// каждого раздела свой рисунок в одном стиле. Сетка 24, линия — size.iconStroke,
// как у Lucide, плюс два слоя поверх линии:
//   • подложка — та же краска, прозрачность --glyph-tint (по умолчанию 16 %);
//   • акцент — одна деталь со смыслом (сегодняшний день, оплаченные доли,
//     застёжка кассы), цвет --glyph-accent (по умолчанию — цвет значка).
// На синей плитке (утилита glyph-tile-hero) значок белый,
// подложка плотнее, акцент — голубой --material-fill.
// Служебные иконки по-прежнему Lucide из реестра icons.ts (09 §9).
import { size } from "@rasrochka/tokens";
import type { SectionId } from "@/access/sections";

const tint = { fill: "currentColor", stroke: "none", opacity: "var(--glyph-tint, 0.16)" } as const;
const accent = { fill: "var(--glyph-accent, currentColor)", stroke: "none" } as const;
const line = { fill: "none" } as const;

const GLYPHS: Record<SectionId, React.ReactNode> = {
  // Календарь: сегодняшний день — залитая клетка.
  today: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="3.5" {...tint} />
      <rect x="3" y="5" width="18" height="16" rx="3.5" {...line} />
      <path d="M3 10h18M8 3v4M16 3v4" {...line} />
      <circle cx="7.5" cy="14" r="1" fill="currentColor" stroke="none" />
      <circle cx="11" cy="14" r="1" fill="currentColor" stroke="none" />
      <circle cx="7.5" cy="17.5" r="1" fill="currentColor" stroke="none" />
      <rect x="13.25" y="13" width="4.5" height="4.5" rx="1.4" {...accent} />
    </>
  ),
  // Калькулятор: табло — акцент, клавиши — точки.
  calculator: (
    <>
      <rect x="4.5" y="2.5" width="15" height="19" rx="3.5" {...tint} />
      <rect x="4.5" y="2.5" width="15" height="19" rx="3.5" {...line} />
      <rect x="7.75" y="5.75" width="8.5" height="3.75" rx="1.2" {...accent} />
      {[9, 12, 15].map((x) =>
        [13.5, 17.25].map((y) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="1.05" fill="currentColor" stroke="none" />
        )),
      )}
    </>
  ),
  // Рассрочка: договор, а под строкой — платёж долями, две уже оплачены.
  contracts: (
    <>
      <path
        d="M14 2.5H7A2.5 2.5 0 0 0 4.5 5v14A2.5 2.5 0 0 0 7 21.5h10a2.5 2.5 0 0 0 2.5-2.5V8z"
        {...tint}
      />
      <path
        d="M14 2.5H7A2.5 2.5 0 0 0 4.5 5v14A2.5 2.5 0 0 0 7 21.5h10a2.5 2.5 0 0 0 2.5-2.5V8z"
        {...line}
      />
      <path d="M14 2.5V6.5A1.5 1.5 0 0 0 15.5 8h4M8 11.5h5" {...line} />
      <rect x="7.5" y="15" width="2.6" height="2.5" rx="1.25" {...accent} />
      <rect x="11.2" y="15" width="2.6" height="2.5" rx="1.25" {...accent} />
      <rect
        x="14.9"
        y="15"
        width="2.6"
        height="2.5"
        rx="1.25"
        fill="currentColor"
        stroke="none"
        opacity="0.35"
      />
    </>
  ),
  // Клиенты: двое, ближний — с подложкой.
  clients: (
    <>
      <circle cx="16.5" cy="7.5" r="2.5" {...line} />
      <path d="M16 13a5 5 0 0 1 5 5v1" {...line} />
      <circle cx="9" cy="8" r="3.25" {...tint} />
      <circle cx="9" cy="8" r="3.25" {...line} />
      <path d="M3 20v-.5a6 6 0 0 1 12 0v.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" {...tint} />
      <path d="M3 20v-.5a6 6 0 0 1 12 0v.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" {...line} />
    </>
  ),
  // Касса: кошелёк с купюрой, застёжка — акцент.
  cash: (
    <>
      <path d="M6 7l9.4-3.5a1.5 1.5 0 0 1 1.9.9L18.3 7" {...line} />
      <rect x="3" y="7" width="18" height="13.5" rx="3.5" {...tint} />
      <rect x="3" y="7" width="18" height="13.5" rx="3.5" {...line} />
      <path d="M21 11h-3.75a2.75 2.75 0 0 0 0 5.5H21" {...line} />
      <circle cx="17.4" cy="13.75" r="1.15" {...accent} />
    </>
  ),
  // Заявки: лоток входящих, новая заявка — акцент.
  requests: (
    <>
      <path
        d="M3.5 13.5 6 5.5A2.5 2.5 0 0 1 8.4 4h7.2A2.5 2.5 0 0 1 18 5.5l2.5 8V18a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18z"
        {...tint}
      />
      <path
        d="M3.5 13.5 6 5.5A2.5 2.5 0 0 1 8.4 4h7.2A2.5 2.5 0 0 1 18 5.5l2.5 8V18a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18z"
        {...line}
      />
      <path d="M3.5 13.5H8l1.5 2.5h5l1.5-2.5h4.5" {...line} />
      <rect x="9" y="7.25" width="6" height="2.5" rx="1.25" {...accent} />
    </>
  ),
  // Товары: коробка, скотч — акцент.
  products: (
    <>
      <path d="M12 2.75 20 7v10l-8 4.25L4 17V7z" {...tint} />
      <path d="M12 2.75 20 7v10l-8 4.25L4 17V7z" {...line} />
      <path d="M4 7l8 4.25L20 7M12 11.25v10" {...line} />
      <path d="M7.75 4.9l8 4.2v3.4" fill="none" stroke="var(--glyph-accent, currentColor)" />
    </>
  ),
  // Условия: ценник с дырочкой и двумя строками — сроки.
  tariffs: (
    <>
      <path
        d="M3 12.2V5a2 2 0 0 1 2-2h7.2a2 2 0 0 1 1.4.6l7.3 7.3a2 2 0 0 1 0 2.8l-7.7 7.7a2 2 0 0 1-2.8 0l-6.8-6.8a2 2 0 0 1-.6-1.4z"
        {...tint}
      />
      <path
        d="M3 12.2V5a2 2 0 0 1 2-2h7.2a2 2 0 0 1 1.4.6l7.3 7.3a2 2 0 0 1 0 2.8l-7.7 7.7a2 2 0 0 1-2.8 0l-6.8-6.8a2 2 0 0 1-.6-1.4z"
        {...line}
      />
      <circle cx="7.75" cy="7.75" r="1.6" {...accent} />
      <path d="M10.75 13.75l3-3M13 16l3-3" {...line} />
    </>
  ),
  // Сотрудники: бейдж на клипсе, фото — акцент.
  staff: (
    <>
      <rect x="3.5" y="5.5" width="17" height="15" rx="3" {...tint} />
      <rect x="3.5" y="5.5" width="17" height="15" rx="3" {...line} />
      <rect x="9.5" y="2.5" width="5" height="4.5" rx="1.25" {...line} />
      <circle cx="9" cy="12" r="2.1" {...accent} />
      <path d="M6 17.25a3.3 3.3 0 0 1 6 0M14.5 11.5h3M14.5 15h3" {...line} />
    </>
  ),
  // Отчёты: столбцы растут, последний — акцент.
  reports: (
    <>
      <rect x="4.75" y="12" width="3.75" height="8.5" rx="1.2" {...tint} />
      <rect x="4.75" y="12" width="3.75" height="8.5" rx="1.2" {...line} />
      <rect x="10.25" y="8" width="3.75" height="12.5" rx="1.2" {...tint} />
      <rect x="10.25" y="8" width="3.75" height="12.5" rx="1.2" {...line} />
      <rect x="15.75" y="3.5" width="3.75" height="17" rx="1.2" {...accent} />
      <path d="M3 20.5h18" {...line} />
    </>
  ),
  // Обзор платформы: четыре плитки, главная — акцент.
  "admin-overview": (
    <>
      <rect x="3.5" y="3.5" width="7" height="9" rx="2" {...accent} />
      <rect x="13.5" y="3.5" width="7" height="5" rx="2" {...tint} />
      <rect x="13.5" y="3.5" width="7" height="5" rx="2" {...line} />
      <rect x="13.5" y="11.5" width="7" height="9" rx="2" {...tint} />
      <rect x="13.5" y="11.5" width="7" height="9" rx="2" {...line} />
      <rect x="3.5" y="15.5" width="7" height="5" rx="2" {...line} />
    </>
  ),
  // Магазины: витрина с маркизой, дверь — акцент.
  "admin-orgs": (
    <>
      <path
        d="M4.5 3.5h15L21 8.5a2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0A2.25 2.25 0 0 1 3 8.5z"
        {...tint}
      />
      <path
        d="M4.5 3.5h15L21 8.5a2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0A2.25 2.25 0 0 1 3 8.5z"
        {...line}
      />
      <path d="M5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8" {...line} />
      <rect x="10" y="15" width="4" height="6" rx="1" {...accent} />
    </>
  ),
  // Проверка витрины: щит с галочкой.
  "admin-moderation": (
    <>
      <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" {...tint} />
      <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" {...line} />
      <path d="M9 12l2 2 4-4" fill="none" stroke="var(--glyph-accent, currentColor)" />
    </>
  ),
  // Люди: человек и лупа.
  "admin-people": (
    <>
      <circle cx="9.5" cy="7.5" r="3.5" {...tint} />
      <circle cx="9.5" cy="7.5" r="3.5" {...line} />
      <path d="M3 20a6.5 6.5 0 0 1 9-6" {...line} />
      <circle cx="16.75" cy="16.25" r="3" {...tint} />
      <circle cx="16.75" cy="16.25" r="3" {...line} />
      <path d="M19 18.5l2 2" fill="none" stroke="var(--glyph-accent, currentColor)" />
    </>
  ),
  // Уведомления: колокольчик, новое — акцент.
  "admin-notifications": (
    <>
      <path
        d="M6 10a6 6 0 0 1 12 0c0 4.3 1.5 6.3 2.4 7.1a.6.6 0 0 1-.4 1.1H4a.6.6 0 0 1-.4-1.1C4.5 16.3 6 14.3 6 10z"
        {...tint}
      />
      <path
        d="M6 10a6 6 0 0 1 12 0c0 4.3 1.5 6.3 2.4 7.1a.6.6 0 0 1-.4 1.1H4a.6.6 0 0 1-.4-1.1C4.5 16.3 6 14.3 6 10z"
        {...line}
      />
      <path d="M10 20.75a2.25 2.25 0 0 0 4 0" {...line} />
      <circle cx="19.25" cy="4" r="1.9" {...accent} />
    </>
  ),
  // Журнал: лист со строками и галочкой проверки.
  "admin-audit": (
    <>
      <rect x="4.5" y="2.5" width="15" height="19" rx="3" {...tint} />
      <rect x="4.5" y="2.5" width="15" height="19" rx="3" {...line} />
      <path d="M8.5 7.5h7M8.5 11h7M8.5 14.5h3" {...line} />
      <path d="M13 16.25l1.75 1.75 3-3.25" fill="none" stroke="var(--glyph-accent, currentColor)" />
    </>
  ),
};

/** Значок раздела; декоративный — название раздела рядом. */
export function SectionGlyph({ id, className }: { id: SectionId; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      stroke="currentColor"
      strokeWidth={size.iconStroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {GLYPHS[id]}
    </svg>
  );
}
