// Вход сотрудника магазина: тот же экран и поток, что у покупателя
// (@rasrochka/app-shell LoginScreen), токены магазина (app: "business").

import { LoginScreen } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { PreviewEntry } from "@/preview-entry";
import { confirmLogin, startLogin, useSignedIn } from "@/session";

export default function Login() {
  return (
    <PreviewEntry>
      <LoginScreen
        auth={{ startLogin, confirmLogin, useSignedIn }}
        title={t.business.login.title}
        lead={t.business.login.lead}
        art="store"
        home="/"
      />
    </PreviewEntry>
  );
}
