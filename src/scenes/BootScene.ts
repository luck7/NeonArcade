import Phaser from "phaser";
import { t } from "../services/i18n";
import { queueSceneTransition } from "./lifecycle";

/**
 * Legacy standalone bootstrap scene. The DOM web shell uses its own lazy
 * WebBootScene, but this scene remains useful for non-DOM hosts.
 *
 * Resource modules are imported here rather than statically so they cannot
 * force sounds/game loaders into the initial DOM bundle.
 */
export class BootScene extends Phaser.Scene {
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
  }

  async create(): Promise<void> {
    try {
      const [{ loadGameScenes }, { SOUNDS }] = await Promise.all([
        import("../games/scenes"),
        import("../services/sounds"),
      ]);
      await Promise.all([this.loadSounds(SOUNDS), loadGameScenes(this.game)]);
      queueSceneTransition(this, "Menu");
    } catch (error) {
      // Keep the arcade usable even when an optional resource chunk fails.
      console.error("[games] boot resource loading failed", error);
      queueSceneTransition(this, "Menu");
    }
  }

  /** Load asynchronously imported sound URLs and explicitly start the loader. */
  private loadSounds(sounds: Readonly<Record<string, string>>): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = (): void => {
        this.load.off(Phaser.Loader.Events.COMPLETE, onComplete);
        this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
      };
      const finish = (error?: unknown): void => {
        if (settled) return;
        settled = true;
        cleanup();
        if (error) reject(error);
        else resolve();
      };
      const onComplete = (): void => finish();
      const onError = (): void => finish(new Error("Unable to load boot sounds"));

      this.load.once(Phaser.Loader.Events.COMPLETE, onComplete);
      this.load.once(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
      for (const [key, url] of Object.entries(sounds)) this.load.audio(key, url);
      if (this.load.list.size === 0) {
        finish();
        return;
      }
      // create() runs outside preload(), so Phaser does not auto-start it.
      this.load.start();
    });
  }
}
