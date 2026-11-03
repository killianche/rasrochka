// Кто доставляет подтверждение входа (D-031). Два способа:
//   code — сервер придумывает код, провайдер его доставляет (SMS, голос; в
//          разработке — dev пишет код в лог);
//   call — обратный звонок SMS.ru: кода нет, человек звонит на выданный номер,
//          сервер спрашивает у провайдера статус проверки по check_id.

export type CallStart =
  | { ok: true; checkId: string; callPhone: string; callPhonePretty: string }
  | { ok: false; reason: "invalid_number" | "provider_limit" | "provider_error"; code: number };

export type CallStatus = "confirmed" | "waiting" | "expired" | "provider_error";

export interface CodeOtpProvider {
  readonly method: "code";
  readonly name: string;
  send(phone: string, code: string): Promise<void>;
}

export interface CallOtpProvider {
  readonly method: "call";
  readonly name: string;
  start(phone: string, ip: string | null): Promise<CallStart>;
  status(checkId: string): Promise<CallStatus>;
}

export type OtpProvider = CodeOtpProvider | CallOtpProvider;

interface WarnLogger {
  warn(obj: object, msg: string): void;
}

/**
 * Разработка: код — в лог (и в ответ start, только при NODE_ENV=development).
 * В production конфиг с этим провайдером не загружается (config.ts).
 */
export class DevOtpProvider implements CodeOtpProvider {
  readonly method = "code";
  readonly name = "dev";

  constructor(private readonly log: WarnLogger) {}

  async send(phone: string, code: string): Promise<void> {
    this.log.warn({ phoneTail: phone.slice(-2), code }, "код входа (провайдер dev)");
  }
}
