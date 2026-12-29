// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { syncDocumentLanguage, t, tOr } from "../../src/services/i18n";
import { settingsService } from "../../src/services";

describe("services/i18n (language-aware wrapper)", () => {
  it("跟随 SettingsService 的当前语言", () => {
    settingsService.reset();
    expect(t("menu.settings")).toBe("设置");
    settingsService.update({ language: "en" });
    expect(t("menu.settings")).toBe("Settings");
    settingsService.reset();
  });

  it("支持参数与回退", () => {
    settingsService.reset();
    expect(t("menu.best", { n: 42 })).toBe("最佳 42");
    expect(tOr("game.unknown", "兜底标题")).toBe("兜底标题");
    settingsService.reset();
  });

  it("同步文档语言", () => {
    settingsService.update({ language: "en" });
    syncDocumentLanguage();
    expect(document.documentElement.lang).toBe("en");
    settingsService.reset();
    syncDocumentLanguage();
    expect(document.documentElement.lang).toBe("zh-CN");
  });
});
