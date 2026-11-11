// Точка входа веба: токены и шрифт, клиент API, кэш, роутер.
import "virtual:tokens.css";
import "./styles/app.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { meQueryOptions, setupApiClient, todayQueryOptions } from "@/api/adapter";
import { session } from "@/api/session";
import { App } from "@/app";
import { watchStaleBuild } from "@/lib/stale-build";
import { createAppQueryClient } from "@/query-client";
import { createAppRouter } from "@/router";

setupApiClient();
watchStaleBuild();
const queryClient = createAppQueryClient();
const router = createAppRouter({ queryClient });
// Вход и магазин — сразу, параллельно с отрисовкой: на слабом телефоне React
// монтируется сотни миллисекунд, запрос за это время уже идёт (разбор
// 2026-11-04, угол 2, п. 3). Тот же ключ кэша — экран возьмёт готовый ответ.
if (session.hasSession()) {
  void queryClient.prefetchQuery(meQueryOptions());
  // «Сегодня» — главная (E1.5): данные — сразу, параллельно с /me, а не по
  // очереди после него (замер слабого телефона, разбор цикла 4).
  if (location.pathname === "/" || location.pathname === "/today") {
    void queryClient.prefetchQuery(todayQueryOptions());
  }
}

const root = document.getElementById("root");
if (!root) throw new Error("Нет #root в index.html");
createRoot(root).render(
  <StrictMode>
    <App router={router} queryClient={queryClient} />
  </StrictMode>,
);
