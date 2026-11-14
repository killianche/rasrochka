// Заявка в магазин — общая форма и «Заявка отправлена» (макеты cat-x-apply и
// cat-x-sent; D-105, D-124): с карточки товара (app/apply/[id].tsx) и с
// витрины магазина (app/apply-store/[id].tsx). Удобный срок — из сроков
// магазина (с витрины — «обсудим»), первый взнос «Без взноса / Внесу часть»
// (сумму можно не указывать), телефон — по умолчанию номер входа, комментарий.
// Это пожелание: условия ставит магазин. После отправки — WhatsApp и
// «Позвонить», «Мои заявки». Ключ повтора — один на тело заявки: обрыв связи
// после отправки не создаст вторую заявку.

import { ApiFailure, isUnknownOutcome } from "@rasrochka/api-client";
import { clientHref, PRODUCT_REQUESTS, type RequestDownKind, whatsappUrl } from "@rasrochka/rules";
import { formatPhoneE164, t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Icon,
  Illustration,
  Input,
  icons,
  ListRow,
  Screen,
  ScreenHeader,
  SegmentedControl,
  TextArea,
} from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { type ReactNode, useRef, useState } from "react";
import { Linking, View } from "react-native";
import { type MyRequest, profileQuery, sendRequest } from "@/api/queries";
import { wishText } from "@/requests";

const A = t.requests.apply;
const S = t.requests.sent;

/** «Внесу часть, ₽» → копейки; пусто или не число — null (сумму можно не указывать). */
function kopOf(raw: string): number | null {
  const digits = raw.replace(/\D/g, "");
  if (digits === "") return null;
  const rubles = Number(digits);
  return rubles > 0 ? rubles * 100 : null;
}

/** Куда заявка: товар или витрина магазина (D-124). */
export type ApplyTarget = { productId: string } | { storeId: string };

/**
 * Форма заявки: удобный срок (если у магазина есть сроки), первый взнос,
 * телефон (по умолчанию номер входа), комментарий. Сверху — `head`: товар или
 * магазин. `priceKop` — цена товара (взнос меньше неё); с витрины — null.
 */
export function ApplyForm({
  target,
  head,
  terms,
  defaultTerm,
  priceKop,
  commentLabel = A.comment,
  commentPlaceholder = A.commentPlaceholder,
  onSent,
}: {
  target: ApplyTarget;
  head: ReactNode;
  terms: number[];
  defaultTerm: number | null;
  priceKop: number | null;
  commentLabel?: string;
  commentPlaceholder?: string;
  onSent: (r: MyRequest) => void;
}) {
  const queryClient = useQueryClient();
  const profile = useQuery(profileQuery());
  // Ключ повтора — один на тело заявки: обрыв связи и повтор того же — та же
  // заявка. Сервер ответил окончательно (отказ), а человек правит форму —
  // это уже другая заявка, ключ новый (иначе сервер ответит «другой ключ»).
  const [key, setKey] = useState(() => globalThis.crypto.randomUUID());
  const answered = useRef(false);
  const touched =
    <A extends unknown[]>(set: (...args: A) => void) =>
    (...args: A) => {
      if (answered.current) {
        answered.current = false;
        setKey(globalThis.crypto.randomUUID());
      }
      set(...args);
    };
  const [term, setTerm] = useState<number | null>(defaultTerm);
  const [down, setDown] = useState<RequestDownKind>("none");
  const [downRub, setDownRub] = useState("");
  const [phone, setPhone] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  // Пока человек не правил номер — номер входа из профиля.
  const shownPhone = phone ?? (profile.data ? formatPhoneE164(profile.data.user.phone) : "");

  const send = useMutation({
    mutationFn: () =>
      sendRequest(key, {
        ...target,
        termMonths: terms.length > 0 ? term : null,
        downKind: down,
        downKop,
        phone: shownPhone,
        comment: comment.trim() === "" ? null : comment.trim(),
      }),
    onSuccess: (r) => {
      void queryClient.invalidateQueries({ queryKey: ["me", "requests"] });
      onSent(r);
    },
    onError: (error) => {
      if (!isUnknownOutcome(error)) answered.current = true;
    },
  });
  const failure = send.error;
  const code = failure instanceof ApiFailure ? failure.code : null;
  const phoneError = code === "request.phone_invalid" ? A.phoneInvalid : undefined;
  // Взнос не меньше цены — сразу у поля, до отправки.
  const downKop = down === "part" ? kopOf(downRub) : null;
  const downError =
    (downKop !== null && priceKop !== null && downKop >= priceKop) ||
    code === "request.down_invalid"
      ? A.downTooBig
      : undefined;

  return (
    <View style={{ gap: space.lg, marginTop: space.sm }}>
      {head}

      {terms.length > 0 && term !== null ? (
        <View style={{ gap: space.xs }}>
          <AppText variant="label" tone="mute">
            {A.term}
          </AppText>
          <SegmentedControl
            label={A.term}
            items={terms.map((m) => ({ value: String(m), label: A.termChip(m) }))}
            value={String(term)}
            onChange={touched((v: string) => setTerm(Number(v)))}
          />
        </View>
      ) : null}

      <View style={{ gap: space.xs }}>
        <AppText variant="label" tone="mute">
          {A.down}
        </AppText>
        <SegmentedControl
          label={A.down}
          items={[
            { value: "none", label: A.downNone },
            { value: "part", label: A.downPart },
          ]}
          value={down}
          onChange={touched((v: string) => setDown(v as RequestDownKind))}
        />
        {down === "part" ? (
          <Input
            label={A.downAmount}
            hint={A.downAmountHint}
            value={downRub}
            onChangeText={touched((v: string) => setDownRub(v.replace(/\D/g, "").slice(0, 9)))}
            {...(downError ? { error: downError } : {})}
            keyboardType="number-pad"
          />
        ) : null}
      </View>

      <Input
        label={A.phone}
        value={shownPhone}
        onChangeText={touched(setPhone)}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        {...(phoneError ? { error: phoneError } : {})}
      />
      <TextArea
        label={commentLabel}
        placeholder={commentPlaceholder}
        value={comment}
        onChangeText={touched(setComment)}
        maxLength={PRODUCT_REQUESTS.commentMax}
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs }}>
        <Icon icon={icons.MessageCircle} tone="mute" size={size.iconSmall} />
        <AppText variant="small" tone="mute" style={{ flex: 1 }}>
          {A.note}
        </AppText>
      </View>
      {failure && !phoneError && code !== "request.down_invalid" ? (
        <AppText tone="dangerInk" role="alert">
          {failure.message}
        </AppText>
      ) : null}
      <Button
        title={send.isPending ? A.sending : A.send}
        loading={send.isPending}
        disabled={shownPhone.trim() === "" || downError !== undefined}
        onPress={() => send.mutate()}
      />
    </View>
  );
}

/** «Заявка отправлена» (cat-x-sent): связаться самому, «Мои заявки». */
export function Sent({ request: r }: { request: MyRequest }) {
  const router = useRouter();
  const phone = r.store.phone;
  const whatsapp = r.store.whatsapp;
  const P = t.buyer.catalog.product;
  return (
    <Screen testID="apply-sent">
      <ScreenHeader action={{ icon: icons.X, label: S.close, onPress: () => router.back() }} />
      <View aria-live="polite" style={{ alignItems: "center", gap: space.md, marginTop: space.lg }}>
        <Illustration name="check" large />
        <AppText variant="title" align="center" role="heading">
          {S.title}
        </AppText>
        <AppText tone="mute" align="center">
          {S.text(r.store.name)}
        </AppText>
      </View>
      {whatsapp || phone ? (
        <View style={{ flexDirection: "row", gap: space.sm, marginTop: space.xl }}>
          {whatsapp ? (
            <Button
              title={P.whatsapp}
              icon={icons.MessageCircle}
              variant="soft"
              accessibilityHint={P.whatsappLabel(r.store.name)}
              style={{ flex: 1 }}
              onPress={() => void Linking.openURL(whatsappUrl(whatsapp))}
            />
          ) : null}
          {phone ? (
            <Button
              title={P.call}
              icon={icons.Phone}
              variant="soft"
              accessibilityHint={P.callLabel(r.store.name)}
              style={{ flex: 1 }}
              onPress={() => void Linking.openURL(`tel:${phone}`)}
            />
          ) : null}
        </View>
      ) : null}
      <Card variant="list" style={{ marginTop: space.lg }}>
        <ListRow
          title={r.title ?? S.storeWish}
          subtitle={r.title ? S.product : r.store.name}
          titleVariant="bodyStrong"
        />
        <ListRow title={wishText(r)} subtitle={S.term} titleVariant="bodyStrong" separator />
      </Card>
      <Button
        title={S.mine}
        variant="outline"
        style={{ marginTop: space.lg }}
        onPress={() => router.replace(clientHref("installments", { part: "requests" }))}
      />
    </Screen>
  );
}
