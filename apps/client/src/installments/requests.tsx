// Заявки покупателя во вкладке «Рассрочки» (D-107) и в архиве (D-108, D-109;
// макеты cat-x-requests, cat-x-archive, cat-x-req-menu, cat-x-req-cancel,
// cat-x-req-undo). Статусов нет: магазин связывается сам.
//
// Действия — через «⋯» у карточки: «Убрать в архив» (тост «Вернуть»),
// последним и красным «Отменить заявку» (подтверждение с причиной по
// желанию), в архиве — «Вернуть» и красное «Удалить» (с подтверждением).
// Свайпа пока нет (D-112): в приложении нет жестов строк
// (react-native-gesture-handler), «⋯» даёт те же действия.

import { PRODUCT_REQUESTS, type RequestCancelReason, whatsappUrl } from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Chip,
  EmptyState,
  IconButton,
  IconTile,
  icons,
  LinkButton,
  ListRow,
  ProductPhoto,
  Sheet,
} from "@rasrochka/ui-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import {
  archiveRequest,
  cancelRequest,
  deleteRequest,
  type MyRequest,
  myRequestsQuery,
} from "@/api/queries";
import { photoSource } from "@/photo";
import { wishText } from "@/requests";

const M = t.requests.mine;
const L = t.requests.list;
const C = t.requests.cancel;
const D = t.requests.remove;

/** Дата заявки: «12 ноября» (день по UTC-времени с сервера — в часовом поясе телефона). */
function dayOf(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return formatDayMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
}

export function RequestCard({ r, onMore }: { r: MyRequest; onMore: () => void }) {
  const router = useRouter();
  const mark = r.cancelledAt ? M.cancelled : null;
  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
      {/* Подписи нет: диктор читает все строки — товар, магазин, дату, срок, взнос и пометку. */}
      <Pressable
        role="link"
        onPress={() => router.push(`/product/${r.productId}`)}
        style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space.md }}
      >
        <ProductPhoto source={photoSource(r.photoUrl)} title={r.title} />
        <View style={{ flex: 1, gap: space.xxs }}>
          <AppText variant="bodyStrong" numberOfLines={2}>
            {r.title}
          </AppText>
          <AppText variant="small" tone="mute">
            {M.meta(r.store.name, dayOf(r.createdAt))}
          </AppText>
          <AppText variant="small" tone="mute">
            {mark ? `${wishText(r)} · ${mark}` : wishText(r)}
          </AppText>
        </View>
      </Pressable>
      {r.store.whatsapp && !r.archived ? (
        <IconButton
          icon={icons.MessageCircle}
          label={M.whatsappLabel(r.store.name)}
          tone="brand"
          onPress={() => void Linking.openURL(whatsappUrl(r.store.whatsapp ?? ""))}
        />
      ) : null}
      {r.store.phone && !r.archived ? (
        <IconButton
          icon={icons.Phone}
          label={M.callLabel(r.store.name)}
          tone="soft"
          onPress={() => void Linking.openURL(`tel:${r.store.phone}`)}
        />
      ) : null}
      <IconButton icon={icons.Ellipsis} label={L.more(r.title)} tone="ghost" onPress={onMore} />
    </Card>
  );
}

type Toast = { text: string; undo?: () => void };

/**
 * Действия с заявками: «⋯»-лист, подтверждения отмены и удаления, тост.
 * `element` — отрисовать на экране один раз, `open(r)` — открыть «⋯».
 */
export function useRequestActions() {
  const qc = useQueryClient();
  const [menu, setMenu] = useState<MyRequest | null>(null);
  const [cancelling, setCancelling] = useState<MyRequest | null>(null);
  const [reason, setReason] = useState<RequestCancelReason | null>(null);
  const [removing, setRemoving] = useState<MyRequest | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), PRODUCT_REQUESTS.undoMs);
    return () => clearTimeout(timer);
  }, [toast]);

  const run = useMutation({
    mutationFn: (job: () => Promise<unknown>) => job(),
    onSettled: () => qc.invalidateQueries({ queryKey: myRequestsQuery().queryKey }),
    onError: () => setToast({ text: L.actionError }),
  });

  const archive = (r: MyRequest, archived: boolean) => {
    setMenu(null);
    run.mutate(() => archiveRequest(r.id, archived), {
      onSuccess: () =>
        setToast(
          archived ? { text: L.archived, undo: () => archive(r, false) } : { text: L.restored },
        ),
    });
  };

  const element: ReactNode = (
    <>
      {toast ? (
        <Card
          testID="request-toast"
          style={{ flexDirection: "row", alignItems: "center", gap: space.md }}
        >
          <AppText variant="body" style={{ flex: 1 }}>
            {toast.text}
          </AppText>
          {toast.undo ? (
            <LinkButton
              title={L.undo}
              tone="brand"
              onPress={() => {
                const undo = toast.undo;
                setToast(null);
                undo?.();
              }}
            />
          ) : null}
        </Card>
      ) : null}

      <Sheet visible={menu !== null} onClose={() => setMenu(null)} title={menu?.title ?? ""}>
        {menu ? (
          <View style={{ gap: space.xs }}>
            {menu.archived ? (
              <>
                {menu.cancelledAt ? null : (
                  <ListRow
                    title={L.restore}
                    subtitle={L.restoreHint}
                    onPress={() => archive(menu, false)}
                  />
                )}
                <ListRow
                  title={L.delete}
                  titleTone="dangerInk"
                  subtitle={L.deleteHint}
                  onPress={() => {
                    setRemoving(menu);
                    setMenu(null);
                  }}
                />
              </>
            ) : (
              <>
                <ListRow
                  title={L.toArchive}
                  subtitle={L.toArchiveHint}
                  onPress={() => archive(menu, true)}
                />
                <ListRow
                  title={L.cancel}
                  titleTone="dangerInk"
                  subtitle={L.cancelHint}
                  onPress={() => {
                    setReason(null);
                    setCancelling(menu);
                    setMenu(null);
                  }}
                />
              </>
            )}
            <Button title={L.close} variant="soft" onPress={() => setMenu(null)} />
          </View>
        ) : null}
      </Sheet>

      <Sheet visible={cancelling !== null} onClose={() => setCancelling(null)} title={C.title}>
        {cancelling ? (
          <View style={{ gap: space.md }}>
            <AppText variant="body">{C.text(cancelling.store.name)}</AppText>
            <AppText variant="small" tone="mute">
              {C.reasonsLabel}
            </AppText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
              {PRODUCT_REQUESTS.cancelReasons.map((key) => (
                <Chip
                  key={key}
                  label={C.reasons[key]}
                  toggle
                  selected={reason === key}
                  onPress={() => setReason(reason === key ? null : key)}
                />
              ))}
            </View>
            <Button
              title={C.confirm}
              variant="alert"
              loading={run.isPending}
              onPress={() => {
                const r = cancelling;
                run.mutate(() => cancelRequest(r.id, reason), {
                  onSuccess: () => setCancelling(null),
                });
              }}
            />
            <Button title={C.keep} variant="soft" onPress={() => setCancelling(null)} />
          </View>
        ) : null}
      </Sheet>

      <Sheet visible={removing !== null} onClose={() => setRemoving(null)} title={D.title}>
        {removing ? (
          <View style={{ gap: space.md }}>
            <AppText variant="body">{D.text}</AppText>
            <Button
              title={D.confirm}
              variant="alert"
              loading={run.isPending}
              onPress={() => {
                const r = removing;
                run.mutate(() => deleteRequest(r.id), { onSuccess: () => setRemoving(null) });
              }}
            />
            <Button title={D.keep} variant="soft" onPress={() => setRemoving(null)} />
          </View>
        ) : null}
      </Sheet>
    </>
  );

  return { open: setMenu, element };
}

/** Часть «Заявки» вкладки «Рассрочки»: живые заявки и строка «Архив». */
export function RequestsPart({ items }: { items: readonly MyRequest[] }) {
  const router = useRouter();
  const actions = useRequestActions();
  const live = items.filter((r) => !r.archived);
  const archived = items.length - live.length;
  return (
    <View style={{ gap: space.sm, marginTop: space.sm }} testID="requests-part">
      {actions.element}
      {live.length === 0 ? (
        <View style={{ marginTop: space.xl }}>
          <EmptyState icon={icons.Inbox} title={M.emptyTitle} message={M.emptyText} />
        </View>
      ) : (
        live.map((r) => <RequestCard key={r.id} r={r} onMore={() => actions.open(r)} />)
      )}
      {archived > 0 ? (
        <ListRow
          title={L.archiveRow}
          leading={<IconTile icon={icons.Archive} />}
          leadingWidth={size.avatar}
          trailing={L.archiveCount(archived)}
          onPress={() => router.push("/requests")}
        />
      ) : null}
    </View>
  );
}
