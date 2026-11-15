// Виджет iOS и Live Activity (фаза 4, п. 3, D-138): снимок (суммы скрыты,
// выход, несколько магазинов, просрочка, пусто), ссылка из виджета, план Live
// Activity, синхронизация с мостом, конфиг цели и плагина, Generated.swift и
// копии PaymentDayAttributes. `WIDGET_SWIFT_WRITE=1` (скрипт widget:swift)
// перезаписывает Generated.swift выводом генератора.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { clientHref } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { colors } from "@rasrochka/tokens";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { keys, type MyContractRow, type MyContracts } from "@/api/queries";
import { rub } from "@/format";
import type { WidgetBridge } from "@/widget/bridge";
import { WIDGET } from "@/widget/ids";
import {
  amountsShown,
  buildWidgetSnapshot,
  type NotificationPrefs,
  paymentDayPlan,
  sameSnapshot,
  widgetUrl,
} from "@/widget/snapshot";
import { widgetSwiftSource } from "@/widget/swift";
import { createWidgetSyncer } from "@/widget/sync";
import appConfig from "../app.config";

const signedIn = vi.hoisted(() => ({ value: true }));
vi.mock("@/auth", () => ({ useSignedIn: () => signedIn.value }));

const W = t.buyer.widget;
const TODAY = "2026-11-14";
const NOW = new Date("2026-11-14T07:00:00Z");
const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const ID_C = "33333333-3333-4333-8333-333333333333";

const shown: NotificationPrefs = {
  items: [
    { code: "payment.reminder_before", enabled: true },
    { code: "notifications.amounts", enabled: true },
  ],
};
const hidden: NotificationPrefs = {
  items: [
    { code: "payment.reminder_before", enabled: true },
    { code: "notifications.amounts", enabled: false },
  ],
};

function row(over: Partial<MyContractRow> & { id: string }): MyContractRow {
  return {
    number: "Р-1",
    status: "active",
    store: { id: "s-a", name: "Электроника Назрань" },
    title: "Телевизор",
    photoUrl: null,
    itemsCount: 1,
    installmentsTotalKop: 6_000_000,
    paidKop: 0,
    waivedKop: 0,
    downPaidKop: 0,
    remainingKop: 6_000_000,
    installmentsCount: 6,
    installmentsPaid: 0,
    nextDueDate: "2026-12-05",
    nextDueKop: 710_000,
    overdueKop: 0,
    overdueDays: 0,
    activatedAt: "2026-11-05T10:00:00Z",
    closedAt: null,
    awaitsMe: false,
    ...over,
  };
}

function data(
  contracts: MyContractRow[],
  next: MyContracts["summary"]["next"],
  overdueKop = 0,
): MyContracts {
  return {
    summary: {
      remainingKop: contracts.reduce((s, c) => s + c.remainingKop, 0),
      overdueKop,
      overdueDays: Math.max(0, ...contracts.map((c) => c.overdueDays)),
      next,
    },
    contracts,
  };
}

const oneNext = data([row({ id: ID_A })], {
  contractId: ID_A,
  number: "Р-1",
  date: "2026-12-05",
  amountKop: 710_000,
  late: false,
  store: "Электроника Назрань",
});

const snap = (d: MyContracts, prefs: NotificationPrefs | undefined = shown, today = TODAY) =>
  buildWidgetSnapshot({ data: d, prefs, today, now: NOW });

describe("снимок виджета", () => {
  it("ближайший платёж: дата, сумма, магазин, число рассрочек, ссылка на договор", () => {
    const s = snap(oneNext);
    expect(s).toMatchObject({
      v: 1,
      kind: "next",
      date: "2026-12-05",
      amountKop: 710_000,
      store: "Электроника Назрань",
      stores: 1,
      installments: 1,
      late: false,
      url: `rasrochka-client://contract/${ID_A}`,
      updatedAt: NOW.toISOString(),
    });
    expect(s.text).toEqual({
      date: "5 декабря",
      amount: rub(710_000),
      store: "Электроника Назрань",
      installments: W.installments(1),
      inline: W.inlineNext("5 декабря"),
    });
  });

  it("«Показывать суммы» выключено — суммы нет нигде в снимке", () => {
    const s = snap(oneNext, hidden);
    expect(s.amountKop).toBeNull();
    expect(s.text.amount).toBeNull();
    const json = JSON.stringify(s);
    expect(json).not.toContain("710000");
    expect(json).not.toContain(rub(710_000));
    expect(json).not.toContain("₽");
  });

  it("настройка не загрузилась или кода нет — тоже без суммы", () => {
    expect(
      buildWidgetSnapshot({ data: oneNext, prefs: undefined, today: TODAY, now: NOW }).amountKop,
    ).toBeNull();
    expect(amountsShown({ items: [] })).toBe(false);
    expect(amountsShown(shown)).toBe(true);
  });

  it("строка экрана блокировки — без суммы даже при включённых суммах", () => {
    expect(snap(oneNext).text.inline).not.toContain("₽");
  });

  it("несколько магазинов в один день: итог, «2 магазина», касание — «Рассрочки»", () => {
    const d = data(
      [
        row({ id: ID_A }),
        row({ id: ID_B, store: { id: "s-b", name: "Мебель Магас" }, nextDueKop: 250_000 }),
        row({ id: ID_C, store: { id: "s-c", name: "Обувь" }, nextDueDate: "2027-01-10" }),
      ],
      oneNext.summary.next,
    );
    const s = snap(d);
    expect(s).toMatchObject({
      kind: "next",
      stores: 2,
      store: null,
      amountKop: 960_000,
      installments: 3,
      url: "rasrochka-client://installments",
    });
    expect(s.text.store).toBe(W.stores(2));
    expect(s.text.amount).toBe(rub(960_000));
    // И без сумм — итога нет.
    expect(snap(d, hidden).amountKop).toBeNull();
  });

  it("два договора одного магазина в один день — магазин назван, касание — «Рассрочки»", () => {
    const d = data(
      [row({ id: ID_A }), row({ id: ID_B, nextDueKop: 100_000 })],
      oneNext.summary.next,
    );
    const s = snap(d);
    expect(s).toMatchObject({ stores: 1, store: "Электроника Назрань", amountKop: 810_000 });
    expect(s.url).toBe("rasrochka-client://installments");
  });

  it("просрочка — главное: сумма просрочки, «Срок был …», магазины", () => {
    const d = data(
      [
        row({ id: ID_A, overdueKop: 710_000, overdueDays: 10 }),
        row({
          id: ID_B,
          store: { id: "s-b", name: "Мебель Магас" },
          overdueKop: 300_000,
          overdueDays: 3,
        }),
      ],
      oneNext.summary.next,
      1_010_000,
    );
    const s = snap(d);
    expect(s).toMatchObject({
      kind: "overdue",
      date: "2026-11-04",
      amountKop: 1_010_000,
      store: null,
      stores: 2,
      url: "rasrochka-client://installments",
    });
    expect(s.text.date).toBe(W.since("4 ноября"));
    expect(s.text.inline).toBe(W.since("4 ноября"));
    expect(snap(d, hidden).text.amount).toBeNull();
    // Один договор с просрочкой — касание ведёт в него.
    const one = data([row({ id: ID_A, overdueKop: 5, overdueDays: 1 })], null, 5);
    expect(snap(one).url).toBe(`rasrochka-client://contract/${ID_A}`);
  });

  it("льготные дни: «Срок был …» вместо даты", () => {
    const d = data([row({ id: ID_A, nextDueDate: "2026-11-12" })], {
      ...(oneNext.summary.next as NonNullable<MyContracts["summary"]["next"]>),
      date: "2026-11-12",
      late: true,
    });
    const s = snap(d);
    expect(s.late).toBe(true);
    expect(s.text.date).toBe(W.since("12 ноября"));
  });

  it("платить нечего — «none», без суммы и магазина; закрытые не считаются", () => {
    const s = snap(data([row({ id: ID_A, status: "completed", nextDueDate: null })], null));
    expect(s).toMatchObject({
      kind: "none",
      date: null,
      amountKop: null,
      store: null,
      stores: 0,
      installments: 0,
      url: "rasrochka-client://installments",
    });
    expect(s.text.inline).toBe(W.noneTitle);
  });

  it("сравнение снимков не замечает времени записи", () => {
    const a = snap(oneNext);
    const b = buildWidgetSnapshot({ data: oneNext, prefs: shown, today: TODAY, now: new Date() });
    expect(sameSnapshot(a, b)).toBe(true);
    expect(sameSnapshot(a, snap(oneNext, hidden))).toBe(false);
    expect(sameSnapshot(null, null)).toBe(true);
    expect(sameSnapshot(a, null)).toBe(false);
  });
});

describe("ссылка из виджета", () => {
  it("договор — адрес окна договора из реестра; иначе — «Рассрочки»", () => {
    expect(clientHref("contract", { id: ID_A })).toBe(`/contract/${ID_A}`);
    expect(widgetUrl(ID_A)).toBe(`rasrochka-client://contract/${ID_A}`);
    expect(widgetUrl(null)).toBe(`rasrochka-client:/${clientHref("installments")}`);
    expect(widgetUrl("../../login")).toBe("rasrochka-client://installments");
  });

  it("схема — та, что у приложения; Swift подставляет ту же «Рассрочки» по умолчанию", () => {
    expect(appConfig.scheme).toBe(WIDGET.scheme);
    const swift = readFileSync(path("../targets/widget/Snapshot.swift"), "utf8");
    expect(swift).toContain('"\\(WidgetIds.scheme)://installments"');
    expect(widgetUrl(null)).toBe(`${WIDGET.scheme}://installments`);
  });

  it("окно договора — файл маршрута app/contract/[id]", () => {
    expect(() => readFileSync(path("../app/contract/[id]/index.tsx"))).not.toThrow();
  });
});

describe("Live Activity «Платёж сегодня»", () => {
  const todayData = data([row({ id: ID_A, nextDueDate: TODAY })], {
    ...(oneNext.summary.next as NonNullable<MyContracts["summary"]["next"]>),
    date: TODAY,
  });

  it("нужна только в день платежа и без просрочки", () => {
    const plan = paymentDayPlan(snap(todayData), TODAY);
    expect(plan).toEqual({
      key: `rasrochka-client://contract/${ID_A}@${TODAY}`,
      content: {
        title: W.today,
        store: "Электроника Назрань",
        amount: rub(710_000),
        date: TODAY,
        url: `rasrochka-client://contract/${ID_A}`,
      },
    });
    expect(paymentDayPlan(snap(oneNext), TODAY)).toBeNull();
    expect(paymentDayPlan(null, TODAY)).toBeNull();
    const overdue = data(
      [row({ id: ID_A, overdueKop: 1, overdueDays: 1 })],
      todayData.summary.next,
      1,
    );
    expect(paymentDayPlan(snap(overdue), TODAY)).toBeNull();
  });

  it("суммы скрыты — в Live Activity суммы нет", () => {
    expect(paymentDayPlan(snap(todayData, hidden), TODAY)?.content.amount).toBeNull();
  });
});

function fakeBridge() {
  const calls: string[] = [];
  const written: (string | null)[] = [];
  const bridge: WidgetBridge = {
    write: (json) => {
      written.push(json);
      calls.push(json === null ? "write:null" : "write");
    },
    activitySync: (key, content) => {
      calls.push(key === null ? "activity:end" : `activity:${key}`);
      if (content !== null) written.push(content);
    },
  };
  return { bridge, calls, written };
}

describe("синхронизация с виджетом", () => {
  const todayData = data([row({ id: ID_A, nextDueDate: TODAY })], {
    ...(oneNext.summary.next as NonNullable<MyContracts["summary"]["next"]>),
    date: TODAY,
  });
  const todayKey = `activity:rasrochka-client://contract/${ID_A}@${TODAY}`;

  it("тот же снимок второй раз не пишется; изменился — пишется", () => {
    const { bridge, calls } = fakeBridge();
    const sync = createWidgetSyncer(bridge);
    sync.apply(snap(oneNext), TODAY);
    sync.apply(
      buildWidgetSnapshot({ data: oneNext, prefs: shown, today: TODAY, now: new Date() }),
      TODAY,
    );
    sync.apply(snap(oneNext, hidden), TODAY);
    // Live Activity не нужна — один вызов «закончить» (от прошлой сессии), дальше тишина.
    expect(calls).toEqual(["write", "activity:end", "write"]);
  });

  it("выход — снимок стёрт, Live Activity закончена", () => {
    const { bridge, calls } = fakeBridge();
    const sync = createWidgetSyncer(bridge);
    sync.apply(snap(todayData), TODAY);
    sync.apply(null, TODAY);
    expect(calls).toEqual(["write", todayKey, "write:null", "activity:end"]);
  });

  it("первый запуск без входа — стирает снимок и активность прошлой сессии", () => {
    const { bridge, calls } = fakeBridge();
    createWidgetSyncer(bridge).apply(null, TODAY);
    expect(calls).toEqual(["write:null", "activity:end"]);
  });

  it("Live Activity — одним вызовом и только при смене плана; новый день — новый ключ", () => {
    const { bridge, calls } = fakeBridge();
    const sync = createWidgetSyncer(bridge);
    sync.apply(snap(todayData), TODAY);
    sync.apply(snap(todayData), TODAY);
    // Назавтра платёж «вчерашний» — Live Activity не нужна.
    sync.apply(snap(todayData, shown, "2026-11-15"), "2026-11-15");
    expect(calls.filter((c) => c.startsWith("activity"))).toEqual([todayKey, "activity:end"]);
  });

  it("выключили суммы в день платежа — Live Activity получает содержимое без суммы", () => {
    const { bridge, calls, written } = fakeBridge();
    const sync = createWidgetSyncer(bridge);
    sync.apply(snap(todayData), TODAY);
    sync.apply(snap(todayData, hidden), TODAY);
    expect(calls).toEqual(["write", todayKey, "write", todayKey]);
    const last = JSON.parse(written.at(-1) as string);
    expect(last.amount).toBeNull();
    expect(written.at(-1)).not.toContain("₽");
  });
});

describe("WidgetSync в корне приложения", () => {
  afterEach(() => {
    cleanup();
    signedIn.value = true;
  });

  const verifiedId = { found: true, verified: true };
  // Без сети: данные кладём в кеш сами, повторных запросов нет.
  const makeClient = () =>
    new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });

  async function mount(client: QueryClient, bridge: WidgetBridge | null) {
    const { WidgetSync } = await import("@/widget/widget-sync");
    // Каждый раз новый элемент: иначе React не перерисует (вход — смена useSignedIn).
    const view = () => (
      <QueryClientProvider client={client}>
        <WidgetSync bridge={bridge} />
      </QueryClientProvider>
    );
    const r = render(view());
    return { rerender: () => r.rerender(view()) };
  }

  it("не вошёл — снимок стёрт сразу, без запросов", async () => {
    signedIn.value = false;
    const { bridge, calls } = fakeBridge();
    const client = makeClient();
    await mount(client, bridge);
    expect(calls).toEqual(["write:null", "activity:end"]);
    expect(client.getQueryCache().findAll({ fetchStatus: "fetching" })).toHaveLength(0);
  });

  it("без моста (Android, веб-демо) — ничего не делает и не запрашивает", async () => {
    const client = makeClient();
    await mount(client, null);
    expect(client.getQueryCache().findAll({ fetchStatus: "fetching" })).toHaveLength(0);
  });

  it("подтверждён — снимок из «Рассрочек» с суммой по настройке", async () => {
    const client = makeClient();
    client.setQueryData(keys.identity, verifiedId as never);
    client.setQueryData(keys.contracts, oneNext);
    client.setQueryData(keys.notificationPrefs, shown);
    const { bridge, written } = fakeBridge();
    await mount(client, bridge);
    expect(JSON.parse(written[0] as string)).toMatchObject({ kind: "next", amountKop: 710_000 });
  });

  it("личность не подтверждена — снимок стёрт", async () => {
    const client = makeClient();
    client.setQueryData(keys.identity, { found: true, verified: false } as never);
    client.setQueryData(keys.contracts, oneNext);
    const { bridge, calls } = fakeBridge();
    await mount(client, bridge);
    expect(calls).toEqual(["write:null", "activity:end"]);
  });

  it("вход другого человека: кеш прошлого не попадает в виджет, свежие данные — да", async () => {
    signedIn.value = false;
    const client = makeClient();
    const old = { updatedAt: Date.now() - 60_000 };
    client.setQueryData(keys.identity, verifiedId as never, old);
    client.setQueryData(keys.contracts, oneNext, old);
    client.setQueryData(keys.notificationPrefs, shown, old);
    const { bridge, calls, written } = fakeBridge();
    const { rerender } = await mount(client, bridge);
    signedIn.value = true;
    rerender();
    expect(calls).toEqual(["write:null", "activity:end"]);
    // Ответы после входа — новый человек: его рассрочки, настройка ещё не пришла — без суммы.
    await act(async () => {
      client.setQueryData(keys.identity, verifiedId as never);
      client.setQueryData(keys.contracts, oneNext);
    });
    // Оповещения react-query приходят следующим тиком (notifyManager).
    await waitFor(() =>
      expect(JSON.parse(written.at(-1) ?? "null")).toMatchObject({ kind: "next", amountKop: null }),
    );
  });

  it("только договоры на подписи — «платить нечего»", async () => {
    const client = makeClient();
    client.setQueryData(keys.identity, verifiedId as never);
    client.setQueryData(
      keys.contracts,
      data([row({ id: ID_A, status: "awaiting_signature", awaitsMe: true })], null),
    );
    client.setQueryData(keys.notificationPrefs, shown);
    const { bridge, written } = fakeBridge();
    await mount(client, bridge);
    expect(JSON.parse(written[0] as string)).toMatchObject({ kind: "none", installments: 0 });
  });
});

// ---------------------------------------------------------------- нативная часть

function path(rel: string): string {
  return fileURLToPath(new URL(rel, import.meta.url));
}

const require = createRequire(import.meta.url);

describe("конфиг: плагин создаёт цель виджета", () => {
  it("приложение: плагин, App Group, Live Activity", () => {
    expect(appConfig.plugins).toContain("@bacons/apple-targets");
    expect(appConfig.ios?.entitlements).toEqual({
      "com.apple.security.application-groups": [WIDGET.appGroup],
    });
    expect(appConfig.ios?.infoPlist).toMatchObject({ NSSupportsLiveActivities: true });
  });

  it("цель widget: снимок конфига (тот же App Group, цвета — токены)", () => {
    const target = require("../targets/widget/expo-target.config.js")(appConfig);
    expect(target).toMatchInlineSnapshot(`
      {
        "bundleIdentifier": ".widget",
        "colors": {
          "$accent": {
            "color": "#1570A8",
            "darkColor": "#1570A8",
          },
          "$widgetBackground": {
            "color": "#F6F7F9",
            "darkColor": "#F6F7F9",
          },
        },
        "deploymentTarget": "17.0",
        "displayName": "Рассрочка",
        "entitlements": {
          "com.apple.security.application-groups": [
            "group.app.rasrochka.client.dev",
          ],
        },
        "frameworks": [
          "SwiftUI",
          "WidgetKit",
          "ActivityKit",
        ],
        "name": "widget",
        "type": "widget",
      }
    `);
    expect(target.colors.$widgetBackground).toEqual({
      color: colors.nebo.canvas,
      darkColor: colors.nebo.canvas,
    });
    expect(target.colors.$accent).toEqual({
      color: colors.nebo.brand,
      darkColor: colors.nebo.brand,
    });
    expect(target.displayName).toBe(t.buyer.appName);
  });

  // Настоящий проход плагинов prebuild (как `expo prebuild -p ios`) по пустому
  // проекту Xcode из пакета плагина — во временной папке, без pod install.
  it("prebuild: в проекте Xcode появляется цель виджета с App Group и iOS 17", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "rasrochka-widget-"));
    try {
      const tgz = require.resolve("@bacons/apple-targets/prebuild-blank.tgz");
      execFileSync("tar", ["xzf", tgz, "-C", tmp, "--strip-components=1", "package/ios"]);
      cpSync(path("../targets"), join(tmp, "targets"), { recursive: true });
      const expoRequire = createRequire(require.resolve("expo/package.json"));
      const { compileModsAsync } = expoRequire("@expo/config-plugins");
      const { getPrebuildConfigAsync } = expoRequire("@expo/prebuild-config");
      const { exp } = await getPrebuildConfigAsync(path(".."), { platforms: ["ios"] });
      exp._internal = { ...exp._internal, projectRoot: tmp };
      await compileModsAsync(exp, {
        projectRoot: tmp,
        platforms: ["ios"],
        assertMissingModProviders: false,
      });
      const pbx = readFileSync(join(tmp, "ios/HelloWorld.xcodeproj/project.pbxproj"), "utf8");
      const setting = (name: string) =>
        [
          ...new Set([...pbx.matchAll(new RegExp(`${name} = ([^;]+);`, "g"))].map((m) => m[1])),
        ].sort();
      const plist = (rel: string) => readFileSync(join(tmp, rel), "utf8").replace(/\s+/g, " ");
      expect({
        productTypes: [
          ...new Set([...pbx.matchAll(/productType = "([^"]+)"/g)].map((m) => m[1])),
        ].sort(),
        bundleIds: setting("PRODUCT_BUNDLE_IDENTIFIER"),
        deploymentTargets: setting("IPHONEOS_DEPLOYMENT_TARGET"),
        entitlements: setting("CODE_SIGN_ENTITLEMENTS"),
        widgetInfoPlist: setting("INFOPLIST_FILE").filter((f) => f?.includes("targets")),
      }).toMatchInlineSnapshot(`
        {
          "bundleIds": [
            "app.rasrochka.client.dev",
            "app.rasrochka.client.dev.widget",
          ],
          "deploymentTargets": [
            "15.1",
            "17.0",
          ],
          "entitlements": [
            ".targets/widget/generated.entitlements",
            "HelloWorld/Rassrochka.entitlements",
          ],
          "productTypes": [
            "com.apple.product-type.app-extension",
            "com.apple.product-type.application",
          ],
          "widgetInfoPlist": [
            "../targets/widget/Info.plist",
          ],
        }
      `);
      const group = `<string>${WIDGET.appGroup}</string>`;
      expect(plist("ios/.targets/widget/generated.entitlements")).toContain(group);
      expect(plist("ios/HelloWorld/Rassrochka.entitlements")).toContain(group);
      expect(plist("ios/HelloWorld/Info.plist")).toContain(
        "<key>NSSupportsLiveActivities</key> <true/>",
      );
      expect(plist("targets/widget/Info.plist")).toContain("com.apple.widgetkit-extension");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 60_000);

  it("модуль приложения: автолинковка Expo видит RasrochkaWidget", () => {
    const cfg = JSON.parse(
      readFileSync(path("../modules/rasrochka-widget/expo-module.config.json"), "utf8"),
    );
    expect(cfg).toEqual({ platforms: ["apple"], apple: { modules: ["RasrochkaWidgetModule"] } });
    const swift = readFileSync(
      path("../modules/rasrochka-widget/ios/RasrochkaWidgetModule.swift"),
      "utf8",
    );
    for (const fn of ["write", "activitySync"]) {
      expect(swift).toContain(`("${fn}")`);
    }
    expect(swift).toContain('Name("RasrochkaWidget")');
  });

  it("PaymentDayAttributes одинаковы в модуле и в цели виджета", () => {
    const a = readFileSync(
      path("../modules/rasrochka-widget/ios/PaymentDayAttributes.swift"),
      "utf8",
    );
    const b = readFileSync(path("../targets/widget/PaymentDayAttributes.swift"), "utf8");
    expect(b).toBe(a);
    // Поля ContentState — те же, что у плана в JS.
    for (const field of ["title", "store", "amount", "date", "url"]) {
      expect(a).toMatch(new RegExp(`var ${field}: String`));
    }
  });
});

describe("Generated.swift", () => {
  const file = path("../targets/widget/Generated.swift");
  it("совпадает с генератором (цвета токенов, тексты, имена)", () => {
    const source = widgetSwiftSource();
    if (process.env.WIDGET_SWIFT_WRITE === "1") writeFileSync(file, source);
    expect(readFileSync(file, "utf8")).toBe(source);
    expect(source).toContain(`static let appGroup = "${WIDGET.appGroup}"`);
    expect(source).toContain(`static let amountHidden = "${W.amountHidden}"`);
    // «Небо» (D-143): холст #F6F7F9 и в светлом, и в тёмном режиме телефона — тёмной темы нет.
    expect(source).toContain(
      "static let canvas = Color(light: .init(red: 0.9647, green: 0.9686, blue: 0.9765, alpha: 1), dark: .init(red: 0.9647, green: 0.9686, blue: 0.9765, alpha: 1))",
    );
  });
});
