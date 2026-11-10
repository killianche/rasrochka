// Объёмная картинка из общего набора (@rasrochka/illustrations) — та же, что у
// веба. Декоративная: скрыта от диктора, смысл несёт текст рядом. Размер —
// токен size.art* («small» — строка, «hero» — вход), задан заранее — вёрстка
// не прыгает. float — картинка мягко парит (цикл 14), кроме «уменьшить движение».
import type { IllustrationName } from "@rasrochka/illustrations";
import { ILLUSTRATION_SOURCE } from "@rasrochka/illustrations/native";
import { size } from "@rasrochka/tokens";
import { Image, type ImageStyle, type StyleProp } from "react-native";
import { Float } from "../motion/Float";

const SIDE = {
  small: size.artSmall,
  md: size.art,
  large: size.artLarge,
  hero: size.artHero,
} as const;

export interface IllustrationProps {
  name: IllustrationName;
  /** Экран успеха — то же, что size="large". */
  large?: boolean;
  size?: keyof typeof SIDE;
  float?: boolean;
  style?: StyleProp<ImageStyle>;
}

export function Illustration({
  name,
  large = false,
  size: kind = large ? "large" : "md",
  float = false,
  style,
}: IllustrationProps) {
  const side = SIDE[kind];
  const image = (
    <Image
      source={ILLUSTRATION_SOURCE[name]}
      aria-hidden
      accessible={false}
      testID={`art-${name}`}
      style={[{ width: side, height: side }, style]}
    />
  );
  return float ? <Float>{image}</Float> : image;
}
