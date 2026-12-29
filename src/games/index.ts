/**
 * Composition root for arcade games (DESIGN.md §4, §9).
 * A playable game needs a catalogue entry, scene loader, DOM metadata, icon,
 * translations and control metadata. validateGameCatalog() checks all of them
 * before the registry is exposed to the DOM or Phaser menu.
 * Scene classes stay out of this module on purpose — they are loaded lazily.
 */
import { GameRegistry } from "../core/registry";
import { validateGameCatalog } from "./catalog";
import { registerGames } from "./entries";

export const gameRegistry = new GameRegistry();
registerGames(gameRegistry);
validateGameCatalog();
