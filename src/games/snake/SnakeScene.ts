import Phaser from "phaser";
import { BASE_WIDTH } from "../../core/display";
import {
  createSnakeState,
  queueDirection,
  stepSnake,
  type Direction,
  type SnakeState,
} from "../../core/games/snake";
import { playSfx } from "../../services/audio";
import { t } from "../../services/i18n";
import { InputService } from "../../services/input";
import { finishGame } from "../../scenes/finishGame";
import { scorePopup, shake } from "../../ui/fx";
import { createTouchControls, type TouchControls } from "../../ui/touchControls";

const GAME_ID = "snake";
const CELL = 12;
const COLS = 24;
const ROWS = 13;
const OX = 16;
const OY = 24;

const HEAD_COLOR = 0x6bcb77;
const BODY_COLOR = 0x27ae60;
const FOOD_COLOR = 0xff4d4d;

/** 贪吃蛇 — grid movement, classic rules (core: src/core/games/snake.ts). */
export class SnakeScene extends Phaser.Scene {
  private inputService!: InputService;
  private touchControls: TouchControls | null = null;
  private state!: SnakeState;
  private segments: Phaser.GameObjects.Rectangle[] = [];
  private foodRect!: Phaser.GameObjects.Rectangle;
  private scoreText!: Phaser.GameObjects.Text;
  private tickAcc = 0;
  private finished = false;
  private readonly rng: () => number;

  constructor(rng: () => number = Math.random) {
    super(GAME_ID);
    this.rng = rng;
  }

  create(): void {
    this.state = createSnakeState(COLS, ROWS, this.rng);
    this.segments = [];
    this.tickAcc = 0;
    this.finished = false;

    // Field frame
    this.add
      .rectangle(OX + (COLS * CELL) / 2, OY + (ROWS * CELL) / 2, COLS * CELL, ROWS * CELL)
      .setStrokeStyle(1, 0x333355);

    this.scoreText = this.add.text(16, 6, t("hud.score", { n: 0 }), {
      fontFamily: "monospace",
      fontSize: "10px",
      color: "#ffffff",
    });
    this.add
      .text(BASE_WIDTH - 16, 6, t("game.snake"), { fontFamily: "monospace", fontSize: "10px", color: "#6bcb77" })
      .setOrigin(1, 0);

    this.foodRect = this.add
      .rectangle(0, 0, CELL - 2, CELL - 2, FOOD_COLOR)
      .setVisible(false);
    this.tweens.add({
      targets: this.foodRect,
      scale: { from: 1, to: 1.25 },
      duration: 450,
      yoyo: true,
      repeat: -1,
    });

    this.syncVisuals();

    this.inputService = new InputService(this);
    const turn = (dir: Direction) => {
      this.state = queueDirection(this.state, dir);
    };
    this.inputService.onPress("up", () => turn("up"));
    this.inputService.onPress("down", () => turn("down"));
    this.inputService.onPress("left", () => turn("left"));
    this.inputService.onPress("right", () => turn("right"));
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
    if (this.state.status !== "playing" || this.finished) return;

    // Speed ramps: +10ms faster every 30 score points, floor 90ms.
    const interval = Math.max(90, 150 - Math.floor(this.state.score / 30) * 10);
    this.tickAcc += delta;
    while (this.tickAcc >= interval && this.state.status === "playing") {
      this.tickAcc -= interval;
      this.applyStep();
    }
  }

  private applyStep(): void {
    const { state, events } = stepSnake(this.state, this.rng);
    const eatenFood = this.state.food;
    this.state = state;

    if (events.includes("eat") && eatenFood) {
      playSfx(this, "eat");
      scorePopup(
        this,
        OX + eatenFood.x * CELL + CELL / 2,
        OY + eatenFood.y * CELL + CELL / 2,
        "+10",
      );
    }
    if (events.includes("win")) {
      playSfx(this, "win");
      // Keep the final board visible while the settlement scene is queued.
      this.syncVisuals();
      this.time.delayedCall(700, () => this.finish());
      return;
    }
    if (events.includes("die")) {
      playSfx(this, "die");
      shake(this);
      // status is already "over" so ticks stop; settle after a beat.
      this.time.delayedCall(450, () => this.finish());
      return;
    }
    this.syncVisuals();
  }

  private syncVisuals(): void {
    const snake = this.state.snake;
    while (this.segments.length < snake.length) {
      this.segments.push(this.add.rectangle(0, 0, CELL - 2, CELL - 2, BODY_COLOR));
    }
    snake.forEach((cell, i) => {
      const rect = this.segments[i];
      rect.setPosition(OX + cell.x * CELL + CELL / 2, OY + cell.y * CELL + CELL / 2);
      rect.setFillStyle(i === 0 ? HEAD_COLOR : BODY_COLOR);
      rect.setAlpha(i === 0 ? 1 : Math.max(0.45, 0.95 - i * 0.02));
    });

    if (this.state.food) {
      this.foodRect
        .setVisible(true)
        .setPosition(
          OX + this.state.food.x * CELL + CELL / 2,
          OY + this.state.food.y * CELL + CELL / 2,
        );
    } else {
      this.foodRect.setVisible(false);
    }

    this.scoreText.setText(t("hud.score", { n: this.state.score }));
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    finishGame(this, { gameId: GAME_ID, sceneKey: GAME_ID, title: "贪吃蛇", score: this.state.score });
  }

  private cleanup(): void {
    this.inputService.destroy();
    this.touchControls?.destroy();
  }
}
