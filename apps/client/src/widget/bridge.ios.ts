// iOS: локальный модуль Expo modules/rasrochka-widget (Swift). В Expo Go и
// сборке без модуля его нет — тогда моста нет и виджет просто не обновляется.
import { BUSINESS_TIME } from "@rasrochka/rules";
import { requireOptionalNativeModule } from "expo";
import type { WidgetBridge } from "./bridge";
import { WIDGET } from "./ids";

export type { WidgetBridge } from "./bridge";

interface NativeWidget {
  write(group: string, key: string, json: string | null): void;
  activitySync(key: string | null, contentJson: string | null, timeZone: string): Promise<void>;
}

const native = requireOptionalNativeModule<NativeWidget>("RasrochkaWidget");

export const widgetBridge: WidgetBridge | null = native
  ? {
      write: (json) => native.write(WIDGET.appGroup, WIDGET.storageKey, json),
      activitySync: (key, contentJson) =>
        void native.activitySync(key, contentJson, BUSINESS_TIME.timeZone).catch(() => undefined),
    }
  : null;
