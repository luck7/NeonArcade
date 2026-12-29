import { describe, it, expect, beforeEach } from "vitest";
import { GameRegistry, type GameEntry } from "../../src/core/registry";

describe("GameRegistry", () => {
  let registry: GameRegistry;

  beforeEach(() => {
    registry = new GameRegistry();
  });

  const snake: GameEntry = { id: "snake", title: "贪吃蛇", sceneKey: "snake" };

  it("注册并读取游戏", () => {
    registry.register(snake);
    expect(registry.get("snake")).toEqual(snake);
    expect(registry.has("snake")).toBe(true);
    expect(registry.size).toBe(1);
  });

  it("list 按注册顺序返回全部游戏", () => {
    registry.register(snake);
    registry.register({ id: "brick", title: "打砖块", sceneKey: "brick" });
    expect(registry.list().map((g) => g.id)).toEqual(["snake", "brick"]);
  });

  it("未注册的 id 返回 undefined", () => {
    expect(registry.get("pong")).toBeUndefined();
    expect(registry.has("pong")).toBe(false);
  });

  it("拒绝重复 id", () => {
    registry.register(snake);
    expect(() => registry.register({ ...snake, title: "重复" })).toThrow(
      /Duplicate game id "snake"/,
    );
    expect(registry.size).toBe(1);
  });

  it.each(["", "Snake", "my game", "-lead", "中文", "snake!"])(
    '拒绝非法 id "%s"',
    (id) => {
      expect(() => registry.register({ id, title: "x", sceneKey: "s" })).toThrow(
        /Invalid game id/,
      );
    },
  );

  it("拒绝空白标题", () => {
    expect(() => registry.register({ id: "pong", title: "   ", sceneKey: "pong" })).toThrow(
      /non-empty title/,
    );
    expect(registry.has("pong")).toBe(false);
  });

  it("拒绝空白 sceneKey", () => {
    expect(() => registry.register({ id: "pong", title: "乒乓", sceneKey: "" })).toThrow(
      /non-empty sceneKey/,
    );
    expect(registry.has("pong")).toBe(false);
  });

  it("允许 id 含数字与短横线", () => {
    registry.register({ id: "space-invaders-2", title: "太空侵略者2", sceneKey: "siv2" });
    expect(registry.get("space-invaders-2")).toBeDefined();
  });

  it("拒绝重复 sceneKey", () => {
    registry.register(snake);
    expect(() => registry.register({ id: "other", title: "其他", sceneKey: "snake" })).toThrow(
      /Duplicate game sceneKey "snake"/,
    );
    expect(registry.size).toBe(1);
  });
});
