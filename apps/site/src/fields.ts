// Поля сайта (цикл 10, «Поля и формы»): одна разметка подписи и поля на все
// страницы; вид — токены поля `--field-*` (packages/tokens/src/field.ts) в
// site.css, тот же, что в кабинете. Голые <input> вне этого файла ловит
// `pnpm check` (scripts/check-sources.mjs).

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface TextFieldSpec {
  id: string;
  name: string;
  label: string;
  type?: "text" | "tel";
  inputMode?: "tel" | "numeric";
  autoComplete?: string;
  placeholder?: string;
}

/** Подпись над полем и само поле; обязательное. */
export function textField(f: TextFieldSpec): string {
  const attrs = [
    `id="${esc(f.id)}"`,
    `name="${esc(f.name)}"`,
    f.type ? `type="${f.type}"` : "",
    f.inputMode ? `inputmode="${f.inputMode}"` : "",
    f.autoComplete ? `autocomplete="${esc(f.autoComplete)}"` : "",
    f.placeholder ? `placeholder="${esc(f.placeholder)}"` : "",
    'class="field"',
    "required",
  ].filter(Boolean);
  return `<div class="field-row"><label for="${esc(f.id)}">${esc(f.label)}</label><input ${attrs.join(" ")}></div>`;
}
