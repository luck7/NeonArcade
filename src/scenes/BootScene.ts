import Phaser from "phaser";
import { loadGameScenes } from "../games/scenes";
import { t } from "../services/i18n";
import { SOUNDS } from "../services/sounds";
import { queueSceneTransition } from "./lifecycle";

/**
 * Loads shared resources (all SFX up front — they are tiny), pulls in the
 * per-game scene chunks (dynamic import → one chunk per game, DESIGN.md §8),
 * and hands over to the menu.
 */
export class BootScene extends Phaser.Scene {
  /** Game scene chunks kicked off in preload(), awaited before Menu starts. */
  private gamesReady: Promise<void> = Promise.resolve();

  constructor() {
    super("Boot");
  }

  preload(): void {
    this.add
      .text(this.scale.width / 2, this.scale.height / 2, t("boot.loading"), {
        fontFamily: "monospace",
        fontSize: "10px",
        color: "#8888aa",
      })
      .setOrigin(0.5);

    for (const [key, url] of Object.entries(SOUNDS)) {
      this.load.audio(key, url);
    }

    // Start pulling game chunks while assets load — they are independent.
    this.gamesReady = loadGameScenes(this.game);
  }

  async create(): Promise<void> {
    await this.gamesReady;
    queueSceneTransition(this, "Menu");
  }
}
