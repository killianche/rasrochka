// Metro для приложения покупателя: настройки Expo по умолчанию и подмены,
// которые облегчают веб-версию демо (замер «Рассрочек», цикл 5):
//   * переводы сообщений zod — пустые (metro/zod-locales.js), все платформы;
//   * Reanimated и worklets на вебе — без анимации (metro/reanimated-web.js),
//     телефон собирается с настоящими.
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const ZOD_LOCALES_STUB = path.join(__dirname, "metro/zod-locales.js");
const WEB_SHIMS = {
  "react-native-reanimated": path.join(__dirname, "metro/reanimated-web.js"),
  "react-native-worklets": path.join(__dirname, "metro/worklets-web.js"),
};
const fromZod = (origin) => /[\\/]zod[\\/]v4[\\/](core|mini|classic)[\\/]/.test(origin);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "../locales/index.js" && fromZod(context.originModulePath)) {
    return { type: "sourceFile", filePath: ZOD_LOCALES_STUB };
  }
  if (platform === "web" && WEB_SHIMS[moduleName]) {
    return { type: "sourceFile", filePath: WEB_SHIMS[moduleName] };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
