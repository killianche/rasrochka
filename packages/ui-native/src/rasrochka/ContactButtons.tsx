// Связаться (13.11.2026, правки в одном месте): звонок и WhatsApp круглыми
// кнопками — одна пара на магазин в договоре покупателя, товар, заявки и шапку
// клиента у магазина. Как звонить и куда писать (tel:, wa.me) — здесь.
// Обёртку (строка, отступы) даёт место: кнопки встают в его ряд.
import { whatsappUrl } from "@rasrochka/rules";
import { Linking } from "react-native";
import { MessageCircle, Phone } from "../components/icons";
import { IconButton } from "../components/ScreenHeader";

export interface ContactButtonsProps {
  /** Телефон E.164; нет — без кнопки звонка. */
  phone?: string | null | undefined;
  /** Номер WhatsApp E.164; нет — без кнопки. */
  whatsapp?: string | null | undefined;
  /** Подпись для диктора: «Позвонить в Электроника Назрань». */
  callLabel: string;
  whatsappLabel: string;
  /**
   * `call-first` — звонок, потом WhatsApp, оба фирменные (договор, шапка клиента);
   * `whatsapp-first` — WhatsApp фирменный первым, звонок тише (товар, заявки).
   */
  order?: "call-first" | "whatsapp-first";
}

export function ContactButtons({
  phone,
  whatsapp,
  callLabel,
  whatsappLabel,
  order = "call-first",
}: ContactButtonsProps) {
  const call = phone ? (
    <IconButton
      key="call"
      tone={order === "call-first" ? "brand" : "soft"}
      icon={Phone}
      label={callLabel}
      onPress={() => void Linking.openURL(`tel:${phone}`)}
    />
  ) : null;
  const write = whatsapp ? (
    <IconButton
      key="whatsapp"
      tone="brand"
      icon={MessageCircle}
      label={whatsappLabel}
      onPress={() => void Linking.openURL(whatsappUrl(whatsapp))}
    />
  ) : null;
  return <>{order === "call-first" ? [call, write] : [write, call]}</>;
}
