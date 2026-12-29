/**
 * Shared end-of-run transition: persist the score, then show GameOver.
 * Every game scene funnels through here so ranking behaviour is uniform.
 */
import type Phaser from "phaser";
import { scoreService } from "../services";
import type { AddScoreResult } from "../services/scoreService";
import { queueSceneTransition } from "./lifecycle";

export interface RunResult {
  /** Registry/scene id of the game that was played. */
  gameId: string;
  /** Scene key used to replay. */
  sceneKey: string;
  /** Display title shown on the settlement screen. */
  title: string;
  score: number;
}

export function finishGame(scene: Phaser.Scene, run: RunResult): void {
  let saved: AddScoreResult = { rank: null, isRecord: false };
  try {
    saved = scoreService.addScore(run.gameId, run.score);
  } catch (error) {
    // A storage or persistence failure must not prevent the settlement screen.
    console.error("[arcade] Failed to save run score", error);
  }
  queueSceneTransition(scene, "GameOver", { ...run, ...saved });
}
