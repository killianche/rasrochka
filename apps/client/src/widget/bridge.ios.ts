// iOS: локальный модуль Expo modules/rasrochka-widget (Swift). В Expo Go и
// сборке без модуля его нет — тогда моста нет и виджет просто не обновляется.
import { BUSINESS_TIME } from "@rasrochka/rules";
import { requireOptionalNativeModule } from "expo";
import type { WidgetBridge } from "./bridge";
import { WIDGET } from "./ids";

export type { WidgetBridge } from "./bridge";

interface NativeWidget {
  write(group: string, key: string, json: string | null): void;
  activityCurrent(): string | null;
  activityStart(key: string, contentJson: string, timeZone: string): void;
  activityUpdate(contentJson: string, timeZone: string): void;
  activityEnd(): Promise<void>;
}

const native = requireOptionalNativeModule<NativeWidget>("RasrochkaWidget");

export const widgetBridge: WidgetBridge | null = native
  ? {
      write: (json) => native.write(WIDGET.appGroup, WIDGET.storageKey, json),
      activityCurrent: () => native.activityCurrent(),
      activityStart: (key, contentJson) =>
        native.activityStart(key, contentJson, BUSINESS_TIME.timeZone),
      activityUpdate: (contentJson) => native.activityUpdate(contentJson, BUSINESS_TIME.timeZone),
      activityEnd: () => void native.activityEnd().catch(() => undefined),
    }
  : null;
