/**
 * Pure game catalogue — no Phaser imports (unit-testable in node).
 * games/index.ts wires these entries into the runtime registry.
 */
import type { GameEntry, GameRegistry } from "../core/registry";

export const GAME_ENTRIES = [
  { id: "snake", title: "贪吃蛇", sceneKey: "snake" },
  { id: "brick", title: "打砖块", sceneKey: "brick" },
  { id: "dodge", title: "陨石躲避", sceneKey: "dodge" },
] as const satisfies readonly GameEntry[];

/** Register every catalogue entry into `registry` (validates ids/titles). */
export function registerGames(registry: GameRegistry): void {
  for (const entry of GAME_ENTRIES) {
    registry.register(entry);
  }
}
