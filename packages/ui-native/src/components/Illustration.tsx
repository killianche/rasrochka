// Объёмная картинка из общего набора (@rasrochka/illustrations) — та же, что у
// веба. Декоративная: скрыта от диктора, смысл несёт текст рядом. Размер —
// токен size.art / size.artLarge, задан заранее — вёрстка не прыгает.
import type { IllustrationName } from "@rasrochka/illustrations";
import { ILLUSTRATION_SOURCE } from "@rasrochka/illustrations/native";
import { size } from "@rasrochka/tokens";
import { Image, type ImageStyle, type StyleProp } from "react-native";

export interface IllustrationProps {
  name: IllustrationName;
  large?: boolean;
  style?: StyleProp<ImageStyle>;
}

export function Illustration({ name, large = false, style }: IllustrationProps) {
  const side = large ? size.artLarge : size.art;
  return (
    <Image
      source={ILLUSTRATION_SOURCE[name]}
      aria-hidden
      accessible={false}
      testID={`art-${name}`}
      style={[{ width: side, height: side }, style]}
    />
  );
}
