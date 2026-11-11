// Клиент API платформы. Всё, кроме configure.ts, session.ts, errors.ts и
// live-stream.ts, сгенерировано Hey API из OpenAPI (pnpm api:generate); руками
// в src/generated ничего не правим — pnpm api:check это ловит.

export { type ApiClientSetup, configureApiClient } from "./configure";
export {
  ApiFailure,
  type FailureInit,
  type FailureKind,
  failureFromResponse,
  failureFromThrown,
  isQuickRetryable,
  isUnknownOutcome,
  OFFLINE_MESSAGE,
  parseRetryAfter,
  UNAVAILABLE_MESSAGE,
  unwrap,
} from "./errors";
export * from "./generated";
export * from "./generated/@tanstack/react-query.gen";
export { client } from "./generated/client.gen";
export * from "./generated/zod.gen";
export {
  type LiveSignal,
  type LiveStreamDeps,
  parseFrames,
  startLiveStream,
} from "./live-stream";
export {
  createSessionController,
  type SessionController,
  type SessionControllerDeps,
  type SessionFailure,
  type SessionTokens,
  signsOut,
  type TokenStore,
} from "./session";
