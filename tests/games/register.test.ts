import { describe, it, expect } from "vitest";
import { GameRegistry } from "../../src/core/registry";
import { GAME_ENTRIES, registerGames } from "../../src/games/entries";

describe("game catalogue (entries)", () => {
  it("所有条目能通过注册表校验", () => {
    const registry = new GameRegistry();
    registerGames(registry);
    expect(registry.size).toBe(GAME_ENTRIES.length);
    expect(registry.size).toBe(3); // 贪吃蛇 / 打砖块 / 陨石躲避
  });

  it("M3 三款正式游戏都在目录中且字段完整", () => {
    expect(GAME_ENTRIES).toEqual([
      { id: "snake", title: "贪吃蛇", sceneKey: "snake" },
      { id: "brick", title: "打砖块", sceneKey: "brick" },
      { id: "dodge", title: "陨石躲避", sceneKey: "dodge" },
    ]);
  });

  it("id 与 sceneKey 唯一", () => {
    const ids = GAME_ENTRIES.map((entry) => entry.id);
    const sceneKeys = GAME_ENTRIES.map((entry) => entry.sceneKey);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(sceneKeys).size).toBe(sceneKeys.length);
  });
});
