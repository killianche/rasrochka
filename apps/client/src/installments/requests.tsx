// Заявки покупателя во вкладке «Рассрочки» (D-107) и в архиве (D-108, D-109;
// макеты cat-x-requests, cat-x-archive, cat-x-req-menu, cat-x-req-cancel,
// cat-x-req-undo). Магазин связывается сам и отмечает статус — покупатель
// видит его пилюлей («Отправлена», «Магазин связался», «Оформлено», «Магазин
// отказал»; причину отказа — нет, D-124). Заявка с витрины — без товара:
// «Заявка в магазин», нажатие ведёт на витрину магазина.
//
// Действия — через «⋯» у карточки: «Убрать в архив» (тост «Вернуть»),
// последним и красным «Отменить заявку» (подтверждение с причиной по
// желанию), в архиве — «Вернуть» и красное «Удалить» (с подтверждением).
// Свайп влево открывает под карточкой те же действия (D-109): у живой заявки —
// «В архив» (сразу, с тостом), в архиве — «Вернуть» и «Удалить» (с подтверждением).
// Диктор кнопок свайпа не видит: для него те же действия — в «⋯».

import { ApiFailure } from "@rasrochka/api-client";
import { clientHref, PRODUCT_REQUESTS, type RequestCancelReason } from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Chip,
  ContactButtons,
  EmptyState,
  IconButton,
  IconTile,
  icons,
  LinkButton,
  ListRow,
  ProductPhoto,
  Sheet,
  StatusPill,
  type SwipeAction,
  SwipeRow,
} from "@rasrochka/ui-native";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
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

/** Название заявки: товар или «Заявка в магазин» (с витрины). */
export const requestTitle = (r: Pick<MyRequest, "title">) => r.title ?? M.storeLevel;

export function RequestCard({
  r,
  onMore,
  swipe = [],
}: {
  r: MyRequest;
  onMore: () => void;
  swipe?: readonly SwipeAction[];
}) {
  const router = useRouter();
  const mark = r.cancelledAt ? M.cancelled : null;
  const title = requestTitle(r);
  const href =
    r.productId === null
      ? clientHref("store", { id: r.store.id })
      : clientHref("product", { id: r.productId });
  return (
    <SwipeRow actions={swipe}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        {/* Подписи нет: диктор читает все строки — товар, магазин, дату, срок, взнос и пометку. */}
        <Pressable
          role="link"
          onPress={() => router.push(href)}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space.md }}
        >
          <ProductPhoto source={photoSource(r.photoUrl)} title={title} />
          <View style={{ flex: 1, gap: space.xxs }}>
            <AppText variant="bodyStrong" numberOfLines={2}>
              {title}
            </AppText>
            <AppText variant="small" tone="mute">
              {M.meta(r.store.name, dayOf(r.createdAt))}
            </AppText>
            <AppText variant="small" tone="mute">
              {mark ? `${wishText(r)} · ${mark}` : wishText(r)}
            </AppText>
            {mark ? null : (
              <View style={{ flexDirection: "row" }}>
                <StatusPill kind="request" status={r.status} label={M.status[r.status]} />
              </View>
            )}
          </View>
        </Pressable>
        {r.archived ? null : (
          <ContactButtons
            order="whatsapp-first"
            phone={r.store.phone}
            whatsapp={r.store.whatsapp}
            callLabel={M.callLabel(r.store.name)}
            whatsappLabel={M.whatsappLabel(r.store.name)}
          />
        )}
        <IconButton icon={icons.Ellipsis} label={L.more(title)} tone="ghost" onPress={onMore} />
      </Card>
    </SwipeRow>
  );
}

/** Текст отказа: 409 — точный текст сервера («уже отменена», «на товар есть заявка»), иначе — про связь. */
function failureText(error: unknown): string {
  return error instanceof ApiFailure && error.status === 409 ? error.message : L.actionError;
}

/** Удаление после обрыва связи: первый запрос прошёл — повтор ответит 404, заявки уже нет. */
function alreadyGone(error: unknown): void {
  if (!(error instanceof ApiFailure && error.status === 404)) throw error;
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

  const [busy, setBusy] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: myRequestsQuery().queryKey });

  // Каждое действие — со своим исходом: быстрые нажатия подряд не теряют тост.
  const archive = async (r: MyRequest, archived: boolean) => {
    setMenu(null);
    try {
      await archiveRequest(r.id, archived);
      setToast(
        archived ? { text: L.archived, undo: () => void archive(r, false) } : { text: L.restored },
      );
    } catch (error) {
      setToast({ text: failureText(error) });
    } finally {
      void refresh();
    }
  };

  // Подтверждение отмены или удаления: ошибка — в самом листе (лист модальный
  // и закрывает тост), повторное нажатие во время запроса ничего не шлёт.
  const confirm = async (job: () => Promise<unknown>, close: () => void) => {
    if (busy) return;
    setBusy(true);
    setSheetError(null);
    try {
      await job();
      close();
    } catch (error) {
      setSheetError(failureText(error));
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const openSheet = (set: () => void) => {
    setSheetError(null);
    set();
    setMenu(null);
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

      <Sheet
        visible={menu !== null}
        onClose={() => setMenu(null)}
        title={menu ? requestTitle(menu) : ""}
      >
        {menu ? (
          <View style={{ gap: space.xs }}>
            {menu.archived ? (
              <>
                {menu.cancelledAt ? null : (
                  <ListRow
                    title={L.restore}
                    subtitle={L.restoreHint}
                    onPress={() => void archive(menu, false)}
                  />
                )}
                <ListRow
                  title={L.delete}
                  titleTone="dangerInk"
                  subtitle={L.deleteHint}
                  onPress={() => openSheet(() => setRemoving(menu))}
                />
              </>
            ) : (
              <>
                <ListRow
                  title={L.toArchive}
                  subtitle={L.toArchiveHint}
                  onPress={() => void archive(menu, true)}
                />
                <ListRow
                  title={L.cancel}
                  titleTone="dangerInk"
                  subtitle={L.cancelHint}
                  onPress={() =>
                    openSheet(() => {
                      setReason(null);
                      setCancelling(menu);
                    })
                  }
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
              loading={busy}
              onPress={() =>
                void confirm(
                  () => cancelRequest(cancelling.id, reason),
                  () => setCancelling(null),
                )
              }
            />
            {sheetError ? (
              <AppText variant="small" tone="dangerInk">
                {sheetError}
              </AppText>
            ) : null}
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
              loading={busy}
              onPress={() =>
                void confirm(
                  () => deleteRequest(removing.id).catch(alreadyGone),
                  () => setRemoving(null),
                )
              }
            />
            {sheetError ? (
              <AppText variant="small" tone="dangerInk">
                {sheetError}
              </AppText>
            ) : null}
            <Button title={D.keep} variant="soft" onPress={() => setRemoving(null)} />
          </View>
        ) : null}
      </Sheet>
    </>
  );

  /** Действия под свайпом — те же, что в «⋯»; отменённую заявку вернуть нельзя. */
  const swipe = (r: MyRequest): SwipeAction[] =>
    r.archived
      ? [
          ...(r.cancelledAt
            ? []
            : [
                {
                  label: L.swipeRestore,
                  icon: icons.Undo2,
                  color: "brand" as const,
                  onPress: () => void archive(r, false),
                },
              ]),
          {
            label: L.swipeDelete,
            icon: icons.Trash,
            color: "dangerInk",
            onPress: () => openSheet(() => setRemoving(r)),
          },
        ]
      : [
          {
            label: L.swipeArchive,
            icon: icons.Archive,
            color: "mute",
            onPress: () => void archive(r, true),
          },
        ];

  return { open: setMenu, swipe, element };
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
        live.map((r) => (
          <RequestCard key={r.id} r={r} onMore={() => actions.open(r)} swipe={actions.swipe(r)} />
        ))
      )}
      {archived > 0 ? (
        <ListRow
          title={L.archiveRow}
          leading={<IconTile icon={icons.Archive} />}
          leadingWidth={size.avatar}
          trailing={L.archiveCount(archived)}
          onPress={() => router.push(clientHref("requests"))}
        />
      ) : null}
    </View>
  );
}
