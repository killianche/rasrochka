// Веб-версия демо: fetch браузера уже читает тело потока по кускам.
export const liveFetch: typeof fetch = (input, init) => fetch(input, init);
