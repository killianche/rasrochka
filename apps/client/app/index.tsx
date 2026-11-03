// До E0.7 (вкладки и вход) приложение открывается на галерее UI-кита.

import { Redirect } from "expo-router";

export default function Index() {
  return <Redirect href="/dev/ui" />;
}
