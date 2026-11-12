// Вход покупателя (08 §1.2): номер → код из SMS (или звонок на номер) →
// подтверждение личности на этом входе (D-079, /identity). Экран — общий с
// приложением магазина (@rasrochka/app-shell LoginScreen), тексты — свои.

import { LoginScreen } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { confirmLogin, startLogin, useSignedIn } from "@/api/session";

export default function Login() {
  return (
    <LoginScreen
      auth={{ startLogin, confirmLogin, useSignedIn }}
      title={t.buyer.login.title}
      lead={t.buyer.login.lead}
      art="wallet"
      home="/"
    />
  );
}
