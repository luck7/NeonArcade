import { describe, it, expect } from "vitest";
import { scoreService, settingsService } from "../../src/services";
import { ScoreService } from "../../src/services/scoreService";
import { SettingsService } from "../../src/services/settingsService";
import { DEFAULT_SETTINGS } from "../../src/core/settings";

describe("service singletons (composition root)", () => {
  it("导出正确的服务实例", () => {
    expect(scoreService).toBeInstanceOf(ScoreService);
    expect(settingsService).toBeInstanceOf(SettingsService);
  });

  it("无 localStorage 环境下默认后端仍可工作（内存降级）", () => {
    // node 测试环境没有 localStorage — 走内存后端而不是崩溃。
    expect(scoreService.addScore("smoke", 1, 1)).toEqual({ rank: 1, isRecord: true });
    expect(scoreService.getScores("smoke")).toEqual([{ score: 1, at: 1 }]);
    expect(settingsService.get()).toEqual(DEFAULT_SETTINGS);
  });
});
