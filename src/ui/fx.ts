/**
 * Small shared visual effects for game scenes (DESIGN.md §7 反馈).
 */
import type Phaser from "phaser";

/** Floating "+10" style popup that fades upward and self-destroys. */
export function scorePopup(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  color = "#ffd93d",
): void {
  const label = scene.add
    .text(x, y, text, { fontFamily: "monospace", fontSize: "8px", color })
    .setOrigin(0.5)
    .setDepth(60);
  scene.tweens.add({
    targets: label,
    y: y - 14,
    alpha: 0,
    duration: 650,
    ease: "Cubic.easeOut",
    onComplete: () => label.destroy(),
  });
}

/** Brief screen shake — death / damage feedback. */
export function shake(scene: Phaser.Scene, duration = 180, intensity = 0.005): void {
  scene.cameras.main.shake(duration, intensity);
}
