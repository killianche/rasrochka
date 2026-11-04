// Состояния экрана из 08 §5 на одном месте: загрузка — скелетон, ошибка без
// данных — текст и «Повторить», нет сети при данных в кэше — плашка сверху и
// данные. Экран рисует только содержимое.
import { formatTime, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { ErrorState, OfflineBanner, SkeletonList } from "@rasrochka/ui-native";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { View } from "react-native";

export function QueryView<T>({
  query,
  rows = 4,
  children,
}: {
  query: UseQueryResult<T>;
  rows?: number;
  children: (data: T) => ReactNode;
}) {
  if (query.data === undefined) {
    if (query.isError) {
      const offline = (query.error as { kind?: string }).kind === "offline";
      return (
        <ErrorState
          {...(offline ? { title: t.native.offline.title } : {})}
          message={offline ? t.native.loadError.text : query.error.message}
          onRetry={() => void query.refetch()}
        />
      );
    }
    return (
      <View style={{ marginTop: space.lg }} testID="screen-skeleton">
        <SkeletonList rows={rows} />
      </View>
    );
  }
  return (
    <>
      {query.isError ? (
        <OfflineBanner
          updatedAt={formatTime(new Date(query.dataUpdatedAt))}
          style={{ marginBottom: space.lg }}
        />
      ) : null}
      {children(query.data)}
    </>
  );
}
