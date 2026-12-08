import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { Button } from "@rasrochka/ui-native";
import { View } from "react-native";

export function ClientPagination({
  offset,
  total,
  count,
  pageSize,
  onPage,
}: {
  offset: number;
  total: number;
  count: number;
  pageSize: number;
  onPage: (offset: number) => void;
}) {
  const hasNext = count > 0 && offset + count < total;
  if (!offset && !hasNext) return null;
  return (
    <View style={{ gap: space.sm }}>
      {hasNext ? (
        <Button
          title={t.business.clients.nextPage}
          variant="outline"
          onPress={() => onPage(offset + count)}
        />
      ) : null}
      {offset > 0 ? (
        <Button
          title={t.business.clients.previousPage}
          variant="outline"
          onPress={() => onPage(Math.max(0, offset - pageSize))}
        />
      ) : null}
    </View>
  );
}
