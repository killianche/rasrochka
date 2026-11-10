// Картинки для приложений (Metro кладёт файл в сборку; Image source — число).
import type { IllustrationName } from "./index";

export {
  goodsArt,
  ILLUSTRATION_SIZE,
  ILLUSTRATIONS,
  type IllustrationName,
} from "./index";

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
  phone: require("../files/phone.webp"),
  laptop: require("../files/laptop.webp"),
  tv: require("../files/tv.webp"),
  couch: require("../files/couch.webp"),
  bed: require("../files/bed.webp"),
  headphones: require("../files/headphones.webp"),
  watch: require("../files/watch.webp"),
  camera: require("../files/camera.webp"),
  gamepad: require("../files/gamepad.webp"),
  car: require("../files/car.webp"),
  store: require("../files/store.webp"),
  abacus: require("../files/abacus.webp"),
  label: require("../files/label.webp"),
  hourglass: require("../files/hourglass.webp"),
  lock: require("../files/lock.webp"),
};
