// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initApp } from "../../src/web/app";
import { scoreService, settingsService } from "../../src/services";

describe("game introduction leaderboard", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    settingsService.reset();
    document.body.innerHTML = '<div id="app"></div>';
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    document.body.innerHTML = "";
    window.location.hash = "";
    localStorage.clear();
  });

  it("shows the selected game's sorted scores and an empty board for another game", () => {
    scoreService.addScore("snake", 120, 1);
    scoreService.addScore("snake", 80, 2);
    scoreService.addScore("snake", 200, 3);
    scoreService.addScore("brick", 999, 4);

    window.location.hash = "#/game/snake";
    initApp();

    const board = document.getElementById("game-leaderboard")!;
    const introPanel = document.querySelector(".game-intro-panel")!;
    const navigation = document.querySelector(".game-intro-page > .breadcrumbs")!;
    expect(introPanel.classList.contains("hero")).toBe(true);
    expect(introPanel.contains(board)).toBe(true);
    expect(introPanel.querySelector(".breadcrumbs")).toBeNull();
    expect(navigation).not.toBeNull();
    expect(document.getElementById("back-home")).toBeNull();
    const layout = document.querySelector(".detail-layout")!;
    const visualColumn = layout.querySelector(".detail-visual-column")!;
    expect(layout.firstElementChild?.classList.contains("detail-info")).toBe(true);
    expect(visualColumn.querySelector(".hero-preview")).not.toBeNull();
    expect(visualColumn.querySelector("#game-leaderboard")).toBe(board);
    expect(board.dataset.gameId).toBe("snake");
    expect(board.querySelector("h2")?.textContent).toBe("排行榜");
    expect(board.textContent).not.toContain("贪吃蛇");
    expect(board.querySelectorAll(".preview-corner")).toHaveLength(0);
    const rows = [...board.querySelectorAll("tbody tr")];
    expect(rows.map((row) => row.querySelector(".leaderboard-rank")?.textContent)).toEqual([
      "1",
      "2",
      "3",
    ]);
    expect(rows.map((row) => row.querySelector(".leaderboard-score")?.textContent)).toEqual([
      "200",
      "120",
      "80",
    ]);
    expect(board.textContent).not.toContain("999");
    expect(board.querySelector(".leaderboard-all-link")?.getAttribute("href")).toBe(
      "#/leaderboard",
    );

    window.location.hash = "#/game/dodge";
    window.dispatchEvent(new Event("hashchange"));

    expect(document.getElementById("game-leaderboard")?.dataset.gameId).toBe("dodge");
    expect(document.querySelectorAll("#game-leaderboard tbody tr")).toHaveLength(0);
    expect(document.querySelector(".game-leaderboard-empty")?.textContent).toBe("暂无记录");
  });
});
