// CatalogButton — кнопка «Каталог» слева от поиска (витрина «итог», макет
// cat-x-home, D-110): пилюля высотой с поле поиска на мягком фирменном фоне,
// иконка сетки. Открыт каталог — фирменный фон и крестик: та же кнопка его
// закрывает.

import { radius, size, space } from "@rasrochka/tokens";
import { AppText } from "../components/AppText";
import { Icon } from "../components/Icon";
import { LayoutGrid, X } from "../components/icons";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";

export interface CatalogButtonProps {
  label: string;
  /** Каталог открыт: кнопка — «закрыть». */
  open: boolean;
  /** Подпись для читалки, когда каталог открыт («Закрыть каталог»). */
  closeLabel: string;
  onPress: () => void;
}

export function CatalogButton({ label, open, closeLabel, onPress }: CatalogButtonProps) {
  const { colors } = useTheme();
  return (
    <PressableScale
      role="button"
      aria-label={open ? closeLabel : label}
      aria-expanded={open}
      onPress={onPress}
      faceStyle={(pressed) => ({
        minHeight: size.input,
        paddingHorizontal: space.lg,
        borderRadius: radius.control,
        flexDirection: "row",
        alignItems: "center",
        gap: space.xs,
        backgroundColor: open ? colors.brand : pressed ? colors.surfacePressed : colors.brandSoft,
      })}
    >
      <Icon
        icon={open ? X : LayoutGrid}
        size={size.iconSmall}
        tone={open ? "onBrand" : "brandSoftInk"}
      />
      <AppText variant="smallStrong" tone={open ? "onBrand" : "brandSoftInk"}>
        {label}
      </AppText>
    </PressableScale>
  );
}
