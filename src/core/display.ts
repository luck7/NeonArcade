/**
 * Design-time base resolution and integer scaling math (DESIGN.md §7).
 * Pure TypeScript: no Phaser / DOM imports allowed (enforced by ESLint).
 */

/** Native game resolution — every scene authors against this size. */
export const BASE_WIDTH = 320;
export const BASE_HEIGHT = 180;

export interface DisplaySize {
  /** CSS width in pixels. The backing store always stays at baseWidth. */
  width: number;
  /** CSS height in pixels. The backing store always stays at baseHeight. */
  height: number;
  /** Uniform scale applied to the native resolution. */
  scale: number;
  /** True when the scale is an integer zoom factor. */
  integer: boolean;
}

function validDimensions(
  viewportWidth: number,
  viewportHeight: number,
  baseWidth: number,
  baseHeight: number,
): boolean {
  return (
    Number.isFinite(viewportWidth) &&
    Number.isFinite(viewportHeight) &&
    Number.isFinite(baseWidth) &&
    Number.isFinite(baseHeight) &&
    viewportWidth > 0 &&
    viewportHeight > 0 &&
    baseWidth > 0 &&
    baseHeight > 0
  );
}

/**
 * Largest integer zoom factor that fits the game into the viewport.
 * Guarantees uniform, crisp pixels (no fractional scaling artefacts).
 * Never smaller than 1 — use computeDisplaySize() for small-screen fitting.
 */
export function computeIntegerScale(
  viewportWidth: number,
  viewportHeight: number,
  baseWidth: number = BASE_WIDTH,
  baseHeight: number = BASE_HEIGHT,
): number {
  if (!validDimensions(viewportWidth, viewportHeight, baseWidth, baseHeight)) {
    return 1;
  }
  const raw = Math.min(viewportWidth / baseWidth, viewportHeight / baseHeight);
  return Math.max(1, Math.floor(raw));
}

/**
 * Resolve the CSS size for the game canvas.
 *
 * Normal viewports use the integer zoom above. A viewport smaller than the
 * native 320×180 canvas is the explicit exception: scale uniformly to fit and
 * let #game-container provide the black letterbox. This avoids both cropping
 * and independent max-width/max-height constraints distorting the canvas.
 */
export function computeDisplaySize(
  viewportWidth: number,
  viewportHeight: number,
  baseWidth: number = BASE_WIDTH,
  baseHeight: number = BASE_HEIGHT,
): DisplaySize {
  if (!validDimensions(viewportWidth, viewportHeight, baseWidth, baseHeight)) {
    return { width: BASE_WIDTH, height: BASE_HEIGHT, scale: 1, integer: true };
  }

  const raw = Math.min(viewportWidth / baseWidth, viewportHeight / baseHeight);
  if (raw >= 1) {
    const scale = Math.max(1, Math.floor(raw));
    return { width: baseWidth * scale, height: baseHeight * scale, scale, integer: true };
  }

  // Fit the complete frame rather than clipping it on very small screens.
  return { width: baseWidth * raw, height: baseHeight * raw, scale: raw, integer: false };
}
