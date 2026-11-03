import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    // Одноразовый PostgreSQL 17 в docker: поднимается один раз на прогон.
    globalSetup: ["./test/global-setup.ts"],
    hookTimeout: 120_000,
    testTimeout: 30_000,
    env: { NODE_ENV: "test" },
  },
});
