import { BUSINESS_SCREENS, BUSINESS_TABS } from "@rasrochka/rules";
import { screenTitle } from "@rasrochka/texts";
import { accountPreviewEnabled } from "./preview-settings";

const workspace = {
  today: { title: "Обзор", icon: "house", sf: "house", md: "home" },
  find: { title: "Рассрочки", icon: "file-text", sf: "doc.text", md: "description" },
  more: { title: "Ещё", icon: "ellipsis", sf: "ellipsis", md: "more_horiz" },
} as const;

export const storeTabs = BUSINESS_TABS.filter(
  (tab) => !accountPreviewEnabled || tab.key !== "cash",
).map((tab) => ({
  ...tab,
  title: screenTitle(BUSINESS_SCREENS[tab.key]),
  ...(accountPreviewEnabled && tab.key !== "cash" ? workspace[tab.key] : {}),
}));
