// GET /v1/health: 200 — API и база в порядке, 503 — API жив, база нет.
import { z } from "zod";

export const healthOkSchema = z.object({ status: z.literal("ok"), db: z.literal("ok") });
export const healthDegradedSchema = z.object({
  status: z.literal("degraded"),
  db: z.literal("down"),
});
