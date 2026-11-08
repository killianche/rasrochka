// Объёмная картинка из общего набора (@rasrochka/illustrations): декоративная —
// подпись для диктора пустая, смысл несёт текст рядом. Размер задан заранее —
// вёрстка не прыгает; грузится лениво.
import type { IllustrationName } from "@rasrochka/illustrations";
import { ILLUSTRATION_URL } from "@rasrochka/illustrations/web";
import { cn } from "@/lib/utils";

const SIZE = { md: "size-art-md", lg: "size-art-lg" } as const;

export function Illustration({
  name,
  size = "md",
  className,
}: {
  name: IllustrationName;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  return (
    <img
      src={ILLUSTRATION_URL[name]}
      alt=""
      width={128}
      height={128}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn(SIZE[size], "shrink-0 select-none", className)}
    />
  );
}
