import Phaser from "phaser";
import { BASE_WIDTH } from "../core/display";
import { stepVolume, type Settings } from "../core/settings";
import { playSfx } from "../services/audio";
import { settingsService } from "../services";
import { t } from "../services/i18n";
import { InputService } from "../services/input";

interface Row {
  labelKey: string;
  value: (s: Settings) => string;
  /** Adjust with ←/→ (dir ±1). */
  adjust: (s: Settings, dir: 1 | -1) => Partial<Settings>;
  /** Whether Enter also toggles/advances this row. */
  confirmable: boolean;
}

const ROWS: readonly Row[] = [
  {
    labelKey: "settings.masterVolume",
    value: (s) => `${Math.round(s.masterVolume * 100)}%`,
    adjust: (s, dir) => ({ masterVolume: stepVolume(s.masterVolume, dir) }),
    confirmable: false,
  },
  {
    labelKey: "settings.sfxVolume",
    value: (s) => `${Math.round(s.sfxVolume * 100)}%`,
    adjust: (s, dir) => ({ sfxVolume: stepVolume(s.sfxVolume, dir) }),
    confirmable: false,
  },
  {
    labelKey: "settings.muted",
    value: (s) => t(s.muted ? "settings.on" : "settings.off"),
    adjust: (s) => ({ muted: !s.muted }),
    confirmable: true,
  },
  {
    labelKey: "settings.language",
    value: (s) => (s.language === "zh-CN" ? "中文" : "English"),
    adjust: (s) => ({ language: s.language === "zh-CN" ? "en" : "zh-CN" }),
    confirmable: true,
  },
];

const ROW_Y0 = 56;
const ROW_STEP = 24;

/**
 * Settings screen (M4): volume steppers, mute toggle, language switch.
 * Every change is validated + persisted through SettingsService immediately.
 */
export class SettingsScene extends Phaser.Scene {
  private inputService!: InputService;
  private selected = 0;
  private labelTexts: Phaser.GameObjects.Text[] = [];
  private valueTexts: Phaser.GameObjects.Text[] = [];
  private hintText!: Phaser.GameObjects.Text;

  constructor() {
    super("Settings");
  }

  create(): void {
    this.selected = 0;
    this.labelTexts = [];
    this.valueTexts = [];

    this.add
      .text(BASE_WIDTH / 2, 20, t("settings.title"), {
        fontFamily: "monospace",
        fontSize: "14px",
        color: "#ffffff",
      })
      .setOrigin(0.5);

    ROWS.forEach((_, i) => {
      this.labelTexts.push(
        this.add.text(40, ROW_Y0 + i * ROW_STEP, "", {
          fontFamily: "monospace",
          fontSize: "11px",
          color: "#aaaaaa",
        }),
      );
      this.valueTexts.push(
        this.add
          .text(280, ROW_Y0 + i * ROW_STEP, "", {
            fontFamily: "monospace",
            fontSize: "11px",
            color: "#ffd93d",
          })
          .setOrigin(1, 0),
      );
    });

    this.hintText = this.add
      .text(BASE_WIDTH / 2, 160, "", {
        fontFamily: "monospace",
        fontSize: "8px",
        color: "#555577",
      })
      .setOrigin(0.5);

    this.refresh();

    this.inputService = new InputService(this);
    this.inputService.onPress("up", () => this.moveSelection(-1));
    this.inputService.onPress("down", () => this.moveSelection(1));
    this.inputService.onPress("left", () => this.adjust(-1));
    this.inputService.onPress("right", () => this.adjust(1));
    this.inputService.onPress("confirm", () => this.confirm());
    this.inputService.onPress("back", () => {
      playSfx(this, "select");
      if (typeof window !== "undefined" && document.getElementById("app")) {
        window.location.hash = "#/";
        return;
      }
      this.scene.start("Menu");
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.inputService.destroy();
    });
  }

  private moveSelection(delta: number): void {
    this.selected = (this.selected + delta + ROWS.length) % ROWS.length;
    this.refresh();
  }

  private adjust(dir: 1 | -1): void {
    const row = ROWS[this.selected];
    settingsService.update(row.adjust(settingsService.get(), dir));
    playSfx(this, "select"); // instant feedback at the new volume
    this.refresh();
  }

  private confirm(): void {
    const row = ROWS[this.selected];
    if (!row.confirmable) return;
    settingsService.update(row.adjust(settingsService.get(), 1));
    playSfx(this, "select");
    this.refresh();
  }

  private refresh(): void {
    const settings = settingsService.get();
    ROWS.forEach((row, i) => {
      const active = i === this.selected;
      this.labelTexts[i]
        .setText(t(row.labelKey))
        .setColor(active ? "#ffd93d" : "#aaaaaa");
      this.valueTexts[i].setText(row.value(settings));
    });
    this.hintText.setText(t("settings.hint"));
  }
}

