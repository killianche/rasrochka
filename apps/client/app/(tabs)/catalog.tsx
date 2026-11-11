// «Товары» — витрина площадки (фаза 3, docs/07; итерация 2 «как Ozon /
// Wildberries», 11.11.2026): товары всех работающих магазинов. Поиск, разделы
// плитками, фильтры (цена, магазин, наличие, без взноса) и сортировка,
// «Найдено N», сетка с листаемыми фото, лента догружается сама (курсор
// сервера). Заявок, переписки и избранного пока нет — и кнопок для них тоже.

import { t } from "@rasrochka/texts";
import { Screen, ScreenHeader } from "@rasrochka/ui-native";
import { useCatalogBrowser } from "@/catalog/browser";

export default function CatalogScreen() {
  const browser = useCatalogBrowser({ header: <ScreenHeader title={t.buyer.catalog.title} /> });
  return (
    <Screen testID="catalog" onEndReached={browser.more}>
      {browser.view}
    </Screen>
  );
}
