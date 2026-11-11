// Поля форм (09 §4.1, цикл 10) — один набор на кабинет, админку и демо: Поле
// (подпись, подсказка, ошибка, связи aria), Ввод, Выбор, Дата, Текст, Счётчик,
// Сетка формы и Низ формы. Вид — одна строка `fieldControl` на токенах
// `--field-*` (packages/tokens/src/field.ts): поменял высоту или рамку там —
// поменялось на всех экранах. Голые <input>/<select>/<textarea> вне
// components/ui ловит `pnpm check` (scripts/check-sources.mjs).
import { formatDate, t } from "@rasrochka/texts";
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
} from "react";
import { CalendarDays, ChevronDown, Minus, Plus, Search } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { FormAlert } from "@/features/auth/form-alert";
import { cn } from "@/lib/utils";

/** Коробка поля: высота, край, заливка, шрифт ≥ 16 (иначе iOS увеличивает страницу). */
const fieldBox = [
  "box-border block h-field w-full min-w-0 rounded-field border border-(--field-edge) bg-field-fill px-field-x",
  "text-field text-field-ink",
  "transition-[border-color,box-shadow] duration-(--duration-press) ease-premium",
].join(" ");

/** Состояния самого элемента ввода: фокус, ошибка, выключено, только чтение. */
export const fieldControl = cn(
  fieldBox,
  "outline-none placeholder:text-field-placeholder",
  "focus-visible:border-field-focus focus-visible:ring-1 focus-visible:ring-field-focus",
  "aria-invalid:border-field-error aria-invalid:ring-1 aria-invalid:ring-field-error",
  "disabled:cursor-not-allowed disabled:bg-field-disabled disabled:text-field-disabled-ink",
  // Не :read-only — его браузер ставит и выбору (select); только атрибут readonly.
  "[&[readonly]]:bg-field-disabled [&[readonly]]:text-field-disabled-ink",
);

/** Те же состояния для обёртки (дата, счётчик): по фокусу и ошибке внутри. */
const fieldWrap = cn(
  fieldBox,
  "relative flex items-center gap-sm",
  "has-focus-visible:border-field-focus has-focus-visible:ring-1 has-focus-visible:ring-field-focus",
  "has-aria-invalid:border-field-error has-aria-invalid:ring-1 has-aria-invalid:ring-field-error",
  "has-disabled:bg-field-disabled has-disabled:text-field-disabled-ink",
);

// ------------------------------------------------------------------ Поле

interface FieldIds {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
}
const FieldContext = createContext<FieldIds | null>(null);

/** id, aria-describedby и aria-invalid для элемента внутри <Field>. */
function useFieldIds(props: {
  id?: string | undefined;
  "aria-describedby"?: string | undefined;
  "aria-invalid"?: ComponentProps<"input">["aria-invalid"];
}) {
  const ctx = useContext(FieldContext);
  const describedBy = [props["aria-describedby"], ctx?.describedBy].filter(Boolean).join(" ");
  return {
    id: props.id ?? ctx?.id,
    "aria-describedby": describedBy || undefined,
    "aria-invalid": props["aria-invalid"] ?? (ctx?.invalid ? true : undefined),
    ...(ctx?.required ? { "aria-required": true as const } : {}),
  };
}

export function FieldLabel({
  htmlFor,
  label,
  optional,
  className,
}: {
  htmlFor: string;
  label: ReactNode;
  optional?: boolean;
  className?: string;
}) {
  return (
    <Label htmlFor={htmlFor} {...(className ? { className } : {})}>
      {label}
      {optional ? <span className="font-normal text-mute">{t.common.optional}</span> : null}
    </Label>
  );
}

export function FieldMessage({
  id,
  error,
  hint,
}: {
  id: string;
  error?: string;
  hint?: ReactNode;
}) {
  if (error) {
    return (
      <div id={id}>
        <FormAlert live={false}>{error}</FormAlert>
      </div>
    );
  }
  return hint ? (
    <p id={id} className="text-small text-mute">
      {hint}
    </p>
  ) : null;
}

/**
 * Поле: подпись над, элемент, подсказка или ошибка под. Элемент внутри сам
 * получает id, aria-describedby и aria-invalid — руками связывать не нужно.
 */
export function Field({
  id: givenId,
  label,
  hint,
  error,
  optional,
  required,
  className,
  labelClassName,
  children,
}: {
  id?: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string | undefined;
  optional?: boolean;
  required?: boolean;
  className?: string;
  /** Цвет подписи на тёмной плашке («Не оформлять»). */
  labelClassName?: string;
  children: ReactNode;
}) {
  const auto = useId();
  const id = givenId ?? auto;
  const messageId = `${id}-message`;
  const described = Boolean(error) || hint !== undefined;
  return (
    <FieldContext.Provider
      value={{
        id,
        describedBy: described ? messageId : undefined,
        invalid: Boolean(error),
        required: Boolean(required),
      }}
    >
      <div className={cn("flex min-w-0 flex-col gap-field-label", className)}>
        <FieldLabel
          htmlFor={id}
          label={label}
          {...(optional ? { optional } : {})}
          {...(labelClassName ? { className: labelClassName } : {})}
        />
        {children}
        <FieldMessage
          id={messageId}
          {...(error ? { error } : {})}
          {...(hint !== undefined ? { hint } : {})}
        />
      </div>
    </FieldContext.Provider>
  );
}

// ------------------------------------------------------------------ Элементы

/** Однострочный ввод. Дата — только <DateInput>, число с ± — <Stepper>. */
export function Input({
  className,
  type,
  ...props
}: Omit<ComponentProps<"input">, "type"> & {
  type?: "text" | "tel" | "email" | "search" | "password" | "url";
}) {
  const ids = useFieldIds(props);
  return (
    <input
      type={type}
      data-slot="input"
      {...props}
      {...ids}
      className={cn(fieldControl, className)}
    />
  );
}

/** Выбор из списка: системный список по касанию, свой вид и стрелка, та же высота. */
export function Select({ className, children, ...props }: ComponentProps<"select">) {
  const ids = useFieldIds(props);
  return (
    <div className={cn("relative min-w-0", className)}>
      <select
        {...props}
        {...ids}
        className={cn(fieldControl, "cursor-pointer appearance-none truncate pr-field-select")}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-field-x size-field-icon -translate-y-1/2 text-mute"
      />
    </div>
  );
}

/**
 * Дата: коробка поля с датой нашим форматом («5 декабря 2026 г.») и значком;
 * системный выбор даты открывается по касанию — сам `input type=date` лежит
 * поверх невидимым. Так iOS Safari не растягивает поле за край (WebKit 301648) и
 * не сжимает пустое (198959): ширину и высоту держит коробка.
 */
export function DateInput({
  value,
  onValueChange,
  placeholder = t.common.pickDate,
  format = formatDate,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type" | "value" | "onChange" | "placeholder"> & {
  /** «YYYY-MM-DD» или пусто. */
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  /** Как показать выбранный день: по умолчанию «5 ноября 2026 г.»; «Касса» — с днём недели. */
  format?: (value: string) => string;
}) {
  const ids = useFieldIds(props);
  return (
    <div className={cn(fieldWrap, "cursor-pointer", className)} data-field-control>
      <span className={cn("min-w-0 flex-1 truncate", value ? "" : "text-field-placeholder")}>
        {value ? format(value) : placeholder}
      </span>
      <CalendarDays aria-hidden="true" className="size-field-icon shrink-0 text-mute" />
      <input
        type="date"
        {...props}
        {...ids}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        // На ПК клик по полю, а не только по значку, открывает календарь.
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            // Нет поддержки или нет жеста пользователя — откроется по значку браузера.
          }
          props.onClick?.(e);
        }}
        className="date-native absolute inset-0 m-0 block size-full min-w-0 cursor-pointer appearance-none p-0 opacity-0"
      />
    </div>
  );
}

/**
 * Ввод с текстом по краям в той же коробке: «₽», «18 | ₽ с каждых 100 ₽»,
 * значок поиска. Подпись справа связывается с полем (aria-describedby).
 */
export function AffixInput({
  prefix,
  suffix,
  suffixId,
  className,
  inputClassName,
  ...props
}: Omit<ComponentProps<typeof Input>, "prefix"> & {
  prefix?: ReactNode;
  suffix?: ReactNode;
  suffixId?: string;
  inputClassName?: string;
}) {
  const ids = useFieldIds(props);
  const describedBy = [ids["aria-describedby"], suffix && suffixId ? suffixId : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={cn(fieldWrap, className)} data-field-control>
      {prefix ? (
        <span className="flex shrink-0 items-center text-field text-mute" aria-hidden="true">
          {prefix}
        </span>
      ) : null}
      <input
        {...props}
        {...ids}
        aria-describedby={describedBy || undefined}
        className={cn(
          "h-full w-0 min-w-digits flex-1 bg-transparent text-field text-field-ink outline-none placeholder:text-field-placeholder disabled:cursor-not-allowed",
          inputClassName,
        )}
      />
      {suffix ? (
        <span id={suffixId} className="shrink-0 text-small text-mute">
          {suffix}
        </span>
      ) : null}
    </div>
  );
}

/** Поиск: значок лупы в коробке поля, тот же вид и высота. */
export function SearchInput({
  className,
  ...props
}: Omit<ComponentProps<typeof AffixInput>, "type" | "prefix">) {
  return (
    <AffixInput
      type="search"
      prefix={<Search className="size-icon-md" aria-hidden="true" />}
      {...(className ? { className } : {})}
      {...props}
    />
  );
}

/** Многострочное: та же рамка, от трёх строк, растёт по тексту. */
export function Textarea({ className, value, ref: outer, ...props }: ComponentProps<"textarea">) {
  const ids = useFieldIds(props);
  const own = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const el = own.current;
    if (!el || value === undefined) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return (
    <textarea
      rows={3}
      value={value}
      {...props}
      {...ids}
      ref={(el) => {
        own.current = el;
        if (typeof outer === "function") outer(el);
        else if (outer) outer.current = el;
      }}
      className={cn(
        fieldControl,
        "h-auto min-h-field-textarea resize-none overflow-hidden py-md leading-(--line-height-body)",
        className,
      )}
    />
  );
}

/**
 * Счётчик: «−» · число · «+» в одной рамке, кнопки — квадраты высоты поля
 * (≥ 44). На пределе кнопка выключена; стрелки ↑/↓ на клавиатуре меняют число.
 * Во всю ширину, как соседние поля формы (цикл 11, угол А, А-9): одна колонка
 * ровным краем, число по центру.
 */
export function Stepper({
  value,
  onValueChange,
  min,
  max,
  decreaseLabel,
  increaseLabel,
  className,
  ...props
}: Omit<ComponentProps<"input">, "value" | "onChange" | "min" | "max" | "type"> & {
  value: number;
  onValueChange: (value: number) => void;
  min: number;
  max: number;
  decreaseLabel: string;
  increaseLabel: string;
}) {
  const ids = useFieldIds(props);
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const step =
    "flex h-full aspect-square shrink-0 cursor-pointer items-center justify-center bg-field-stepper text-ink transition-colors duration-(--duration-press) hover:bg-field-stepper-pressed active:bg-field-stepper-pressed disabled:cursor-not-allowed disabled:bg-field-disabled disabled:text-field-disabled-ink";
  return (
    <div className={cn(fieldWrap, "gap-0 overflow-hidden px-0", className)} data-field-control>
      <button
        type="button"
        className={cn(step, "border-r border-(--field-edge)")}
        aria-label={decreaseLabel}
        aria-controls={ids.id}
        disabled={value <= min}
        onClick={() => onValueChange(clamp(value - 1))}
      >
        <Minus className="size-icon-md" aria-hidden="true" />
      </button>
      <input
        inputMode="numeric"
        autoComplete="off"
        {...props}
        {...ids}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        role="spinbutton"
        value={String(value)}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "");
          if (digits !== "") onValueChange(clamp(Number(digits)));
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") onValueChange(clamp(value + 1));
          if (e.key === "ArrowDown") onValueChange(clamp(value - 1));
        }}
        className="h-full min-w-0 flex-1 bg-transparent text-center text-field text-field-ink tabular outline-none"
      />
      <button
        type="button"
        className={cn(step, "border-l border-(--field-edge)")}
        aria-label={increaseLabel}
        aria-controls={ids.id}
        disabled={value >= max}
        onClick={() => onValueChange(clamp(value + 1))}
      >
        <Plus className="size-icon-md" aria-hidden="true" />
      </button>
    </div>
  );
}

/** Флажок и переключатель-кружок — системные, цвета бренда; размер — у места (обычно size-icon-md). */
export function Checkbox({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  return (
    <input type="checkbox" {...props} className={cn("cursor-pointer accent-brand", className)} />
  );
}

export function Radio({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  return <input type="radio" {...props} className={cn("cursor-pointer accent-brand", className)} />;
}

/** Выбор файла: сам элемент скрыт, открывается кнопкой или зоной (label). */
export function FileInput({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  return <input type="file" {...props} className={cn("sr-only", className)} />;
}

// ------------------------------------------------------------------ Раскладка

/** Поля формы столбиком с одним шагом (`field.gap`). */
export function FormGrid({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("flex min-w-0 flex-col gap-field-gap", className)}>{children}</div>;
}

/**
 * Низ формы: главная кнопка на всю ширину. На телефоне прилипает к низу над
 * нижним меню, safe-area и открытой клавиатурой (`--keyboard-inset`,
 * app-layout); на ПК — на своём месте, без полосы.
 */
export function FormFooter({
  className,
  children,
  always = false,
}: {
  className?: string;
  children: ReactNode;
  /** Полоса снизу и на ПК (длинные редакторы: условия, товар, импорт). */
  always?: boolean;
}) {
  return (
    <div
      data-form-footer
      className={cn(
        "sticky bottom-[calc(var(--bottom-bar)+var(--keyboard-inset))] z-10 -mx-lg flex flex-col gap-sm border-t border-hairline bg-chrome backdrop-blur-xl px-lg py-md sm:-mx-xxl sm:px-xxl",
        always ? "" : "lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

// ------------------------------------------------------------------ Готовые поля

/** Текстовое поле целиком: подпись, ввод, подсказка или ошибка. */
export function TextField({
  id,
  label,
  hint,
  optional,
  required,
  value,
  error,
  onChange,
  className,
  ...input
}: {
  id: string;
  label: string;
  hint?: string;
  optional?: boolean;
  required?: boolean;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  className?: string;
} & Omit<ComponentProps<typeof Input>, "id" | "value" | "onChange" | "className" | "required">) {
  return (
    <Field
      id={id}
      label={label}
      {...(hint !== undefined ? { hint } : {})}
      {...(error ? { error } : {})}
      {...(optional ? { optional } : {})}
      {...(required ? { required } : {})}
    >
      <Input
        name={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        {...(className ? { className } : {})}
        {...input}
      />
    </Field>
  );
}

/**
 * После отправки с ошибками — фокус на первое поле с ошибкой: диктор прочитает
 * поле и его ошибку (aria-describedby), клавиатура сразу там (разбор
 * 2026-11-04, угол 2, п. 5; GOV.UK «Error summary», HIG). Ошибки приходят из
 * состояния — фокус ставим после отрисовки.
 */
export function focusFirstInvalid(form: HTMLFormElement | null): void {
  requestAnimationFrame(() => {
    form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}

/** Поле даты целиком: подпись, дата нашим форматом, подсказка или ошибка. */
export function DateField({
  id,
  label,
  hint,
  optional,
  value,
  error,
  onChange,
  ...input
}: {
  id: string;
  label: string;
  hint?: string;
  optional?: boolean;
  value: string;
  error?: string;
  onChange: (value: string) => void;
} & Omit<ComponentProps<typeof DateInput>, "id" | "value" | "onValueChange">) {
  return (
    <Field
      id={id}
      label={label}
      {...(hint !== undefined ? { hint } : {})}
      {...(error ? { error } : {})}
      {...(optional ? { optional } : {})}
    >
      <DateInput name={id} value={value} onValueChange={onChange} {...input} />
    </Field>
  );
}
