// Мок сгенерированного клиента @rasrochka/api-client для тестов экранов:
// функции SDK отдают то же, что настоящий Hey API при throwOnError: false —
// { data, error, response }. Подключение в тесте:
//   vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));
import { vi } from "vitest";

export const configureApiClient = vi.fn();
export const startOtp = vi.fn();
export const verifyOtp = vi.fn();
export const refreshSession = vi.fn();
export const logout = vi.fn();
export const switchOrg = vi.fn();
export const registerOrg = vi.fn();
export const getMe = vi.fn();
export const getMeQueryKey = () => [{ _id: "getMe", baseUrl: "http://localhost" }];
