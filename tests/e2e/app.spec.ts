import { expect, test, type Page } from "@playwright/test";

async function openPlay(page: Page, gameId = "snake"): Promise<void> {
  await page.goto(`/#/play/${gameId}`);
  await expect(page.locator("#game-container canvas")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("#game-error")).toBeHidden();
}

test("hash routes, search and document language stay in sync", async ({ page }) => {
  await page.goto("/#/");
  await expect(page.locator(".game-card")).toHaveCount(3);
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");

  await page.locator("#search-input").fill("snake");
  await page.locator("#search-input").press("Enter");
  await expect(page).toHaveURL(/#\/search\?q=snake/);
  await expect(page.locator(".game-card")).toHaveCount(1);

  await page.locator("#lang-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("#search-input")).toHaveAttribute("placeholder", "Search games...");
});

test("game introduction shows only the selected game's leaderboard", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/#/");
  await page.evaluate(() => {
    localStorage.setItem("pixelarcade.scores", JSON.stringify({
      version: 1,
      data: {
        snake: [{ score: 120, at: 1 }, { score: 80, at: 2 }],
        brick: [{ score: 999, at: 3 }],
      },
    }));
  });

  const featuredLayout = await page.evaluate(() => ({
    gridColumns: getComputedStyle(document.querySelector(".hero")!).gridTemplateColumns,
    previewWidth: document.querySelector(".hero .preview-frame")!.getBoundingClientRect().width,
  }));

  await page.goto("/#/game/snake");
  const board = page.locator("#game-leaderboard");
  await expect(board).toBeVisible();
  await expect(board.locator("tbody tr")).toHaveCount(2);
  await expect(board.locator("tbody tr").first().locator(".leaderboard-score")).toHaveText("120");
  await expect(board).not.toContainText("999");
  await expect(board.locator("h2")).toHaveText("排行榜");
  await expect(board).not.toContainText("贪吃蛇");
  await expect(board.locator(".preview-corner")).toHaveCount(0);
  await expect(page.locator(".game-intro-panel")).toHaveClass(/hero/);
  await expect(page.locator(".game-intro-page > .breadcrumbs")).toBeVisible();
  await expect(page.locator(".game-intro-panel .breadcrumbs")).toHaveCount(0);
  await expect(page.locator("#back-home")).toHaveCount(0);

  const boxes = await page.evaluate(() => {
    const rect = (selector: string) => {
      const box = document.querySelector(selector)!.getBoundingClientRect();
      return { x: box.x, y: box.y, right: box.right, width: box.width };
    };
    return {
      info: rect(".detail-info"),
      preview: rect(".detail-visual-column .preview-frame"),
      leaderboard: rect("#game-leaderboard"),
      gridColumns: getComputedStyle(document.querySelector(".detail-layout")!).gridTemplateColumns,
    };
  });
  expect(boxes.gridColumns).toBe(featuredLayout.gridColumns);
  expect(boxes.preview.width).toBeCloseTo(featuredLayout.previewWidth, 1);
  expect(boxes.info.right).toBeLessThan(boxes.preview.x);
  expect(boxes.preview.y).toBeLessThan(boxes.leaderboard.y);
  expect(Math.abs(boxes.preview.x - boxes.leaderboard.x)).toBeLessThan(2);
  expect(Math.abs(boxes.preview.width - boxes.leaderboard.width)).toBeLessThan(2);

  await page.goto("/#/game/dodge");
  await expect(page.locator(".game-leaderboard-empty")).toBeVisible();

  await page.setViewportSize({ width: 800, height: 900 });
  const responsiveLayout = await page.evaluate(() => {
    const layout = document.querySelector(".detail-layout")!;
    const preview = document.querySelector(".detail-visual-column .preview-frame")!.getBoundingClientRect();
    const leaderboard = document.querySelector("#game-leaderboard")!.getBoundingClientRect();
    return {
      columns: getComputedStyle(layout).gridTemplateColumns,
      previewX: preview.x,
      leaderboardX: leaderboard.x,
      previewWidth: preview.width,
      leaderboardWidth: leaderboard.width,
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
    };
  });
  expect(responsiveLayout.columns.trim().split(/\s+/)).toHaveLength(1);
  expect(responsiveLayout.previewX).toBeCloseTo(responsiveLayout.leaderboardX, 1);
  expect(responsiveLayout.previewWidth).toBeCloseTo(responsiveLayout.leaderboardWidth, 1);
  expect(responsiveLayout.pageWidth).toBeLessThanOrEqual(responsiveLayout.viewportWidth);
});

test("start, pause, restart and Game Over use the live Phaser scene", async ({ page }) => {
  await openPlay(page);
  await expect(page.locator(".breadcrumbs")).toContainText("首页");
  await expect(page.locator(".breadcrumbs")).toContainText("贪吃蛇");
  await expect(page.locator(".breadcrumbs")).toContainText("游戏控制");
  await expect(page.locator("#back-home, #back-to-intro")).toHaveCount(0);
  await page.locator("#btn-start").click();
  await page.waitForTimeout(400);

  await page.locator("#btn-pause").click();
  await expect(page.locator("#play-status-text")).toHaveText("已暂停");
  await page.locator("#btn-pause").click();
  await expect(page.locator("#play-status-text")).toHaveText("进行中");

  await page.locator("#btn-restart").click();
  await expect(page.locator("#play-status-text")).toHaveText("进行中");
  await page.waitForTimeout(400);

  // Escape is the snake scene's explicit back/finish action.
  await page.keyboard.press("Escape");
  await expect(page.locator("#play-status-text")).toHaveText(/游戏结束|Game Over/, {
    timeout: 15_000,
  });
  await expect(page.locator("#btn-pause")).toBeDisabled();

  await page.locator("#btn-restart").click();
  await expect(page.locator("#play-status-text")).toHaveText("进行中");
});

test("DOM pointer controls track pointer IDs and release cleanly", async ({ page }) => {
  await openPlay(page);
  const action = page.locator("#virtual-action-btn");
  await action.dispatchEvent("pointerdown", { pointerId: 11, clientX: 10, clientY: 10 });
  await expect
    .poll(() => page.evaluate(() =>
      (window as Window & { __neonVirtualInput?: Record<string, boolean> }).__neonVirtualInput?.confirm,
    ))
    .toBe(true);

  await action.dispatchEvent("pointerdown", { pointerId: 12, clientX: 10, clientY: 10 });
  await action.dispatchEvent("pointerup", { pointerId: 11, clientX: 10, clientY: 10 });
  await expect
    .poll(() => page.evaluate(() =>
      (window as Window & { __neonVirtualInput?: Record<string, boolean> }).__neonVirtualInput?.confirm,
    ))
    .toBe(true);

  await action.dispatchEvent("pointerup", { pointerId: 12, clientX: 10, clientY: 10 });
  await expect
    .poll(() => page.evaluate(() =>
      (window as Window & { __neonVirtualInput?: Record<string, boolean> }).__neonVirtualInput?.confirm,
    ))
    .toBe(false);
});

test("disabled localStorage falls back without breaking the arcade", async ({ page }) => {
  await page.addInitScript(() => {
    for (const method of ["getItem", "setItem", "removeItem"] as const) {
      Object.defineProperty(Storage.prototype, method, {
        configurable: true,
        value: () => {
          throw new DOMException("Storage disabled", "SecurityError");
        },
      });
    }
  });
  await page.goto("/#/");
  await expect(page.locator(".game-card")).toHaveCount(3);
  await openPlay(page);
  await expect(page.locator("#game-error")).toBeHidden();
});

test("small viewports letterbox the complete canvas without distortion", async ({ page }) => {
  await page.setViewportSize({ width: 240, height: 120 });
  await openPlay(page);
  await expect(page.locator("#game-container canvas")).toHaveAttribute("data-integer-scale", "false");
  const dimensions = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#game-container canvas")!;
    const container = document.getElementById("game-container")!;
    const canvasRect = canvas.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    return {
      canvasWidth: canvasRect.width,
      canvasHeight: canvasRect.height,
      containerWidth: containerRect.width,
      containerHeight: containerRect.height,
      backingWidth: canvas.width,
      backingHeight: canvas.height,
      integer: canvas.dataset.integerScale,
    };
  });

  expect(dimensions.backingWidth).toBe(320);
  expect(dimensions.backingHeight).toBe(180);
  expect(dimensions.integer).toBe("false");
  expect(dimensions.canvasWidth).toBeLessThanOrEqual(dimensions.containerWidth + 1);
  expect(dimensions.canvasHeight).toBeLessThanOrEqual(dimensions.containerHeight + 1);
  expect(dimensions.canvasWidth / dimensions.canvasHeight).toBeCloseTo(16 / 9, 1);
});
