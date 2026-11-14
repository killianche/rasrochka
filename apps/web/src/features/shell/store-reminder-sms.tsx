// SMS-напоминания покупателям (E1.7, D-134): за SMS платит магазин (06 §6),
// поэтому выбор — владельцу (org.reminderSms), пункт меню у имени. Выключено —
// напоминаем только push в приложении покупателя. Рядом — сколько SMS ушло с
// 1-го числа, чтобы владелец видел, во что обходится включённое.
import { t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type OrgReminderSms, orgReminderSmsQueryOptions, saveOrgReminderSms } from "@/api/adapter";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { FormAlert, failureText } from "@/features/auth/form-alert";

const S = t.org.reminderSms;

export function StoreReminderSmsSheet({ onClose }: { onClose: () => void }) {
  const sms = useQuery(orgReminderSmsQueryOptions());
  return (
    <BottomSheet title={S.menu} onClose={onClose}>
      {sms.data ? (
        <StoreReminderSmsForm value={sms.data} />
      ) : sms.isError ? (
        <FormAlert>{failureText(sms.error, 0)}</FormAlert>
      ) : (
        <Skeleton className="h-button w-full" />
      )}
    </BottomSheet>
  );
}

export function StoreReminderSmsForm({ value }: { value: OrgReminderSms }) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: saveOrgReminderSms,
    onSuccess: (data) => queryClient.setQueryData(orgReminderSmsQueryOptions().queryKey, data),
  });
  const enabled = save.isPending ? (save.variables ?? value.enabled) : value.enabled;
  return (
    <div className="flex flex-col gap-lg">
      <p className="text-small text-mute">{S.hint}</p>
      <Segmented
        legend={S.label}
        options={[
          { key: "on", label: S.on },
          { key: "off", label: S.offOption },
        ]}
        value={enabled ? "on" : "off"}
        onChange={(k) => save.mutate(k === "on")}
      />
      <p className="text-small" aria-live="polite">
        {enabled ? (value.byDefault ? S.byDefault : null) : S.off}
      </p>
      <p className="text-small text-mute tabular">{S.month(value.smsThisMonth)}</p>
      {save.isError ? <FormAlert>{S.saveError}</FormAlert> : null}
    </div>
  );
}
