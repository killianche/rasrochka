// Веб-версия приложения магазина (снимки, демо): push нет (D-131, push.ts).
export { pushHref } from "./push-href";

export async function registerPush(_userId: string): Promise<void> {}

export function forgetPush(): void {}

export function PushOpen() {
  return null;
}
