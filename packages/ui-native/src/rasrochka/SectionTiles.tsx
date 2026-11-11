// SectionTiles — разделы витрины круглыми плитками с иконкой и подписью под
// ней, в ряд с прокруткой вбок (как категории на Ozon): выбранная — фирменный
// фон и обводка. Нажатие на выбранную снимает выбор.

import { radius, size, space } from "@rasrochka/tokens";
import { ScrollView, View } from "react-native";
import { AppText } from "../components/AppText";
import { Icon } from "../components/Icon";
import type { LucideIcon } from "../components/icons";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";

export interface SectionTile<K extends string> {
  key: K;
  label: string;
  icon: LucideIcon;
}

export interface SectionTilesProps<K extends string> {
  tiles: readonly SectionTile<K>[];
  value: K;
  onChange: (key: K) => void;
}

/** Круг плитки: два ряда кнопок — заметно, но не громоздко. */
const TILE = size.initials;

export function SectionTiles<K extends string>({ tiles, value, onChange }: SectionTilesProps<K>) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: space.sm }}
      role="tablist"
    >
      {tiles.map((tile) => {
        const selected = tile.key === value;
        return (
          <PressableScale
            key={tile.key}
            role="tab"
            aria-selected={selected}
            aria-label={tile.label}
            onPress={() => onChange(tile.key)}
            faceStyle={() => ({ alignItems: "center", gap: space.xxs, width: TILE + space.md })}
          >
            <View
              style={{
                width: TILE,
                height: TILE,
                borderRadius: radius.full,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: selected ? colors.brandSoft : colors.surface,
                borderWidth: selected ? size.selectedEdge : size.hairline,
                borderColor: selected ? colors.brand : colors.hairline,
              }}
            >
              <Icon icon={tile.icon} tone={selected ? "brandSoftInk" : "ink"} />
            </View>
            <AppText
              variant="caption"
              tone={selected ? "brandSoftInk" : "ink"}
              align="center"
              numberOfLines={2}
            >
              {tile.label}
            </AppText>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}
