// Конфиг для тестов: синтетические секреты, логи молчат.
import { type Config, loadConfig } from "../../src/config";

export const TEST_JWT_SECRET = "synthetic-test-jwt-secret-0123456789abcdef";
export const TEST_OTP_SECRET = "synthetic-test-otp-secret-0123456789abcdef";

export function testConfig(databaseUrl: string, env: Record<string, string> = {}): Config {
  return loadConfig({
    NODE_ENV: "test",
    DATABASE_URL: databaseUrl,
    JWT_SECRET: TEST_JWT_SECRET,
    OTP_SECRET: TEST_OTP_SECRET,
    ...env,
  });
}
