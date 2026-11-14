// Кто доставляет push (D-131, docs/06 §5): APNs (iOS) и FCM (Android с Google)
// по ключам в окружении; RuStore Push и Web Push — с E1.7. Без ключей: dev и
// демо — журнал API (данные выдуманные), production — отправителя нет, push
// ждёт в очереди (notifications) и снимается, когда устареет.
import type { Config } from "../../config";
import { ApnsClient, type ApnsEnvironment } from "./apns";
import { FcmClient, readFcmServiceAccount } from "./fcm";
import type { PushMessage } from "./types";

export const PUSH_PROVIDERS = ["apns", "fcm", "rustore", "webpush"] as const;
export type PushProvider = (typeof PUSH_PROVIDERS)[number];
export type PushApp = "business" | "client";

export interface PushTarget {
  provider: PushProvider;
  token: string;
  app: PushApp;
}

export interface PushDelivery {
  ok: boolean;
  /** Токен мёртв — стереть у устройства. */
  gone: boolean;
  error?: string;
}

export interface PushSender {
  readonly name: string;
  /** Умеет ли доставить на устройство этого провайдера. */
  supports(provider: PushProvider): boolean;
  send(target: PushTarget, message: PushMessage): Promise<PushDelivery>;
  close?(): void;
}

type Log = { info(obj: object, msg: string): void };

/** Пишет push в журнал вместо отправки: только dev и демо. */
export class LogPushSender implements PushSender {
  readonly name = "log";
  constructor(private readonly log: Log) {}
  supports(): boolean {
    return true;
  }
  async send(target: PushTarget, message: PushMessage): Promise<PushDelivery> {
    this.log.info(
      { provider: target.provider, app: target.app, tokenTail: target.token.slice(-4), message },
      "push (журнал вместо отправки)",
    );
    return { ok: true, gone: false };
  }
}

/** Настоящая отправка: APNs и FCM — какие ключи заданы. */
export class ProviderPushSender implements PushSender {
  readonly name = "providers";
  constructor(
    private readonly apns: {
      client: ApnsClient;
      env: ApnsEnvironment;
      topics: Partial<Record<PushApp, string>>;
    } | null,
    private readonly fcm: FcmClient | null,
  ) {}

  supports(provider: PushProvider): boolean {
    return (provider === "apns" && this.apns !== null) || (provider === "fcm" && this.fcm !== null);
  }

  async send(target: PushTarget, message: PushMessage): Promise<PushDelivery> {
    if (target.provider === "apns" && this.apns !== null) {
      const topic = this.apns.topics[target.app];
      if (topic === undefined) return { ok: false, gone: false, error: "APNs: нет bundle id" };
      const r = await this.apns.client.send(target.token, this.apns.env, message, topic);
      return r.status === 200
        ? { ok: true, gone: false }
        : { ok: false, gone: r.gone, error: `APNs ${r.status} ${r.reason ?? ""}`.trim() };
    }
    if (target.provider === "fcm" && this.fcm !== null) {
      const r = await this.fcm.send(target.token, message);
      return r.status === 200
        ? { ok: true, gone: false }
        : { ok: false, gone: r.gone, error: `FCM ${r.status} ${r.reason ?? ""}`.trim() };
    }
    return { ok: false, gone: false, error: `нет отправителя ${target.provider}` };
  }

  close(): void {
    this.apns?.client.close();
  }
}

type PushConfig = Pick<
  Config,
  | "NODE_ENV"
  | "OTP_PROVIDER"
  | "APNS_KEY_PATH"
  | "APNS_KEY_ID"
  | "APNS_TEAM_ID"
  | "APNS_ENV"
  | "APNS_BUNDLE_BUSINESS"
  | "APNS_BUNDLE_CLIENT"
  | "FCM_SERVICE_ACCOUNT_PATH"
>;

/**
 * Отправитель по окружению. Ключи читаются на старте: испорченный файл ключа
 * роняет запуск, а не первую отправку ночью.
 */
export function createPushSender(config: PushConfig, log: Log): PushSender | null {
  const apns =
    config.APNS_KEY_PATH !== undefined &&
    config.APNS_KEY_ID !== undefined &&
    config.APNS_TEAM_ID !== undefined
      ? {
          client: new ApnsClient({
            keyPath: config.APNS_KEY_PATH,
            keyId: config.APNS_KEY_ID,
            teamId: config.APNS_TEAM_ID,
          }),
          env: config.APNS_ENV ?? "production",
          topics: {
            ...(config.APNS_BUNDLE_BUSINESS ? { business: config.APNS_BUNDLE_BUSINESS } : {}),
            ...(config.APNS_BUNDLE_CLIENT ? { client: config.APNS_BUNDLE_CLIENT } : {}),
          },
        }
      : null;
  const fcm =
    config.FCM_SERVICE_ACCOUNT_PATH !== undefined
      ? new FcmClient({ account: readFcmServiceAccount(config.FCM_SERVICE_ACCOUNT_PATH) })
      : null;
  if (apns !== null || fcm !== null) return new ProviderPushSender(apns, fcm);
  return config.OTP_PROVIDER === "dev" && config.NODE_ENV !== "production"
    ? new LogPushSender(log)
    : null;
}
