import Phaser from "phaser";
import { BASE_WIDTH } from "../../core/display";
import {
  BRICK_COLS,
  BRICK_H,
  BRICK_ROWS,
  BRICK_W,
  BRICK_X0,
  BRICK_Y0,
  PADDLE_H,
  PADDLE_W,
  PADDLE_Y,
  BALL_R,
  brickPoints,
  createBrickState,
  updateBrick,
  type BrickState,
} from "../../core/games/brick";
import { playSfx } from "../../services/audio";
import { t } from "../../services/i18n";
import { InputService } from "../../services/input";
import { finishGame } from "../../scenes/finishGame";
import { scorePopup, shake } from "../../ui/fx";
import { createTouchControls, type TouchControls } from "../../ui/touchControls";

const GAME_ID = "brick";
const ROW_COLORS = [0xff4d4d, 0xff9f43, 0xffd93d, 0x6bcb77];

/** 打砖块 — paddle & ball breakout (core: src/core/games/brick.ts). */
export class BrickScene extends Phaser.Scene {
  private inputService!: InputService;
  private touchControls: TouchControls | null = null;
  private state!: BrickState;
  private brickRects: Phaser.GameObjects.Rectangle[] = [];
  private paddleRect!: Phaser.GameObjects.Rectangle;
  private ballCircle!: Phaser.GameObjects.Arc;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private finished = false;

  constructor() {
    super(GAME_ID);
  }

  create(): void {
    this.state = createBrickState();
    this.brickRects = [];
    this.finished = false;

    this.scoreText = this.add.text(16, 6, t("hud.score", { n: 0 }), {
      fontFamily: "monospace",
      fontSize: "10px",
      color: "#ffffff",
    });
    this.livesText = this.add.text(BASE_WIDTH - 16, 6, t("hud.lives", { n: 3 }), {
      fontFamily: "monospace",
      fontSize: "10px",
      color: "#ff4d4d",
    });
    this.livesText.setOrigin(1, 0);

    // Field frame
    this.add
      .rectangle((16 + 304) / 2, (24 + 176) / 2, 304 - 16, 176 - 24)
      .setStrokeStyle(1, 0x333355);

    // Bricks
    for (let row = 0; row < BRICK_ROWS; row++) {
      for (let col = 0; col < BRICK_COLS; col++) {
        const rect = this.add.rectangle(
          BRICK_X0 + col * (BRICK_W + 2) + BRICK_W / 2,
          BRICK_Y0 + row * (BRICK_H + 2) + BRICK_H / 2,
          BRICK_W - 2,
          BRICK_H - 2,
          ROW_COLORS[row],
        );
        this.brickRects.push(rect);
      }
    }

    this.paddleRect = this.add.rectangle(
      this.state.paddleX,
      PADDLE_Y + PADDLE_H / 2,
      PADDLE_W,
      PADDLE_H,
      0x4d96ff,
    );
    this.ballCircle = this.add.circle(this.state.ball.x, this.state.ball.y, BALL_R, 0xffffff);

    this.inputService = new InputService(this);
    this.inputService.onPress("back", () => this.finish());
    this.touchControls = createTouchControls(this, this.inputService, ["left", "right"]);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  update(_time: number, delta: number): void {
    if (this.finished || this.state.status !== "playing") return;

    const axis =
      (this.inputService.isDown("right") ? 1 : 0) - (this.inputService.isDown("left") ? 1 : 0);
    const dt = Math.min(delta, 50) / 1000;
    const previous = this.state;
    const { state, events } = updateBrick(previous, axis, dt);
    this.state = state;

    if (events.includes("paddle")) {
      playSfx(this, "hit");
      this.tweens.add({ targets: this.paddleRect, alpha: { from: 0.5, to: 1 }, duration: 90 });
    }

    if (events.includes("brick")) {
      playSfx(this, "brick");
      this.brickRects.forEach((rect, index) => {
        if (previous.bricks[index] && !state.bricks[index]) {
          rect.setVisible(false);
          scorePopup(this, rect.x, rect.y - 4, `+${brickPoints(Math.floor(index / BRICK_COLS))}`);
          this.debris(rect.x, rect.y, ROW_COLORS[Math.floor(index / BRICK_COLS)]);
        }
      });
    }

    if (events.includes("life")) {
      playSfx(this, "hurt");
      shake(this, 150, 0.004);
      this.livesText.setText(t("hud.lives", { n: state.lives }));
    }

    if (events.includes("win")) {
      playSfx(this, "win");
      // status is "won" so ticks stop; settle after a beat.
      this.time.delayedCall(700, () => this.finish());
      return;
    }

    if (events.includes("die")) {
      playSfx(this, "die");
      shake(this, 300, 0.007);
      this.time.delayedCall(600, () => this.finish());
      return;
    }

    this.paddleRect.x = state.paddleX;
    this.ballCircle.setPosition(state.ball.x, state.ball.y);
    this.scoreText.setText(t("hud.score", { n: state.score }));
  }

  /** Tiny brick debris: four squares flying out with tweens. */
  private debris(x: number, y: number, color: number): void {
    for (let i = 0; i < 4; i++) {
      const piece = this.add
        .rectangle(x, y, 2, 2, color)
        .setDepth(50);
      this.tweens.add({
        targets: piece,
        x: x + Phaser.Math.Between(-12, 12),
        y: y + Phaser.Math.Between(-10, 10),
        alpha: 0,
        duration: Phaser.Math.Between(220, 380),
        ease: "Cubic.easeOut",
        onComplete: () => piece.destroy(),
      });
    }
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    finishGame(this, {
      gameId: GAME_ID,
      sceneKey: GAME_ID,
      title: "打砖块",
      score: this.state.score,
    });
  }

  private cleanup(): void {
    this.inputService.destroy();
    this.touchControls?.destroy();
  }
}
