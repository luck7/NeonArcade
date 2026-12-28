import { describe, it, expect, beforeEach } from "vitest";
import { ScoreService } from "../../src/services/scoreService";
import { createMemoryBackend, type StorageBackend } from "../../src/services/storage";

describe("ScoreService", () => {
  let backend: StorageBackend;
  let service: ScoreService;

  beforeEach(() => {
    backend = createMemoryBackend();
    service = new ScoreService(backend);
  });

  it("首次得分：第 1 名 + 纪录", () => {
    expect(service.addScore("demo", 100, 1)).toEqual({ rank: 1, isRecord: true });
    expect(service.getScores("demo")).toEqual([{ score: 100, at: 1 }]);
  });

  it("按分数排序插入", () => {
    service.addScore("demo", 100, 1);
    service.addScore("demo", 300, 2);
    service.addScore("demo", 200, 3);
    expect(service.getScores("demo").map((r) => r.score)).toEqual([300, 200, 100]);
    expect(service.addScore("demo", 250, 4)).toEqual({ rank: 2, isRecord: false });
  });

  it("不同游戏互不干扰", () => {
    service.addScore("demo", 10, 1);
    service.addScore("snake", 999, 2);
    expect(service.getScores("demo")).toHaveLength(1);
    expect(service.getScores("snake")[0].score).toBe(999);
  });

  it("数据在同一 backend 上跨实例持久", () => {
    service.addScore("demo", 42, 1);
    const second = new ScoreService(backend);
    expect(second.getScores("demo")).toEqual([{ score: 42, at: 1 }]);
  });

  it("单游戏最多保留 10 条", () => {
    for (let i = 1; i <= 15; i++) service.addScore("demo", i * 10, i);
    const scores = service.getScores("demo");
    expect(scores).toHaveLength(10);
    expect(scores[0].score).toBe(150);
    expect(scores.at(-1)?.score).toBe(60);
    expect(service.addScore("demo", 5, 99)).toEqual({ rank: null, isRecord: false });
  });

  it("损坏的存储数据降级为空榜而不是崩溃", () => {
    backend.setItem("pixelarcade.scores", "{corrupt");
    expect(service.getScores("demo")).toEqual([]);
    expect(service.addScore("demo", 10, 1)).toEqual({ rank: 1, isRecord: true });
  });

  it("未来 schema 版本被忽略", () => {
    backend.setItem(
      "pixelarcade.scores",
      JSON.stringify({ version: 99, data: { demo: [{ score: 9999, at: 1 }] } }),
    );
    expect(service.getScores("demo")).toEqual([]);
  });

  it("无效参数抛错", () => {
    expect(() => service.addScore("", 10)).toThrow(/gameId/);
    expect(() => service.addScore("demo", -1)).toThrow(/score/);
    expect(() => service.addScore("demo", Number.NaN)).toThrow(/score/);
  });

  it("未上榜游戏返回空数组", () => {
    expect(service.getScores("never-played")).toEqual([]);
  });

  it("clearGame 清除指定游戏纪录并持久化", () => {
    service.addScore("demo", 100, 1);
    service.addScore("snake", 200, 2);
    expect(service.clearGame("demo")).toBe(true);
    expect(service.getScores("demo")).toEqual([]);
    expect(service.getScores("snake")).toHaveLength(1); // 其他游戏不受影响
    expect(new ScoreService(backend).getScores("demo")).toEqual([]); // 持久
  });

  it("clearGame 对不存在的纪录返回 false", () => {
    expect(service.clearGame("never-played")).toBe(false);
  });

  it("clearGame 拒绝空 id", () => {
    expect(() => service.clearGame("")).toThrow(/gameId/);
  });

  it("清榜后再得分重新开始", () => {
    service.addScore("demo", 100, 1);
    service.clearGame("demo");
    expect(service.addScore("demo", 5, 2)).toEqual({ rank: 1, isRecord: true });
  });

  it("存储读写异常时保留当前会话中的分数", () => {
    const failingBackend: StorageBackend = {
      getItem: () => {
        throw new Error("read denied");
      },
      setItem: () => {
        throw new Error("write denied");
      },
    };
    const resilientService = new ScoreService(failingBackend);
    expect(resilientService.addScore("demo", 42, 1)).toEqual({ rank: 1, isRecord: true });
    expect(resilientService.getScores("demo")).toEqual([{ score: 42, at: 1 }]);
    expect(resilientService.clearGame("demo")).toBe(true);
    expect(resilientService.getScores("demo")).toEqual([]);
  });
});
