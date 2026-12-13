import { BUSINESS_TABS } from "@rasrochka/rules";

const workspace = {
  today: { title: "Обзор", icon: "house", sf: "house", md: "home" },
  find: { title: "Рассрочки", icon: "file-text", sf: "doc.text", md: "description" },
  more: { title: "Ещё", icon: "ellipsis", sf: "ellipsis", md: "more_horiz" },
} as const;

export const storeTabs = BUSINESS_TABS.flatMap((tab) =>
  tab.key === "cash" ? [] : [{ ...tab, ...workspace[tab.key] }],
);
