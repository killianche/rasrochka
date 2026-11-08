// «Выгрузить за месяц» (цикл 11, Д-8): кнопка в «Кассе» у тех, кому можно
// cash.export, и окно с выбором месяца — текущий и CASH.exportMonthsBack прошлых.
// Файл Excel собирает сервер (итоги дня — та же «Касса»), здесь — только выбор.
import { addDays, businessToday, CASH } from "@rasrochka/rules";
import { capitalize, formatMonth, t } from "@rasrochka/texts";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useCan } from "@/access/can";
import { downloadCashMonth } from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { ModalDialog } from "@/components/modal-dialog";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { Download } from "@/components/ui/icons";
import { FormAlert } from "@/features/auth/form-alert";

const E = t.cash.export;

/** Месяцы «YYYY-MM» от текущего назад; прошлый — по умолчанию (бухгалтер сдаёт закрытый месяц). */
export function exportMonths(today = businessToday()): string[] {
  const out: string[] = [];
  let first = `${today.slice(0, 7)}-01`;
  for (let i = 0; i <= CASH.exportMonthsBack; i++) {
    out.push(first.slice(0, 7));
    first = `${addDays(first, -1).slice(0, 7)}-01`;
  }
  return out;
}

export function CashExportButton() {
  const canExport = useCan("cash.export");
  const [open, setOpen] = useState(false);
  if (!canExport) return null;
  return (
    <>
      {/* Тихой ссылкой (цикл 13): главное в «Кассе» — сумма дня, выгрузка — раз в месяц. */}
      <Button variant="link" className="min-h-touch" onClick={() => setOpen(true)}>
        <Download aria-hidden="true" />
        {E.open}
      </Button>
      {open ? <CashExportDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function CashExportDialog({ onClose }: { onClose: () => void }) {
  const months = exportMonths();
  const year = Number(businessToday().slice(0, 4));
  const [month, setMonth] = useState(months[1] ?? months[0] ?? "");
  const save = useMutation({ mutationFn: () => downloadCashMonth(month), onSuccess: onClose });
  return (
    <ModalDialog title={E.title} onClose={onClose}>
      {() => (
        <form
          className="flex flex-col gap-lg"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <p className="text-body text-mute">{E.lead}</p>
          <Field label={E.month}>
            <Select value={month} onChange={(e) => setMonth(e.target.value)}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {capitalize(formatMonth(m, year))}
                </option>
              ))}
            </Select>
          </Field>
          {save.error ? (
            <FormAlert>
              {save.error instanceof ApiFailure ? save.error.message : t.common.somethingWrongRetry}
            </FormAlert>
          ) : null}
          <div className="flex flex-wrap justify-end gap-sm">
            <Button variant="ghost" type="button" onClick={onClose}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? <Spinner /> : <Download aria-hidden="true" />}
              {E.submit}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
