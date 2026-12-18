/**
 * Composition root for arcade games (DESIGN.md §4, §9):
 * registering a game = one entry in entries.ts + a loader in scenes.ts.
 * The menu and scene list pick everything up from these exports. Scene
 * classes stay out of this module on purpose — they are loaded lazily as
 * separate chunks (see scenes.ts), so importing the registry here does not
 * drag every game into the first screen.
 */
import { GameRegistry } from "../core/registry";
import { registerGames } from "./entries";

export const gameRegistry = new GameRegistry();
registerGames(gameRegistry);
