import { describe, it, expect } from "vitest";
import {
  DEFAULT_SETTINGS,
  SUPPORTED_LANGUAGES,
  normalizeSettings,
  stepVolume,
} from "../../src/core/settings";

describe("normalizeSettings", () => {
  it("null / 非对象输入返回默认值", () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings("x")).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings([1, 2])).toEqual(DEFAULT_SETTINGS);
  });

  it("音量钳制到 [0, 1]", () => {
    expect(normalizeSettings({ masterVolume: 5 }).masterVolume).toBe(1);
    expect(normalizeSettings({ masterVolume: -2 }).masterVolume).toBe(0);
    expect(normalizeSettings({ masterVolume: 0.42 }).masterVolume).toBe(0.42);
  });

  it("非法音量回退默认", () => {
    expect(normalizeSettings({ sfxVolume: "loud" }).sfxVolume).toBe(
      DEFAULT_SETTINGS.sfxVolume,
    );
    expect(normalizeSettings({ sfxVolume: Number.NaN }).sfxVolume).toBe(
      DEFAULT_SETTINGS.sfxVolume,
    );
  });

  it("muted 必须是布尔值", () => {
    expect(normalizeSettings({ muted: true }).muted).toBe(true);
    expect(normalizeSettings({ muted: "yes" }).muted).toBe(DEFAULT_SETTINGS.muted);
  });

  it("语言白名单校验", () => {
    expect(normalizeSettings({ language: "en" }).language).toBe("en");
    expect(normalizeSettings({ language: "fr" }).language).toBe(
      DEFAULT_SETTINGS.language,
    );
    expect(SUPPORTED_LANGUAGES).toContain("zh-CN");
  });

  it("部分字段覆盖 + 其余保持默认", () => {
    expect(normalizeSettings({ muted: true })).toEqual({
      ...DEFAULT_SETTINGS,
      muted: true,
    });
  });
});

describe("stepVolume", () => {
  it("按 25% 网格步进", () => {
    expect(stepVolume(0, 1)).toBe(0.25);
    expect(stepVolume(0.25, 1)).toBe(0.5);
    expect(stepVolume(0.5, -1)).toBe(0.25);
  });

  it("边界钳制在 [0, 1]", () => {
    expect(stepVolume(1, 1)).toBe(1);
    expect(stepVolume(0, -1)).toBe(0);
    expect(stepVolume(1, -1)).toBe(0.75);
  });

  it("非网格上的当前值先对齐到网格", () => {
    expect(stepVolume(0.3, 1)).toBe(0.5); // 0.3 → 0.25 → +0.25
    expect(stepVolume(0.9, -1)).toBe(0.75); // 0.9 → 1.0 → -0.25
  });

  it("非法输入回退默认网格", () => {
    expect(stepVolume(Number.NaN, 1)).toBe(1); // 默认 1 → 钳制
    expect(stepVolume(Number.NaN, -1)).toBe(0.75);
  });
});
