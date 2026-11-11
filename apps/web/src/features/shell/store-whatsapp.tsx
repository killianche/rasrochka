// WhatsApp магазина (D-101): номер, по которому покупатель пишет из карточки
// договора и товара (кнопка рядом со «Позвонить»). Пункт меню у имени —
// только владельцу (org.contacts); лист с одним полем, пусто — кнопки нет.
import { t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { orgContactsQueryOptions, saveOrgWhatsapp } from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { FieldLabel, FieldMessage } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { PhoneField } from "@/features/auth/phone-field";
import { isMobileNational, parsePhoneInput, toE164 } from "@/lib/phone";

const W = t.org.whatsapp;

export function StoreWhatsappSheet({ onClose }: { onClose: () => void }) {
  const contacts = useQuery(orgContactsQueryOptions());
  return (
    <BottomSheet title={W.menu} onClose={onClose}>
      {contacts.data ? (
        <StoreWhatsappForm whatsapp={contacts.data.whatsapp} onDone={onClose} />
      ) : contacts.isError ? (
        <FormAlert>{failureText(contacts.error, 0)}</FormAlert>
      ) : (
        <Skeleton className="h-button w-full" />
      )}
    </BottomSheet>
  );
}

function StoreWhatsappForm({ whatsapp, onDone }: { whatsapp: string | null; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [national, setNational] = useState(whatsapp ? parsePhoneInput(whatsapp) : "");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => saveOrgWhatsapp(national === "" ? null : toE164(national)),
    onSuccess: (data) => {
      queryClient.setQueryData(orgContactsQueryOptions().queryKey, data);
      onDone();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (national !== "" && !isMobileNational(national)) {
      setError(national.length < 10 ? t.auth.phone.incomplete : t.auth.phone.notMobile);
      return;
    }
    setError(null);
    save.mutate();
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-lg">
      <div className="flex flex-col gap-sm">
        <FieldLabel htmlFor="store-whatsapp" label={W.label} />
        <PhoneField
          id="store-whatsapp"
          name="whatsapp"
          autoComplete="off"
          value={national}
          onValueChange={setNational}
          aria-invalid={error ? true : undefined}
          aria-describedby="store-whatsapp-message"
        />
        <FieldMessage id="store-whatsapp-message" {...(error ? { error } : {})} />
      </div>
      {save.isError ? <FormAlert>{failureText(save.error, 0)}</FormAlert> : null}
      <Button type="submit" disabled={save.isPending} className="w-full">
        {save.isPending ? <Spinner /> : null}
        {save.isPending ? t.common.saving : t.common.save}
      </Button>
    </form>
  );
}
