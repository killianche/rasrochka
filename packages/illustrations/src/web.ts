// Адреса картинок для веба (Vite кладёт файл в сборку и отдаёт адрес).

import bags from "../files/bags.webp";
import box from "../files/box.webp";
import calendar from "../files/calendar.webp";
import check from "../files/check.webp";
import contract from "../files/contract.webp";
import inbox from "../files/inbox.webp";
import key from "../files/key.webp";
import receipt from "../files/receipt.webp";
import shield from "../files/shield.webp";
import type { IllustrationName } from "./index";

export { ILLUSTRATION_SIZE, ILLUSTRATIONS, type IllustrationName } from "./index";

export const ILLUSTRATION_URL: Record<IllustrationName, string> = {
  check,
  key,
  contract,
  box,
  receipt,
  shield,
  bags,
  calendar,
  inbox,
};
