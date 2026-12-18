/**
 * Shared end-of-run transition: persist the score, then show GameOver.
 * Every game scene funnels through here so ranking behaviour is uniform.
 */
import type Phaser from "phaser";
import { scoreService } from "../services";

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
  const saved = scoreService.addScore(run.gameId, run.score);
  scene.scene.start("GameOver", { ...run, ...saved });
}
