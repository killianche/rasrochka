// Точка входа веба: токены и шрифт, клиент API, кэш, роутер.
import "virtual:tokens.css";
import "./styles/app.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { setupApiClient } from "@/api/adapter";
import { App } from "@/app";
import { createAppQueryClient } from "@/query-client";
import { createAppRouter } from "@/router";

setupApiClient();
const queryClient = createAppQueryClient();
const router = createAppRouter({ queryClient });

const root = document.getElementById("root");
if (!root) throw new Error("Нет #root в index.html");
createRoot(root).render(
  <StrictMode>
    <App router={router} queryClient={queryClient} />
  </StrictMode>,
);
