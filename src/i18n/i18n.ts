import i18next, { type BackendModule, type ResourceKey } from "i18next";
import { initReactI18next } from "react-i18next";
import translateTW from "./languages/tw/translation.json";

// 預設語言 tw 直接打包進主包; 其他語言等真的切過去才載 (每份約 90 KB gzip)。
// i18next 的 changeLanguage 會等 backend 讀完才切, 所以切換時不會閃出 key。
const lazyLanguages: Record<string, () => Promise<{ default: ResourceKey }>> = {
  en: () => import("./languages/en/translation.json"),
};

const lazyBackend: BackendModule = {
  type: "backend",
  init() {},
  read(language, _namespace, callback) {
    const load = lazyLanguages[language];
    // 沒有對應檔的語言 (例如 i18next 預設的 fallback "dev") 給空表, 行為跟以前一樣顯示 key
    if (!load) return callback(null, {});
    load().then(
      (m) => callback(null, m.default),
      (err: Error) => callback(err, null),
    );
  },
};

void i18next
  .use(lazyBackend)
  .use(initReactI18next)
  .init({
    lng: "tw", // if you're using a language detector, do not define the lng option
    debug: false,
    // React 本身就會跳脫輸出,i18next 再跳一次會把 "/" 之類的字元變成 &#x2F;
    interpolation: { escapeValue: false },
    resources: { tw: { translation: translateTW } },
    // 有 resources 也要讓 backend 補其他語言
    partialBundledLanguages: true,
  });
