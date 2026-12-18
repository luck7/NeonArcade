import Phaser from "phaser";
import { BASE_WIDTH } from "../../core/display";
import {
  ARENA,
  PLAYER_SIZE,
  createDodgeState,
  updateDodge,
  type DodgeState,
  type FallingRect,
} from "../../core/games/dodge";
import { playSfx } from "../../services/audio";
import { t } from "../../services/i18n";
import { InputService } from "../../services/input";
import { finishGame } from "../../scenes/finishGame";
import { scorePopup, shake } from "../../ui/fx";
import { createTouchControls, type TouchControls } from "../../ui/touchControls";

const GAME_ID = "dodge";
const OBSTACLE_COLOR = 0x9b59b6;
const STAR_COLOR = 0xffd93d;

/** 陨石躲避 — dodge falling meteors, grab stars (core: src/core/games/dodge.ts). */
export class DodgeScene extends Phaser.Scene {
  private inputService!: InputService;
  private touchControls: TouchControls | null = null;
  private state!: DodgeState;
  private playerBody!: Phaser.GameObjects.Rectangle;
  private playerGlow!: Phaser.GameObjects.Rectangle;
  private obstacleRects: Phaser.GameObjects.Rectangle[] = [];
  private starRects: Phaser.GameObjects.Rectangle[] = [];
  private scoreText!: Phaser.GameObjects.Text;
  private timeText!: Phaser.GameObjects.Text;
  private finished = false;

  constructor() {
    super(GAME_ID);
  }

  create(): void {
    this.state = createDodgeState();
    this.obstacleRects = [];
    this.starRects = [];
    this.finished = false;

    this.scoreText = this.add.text(16, 6, t("hud.score", { n: 0 }), {
      fontFamily: "monospace",
      fontSize: "10px",
      color: "#ffffff",
    });
    this.timeText = this.add.text(BASE_WIDTH - 16, 6, t("hud.time", { n: 0 }), {
      fontFamily: "monospace",
      fontSize: "10px",
      color: "#1dd1a1",
    });
    this.timeText.setOrigin(1, 0);

    // Arena frame
    this.add
      .rectangle(
        (ARENA.left + ARENA.right) / 2,
        (ARENA.top + ARENA.bottom) / 2,
        ARENA.right - ARENA.left,
        ARENA.bottom - ARENA.top,
      )
      .setStrokeStyle(1, 0x333355);

    // Player ship: body + engine glow
    this.playerBody = this.add.rectangle(
      this.state.playerX,
      this.state.playerY,
      PLAYER_SIZE,
      PLAYER_SIZE,
      0x1dd1a1,
    );
    this.playerGlow = this.add
      .rectangle(this.state.playerX, this.state.playerY + PLAYER_SIZE / 2 + 2, 4, 2, 0xff9f43, 0.8)
      .setDepth(1);
    this.tweens.add({
      targets: this.playerGlow,
      alpha: { from: 0.5, to: 1 },
      duration: 160,
      yoyo: true,
      repeat: -1,
    });

    this.inputService = new InputService(this);
    this.inputService.onPress("back", () => this.finish());
    this.touchControls = createTouchControls(this, this.inputService, [
      "up",
      "down",
      "left",
      "right",
    ]);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  update(_time: number, delta: number): void {
    if (this.finished || this.state.status !== "playing") return;

    const input = {
      x: (this.inputService.isDown("right") ? 1 : 0) - (this.inputService.isDown("left") ? 1 : 0),
      y: (this.inputService.isDown("down") ? 1 : 0) - (this.inputService.isDown("up") ? 1 : 0),
    };
    const dtMs = Math.min(delta, 50);
    const previousStarCount = this.state.stars.length;
    const { state, events } = updateDodge(this.state, input, dtMs);
    this.state = state;

    if (events.includes("star")) {
      playSfx(this, "star");
      if (state.stars.length < previousStarCount) {
        scorePopup(this, state.playerX, state.playerY - 10, "+10");
      }
    }

    if (events.includes("crash")) {
      playSfx(this, "die");
      shake(this, 320, 0.009);
      this.playerBody.setFillStyle(0xff4d4d);
      // status is "over" so ticks stop; settle after a beat.
      this.time.delayedCall(550, () => this.finish());
      return;
    }

    this.syncFalling(this.obstacleRects, state.obstacles, OBSTACLE_COLOR, 10);
    this.syncStars();
    this.playerBody.setPosition(state.playerX, state.playerY);
    this.playerGlow.setPosition(state.playerX, state.playerY + PLAYER_SIZE / 2 + 2);
    this.scoreText.setText(t("hud.score", { n: state.score }));
    this.timeText.setText(t("hud.time", { n: Math.floor(state.elapsed / 1000) }));
  }

  private syncFalling(
    rects: Phaser.GameObjects.Rectangle[],
    items: readonly FallingRect[],
    color: number,
    depth: number,
  ): void {
    while (rects.length < items.length) {
      rects.push(this.add.rectangle(0, 0, 8, 8, color).setDepth(depth));
    }
    items.forEach((item, i) => {
      rects[i].setPosition(item.x + item.w / 2, item.y + item.h / 2).setSize(item.w, item.h);
    });
    // Destroy surplus (order is preserved by the core, positions re-synced above).
    while (rects.length > items.length) rects.pop()?.destroy();
  }

  private syncStars(): void {
    const stars = this.state.stars;
    while (this.starRects.length < stars.length) {
      const star = this.add.rectangle(0, 0, 6, 6, STAR_COLOR).setDepth(11).setAngle(45);
      this.starRects.push(star);
      this.tweens.add({
        targets: star,
        alpha: { from: 1, to: 0.55 },
        duration: 320,
        yoyo: true,
        repeat: -1,
      });
    }
    stars.forEach((star, i) => {
      this.starRects[i].setPosition(star.x + star.w / 2, star.y + star.h / 2);
    });
    while (this.starRects.length > stars.length) this.starRects.pop()?.destroy();
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    finishGame(this, {
      gameId: GAME_ID,
      sceneKey: GAME_ID,
      title: "陨石躲避",
      score: this.state.score,
    });
  }

  private cleanup(): void {
    this.inputService.destroy();
    this.touchControls?.destroy();
  }
}
