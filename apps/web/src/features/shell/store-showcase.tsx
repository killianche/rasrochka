// Витрина магазина в приложении покупателей (E3.1, D-128): логотип; новый —
// на проверке площадки (D-129), отказ — с причиной. Пункт
// меню у имени — только владельцу (org.showcase). Браузер обрезает картинку
// по центру до квадрата и уменьшает (resizeLogo); нет логотипа — покупатель
// видит буквы названия.
import { ACTION_ICON } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ChangeEvent, useId, useRef } from "react";
import {
  type OrgShowcase,
  orgShowcaseQueryOptions,
  removeOrgLogo,
  uploadOrgLogo,
} from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { FieldMessage } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { PhotoError, resizeLogo } from "@/features/products/photos";

const S = t.org.showcase;

export function StoreShowcaseSheet({ onClose }: { onClose: () => void }) {
  const showcase = useQuery(orgShowcaseQueryOptions());
  return (
    <BottomSheet title={S.menu} onClose={onClose}>
      {showcase.data ? (
        <LogoForm showcase={showcase.data} />
      ) : showcase.isError ? (
        <FormAlert>{failureText(showcase.error, 0)}</FormAlert>
      ) : (
        <Skeleton className="size-product-photo-thumb" />
      )}
    </BottomSheet>
  );
}

function LogoForm({ showcase }: { showcase: OrgShowcase }) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const saved = (data: OrgShowcase) =>
    queryClient.setQueryData(orgShowcaseQueryOptions().queryKey, data);
  const upload = useMutation({
    mutationFn: async (file: File) => uploadOrgLogo(await resizeLogo(file)),
    onSuccess: saved,
  });
  const remove = useMutation({ mutationFn: removeOrgLogo, onSuccess: saved });
  const busy = upload.isPending || remove.isPending;
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) upload.mutate(file);
  };
  const error = upload.error ?? remove.error;
  return (
    <div className="flex flex-col gap-lg">
      {showcase.listed ? null : <FormAlert live={false}>{S.unlisted}</FormAlert>}
      <div className="flex items-center gap-lg">
        {showcase.logoUrl ? (
          <img
            src={showcase.logoUrl}
            alt={S.logoAlt}
            className="size-product-photo-thumb rounded-md object-cover ring-1 ring-hairline"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex size-product-photo-thumb items-center justify-center rounded-md bg-surface-2 text-mute"
          >
            <Icon name={ACTION_ICON.showcase} size="md" />
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-xs">
          <span className="font-semibold">{S.logo}</span>
          <FieldMessage id={hintId} hint={showcase.logoUrl ? S.logoHint : S.logoNone} />
        </div>
      </div>
      {showcase.pendingLogoUrl ? (
        <div className="flex items-center gap-lg">
          <img
            src={showcase.pendingLogoUrl}
            alt={S.pendingAlt}
            className="size-product-photo-thumb rounded-md object-cover ring-1 ring-hairline"
          />
          <FormAlert tone="info" live={false}>
            {S.pending}
          </FormAlert>
        </div>
      ) : showcase.logoReason ? (
        <FormAlert live={false}>{S.rejected(showcase.logoReason)}</FormAlert>
      ) : null}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={pick}
      />
      {error ? (
        <FormAlert>{error instanceof PhotoError ? error.message : failureText(error, 0)}</FormAlert>
      ) : null}
      <Button
        type="button"
        disabled={busy}
        aria-describedby={hintId}
        onClick={() => input.current?.click()}
      >
        {upload.isPending ? <Spinner /> : null}
        {upload.isPending
          ? S.uploading
          : showcase.logoUrl || showcase.pendingLogoUrl
            ? S.replace
            : S.upload}
      </Button>
      {showcase.logoUrl || showcase.pendingLogoUrl ? (
        <Button type="button" variant="ghost" disabled={busy} onClick={() => remove.mutate()}>
          {remove.isPending ? <Spinner /> : null}
          {remove.isPending ? S.removing : S.remove}
        </Button>
      ) : null}
      <p className="text-small text-mute">{S.cropped}</p>
    </div>
  );
}
