// Публичный вход пакета: сборка приложения без listen — для тестов и
// генерации клиента из OpenAPI (E0.6).
export { type App, type AppDeps, buildApp } from "./app";
export { type Config, ConfigError, loadConfig } from "./config";
export type { Db, DbTx } from "./db/client";
export { createPool } from "./db/pool";
export { type RlsContext, SURFACES, type Surface, withRlsContext } from "./db/rls";
export { ApiError, type ErrorResponse, errorResponseSchema } from "./http/errors";
