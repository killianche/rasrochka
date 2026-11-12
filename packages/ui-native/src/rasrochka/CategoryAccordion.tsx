// CategoryAccordion — каталог гармошкой (витрина «итог», макет cat-x-open,
// D-110): строки корней — иконка на плитке, имя, число товаров и стрелка.
// Нажатие раскрывает корень (открыт один — какой, решает экран): первой —
// «Все товары раздела · N», дальше листья плитками в три колонки с числами.
// Корень без листьев выбирается сразу. Подписи и числа приходят готовыми.

import { radius, size, space } from "@rasrochka/tokens";
import { View } from "react-native";
import { AppText } from "../components/AppText";
import { Card } from "../components/Card";
import { Chip } from "../components/Chip";
import { Icon } from "../components/Icon";
import { ChevronDown, type LucideIcon } from "../components/icons";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";

export interface CategoryNode {
  key: string;
  label: string;
  icon: LucideIcon;
  /** Число товаров, уже форматированное («1 240»); нет — не показываем. */
  count: string | null;
  /** Подпись для читалки: имя и число словами. */
  accessibilityLabel: string;
}

export interface CategoryRoot extends CategoryNode {
  leaves: readonly CategoryNode[];
  /** «Все товары раздела · 1 240». */
  allLabel: string;
}

export interface CategoryAccordionProps {
  roots: readonly CategoryRoot[];
  /** Раскрытый корень; null — все свёрнуты. */
  open: string | null;
  onToggle: (key: string) => void;
  /** Выбран раздел — корень целиком («Все товары раздела») или лист. */
  onPick: (key: string) => void;
  testID?: string;
}

export function CategoryAccordion({
  roots,
  open,
  onToggle,
  onPick,
  testID,
}: CategoryAccordionProps) {
  const { colors } = useTheme();
  return (
    <Card variant="list" testID={testID}>
      {roots.map((root, index) => {
        const expanded = root.key === open && root.leaves.length > 0;
        return (
          <View
            key={root.key}
            style={
              index > 0 ? { borderTopWidth: size.hairline, borderTopColor: colors.hairline } : null
            }
          >
            <PressableScale
              role="button"
              aria-label={root.accessibilityLabel}
              {...(root.leaves.length > 0 ? { "aria-expanded": expanded } : {})}
              onPress={() => (root.leaves.length > 0 ? onToggle(root.key) : onPick(root.key))}
              faceStyle={() => ({
                minHeight: size.listRow + space.sm,
                flexDirection: "row",
                alignItems: "center",
                gap: space.md,
                paddingVertical: space.xs,
              })}
            >
              <View
                aria-hidden
                style={{
                  width: size.avatar,
                  height: size.avatar,
                  borderRadius: radius.md,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: colors.surface2,
                }}
              >
                <Icon icon={root.icon} size={size.iconMedium} />
              </View>
              <AppText
                variant={expanded ? "bodyStrong" : "body"}
                style={{ flex: 1, minWidth: 0 }}
                numberOfLines={2}
              >
                {root.label}
              </AppText>
              {root.count ? (
                <AppText variant="small" tone="mute" numeric>
                  {root.count}
                </AppText>
              ) : null}
              {root.leaves.length > 0 ? (
                <View style={expanded ? { transform: [{ rotate: "180deg" }] } : null}>
                  <Icon
                    icon={ChevronDown}
                    size={size.iconSmall}
                    tone={expanded ? "brand" : "mute"}
                  />
                </View>
              ) : null}
            </PressableScale>
            {expanded ? (
              <View style={{ gap: space.md, paddingBottom: space.lg, paddingTop: space.xxs }}>
                <Chip
                  label={root.allLabel}
                  onPress={() => onPick(root.key)}
                  style={{ alignSelf: "flex-start" }}
                />
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    rowGap: space.md,
                    marginHorizontal: -space.xxs,
                  }}
                >
                  {root.leaves.map((leaf) => (
                    <View key={leaf.key} style={{ width: "33.333%", paddingHorizontal: space.xxs }}>
                      <PressableScale
                        role="button"
                        aria-label={leaf.accessibilityLabel}
                        onPress={() => onPick(leaf.key)}
                        faceStyle={() => ({ alignItems: "center", gap: space.xxs })}
                      >
                        <View
                          aria-hidden
                          style={{
                            width: "100%",
                            aspectRatio: 1,
                            borderRadius: radius.lg,
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor: colors.surface2,
                          }}
                        >
                          <Icon icon={leaf.icon} size={size.sectionGlyph} />
                        </View>
                        <AppText variant="caption" align="center" numberOfLines={2}>
                          {leaf.label}
                        </AppText>
                        {leaf.count ? (
                          <AppText variant="caption" tone="mute" align="center" numeric>
                            {leaf.count}
                          </AppText>
                        ) : null}
                      </PressableScale>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        );
      })}
    </Card>
  );
}
