// Экран отдельным куском сборки: React.lazy + скелетон, пока кусок грузится.
// Ошибка загрузки куска (нет сети, новая выкладка) — до границы ошибок роутера.
import { type ComponentType, type JSX, lazy, Suspense } from "react";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { reloadIfStaleBuild } from "@/lib/stale-build";

type PropsOf<C> = C extends ComponentType<infer P> ? P : never;

export function lazyPage<M, K extends keyof M>(
  load: () => Promise<M>,
  name: K,
): (props: PropsOf<M[K]>) => JSX.Element {
  // React.lazy запоминает неудачную загрузку навсегда: без сети раздел не открылся
  // бы и после её возврата. Неудача — новый lazy, «Повторить» грузит заново (цикл 13).
  const make = (): ComponentType<PropsOf<M[K]>> =>
    lazy(async () => {
      try {
        return { default: (await load())[name] as ComponentType<PropsOf<M[K]>> };
      } catch (error) {
        Page = make();
        // Сеть есть, а куска нет — вкладка открыта до новой выкладки.
        if (reloadIfStaleBuild()) return new Promise<never>(() => {});
        throw error;
      }
    }) as unknown as ComponentType<PropsOf<M[K]>>;
  let Page = make();
  return function LazyPage(props: PropsOf<M[K]>) {
    return (
      <Suspense fallback={<PageSkeleton />}>
        <Page {...(props as PropsOf<M[K]> & JSX.IntrinsicAttributes)} />
      </Suspense>
    );
  };
}

/**
 * Часть экрана отдельным куском (окно приёма, сторно): грузится при первом
 * показе, без скелетона страницы — до загрузки не видно ничего.
 */
export function lazyPart<M, K extends keyof M>(
  load: () => Promise<M>,
  name: K,
): (props: PropsOf<M[K]>) => JSX.Element {
  const Part = lazy(async () => {
    try {
      return { default: (await load())[name] as ComponentType<PropsOf<M[K]>> };
    } catch (error) {
      if (reloadIfStaleBuild()) return new Promise<never>(() => {});
      throw error;
    }
  });
  return function LazyPart(props: PropsOf<M[K]>) {
    return (
      <Suspense fallback={null}>
        <Part {...(props as PropsOf<M[K]> & JSX.IntrinsicAttributes)} />
      </Suspense>
    );
  };
}
