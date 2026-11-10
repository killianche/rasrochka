// Адреса картинок для веба (Vite кладёт файл в сборку и отдаёт адрес).

import abacus from "../files/abacus.webp";
import bags from "../files/bags.webp";
import bed from "../files/bed.webp";
import box from "../files/box.webp";
import calendar from "../files/calendar.webp";
import camera from "../files/camera.webp";
import car from "../files/car.webp";
import check from "../files/check.webp";
import contract from "../files/contract.webp";
import couch from "../files/couch.webp";
import gamepad from "../files/gamepad.webp";
import headphones from "../files/headphones.webp";
import hourglass from "../files/hourglass.webp";
import inbox from "../files/inbox.webp";
import key from "../files/key.webp";
import label from "../files/label.webp";
import laptop from "../files/laptop.webp";
import lock from "../files/lock.webp";
import phone from "../files/phone.webp";
import receipt from "../files/receipt.webp";
import shield from "../files/shield.webp";
import store from "../files/store.webp";
import tv from "../files/tv.webp";
import watch from "../files/watch.webp";
import type { IllustrationName } from "./index";

export {
  goodsArt,
  ILLUSTRATION_SIZE,
  ILLUSTRATIONS,
  type IllustrationName,
} from "./index";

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
  phone,
  laptop,
  tv,
  couch,
  bed,
  headphones,
  watch,
  camera,
  gamepad,
  car,
  store,
  abacus,
  label,
  hourglass,
  lock,
};
