// fetch для потока событий на телефоне — явно из expo/fetch: он читает тело
// по кускам. Expo и так ставит его глобальным fetch, но это отключается
// переменной EXPO_PUBLIC_USE_RN_FETCH, а fetch React Native тело потока целиком
// ждёт до конца — поток бы молчал.
import { fetch as expoFetch } from "expo/fetch";

// Типы expo/fetch уже, чем у fetch браузера (свой RequestInit), а поток
// передаёт только адрес, заголовки и signal — их expo/fetch понимает.
export const liveFetch = expoFetch as unknown as typeof fetch;
