import Phaser from "phaser";
import { BASE_WIDTH } from "../core/display";
import { gameRegistry } from "../games/index";
import { playSfx } from "../services/audio";
import { scoreService } from "../services";
import { t } from "../services/i18n";
import { InputService } from "../services/input";
import { returnToArcadeMenu } from "./navigation";

const ROW_Y0 = 46;
const ROW_STEP = 11;
const MAX_ENTRIES = 10;

/**
 * Local leaderboard: per-game Top 10 with two-step clear confirmation
 * (M4). ←→ switches game, ↑↓ moves between the two footer buttons.
 */
export class LeaderboardScene extends Phaser.Scene {
  private inputService!: InputService;
  private gameIds: string[] = [];
  private gameIndex = 0;
  private selected = 0; // 0 = clear, 1 = back
  private clearArmed = false;
  private armTimer: Phaser.Time.TimerEvent | null = null;

  private gameLabel!: Phaser.GameObjects.Text;
  private rowTexts: Phaser.GameObjects.Text[] = [];
  private statusText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private clearBtn!: Phaser.GameObjects.Text;
  private backBtn!: Phaser.GameObjects.Text;

  constructor() {
    super("Leaderboard");
  }

  create(): void {
    this.gameIds = gameRegistry.list().map((entry) => entry.id);
    this.gameIndex = 0;
    this.selected = 0;
    this.disarmClear();
    this.rowTexts = [];

    this.add
      .text(BASE_WIDTH / 2, 14, t("board.title"), {
        fontFamily: "monospace",
        fontSize: "14px",
        color: "#ffffff",
      })
      .setOrigin(0.5);

    // Game switcher with tap zones for touch devices.
    this.add
      .text(24, 32, "‹", { fontFamily: "monospace", fontSize: "14px", color: "#8888aa" })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on(Phaser.Input.Events.POINTER_DOWN, () => this.switchGame(-1));
    this.gameLabel = this.add
      .text(BASE_WIDTH / 2, 32, "", {
        fontFamily: "monospace",
        fontSize: "11px",
        color: "#ffd93d",
      })
      .setOrigin(0.5);
    this.add
      .text(BASE_WIDTH - 24, 32, "›", { fontFamily: "monospace", fontSize: "14px", color: "#8888aa" })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on(Phaser.Input.Events.POINTER_DOWN, () => this.switchGame(1));

    this.statusText = this.add
      .text(BASE_WIDTH / 2, 150, "", {
        fontFamily: "monospace",
        fontSize: "8px",
        color: "#6bcb77",
      })
      .setOrigin(0.5);

    this.hintText = this.add
      .text(BASE_WIDTH / 2, 161, t("board.hint"), {
        fontFamily: "monospace",
        fontSize: "8px",
        color: "#555577",
      })
      .setOrigin(0.5);

    this.clearBtn = this.add
      .text(95, 174, t("board.clear"), {
        fontFamily: "monospace",
        fontSize: "10px",
        color: "#aaaaaa",
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on(Phaser.Input.Events.POINTER_DOWN, () => {
        this.selected = 0;
        this.activate();
      });
    this.backBtn = this.add
      .text(225, 174, t("board.back"), {
        fontFamily: "monospace",
        fontSize: "10px",
        color: "#aaaaaa",
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on(Phaser.Input.Events.POINTER_DOWN, () => {
        this.selected = 1;
        this.activate();
      });

    this.refresh();

    this.inputService = new InputService(this);
    this.inputService.onPress("left", () => this.switchGame(-1));
    this.inputService.onPress("right", () => this.switchGame(1));
    this.inputService.onPress("up", () => {
      this.selected = 0;
      this.refreshButtons();
    });
    this.inputService.onPress("down", () => {
      this.selected = 1;
      this.refreshButtons();
    });
    this.inputService.onPress("confirm", () => this.activate());
    this.inputService.onPress("back", () => this.goMenu());

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.inputService.destroy();
      this.armTimer?.remove();
    });
  }

  private get currentGameId(): string {
    return this.gameIds[this.gameIndex] ?? "";
  }

  private switchGame(delta: number): void {
    if (this.gameIds.length === 0) return;
    this.disarmClear();
    this.gameIndex =
      (this.gameIndex + delta + this.gameIds.length) % this.gameIds.length;
    this.refresh();
  }

  private refresh(): void {
    this.gameLabel.setText(t(`game.${this.currentGameId}`));

    for (const row of this.rowTexts) row.destroy();
    this.rowTexts = [];

    const scores = scoreService.getScores(this.currentGameId);
    if (scores.length === 0) {
      this.rowTexts.push(
        this.add
          .text(BASE_WIDTH / 2, ROW_Y0 + 30, t("board.empty"), {
            fontFamily: "monospace",
            fontSize: "10px",
            color: "#555577",
          })
          .setOrigin(0.5),
      );
    } else {
      scores.slice(0, MAX_ENTRIES).forEach((record, i) => {
        const color = i === 0 ? "#ffd93d" : i === 1 ? "#c0c0c0" : i === 2 ? "#cd7f32" : "#aaaaaa";
        this.rowTexts.push(
          this.add
            .text(BASE_WIDTH / 2, ROW_Y0 + i * ROW_STEP, `${i + 1}.  ${record.score}`, {
              fontFamily: "monospace",
              fontSize: "9px",
              color,
            })
            .setOrigin(0.5),
        );
      });
    }
    this.refreshButtons();
  }

  private refreshButtons(): void {
    this.clearBtn
      .setText(this.clearArmed ? t("board.confirm") : t("board.clear"))
      .setColor(this.selected === 0 ? (this.clearArmed ? "#ff4d4d" : "#ffd93d") : "#aaaaaa");
    this.backBtn
      .setText(t("board.back"))
      .setColor(this.selected === 1 ? "#ffd93d" : "#aaaaaa");
    this.hintText.setText(t("board.hint"));
  }

  private activate(): void {
    if (this.selected === 0) {
      if (!this.clearArmed) {
        // Two-step confirmation prevents accidental wipes.
        this.clearArmed = true;
        this.armTimer = this.time.delayedCall(2500, () => this.disarmClear());
        playSfx(this, "select");
        this.refreshButtons();
        return;
      }
      this.disarmClear();
      let cleared = false;
      let clearFailed = false;
      try {
        cleared = scoreService.clearGame(this.currentGameId);
      } catch (error) {
        clearFailed = true;
        console.error("[arcade] Failed to clear leaderboard", error);
      }
      playSfx(this, "hurt");
      if (clearFailed) {
        this.statusText.setText(t("board.clearFailed"));
      } else if (cleared) {
        this.statusText.setText(t("board.cleared"));
        this.time.delayedCall(1500, () => this.statusText.setText(""));
      } else {
        this.statusText.setText(t("board.empty"));
      }
      this.refresh();
      return;
    }
    this.goMenu();
  }

  private disarmClear(): void {
    this.clearArmed = false;
    this.armTimer?.remove();
    this.armTimer = null;
  }

  private goMenu(): void {
    playSfx(this, "select");
    returnToArcadeMenu(this);
  }
}

