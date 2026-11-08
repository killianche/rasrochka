// Настройки приложения покупателя (тема, крупный шрифт): SecureStore на
// телефоне, localStorage в веб-версии демо — общий модуль приложений.
import { securePrefs } from "@rasrochka/app-shell";

export const prefs = securePrefs("rasrochka.client");
