// Кнопка «Сканировать паспорт» в формах клиента (фаза 4 п. 2, D-136). Окно
// скана и движок распознавания — отдельные куски: грузятся по нажатию, главный
// бандл кабинета не тяжелеет.
import type { PassportScan } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { type ComponentType, useState } from "react";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { IdCard } from "@/components/ui/icons";
import { FormAlert } from "@/features/auth/form-alert";
import type { PassportScanDialog } from "./passport-scan-dialog";

const S = t.clients.passport.scan;

type Dialog = ComponentType<Parameters<typeof PassportScanDialog>[0]>;

export function PassportScanButton({ onScan }: { onScan: (scan: PassportScan) => void }) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const start = async () => {
    setFailed(false);
    if (dialog) {
      setOpen(true);
      return;
    }
    setLoading(true);
    try {
      const m = await import("./passport-scan-dialog");
      setDialog(() => m.PassportScanDialog);
      setOpen(true);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const Open = open ? dialog : null;
  return (
    <>
      <Button
        type="button"
        variant="soft"
        size="sm"
        onClick={() => void start()}
        disabled={loading}
        className="self-start"
      >
        {loading ? <Spinner /> : <IdCard className="size-icon-md" aria-hidden="true" />}
        {S.open}
      </Button>
      {failed ? <FormAlert>{S.engineFailed}</FormAlert> : null}
      {Open ? <Open onResult={onScan} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
