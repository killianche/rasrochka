// «Избранное» (D-113): товары с сердечком, что сейчас на витрине, новые сверху.
// Вход — строка в «Профиле». Сетка та же, что в «Товарах».

import { QueryView } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { EmptyState, icons, Screen, ScreenHeader } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { favoritesQuery } from "@/api/queries";
import { ProductGrid } from "@/catalog/grid";

const F = t.buyer.catalog.favorites;

export default function FavoritesScreen() {
  const router = useRouter();
  const query = useQuery(favoritesQuery());
  return (
    <Screen testID="favorites">
      <ScreenHeader
        variant="detail"
        title={F.title}
        backLabel={F.back}
        onBack={() => router.back()}
      />
      <QueryView query={query}>
        {({ items }) =>
          items.length === 0 ? (
            <View style={{ marginTop: space.xl }}>
              <EmptyState icon={icons.Heart} title={F.empty} />
            </View>
          ) : (
            <View style={{ marginTop: space.sm }}>
              <ProductGrid items={items} label={F.title} />
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
