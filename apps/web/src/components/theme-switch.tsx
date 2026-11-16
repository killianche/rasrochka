// Переключатель темы: «Сейф» / «День» / «Небо» / «Тетрадь» (09 §10, D-104, D-144, D-147). Настоящие
// радиокнопки (стрелки и Tab работают сами), вид — сегменты по токенам:
// выбранный — фон brand-soft, текст brand-soft-ink, край 2 px brand.
import { t } from "@rasrochka/texts";
import { WEB_THEMES } from "@rasrochka/tokens";
import { Radio } from "@/components/ui/field";
import { setThemePreference, type ThemePreference, useThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** Пункты по порядку WEB_THEMES: «Сейф» — первый, он и по умолчанию в кабинете. */
export const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> =
  WEB_THEMES.map((value) => ({ value, label: t.states.theme[value] }));

export function ThemeSwitch({ className }: { className?: string }) {
  const current = useThemePreference();
  return (
    <fieldset
      className={cn("m-0 flex min-w-0 gap-xxs rounded-full border-0 bg-surface-2 p-xxs", className)}
    >
      <legend className="sr-only">{t.common.theme}</legend>
      {THEME_OPTIONS.map(({ value, label }) => (
        <label
          key={value}
          className={cn(
            "flex h-touch min-w-touch flex-1 cursor-pointer items-center justify-center rounded-full text-mute",
            "transition-[background-color,color] duration-(--duration-press) ease-premium hover:text-ink",
            "has-checked:bg-brand-soft has-checked:text-brand-soft-ink has-checked:ring-2 has-checked:ring-brand has-checked:ring-inset",
            "has-focus-visible:outline-2 has-focus-visible:outline-brand has-focus-visible:outline-offset-2",
          )}
        >
          <Radio
            name="theme"
            value={value}
            checked={current === value}
            onChange={() => setThemePreference(value)}
            className="sr-only"
          />
          <span className="text-small-strong">{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
