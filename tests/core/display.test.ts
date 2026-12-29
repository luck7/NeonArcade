import { describe, it, expect } from "vitest";
import {
  BASE_HEIGHT,
  BASE_WIDTH,
  computeIntegerScale,
  computeDisplaySize,
} from "../../src/core/display";

describe("computeIntegerScale", () => {
  it("导出基准分辨率常量", () => {
    expect(BASE_WIDTH).toBe(320);
    expect(BASE_HEIGHT).toBe(180);
  });

  it("视口恰好等于基准 → 1 倍", () => {
    expect(computeIntegerScale(320, 180)).toBe(1);
  });

  it("取宽高中较小的整数倍", () => {
    // 1920/320 = 6, 1080/180 = 6 → 6
    expect(computeIntegerScale(1920, 1080)).toBe(6);
    // 宽度受限：900/320 = 2.8 → floor 2
    expect(computeIntegerScale(900, 1080)).toBe(2);
    // 高度受限：1920 宽但 400 高 → 400/180 = 2.2 → 2
    expect(computeIntegerScale(1920, 400)).toBe(2);
  });

  it("视口小于基准时保底为 1（letterbox 而非缩小）", () => {
    expect(computeIntegerScale(200, 100)).toBe(1);
  });

  it("非法输入返回 1", () => {
    expect(computeIntegerScale(0, 1080)).toBe(1);
    expect(computeIntegerScale(1920, -1)).toBe(1);
    expect(computeIntegerScale(Number.NaN, 1080)).toBe(1);
    expect(computeIntegerScale(Number.POSITIVE_INFINITY, 1080)).toBe(1);
    expect(computeIntegerScale(1920, 1080, 0, 180)).toBe(1);
  });

  it("自定义基准尺寸", () => {
    // 640/160=4, 360/120=3 → 取较小 → 3
    expect(computeIntegerScale(640, 360, 160, 120)).toBe(3);
    // 800/160=5, 600/120=5 → 5
    expect(computeIntegerScale(800, 600, 160, 120)).toBe(5);
  });
});

describe("computeDisplaySize", () => {
  it("正常视口保持整数缩放", () => {
    expect(computeDisplaySize(900, 1080)).toEqual({
      width: 640,
      height: 360,
      scale: 2,
      integer: true,
    });
  });

  it("小屏统一等比适配并保留完整画面", () => {
    const size = computeDisplaySize(200, 100);
    expect(size.integer).toBe(false);
    expect(size.width).toBeCloseTo(177.778, 3);
    expect(size.height).toBeCloseTo(100, 3);
    expect(size.width / size.height).toBeCloseTo(16 / 9, 5);
    expect(size.width).toBeLessThanOrEqual(200);
    expect(size.height).toBeLessThanOrEqual(100);
  });

  it("非法尺寸回退到安全的原尺寸", () => {
    expect(computeDisplaySize(0, 100)).toEqual({
      width: 320,
      height: 180,
      scale: 1,
      integer: true,
    });
  });
});
