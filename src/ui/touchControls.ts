/**
 * On-screen virtual controls for touch devices (DESIGN.md §7 输入抽象).
 * Pushes the same Action intents as the keyboard into InputService,
 * so gameplay code never knows which device is in use.
 */
import Phaser from "phaser";
import { BASE_HEIGHT } from "../core/display";
import type { Action, InputService } from "../services/input";

function isTouchCapable(): boolean {
  return "ontouchstart" in window || (navigator.maxTouchPoints ?? 0) > 0;
}

const ZONE_SIZE = 34;
const FIRE_RADIUS = 24;

const DIRECTIONS: ReadonlyArray<{ action: Action; dx: number; dy: number; label: string }> = [
  { action: "up", dx: 0, dy: -36, label: "▲" },
  { action: "down", dx: 0, dy: 36, label: "▼" },
  { action: "left", dx: -36, dy: 0, label: "◀" },
  { action: "right", dx: 36, dy: 0, label: "▶" },
];

/**
 * Create virtual controls for `requested` actions on touch-capable
 * devices; returns null on devices without touch (keyboard only).
 */
export function createTouchControls(
  scene: Phaser.Scene,
  input: InputService,
  requested: readonly Action[],
): TouchControls | null {
  if (!isTouchCapable()) return null;
  return new TouchControls(scene, input, requested);
}

export class TouchControls {
  private readonly zones: Phaser.GameObjects.GameObject[] = [];
  /** action → ids of pointers currently holding it (multi-touch safe). */
  private readonly held = new Map<Action, Set<number>>();
  private cleanedUp = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly input: InputService,
    requested: readonly Action[],
  ) {
    const wantsDirection = DIRECTIONS.some((d) => requested.includes(d.action));
    if (wantsDirection) this.createDPad(requested);
    if (requested.includes("fire") || requested.includes("confirm")) {
      this.createActionButton(requested.includes("fire") ? "fire" : "confirm");
    }
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private createDPad(requested: readonly Action[]): void {
    const centerX = 64;
    const centerY = BASE_HEIGHT - 56;
    for (const dir of DIRECTIONS) {
      if (!requested.includes(dir.action)) continue;
      const x = centerX + dir.dx;
      const y = centerY + dir.dy;
      const zone = this.scene.add
        .rectangle(x, y, ZONE_SIZE, ZONE_SIZE, 0xffffff, 0.25)
        .setDepth(100)
        .setInteractive();
      const label = this.scene.add
        .text(x, y, dir.label, { fontFamily: "monospace", fontSize: "14px", color: "#ffffff" })
        .setOrigin(0.5)
        .setDepth(101)
        .setAlpha(0.8);
      this.bindZone(zone, dir.action);
      this.zones.push(zone, label);
    }
  }

  private createActionButton(action: Action): void {
    const x = 264;
    const y = BASE_HEIGHT - 56;
    const zone = this.scene.add
      .circle(x, y, FIRE_RADIUS, 0xff4d4d, 0.35)
      .setDepth(100)
      .setInteractive(
        new Phaser.Geom.Circle(FIRE_RADIUS, FIRE_RADIUS, FIRE_RADIUS),
        Phaser.Geom.Circle.Contains,
      );
    const label = this.scene.add
      .text(x, y, "A", { fontFamily: "monospace", fontSize: "16px", color: "#ffffff" })
      .setOrigin(0.5)
      .setDepth(101)
      .setAlpha(0.9);
    this.bindZone(zone, action);
    this.zones.push(zone, label);
  }

  private bindZone(
    zone: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Arc,
    action: Action,
  ): void {
    zone.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      this.press(action, pointer.id);
    });
    // Sliding an already-down pointer INTO the zone (direction change without
    // lifting) — Phaser only fires pointerover, not pointerdown, on drag-in.
    zone.on(Phaser.Input.Events.POINTER_OVER, (pointer: Phaser.Input.Pointer) => {
      if (pointer.isDown) this.press(action, pointer.id);
    });
    // Sliding out releases just this pointer's claim on the action.
    zone.on(Phaser.Input.Events.POINTER_OUT, (pointer: Phaser.Input.Pointer) => {
      this.release(action, pointer.id);
    });
  }

  /** Global safety net: a pointer lifting anywhere releases its claims. */
  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    for (const action of [...this.held.keys()]) {
      this.release(action, pointer.id);
    }
  }

  private press(action: Action, pointerId: number): void {
    let ids = this.held.get(action);
    if (!ids) {
      ids = new Set<number>();
      this.held.set(action, ids);
    }
    if (ids.size === 0) this.input.setVirtual(action, true);
    ids.add(pointerId);
  }

  private release(action: Action, pointerId: number): void {
    const ids = this.held.get(action);
    if (!ids || !ids.delete(pointerId)) return;
    if (ids.size === 0) {
      this.held.delete(action);
      this.input.setVirtual(action, false);
    }
  }

  destroy(): void {
    if (this.cleanedUp) return;
    this.cleanedUp = true;
    for (const action of this.held.keys()) {
      this.input.setVirtual(action, false);
    }
    this.held.clear();
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    for (const zone of this.zones) zone.destroy();
    this.zones.length = 0;
  }
}
