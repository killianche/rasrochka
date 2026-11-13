// Заявка в магазин (витрина «итог», макеты cat-x-apply и cat-x-sent; D-105,
// D-107). Товар строкой сверху, удобный срок — из сроков магазина, первый
// взнос «Без взноса / Внесу часть» (сумму можно не указывать), телефон —
// по умолчанию номер входа, комментарий. Это пожелание: условия ставит магазин.
// После отправки — «Заявка отправлена»: WhatsApp и «Позвонить», «Мои заявки»;
// статуса «ждём ответа» нет (D-107). Нижнего меню нет. Ключ повтора — один на
// экран: обрыв связи после отправки не создаст вторую заявку.

import { ApiFailure, isUnknownOutcome } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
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
  ProductPhoto,
  Screen,
  ScreenHeader,
  SegmentedControl,
  TextArea,
} from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Linking, View } from "react-native";
import {
  type CatalogProduct,
  catalogProductQuery,
  type MyRequest,
  profileQuery,
  sendRequest,
} from "@/api/queries";
import { rub } from "@/format";
import { photoSource } from "@/photo";
import { storeTerms, wishText } from "@/requests";

const A = t.requests.apply;
const S = t.requests.sent;

export default function ApplyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(catalogProductQuery(id));
  const [sent, setSent] = useState<MyRequest | null>(null);
  if (sent) return <Sent request={sent} />;
  return (
    <Screen testID="apply">
      <ScreenHeader
        variant="detail"
        title={A.title}
        backLabel={A.back}
        onBack={() => router.back()}
      />
      <QueryView query={query}>{(p) => <ApplyForm p={p} onSent={setSent} />}</QueryView>
    </Screen>
  );
}

/** «Внесу часть, ₽» → копейки; пусто или не число — null (сумму можно не указывать). */
function kopOf(raw: string): number | null {
  const digits = raw.replace(/\D/g, "");
  if (digits === "") return null;
  const rubles = Number(digits);
  return rubles > 0 ? rubles * 100 : null;
}

function ApplyForm({ p, onSent }: { p: CatalogProduct; onSent: (r: MyRequest) => void }) {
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
  const terms = storeTerms(p);
  // По умолчанию — самый долгий срок: платёж в месяц меньше (как «от X» в карточке).
  const [term, setTerm] = useState<number | null>(
    p.installment?.termMonths ?? terms[terms.length - 1] ?? null,
  );
  const [down, setDown] = useState<RequestDownKind>("none");
  const [downRub, setDownRub] = useState("");
  const [phone, setPhone] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  // Пока человек не правил номер — номер входа из профиля.
  const shownPhone = phone ?? (profile.data ? formatPhoneE164(profile.data.user.phone) : "");

  const send = useMutation({
    mutationFn: () =>
      sendRequest(key, {
        productId: p.id,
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
    (downKop !== null && downKop >= p.priceKop) || code === "request.down_invalid"
      ? A.downTooBig
      : undefined;

  return (
    <View style={{ gap: space.lg, marginTop: space.sm }}>
      <Card variant="list">
        <ListRow
          title={p.title}
          titleVariant="bodyStrong"
          subtitle={`${rub(p.priceKop)} · ${p.store.name}`}
          leading={<ProductPhoto source={photoSource(p.photos[0]?.thumbUrl)} title={p.title} />}
          leadingWidth={size.photo}
        />
      </Card>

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
        label={A.comment}
        placeholder={A.commentPlaceholder}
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

/** «Заявка отправлена» (cat-x-sent): связаться самому, «Мои заявки»; без статуса (D-107). */
function Sent({ request: r }: { request: MyRequest }) {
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
        <ListRow title={r.title} subtitle={S.product} titleVariant="bodyStrong" />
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
