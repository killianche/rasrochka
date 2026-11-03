// Обратный звонок SMS.ru (из xtrud, server/src/auth/smsru-callcheck.ts;
// https://sms.ru/api/call). Человек сам звонит со своего номера на выданный
// бесплатный номер, SMS.ru сбрасывает звонок и отмечает номер подтверждённым.
//
//   callcheck/add {api_id, phone, ip, json=1} → {status, status_code,
//     check_id, call_phone, call_phone_pretty}
//   callcheck/status {api_id, check_id, json=1} → {status, status_code,
//     check_status: "400" ждём | "401" подтверждён | "402" истекло}
//
// Ключ — SMSRU_API_ID в окружении сервера; без ключа провайдер не создаётся.
import type { CallOtpProvider, CallStart, CallStatus } from "./otp-provider";

const BASE = "https://sms.ru/callcheck";

function str(v: unknown): string | null {
  if (typeof v === "string" && v.length > 0) return v;
  if (typeof v === "number") return String(v);
  return null;
}

/**
 * Разбор callcheck/add. В примере JSON номер — `call_phone`, в примере кода той
 * же страницы — `call_number`: принимаются оба. Номер приводится к цифрам.
 */
export function parseAdd(body: unknown): CallStart {
  const r = (body ?? {}) as Record<string, unknown>;
  const code = Number(r.status_code ?? 0);
  const checkId = str(r.check_id);
  const callPhone = (str(r.call_phone) ?? str(r.call_number))?.replace(/\D/g, "") ?? null;
  if (r.status === "OK" && code === 100 && checkId && callPhone && /^\d{10,15}$/.test(callPhone)) {
    const pretty = str(r.call_phone_pretty) ?? str(r.call_number_pretty) ?? `+${callPhone}`;
    return { ok: true, checkId, callPhone, callPhonePretty: pretty };
  }
  // 202 — номер указан неверно; 201 — нет денег; 230–233 — лимиты SMS.ru.
  if (code === 202) return { ok: false, reason: "invalid_number", code };
  if (code === 201 || (code >= 230 && code <= 233)) {
    return { ok: false, reason: "provider_limit", code };
  }
  return { ok: false, reason: "provider_error", code };
}

/** Разбор callcheck/status: подтверждено — только явный 401. */
export function parseStatus(body: unknown): CallStatus {
  const r = (body ?? {}) as Record<string, unknown>;
  if (r.status !== "OK") return "provider_error";
  const s = str(r.check_status);
  if (s === "401") return "confirmed";
  if (s === "400") return "waiting";
  if (s === "402") return "expired";
  return "provider_error";
}

export class SmsRuCallCheck implements CallOtpProvider {
  readonly method = "call";
  readonly name = "smsru_callcheck";

  constructor(
    private readonly apiId: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private async post(path: string, params: Record<string, string>): Promise<unknown> {
    const res = await this.fetchImpl(`${BASE}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ api_id: this.apiId, json: "1", ...params }).toString(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`sms.ru ${res.status}`);
    return res.json();
  }

  async start(phone: string, ip: string | null): Promise<CallStart> {
    try {
      // IP человека: по нему SMS.ru видит роуминг и выдаёт обычный номер
      // вместо 8-800 (на 8-800 из-за границы не позвонить).
      const params: Record<string, string> = { phone: phone.replace(/\D/g, "") };
      if (ip) params.ip = ip;
      return parseAdd(await this.post("add", params));
    } catch {
      return { ok: false, reason: "provider_error", code: 0 };
    }
  }

  async status(checkId: string): Promise<CallStatus> {
    try {
      return parseStatus(await this.post("status", { check_id: checkId }));
    } catch {
      return "provider_error";
    }
  }
}
