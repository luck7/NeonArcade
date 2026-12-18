import Phaser from "phaser";
import { BASE_HEIGHT, BASE_WIDTH } from "../core/display";
import { playSfx } from "../services/audio";
import { t, tOr } from "../services/i18n";
import { InputService } from "../services/input";

export interface GameOverPayload {
  /** Scene key of the game to replay. */
  sceneKey: string;
  gameId: string;
  title: string;
  score: number;
  /** 1-based leaderboard rank, or null when outside the top board. */
  rank: number | null;
  isRecord: boolean;
}

const FALLBACK: GameOverPayload = {
  sceneKey: "snake",
  gameId: "snake",
  title: "贪吃蛇",
  score: 0,
  rank: null,
  isRecord: false,
};

/**
 * Shared settlement scene (DESIGN.md §4): shows the final score, writes
 * nothing itself — the game scene persists the score before switching here.
 */
export class GameOverScene extends Phaser.Scene {
  private payload: GameOverPayload = FALLBACK;
  private inputService!: InputService;

  constructor() {
    super("GameOver");
  }

  init(data: Partial<GameOverPayload>): void {
    this.payload = { ...FALLBACK, ...data };
  }

  create(): void {
    const { title, score, rank, isRecord } = this.payload;

    this.add
      .text(BASE_WIDTH / 2, 40, t("gameover.title"), {
        fontFamily: "monospace",
        fontSize: "18px",
        color: "#ffffff",
      })
      .setOrigin(0.5);
    this.add
      .text(BASE_WIDTH / 2, 62, tOr(`game.${this.payload.gameId}`, title), {
        fontFamily: "monospace",
        fontSize: "10px",
        color: "#8888aa",
      })
      .setOrigin(0.5);

    this.add
      .text(BASE_WIDTH / 2, 92, t("hud.score", { n: score }), {
        fontFamily: "monospace",
        fontSize: "16px",
        color: "#ffd93d",
      })
      .setOrigin(0.5);

    const rankLabel = rank === null ? t("gameover.noRank") : t("gameover.rank", { n: rank });
    this.add
      .text(BASE_WIDTH / 2, 114, rankLabel, {
        fontFamily: "monospace",
        fontSize: "10px",
        color: "#aaaaaa",
      })
      .setOrigin(0.5);

    if (isRecord) {
      const record = this.add
        .text(BASE_WIDTH / 2, 132, t("gameover.record"), {
          fontFamily: "monospace",
          fontSize: "12px",
          color: "#6bcb77",
        })
        .setOrigin(0.5);
      this.tweens.add({
        targets: record,
        alpha: { from: 1, to: 0.35 },
        duration: 500,
        yoyo: true,
        repeat: -1,
      });
    }

    const replay = this.add
      .text(BASE_WIDTH / 2 - 60, BASE_HEIGHT - 30, t("gameover.replay"), {
        fontFamily: "monospace",
        fontSize: "10px",
        color: "#ffd93d",
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    const menu = this.add
      .text(BASE_WIDTH / 2 + 60, BASE_HEIGHT - 30, t("gameover.menu"), {
        fontFamily: "monospace",
        fontSize: "10px",
        color: "#aaaaaa",
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    replay.on(Phaser.Input.Events.POINTER_DOWN, () => this.replay());
    menu.on(Phaser.Input.Events.POINTER_DOWN, () => this.backToMenu());

    this.add
      .text(BASE_WIDTH / 2, BASE_HEIGHT - 14, t("gameover.hint"), {
        fontFamily: "monospace",
        fontSize: "8px",
        color: "#555577",
      })
      .setOrigin(0.5);

    this.inputService = new InputService(this);
    this.inputService.onPress("confirm", () => this.replay());
    this.inputService.onPress("back", () => this.backToMenu());

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.inputService.destroy();
    });
  }

  private replay(): void {
    playSfx(this, "select");
    this.scene.start(this.payload.sceneKey);
  }

  private backToMenu(): void {
    playSfx(this, "select");
    if (typeof window !== "undefined" && document.getElementById("app")) {
      window.location.hash = "#/";
      return;
    }
    this.scene.start("Menu");
  }
}


