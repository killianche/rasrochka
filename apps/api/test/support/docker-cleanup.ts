// Тестовые контейнеры PostgreSQL помечены меткой и pid процесса Vitest. Если
// прогон прервали (Ctrl+C, kill), teardown не выполняется — следующий прогон
// убирает контейнеры, чей процесс уже мёртв.

export const TEST_LABEL = "rasrochka.test=api";
export const PID_LABEL = "rasrochka.test.pid";

/** Вывод `docker ps --format '{{.ID}} {{.Label "rasrochka.test.pid"}}'` → лишние id. */
export function staleContainers(psOutput: string, isAlive: (pid: number) => boolean): string[] {
  return psOutput
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter(([id]) => id !== undefined && id !== "")
    .filter(([, pid]) => {
      const n = Number(pid);
      return !Number.isInteger(n) || n <= 0 || !isAlive(n);
    })
    .map(([id]) => id as string);
}

export function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM — процесс есть, но чужой: считаем живым.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}
