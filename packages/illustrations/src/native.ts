// Картинки для приложений (Metro кладёт файл в сборку; Image source — число).
import type { IllustrationName } from "./index";

export { ILLUSTRATION_SIZE, ILLUSTRATIONS, type IllustrationName } from "./index";

export const ILLUSTRATION_SOURCE: Record<IllustrationName, number> = {
  check: require("../files/check.webp"),
  key: require("../files/key.webp"),
  contract: require("../files/contract.webp"),
  box: require("../files/box.webp"),
  receipt: require("../files/receipt.webp"),
  shield: require("../files/shield.webp"),
  bags: require("../files/bags.webp"),
  calendar: require("../files/calendar.webp"),
  inbox: require("../files/inbox.webp"),
};
