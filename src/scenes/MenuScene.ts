import Phaser from "phaser";
import { BASE_HEIGHT, BASE_WIDTH } from "../core/display";
import { gameRegistry } from "../games/index";
import { ICONS, resolveIcon, type IconName } from "../games/icons";
import { getGameMeta } from "../games/meta";
import { playSfx } from "../services/audio";
import { scoreService } from "../services";
import { t, tOr } from "../services/i18n";
import { InputService } from "../services/input";
import { createPixelIcon } from "../ui/pixelIcon";
import { navigateFromScene } from "./navigation";
import { queueSceneTransition } from "./lifecycle";

const FIRST_ITEM_Y = 66;
const ITEM_SPACING = 20;

interface MenuEntry {
  label: string;
  sceneKey: string;
  kind: "game" | "system";
  gameId?: string;
  icon: IconName;
}

const ICON_COLORS: Record<IconName, { primary: number; secondary: number }> = {
  snake: { primary: 0x6bcb77, secondary: 0xa5ffcc },
  brick: { primary: 0xff9f43, secondary: 0xffd93d },
  dodge: { primary: 0x1dd1a1, secondary: 0xffffff },
  trophy: { primary: 0xffd93d, secondary: 0xff9f43 },
  gear: { primary: 0x8888aa, secondary: 0xaaaaaa },
};

/**
 * Arcade lobby (M4): games from the registry with pixel icons + best
 * scores, plus system entries (leaderboard / settings). i18n-aware.
 */
export class MenuScene extends Phaser.Scene {
  private inputService!: InputService;
  private entries: MenuEntry[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private icons: Phaser.GameObjects.Image[] = [];
  private bests: Phaser.GameObjects.Text[] = [];
  private selected = 0;

  constructor() {
    super("Menu");
  }

  create(): void {
    this.labels = [];
    this.icons = [];
    this.bests = [];
    this.selected = 0;
    this.entries = this.buildEntries();

    this.add
      .text(BASE_WIDTH / 2, 30, "NeonArcade", {
        fontFamily: "monospace",
        fontSize: "20px",
        color: "#ffffff",
      })
      .setOrigin(0.5);
    this.add
      .text(BASE_WIDTH / 2, 50, t("menu.subtitle"), {
        fontFamily: "monospace",
        fontSize: "8px",
        color: "#8888aa",
      })
      .setOrigin(0.5);

    this.entries.forEach((entry, index) => {
      const y = FIRST_ITEM_Y + index * ITEM_SPACING;

      const icon = createPixelIcon(this, entry.icon, ICONS[entry.icon], ICON_COLORS[entry.icon])
        .setPosition(78, y - 8);
      icon.setInteractive(new Phaser.Geom.Rectangle(0, 0, 16, 16), Phaser.Geom.Rectangle.Contains);
      icon.on(Phaser.Input.Events.POINTER_DOWN, () => this.choose(index));

      const label = this.add
        .text(100, y, entry.label, {
          fontFamily: "monospace",
          fontSize: "12px",
          color: "#aaaaaa",
        })
        .setOrigin(0, 0.5)
        .setInteractive({ useHandCursor: true });
      label.on(Phaser.Input.Events.POINTER_DOWN, () => this.choose(index));
      this.labels.push(label);
      this.icons.push(icon);

      const best = this.add
        .text(252, y, "", {
          fontFamily: "monospace",
          fontSize: "8px",
          color: "#666688",
        })
        .setOrigin(1, 0.5);
      if (entry.kind === "game" && entry.gameId) {
        const record = scoreService.getScores(entry.gameId)[0];
        if (record) best.setText(t("menu.best", { n: record.score }));
      }
      this.bests.push(best);
    });

    this.add
      .text(BASE_WIDTH / 2, BASE_HEIGHT - 12, t("menu.hint"), {
        fontFamily: "monospace",
        fontSize: "8px",
        color: "#555577",
      })
      .setOrigin(0.5);

    this.refreshSelection();

    this.inputService = new InputService(this);
    this.inputService.onPress("up", () => this.moveSelection(-1));
    this.inputService.onPress("down", () => this.moveSelection(1));
    this.inputService.onPress("confirm", () => this.choose(this.selected));

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.inputService.destroy();
    });
  }

  private buildEntries(): MenuEntry[] {
    const games: MenuEntry[] = gameRegistry.list().map((entry) => ({
      label: tOr(`game.${entry.id}`, entry.title),
      sceneKey: entry.sceneKey,
      kind: "game",
      gameId: entry.id,
      // A registry entry without metadata must not make the whole menu fail.
      icon: resolveIcon(getGameMeta(entry.id)?.icon),
    }));
    const system: MenuEntry[] = [
      { label: t("menu.leaderboard"), sceneKey: "Leaderboard", kind: "system", icon: "trophy" },
      { label: t("menu.settings"), sceneKey: "Settings", kind: "system", icon: "gear" },
    ];
    return [...games, ...system];
  }

  private moveSelection(delta: number): void {
    if (this.entries.length === 0) return;
    this.selected = (this.selected + delta + this.entries.length) % this.entries.length;
    this.refreshSelection();
  }

  private refreshSelection(): void {
    this.entries.forEach((_, i) => {
      const active = i === this.selected;
      this.labels[i].setColor(active ? "#ffd93d" : "#aaaaaa");
      this.icons[i].setScale(active ? 1.25 : 1);
      this.bests[i].setColor(active ? "#ffd93d" : "#666688");
    });
  }

  private choose(index: number): void {
    const entry = this.entries[index];
    if (!entry) return;
    this.selected = index;
    this.refreshSelection();
    playSfx(this, "select");

    if (entry.kind === "game" && entry.gameId) {
      navigateFromScene(this, `/play/${entry.gameId}`, entry.sceneKey);
    } else if (entry.sceneKey === "Leaderboard" || entry.sceneKey === "Settings") {
      navigateFromScene(this, `/${entry.sceneKey.toLowerCase()}`, entry.sceneKey);
    } else {
      queueSceneTransition(this, entry.sceneKey);
    }
  }
}
