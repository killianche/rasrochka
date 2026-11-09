// Фото документов клиента (E1.3б, D-049; 08 §3 «Клиент»): один короткий блок в
// карточке. Превью размыты (их размывает сервер); снимок целиком — после
// «Просмотр запишется в журнал», в окне, без кнопки «скачать», с водяным
// знаком магазина. Картинка живёт только адресом blob на время окна.
// Роли без права — блока нет; магазину, который не может открыть снимок
// (на проверке), — тихая строка вместо открытия.
import { CLIENTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { useCan, useRoleCan } from "@/access/can";
import {
  addClientDocumentPhoto,
  type ClientDocuments,
  clientDocumentsQueryOptions,
  removeClientDocument,
  viewClientDocumentUrl,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { ModalDialog } from "@/components/modal-dialog";
import { RowMenu } from "@/components/row-menu";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { FileInput } from "@/components/ui/field";
import { ImageOff, ImagePlus } from "@/components/ui/icons";
import { FormAlert } from "@/features/auth/form-alert";
import { PhotoError, resizeDocument } from "@/features/products/photos";

const D = t.clients.documents;

const errorText = (error: unknown) =>
  error instanceof PhotoError || error instanceof ApiFailure
    ? error.message
    : error
      ? t.common.somethingWrongRetry
      : null;

type Doc = ClientDocuments["items"][number];

export function ClientDocumentsBlock({ personId }: { personId: string }) {
  const roleCanSee = useRoleCan("clients.documents");
  const canSee = useCan("clients.documents");
  const canAdd = useCan("clients.edit");
  const canOpen = useCan("clients.passportReveal");
  const docs = useQuery({ ...clientDocumentsQueryOptions(personId), enabled: canSee });
  const [opened, setOpened] = useState<{ doc: Doc; n: number } | null>(null);

  if (!roleCanSee || !canSee) return null;
  const items = docs.data?.items;
  // Пусто и добавить нельзя (магазин только читает) — блока нет вовсе.
  if (items !== undefined && items.length === 0 && !canAdd) return null;

  return (
    <section className="flex flex-col gap-sm" aria-labelledby={`${personId}-docs`}>
      <h2 id={`${personId}-docs`} className="text-heading">
        {D.title}
      </h2>
      {items === undefined ? (
        docs.isError ? (
          <ErrorState
            error={docs.error}
            onRetry={() => void docs.refetch()}
            retrying={docs.isFetching}
          />
        ) : (
          <Spinner />
        )
      ) : (
        <>
          {items.length > 0 ? (
            <ul className="flex flex-wrap gap-sm">
              {items.map((doc, i) => (
                <li key={doc.id}>
                  <button
                    type="button"
                    disabled={!canOpen}
                    onClick={() => setOpened({ doc, n: i + 1 })}
                    aria-label={D.thumb(i + 1)}
                    className="grid size-document-thumb cursor-pointer place-items-center overflow-hidden rounded-lg bg-surface outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-default"
                  >
                    {doc.preview ? (
                      <img src={doc.preview} alt="" className="size-full object-cover" />
                    ) : (
                      <ImageOff className="size-icon-md text-mute" aria-hidden="true" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {items.length > 0 && !canOpen ? (
            <p className="text-small text-mute">{D.pendingStore}</p>
          ) : null}
          {canAdd ? <AddPhoto personId={personId} count={items.length} /> : null}
        </>
      )}
      {opened ? (
        <DocumentDialog
          personId={personId}
          doc={opened.doc}
          canRemove={canAdd}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </section>
  );
}

function AddPhoto({ personId, count }: { personId: string; count: number }) {
  const id = useId();
  const queryClient = useQueryClient();
  const add = useMutation({
    mutationFn: async (file: File) => addClientDocumentPhoto(personId, await resizeDocument(file)),
    onSuccess: (list) =>
      queryClient.setQueryData(clientDocumentsQueryOptions(personId).queryKey, list),
  });
  if (count >= CLIENTS.documentPhotosPerClient) {
    return <p className="text-small text-mute">{D.limit()}</p>;
  }
  const error = errorText(add.error);
  return (
    <div className="flex flex-col gap-xs">
      <label
        htmlFor={`${id}-file`}
        aria-disabled={add.isPending}
        className={buttonVariants({ variant: "soft", className: "self-start" })}
      >
        {add.isPending ? <Spinner /> : <ImagePlus className="size-icon-md" aria-hidden="true" />}
        {add.isPending ? D.adding : D.add}
      </label>
      <FileInput
        id={`${id}-file`}
        accept="image/jpeg,image/png,image/webp"
        disabled={add.isPending}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) add.mutate(file);
          e.target.value = "";
        }}
      />
      {count === 0 ? <p className="text-small text-mute">{D.hint}</p> : null}
      {error ? <FormAlert>{error}</FormAlert> : null}
    </div>
  );
}

/** Подтвердить → снимок целиком → (тихо, через «Ещё») убрать. */
function DocumentDialog({
  personId,
  doc,
  canRemove,
  onClose,
}: {
  personId: string;
  doc: Doc;
  canRemove: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [url, setUrl] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  // Окно закрыли, пока снимок грузился, — адрес сразу освобождаем: иначе
  // расшифрованный снимок остался бы в памяти вкладки.
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const open = useMutation({
    mutationFn: () => viewClientDocumentUrl(personId, doc.id),
    onSuccess: (next) => {
      if (mounted.current) setUrl(next);
      else URL.revokeObjectURL(next);
    },
  });
  const remove = useMutation({
    mutationFn: () => removeClientDocument(personId, doc.id),
    onSuccess: (list) => {
      queryClient.setQueryData(clientDocumentsQueryOptions(personId).queryKey, list);
      onClose();
    },
  });
  // Окно закрыли — адрес blob больше не нужен.
  useEffect(() => {
    if (url === null) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);

  const confirmActions = (
    <div className="flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
      <Button type="button" variant="ghost" onClick={onClose}>
        {D.cancel}
      </Button>
      <Button type="button" onClick={() => open.mutate()} disabled={open.isPending}>
        {open.isPending ? <Spinner /> : null}
        {open.isPending ? D.opening : D.open}
      </Button>
    </div>
  );

  return (
    <ModalDialog title={url === null ? D.confirmTitle : D.viewerTitle} onClose={onClose}>
      {() =>
        url === null ? (
          <>
            <p className="text-body">{D.confirmText}</p>
            {open.isError ? <FormAlert>{errorText(open.error)}</FormAlert> : null}
            {confirmActions}
          </>
        ) : removing ? (
          <>
            <p className="text-body">{D.removeConfirm}</p>
            {remove.isError ? <FormAlert>{errorText(remove.error)}</FormAlert> : null}
            <div className="flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
              <Button type="button" variant="ghost" onClick={() => setRemoving(false)}>
                {D.cancel}
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={() => remove.mutate()}
                disabled={remove.isPending}
              >
                {remove.isPending ? <Spinner /> : null}
                {remove.isPending ? D.removing : D.remove}
              </Button>
            </div>
          </>
        ) : (
          <>
            {/* Без «скачать»: ни кнопки, ни меню картинки, ни перетаскивания. */}
            <img
              src={url}
              alt={D.viewerTitle}
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className="w-full select-none rounded-lg bg-surface object-contain"
            />
            <div className="flex items-center justify-between gap-sm">
              {canRemove ? (
                <RowMenu
                  who={D.viewerTitle}
                  actions={[{ key: "remove", label: D.remove, onSelect: () => setRemoving(true) }]}
                />
              ) : (
                <span />
              )}
              <Button type="button" variant="ghost" onClick={onClose}>
                {D.close}
              </Button>
            </div>
          </>
        )
      }
    </ModalDialog>
  );
}
