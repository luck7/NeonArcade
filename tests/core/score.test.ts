import { describe, it, expect } from "vitest";
import {
  MAX_SCORE_ENTRIES,
  isValidScoreRecord,
  mergeScoreboard,
  sanitizeScoreboard,
  type ScoreRecord,
} from "../../src/core/score";

const record = (score: number, at = 0): ScoreRecord => ({ score, at });

describe("isValidScoreRecord", () => {
  it("接受合法记录", () => {
    expect(isValidScoreRecord({ score: 10, at: 1 })).toBe(true);
    expect(isValidScoreRecord({ score: 0, at: 0 })).toBe(true);
  });

  it.each([
    [null],
    [undefined],
    ["10"],
    [{ score: -1, at: 0 }],
    [{ score: Number.NaN, at: 0 }],
    [{ score: 10 }],
    [{ score: 10, at: Number.POSITIVE_INFINITY }],
    [[{ score: 10, at: 0 }]],
  ])("拒绝 %j", (value) => {
    expect(isValidScoreRecord(value)).toBe(false);
  });
});

describe("sanitizeScoreboard", () => {
  it("过滤非法记录并按分数降序排序", () => {
    const raw = [record(5, 2), record(30, 1), "junk", null, record(10, 3)];
    expect(sanitizeScoreboard(raw)).toEqual([record(30, 1), record(10, 3), record(5, 2)]);
  });

  it("同分按时间升序（更早的排前面）", () => {
    const raw = [record(10, 100), record(10, 50)];
    expect(sanitizeScoreboard(raw)).toEqual([record(10, 50), record(10, 100)]);
  });

  it("截断到 Top 10", () => {
    const raw = Array.from({ length: 15 }, (_, i) => record(i + 1, i));
    expect(sanitizeScoreboard(raw)).toHaveLength(MAX_SCORE_ENTRIES);
    expect(sanitizeScoreboard(raw)[0].score).toBe(15);
  });

  it("非数组输入返回空榜", () => {
    expect(sanitizeScoreboard({})).toEqual([]);
    expect(sanitizeScoreboard("x")).toEqual([]);
    expect(sanitizeScoreboard(undefined)).toEqual([]);
  });
});

describe("mergeScoreboard", () => {
  it("空榜：首个分数即纪录、第 1 名", () => {
    const result = mergeScoreboard([], record(42, 1));
    expect(result.rank).toBe(1);
    expect(result.isRecord).toBe(true);
    expect(result.list).toEqual([record(42, 1)]);
  });

  it("刷新纪录", () => {
    const base = [record(10, 1), record(5, 2)];
    const result = mergeScoreboard(base, record(20, 3));
    expect(result.isRecord).toBe(true);
    expect(result.rank).toBe(1);
    expect(result.list.map((r) => r.score)).toEqual([20, 10, 5]);
  });

  it("未刷新纪录但有名次", () => {
    const base = [record(10, 1), record(5, 2)];
    const result = mergeScoreboard(base, record(7, 3));
    expect(result.isRecord).toBe(false);
    expect(result.rank).toBe(2);
    expect(result.list.map((r) => r.score)).toEqual([10, 7, 5]);
  });

  it("未进 Top 10：rank 为 null 且榜不变", () => {
    const base = Array.from({ length: MAX_SCORE_ENTRIES }, (_, i) => record(100 - i, i));
    const result = mergeScoreboard(base, record(1, 999));
    expect(result.rank).toBeNull();
    expect(result.isRecord).toBe(false);
    expect(result.list).toHaveLength(MAX_SCORE_ENTRIES);
    expect(result.list).not.toContainEqual(record(1, 999));
  });

  it("恰好挤进第 10 名（同分更早者优先）", () => {
    const base = Array.from({ length: MAX_SCORE_ENTRIES }, (_, i) => record(100 - i, i));
    // base 末位是 {score:91, at:9}；同分但更早的 entry 排在其前 → 第 10 名
    const result = mergeScoreboard(base, record(91, 1));
    expect(result.rank).toBe(10);
    expect(result.list).toHaveLength(MAX_SCORE_ENTRIES);
    expect(result.list.at(-1)).toEqual(record(91, 1));
  });

  it("同分但更晚的 entry 挤不进第 10 名", () => {
    const base = Array.from({ length: MAX_SCORE_ENTRIES }, (_, i) => record(100 - i, i));
    const result = mergeScoreboard(base, record(91, 999));
    expect(result.rank).toBeNull();
    expect(result.list.at(-1)).toEqual(record(91, 9));
  });

  it("非法 entry 抛错", () => {
    expect(() => mergeScoreboard([], { score: -1, at: 0 })).toThrow(TypeError);
    expect(() =>
      mergeScoreboard([], { score: Number.NaN, at: 0 } as ScoreRecord),
    ).toThrow(TypeError);
  });

  it("脏数据榜也能安全合并", () => {
    const dirty = [record(10, 1), "junk", { score: -5, at: 0 }];
    const result = mergeScoreboard(dirty, record(20, 2));
    expect(result.rank).toBe(1);
    expect(result.list).toEqual([record(20, 2), record(10, 1)]);
  });
});
