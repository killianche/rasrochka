// Объёмная картинка из общего набора (@rasrochka/illustrations): декоративная —
// подпись для диктора пустая, смысл несёт текст рядом. Размер задан заранее —
// вёрстка не прыгает; грузится лениво. float — мягко парит (цикл 14).
import type { IllustrationName } from "@rasrochka/illustrations";
import { ILLUSTRATION_URL } from "@rasrochka/illustrations/web";
import { cn } from "@/lib/utils";

const SIZE = {
  sm: "size-art-sm",
  md: "size-art-md",
  lg: "size-art-lg",
  hero: "size-art-hero",
} as const;

export function Illustration({
  name,
  size = "md",
  float = false,
  className,
}: {
  name: IllustrationName;
  size?: keyof typeof SIZE;
  float?: boolean;
  className?: string;
}) {
  return (
    <img
      src={ILLUSTRATION_URL[name]}
      alt=""
      width={size === "sm" ? 48 : 128}
      height={size === "sm" ? 48 : 128}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn(SIZE[size], "shrink-0 select-none", float && "float", className)}
    />
  );
}
