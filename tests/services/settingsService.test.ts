import { describe, it, expect, beforeEach } from "vitest";
import { SettingsService } from "../../src/services/settingsService";
import { DEFAULT_SETTINGS } from "../../src/core/settings";
import { createMemoryBackend, type StorageBackend } from "../../src/services/storage";

describe("SettingsService", () => {
  let backend: StorageBackend;
  let service: SettingsService;

  beforeEach(() => {
    backend = createMemoryBackend();
    service = new SettingsService(backend);
  });

  it("无存储数据时返回默认设置", () => {
    expect(service.get()).toEqual(DEFAULT_SETTINGS);
  });

  it("update 合并补丁并持久化", () => {
    const result = service.update({ muted: true, masterVolume: 0.5 });
    expect(result).toEqual({ ...DEFAULT_SETTINGS, muted: true, masterVolume: 0.5 });

    const second = new SettingsService(backend);
    expect(second.get()).toEqual({ ...DEFAULT_SETTINGS, muted: true, masterVolume: 0.5 });
  });

  it("update 校验非法值（钳制 / 拒绝）", () => {
    expect(service.update({ masterVolume: 99 }).masterVolume).toBe(1);
    expect(service.update({ language: "fr" as never }).language).toBe("zh-CN");
    expect(service.update({ muted: "yes" as never }).muted).toBe(false);
  });

  it("reset 恢复默认并持久化", () => {
    service.update({ muted: true, language: "en" });
    expect(service.reset()).toEqual(DEFAULT_SETTINGS);
    expect(new SettingsService(backend).get()).toEqual(DEFAULT_SETTINGS);
  });

  it("损坏数据降级为默认", () => {
    backend.setItem("pixelarcade.settings", "not-json");
    expect(service.get()).toEqual(DEFAULT_SETTINGS);
  });

  it("部分损坏字段回退默认", () => {
    backend.setItem(
      "pixelarcade.settings",
      JSON.stringify({ version: 1, data: { masterVolume: 0.3, language: "klingon" } }),
    );
    expect(service.get()).toEqual({ ...DEFAULT_SETTINGS, masterVolume: 0.3 });
  });

  it("结果被缓存（不重复读存储）", () => {
    const first = service.get();
    backend.setItem("pixelarcade.settings", "corrupt-externally");
    expect(service.get()).toBe(first);
  });

  it("存储读写异常时仍可更新当前会话设置", () => {
    const failingService = new SettingsService({
      getItem: () => {
        throw new Error("read denied");
      },
      setItem: () => {
        throw new Error("write denied");
      },
    });
    expect(failingService.update({ muted: true, language: "en" })).toEqual({
      ...DEFAULT_SETTINGS,
      muted: true,
      language: "en",
    });
    expect(failingService.get().muted).toBe(true);
    expect(failingService.reset()).toEqual(DEFAULT_SETTINGS);
  });
});
