// Веб-версия приложения покупателя (демо): push нет (push.ts).
export { pushHref } from "./push-href";

export async function registerPush(): Promise<void> {}

export function forgetPush(): void {}

export function PushOpen() {
  return null;
}
