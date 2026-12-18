import { describe, it, expect } from "vitest";
import { CATALOG, catalogKeys, t, tOr } from "../../src/core/i18n";
import { SUPPORTED_LANGUAGES } from "../../src/core/settings";

describe("i18n catalog", () => {
  it("所有语言的键集完全一致（防止漏翻）", () => {
    const zhKeys = catalogKeys("zh-CN");
    for (const lang of SUPPORTED_LANGUAGES) {
      expect(catalogKeys(lang), `${lang} 键集`).toEqual(zhKeys);
    }
    expect(zhKeys.length).toBeGreaterThan(30);
  });

  it("无空翻译值", () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const [key, value] of Object.entries(CATALOG[lang])) {
        expect(value.trim(), `${lang}.${key}`).not.toBe("");
      }
    }
  });

  it("zh 与 en 的占位符集合一致", () => {
    const placeholders = (s: string) =>
      [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of catalogKeys("zh-CN")) {
      expect(placeholders(CATALOG.en[key]), key).toEqual(placeholders(CATALOG["zh-CN"][key]));
    }
  });
});

describe("t()", () => {
  it("按语言取值", () => {
    expect(t("zh-CN", "menu.settings")).toBe("设置");
    expect(t("en", "menu.settings")).toBe("Settings");
  });

  it("参数插值", () => {
    expect(t("zh-CN", "menu.best", { n: 1200 })).toBe("最佳 1200");
    expect(t("en", "hud.time", { n: 9 })).toBe("Time 9s");
  });

  it("缺失参数保留占位符", () => {
    expect(t("zh-CN", "menu.best")).toBe("最佳 {n}");
    expect(t("zh-CN", "menu.best", {})).toBe("最佳 {n}");
  });

  it("缺失键回退 zh-CN，再回退为键本身", () => {
    expect(t("en", "no.such.key")).toBe("no.such.key");
  });
});

describe("tOr()", () => {
  it("有翻译用翻译", () => {
    expect(tOr("en", "game.snake", "fallback")).toBe("Snake");
  });

  it("无翻译用调用方提供的回退", () => {
    expect(tOr("en", "game.custom", "自定义游戏")).toBe("自定义游戏");
    expect(tOr("zh-CN", "game.custom", "自定义游戏")).toBe("自定义游戏");
  });

  it("回退值同样支持插值", () => {
    expect(tOr("en", "missing", "score {n}", { n: 3 })).toBe("score 3");
  });
});
