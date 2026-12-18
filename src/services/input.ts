/**
 * Unified input: keyboard + virtual (touch) controls → action intents.
 * Scenes read `isDown`/`onPress` and never touch raw key codes
 * (DESIGN.md §3 数据流, §7 输入抽象).
 *
 * This is a Phaser-dependent platform adapter — excluded from coverage;
 * its consumers are scenes (covered by manual QA, see DEVELOPMENT.md §4).
 */
import Phaser from "phaser";

export type Action = "up" | "down" | "left" | "right" | "fire" | "confirm" | "back";

const ALL_ACTIONS: readonly Action[] = [
  "up",
  "down",
  "left",
  "right",
  "fire",
  "confirm",
  "back",
];

type VirtualState = Partial<Record<Action, boolean>>;

function readGlobalVirtual(action: Action): boolean {
  if (typeof window === "undefined") return false;
  const w = window as Window & { __neonVirtualInput?: VirtualState };
  return w.__neonVirtualInput?.[action] === true;
}

export function setGlobalVirtualAction(action: Action, down: boolean): void {
  if (typeof window === "undefined") return;
  const w = window as Window & { __neonVirtualInput?: VirtualState };
  const state = (w.__neonVirtualInput ??= {});
  state[action] = down;
}

export function clearGlobalVirtualInput(): void {
  if (typeof window === "undefined") return;
  const w = window as Window & { __neonVirtualInput?: VirtualState };
  w.__neonVirtualInput = {};
}

const KEY_MAP: Record<Action, readonly number[]> = {
  up: [Phaser.Input.Keyboard.KeyCodes.UP, Phaser.Input.Keyboard.KeyCodes.W],
  down: [Phaser.Input.Keyboard.KeyCodes.DOWN, Phaser.Input.Keyboard.KeyCodes.S],
  left: [Phaser.Input.Keyboard.KeyCodes.LEFT, Phaser.Input.Keyboard.KeyCodes.A],
  right: [Phaser.Input.Keyboard.KeyCodes.RIGHT, Phaser.Input.Keyboard.KeyCodes.D],
  fire: [Phaser.Input.Keyboard.KeyCodes.SPACE],
  confirm: [Phaser.Input.Keyboard.KeyCodes.ENTER, Phaser.Input.Keyboard.KeyCodes.SPACE],
  back: [Phaser.Input.Keyboard.KeyCodes.ESC],
};

type PressHandler = () => void;

export class InputService {
  private readonly scene: Phaser.Scene;
  private readonly keysByAction = new Map<Action, Phaser.Input.Keyboard.Key[]>();
  private readonly virtual = new Set<Action>();
  private readonly held = new Set<Action>();
  private readonly handlers = new Map<Action, Set<PressHandler>>();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const keyboard = scene.input.keyboard;
    for (const action of ALL_ACTIONS) {
      this.keysByAction.set(
        action,
        keyboard ? KEY_MAP[action].map((code) => keyboard.addKey(code)) : [],
      );
    }
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this);
  }

  /** Is the action currently held (keyboard OR virtual button)? */
  isDown(action: Action): boolean {
    if (this.virtual.has(action) || readGlobalVirtual(action)) return true;
    return this.keysByAction.get(action)?.some((key) => key.isDown) ?? false;
  }

  /** Subscribe to the leading edge of a press. Returns an unsubscribe fn. */
  onPress(action: Action, handler: PressHandler): () => void {
    let set = this.handlers.get(action);
    if (!set) {
      set = new Set();
      this.handlers.set(action, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
    };
  }

  /** Virtual button state (touch controls push here). */
  setVirtual(action: Action, down: boolean): void {
    if (down) this.virtual.add(action);
    else this.virtual.delete(action);
  }

  private tick(): void {
    for (const action of ALL_ACTIONS) {
      const down = this.isDown(action);
      const was = this.held.has(action);
      if (down === was) continue;
      if (down) {
        this.held.add(action);
        this.emit(action);
      } else {
        this.held.delete(action);
      }
    }
  }

  private emit(action: Action): void {
    const set = this.handlers.get(action);
    if (!set) return;
    for (const handler of [...set]) handler();
  }

  destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.tick, this);
    const keyboard = this.scene.input.keyboard;
    if (keyboard) {
      for (const keys of this.keysByAction.values()) {
        for (const key of keys) keyboard.removeKey(key);
      }
    }
    this.keysByAction.clear();
    this.handlers.clear();
    this.virtual.clear();
    this.held.clear();
  }
}
