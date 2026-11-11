// AttributeList — характеристики товара витрины (итерация 2): строки
// «название ··· значение», как на маркетплейсах; первые preview строк, дальше —
// «Все характеристики · N» раскрывает остальные.

import { t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import { useState } from "react";
import { View } from "react-native";
import { AppText } from "../components/AppText";
import { Card } from "../components/Card";
import { LinkButton } from "../components/LinkButton";
import { useTheme } from "../theme/ThemeProvider";

const P = t.buyer.catalog.product;

export interface AttributeListProps {
  attributes: readonly { name: string; value: string }[];
  /** Сколько строк видно сразу. */
  preview: number;
}

export function AttributeList({ attributes, preview }: AttributeListProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  if (attributes.length === 0) return null;
  const shown = open ? attributes : attributes.slice(0, preview);
  return (
    <Card style={{ gap: space.sm }} testID="attribute-list">
      <View role="list">
        {shown.map((a, i) => (
          <View
            // Названия в товаре не повторяются (проверяет API), но строка из старых
            // данных могла повториться — ключ по месту и названию.
            // biome-ignore lint/suspicious/noArrayIndexKey: порядок строк постоянный
            key={`${i}-${a.name}`}
            role="listitem"
            accessible
            aria-label={`${a.name}: ${a.value}`}
            style={{
              flexDirection: "row",
              gap: space.sm,
              paddingVertical: space.xs,
              borderTopWidth: i === 0 ? 0 : size.hairline,
              borderTopColor: colors.hairline,
            }}
          >
            <AppText variant="small" tone="mute" style={{ flex: 1 }}>
              {a.name}
            </AppText>
            <AppText variant="small" style={{ flex: 1 }}>
              {a.value}
            </AppText>
          </View>
        ))}
      </View>
      {attributes.length > preview ? (
        <LinkButton
          title={open ? P.collapse : P.allSpecs(attributes.length)}
          tone="brand"
          expanded={open}
          onPress={() => setOpen((v) => !v)}
        />
      ) : null}
    </Card>
  );
}
