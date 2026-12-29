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

test("start, pause, restart and Game Over use the live Phaser scene", async ({ page }) => {
  await openPlay(page);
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
