/**
 * Declarative registry of arcade games (DESIGN.md §4).
 * The menu scene iterates this registry. Game-specific registration surfaces
 * (loader, metadata, icon, translations and controls) are validated by
 * src/games/catalog.ts before this registry is exposed.
 *
 * Pure TypeScript: no Phaser imports allowed (enforced by ESLint).
 */
export interface GameEntry {
  /** URL/file-safe unique id, e.g. "snake" (lowercase letters, digits, dashes). */
  id: string;
  /** Display title shown in the arcade menu. */
  title: string;
  /** Key of the Phaser scene that runs this game (menu starts it directly). */
  sceneKey: string;
  /** Optional thumbnail asset path relative to the assets directory. */
  thumbnail?: string;
}

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

export class GameRegistry {
  private readonly entries = new Map<string, GameEntry>();

  register(entry: GameEntry): void {
    if (!ID_PATTERN.test(entry.id)) {
      throw new Error(
        `Invalid game id "${entry.id}": use lowercase letters, digits and dashes`,
      );
    }
    if (entry.title.trim().length === 0) {
      throw new Error(`Game "${entry.id}" must have a non-empty title`);
    }
    if (entry.sceneKey.trim().length === 0) {
      throw new Error(`Game "${entry.id}" must have a non-empty sceneKey`);
    }
    if (this.entries.has(entry.id)) {
      throw new Error(`Duplicate game id "${entry.id}"`);
    }
    if ([...this.entries.values()].some((existing) => existing.sceneKey === entry.sceneKey)) {
      throw new Error(`Duplicate game sceneKey "${entry.sceneKey}"`);
    }
    this.entries.set(entry.id, entry);
  }

  get(id: string): GameEntry | undefined {
    return this.entries.get(id);
  }

  has(id: string): boolean {
    return this.entries.has(id);
  }

  list(): GameEntry[] {
    return [...this.entries.values()];
  }

  get size(): number {
    return this.entries.size;
  }
}
