// WhatsApp магазина (D-101): номер, по которому покупатель пишет из карточки
// договора и товара (кнопка рядом со «Позвонить»). Пункт меню у имени —
// только владельцу (org.contacts); пусто — кнопки нет. Там же город магазина
// (D-125) — по нему покупатель находит магазин в фильтре «Город».
import { t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import {
  type OrgContacts,
  orgContactsQueryOptions,
  saveOrgCity,
  saveOrgWhatsapp,
} from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { FieldLabel, FieldMessage, Select } from "@/components/ui/field";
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
        <StoreWhatsappForm contacts={contacts.data} onDone={onClose} />
      ) : contacts.isError ? (
        <FormAlert>{failureText(contacts.error, 0)}</FormAlert>
      ) : (
        <Skeleton className="h-button w-full" />
      )}
    </BottomSheet>
  );
}

function StoreWhatsappForm({ contacts, onDone }: { contacts: OrgContacts; onDone: () => void }) {
  const queryClient = useQueryClient();
  const { whatsapp } = contacts;
  const [national, setNational] = useState(whatsapp ? parsePhoneInput(whatsapp) : "");
  const [cityId, setCityId] = useState(contacts.cityId);
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    // Сначала номер: его сервер может не принять, город — из списка, и тогда
    // ничего не сохранится наполовину.
    mutationFn: async () => {
      const saved = await saveOrgWhatsapp(national === "" ? null : toE164(national));
      return cityId !== contacts.cityId ? saveOrgCity(cityId) : saved;
    },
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
      <div className="flex flex-col gap-sm">
        <FieldLabel htmlFor="store-city" label={W.city} />
        <Select
          id="store-city"
          name="city"
          value={cityId === null ? "" : String(cityId)}
          onChange={(e) => setCityId(e.target.value === "" ? null : Number(e.target.value))}
          aria-describedby="store-city-message"
        >
          <option value="">{W.cityNone}</option>
          {contacts.cities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <FieldMessage id="store-city-message" hint={W.cityHint} />
      </div>
      {save.isError ? <FormAlert>{failureText(save.error, 0)}</FormAlert> : null}
      <Button type="submit" disabled={save.isPending} className="w-full">
        {save.isPending ? <Spinner /> : null}
        {save.isPending ? t.common.saving : t.common.save}
      </Button>
    </form>
  );
}
