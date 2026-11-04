// Ошибки обращения к API — общие для веба и приложений: @rasrochka/api-client
// (errors.ts). Здесь — только адрес для импортов кабинета.
export {
  ApiFailure,
  type FailureInit,
  type FailureKind,
  failureFromResponse,
  failureFromThrown,
  isUnknownOutcome,
  OFFLINE_MESSAGE,
  parseRetryAfter,
  UNAVAILABLE_MESSAGE,
} from "@rasrochka/api-client";
