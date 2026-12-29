import { describe, expect, it } from "vitest";
import { validateGameCatalog } from "../../src/games/catalog";
import { GAME_ENTRIES } from "../../src/games/entries";
import { GAME_META } from "../../src/games/meta";

describe("game catalog validation", () => {
  it("接受完整的三款游戏注册", () => {
    expect(() => validateGameCatalog()).not.toThrow();
  });

  it("缺少 DOM metadata 时失败", () => {
    expect(() => validateGameCatalog(GAME_ENTRIES, {})).toThrow(/no DOM metadata/);
  });

  it("缺少 scene loader 时失败", () => {
    expect(() => validateGameCatalog(GAME_ENTRIES, GAME_META, {})).toThrow(/no scene loader/);
  });

  it("元数据 ID 不一致时失败", () => {
    const metadata = {
      ...GAME_META,
      snake: { ...GAME_META.snake, id: "brick" },
    };
    expect(() => validateGameCatalog(GAME_ENTRIES, metadata)).toThrow(/does not match/);
  });
});
