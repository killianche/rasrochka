// Кнопка WhatsApp рядом со «Позвонить» (D-101): ссылка wa.me в новой вкладке,
// та же круглая IconButton. Номер не указан — кнопки нет. Платформа ничего
// не шлёт сама (D-032): открывается чат в WhatsApp продавца.
import { ACTION_ICON, whatsappUrl } from "@rasrochka/rules";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";

export function WhatsAppButton({ phone, label }: { phone: string | null; label: string }) {
  if (!phone) return null;
  return (
    <IconButton asChild label={label}>
      <a href={whatsappUrl(phone)} target="_blank" rel="noopener noreferrer">
        <Icon name={ACTION_ICON.whatsapp} size="md" />
      </a>
    </IconButton>
  );
}
