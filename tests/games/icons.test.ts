import { describe, it, expect } from "vitest";
import { ICONS, ICON_SIZE, resolveIcon, type PixelPattern } from "../../src/games/icons";
import { GAME_ENTRIES } from "../../src/games/entries";

describe("menu pixel icons", () => {
  it("每个游戏与系统页都有图标", () => {
    for (const entry of GAME_ENTRIES) {
      expect(ICONS, entry.id).toHaveProperty(entry.id);
    }
    expect(ICONS).toHaveProperty("trophy");
    expect(ICONS).toHaveProperty("gear");
  });

  it("未知或缺失图标安全回退到 trophy", () => {
    expect(resolveIcon("snake")).toBe("snake");
    expect(resolveIcon("not-a-game-icon")).toBe("trophy");
    expect(resolveIcon(undefined)).toBe("trophy");
  });

  it("所有图标都是 8 行 × 8 列合法字符", () => {
    const valid = new Set([".", "#", "+"]);
    for (const [name, pattern] of Object.entries(ICONS)) {
      const rows = pattern as PixelPattern;
      expect(rows.length, name).toBe(ICON_SIZE);
      for (const row of rows) {
        expect(row.length, `${name}: "${row}"`).toBe(ICON_SIZE);
        for (const ch of row) expect(valid.has(ch), `${name}: "${ch}"`).toBe(true);
      }
    }
  });

  it("每个图标都有实际像素（不是全空）", () => {
    for (const [name, pattern] of Object.entries(ICONS)) {
      const filled = (pattern as PixelPattern).join("").replace(/[.]/g, "");
      expect(filled.length, name).toBeGreaterThan(8);
    }
  });
});
