// Клиент API платформы. Всё, кроме configure.ts, сгенерировано Hey API из
// OpenAPI (pnpm api:generate); руками в src/generated ничего не правим —
// pnpm api:check это ловит.

export { type ApiClientSetup, configureApiClient } from "./configure";
export * from "./generated";
export * from "./generated/@tanstack/react-query.gen";
export { client } from "./generated/client.gen";
export * from "./generated/zod.gen";
