import type { GameEntry } from "../core/registry";
import { CATALOG } from "../core/i18n";
import { SUPPORTED_LANGUAGES } from "../core/settings";
import { GAME_ENTRIES } from "./entries";
import { ICONS } from "./icons";
import { GAME_META, type GameMeta } from "./meta";
import { GAME_SCENE_LOADERS } from "./loaderManifest";

/**
 * Validate every registration surface at startup. Keeping this separate from
 * the pure registry makes a missing loader/metadata/icon/translation a useful
 * configuration error instead of a broken menu or a blank game card.
 */
export function validateGameCatalog(
  entries: readonly GameEntry[] = GAME_ENTRIES,
  metadata: Record<string, GameMeta> = GAME_META,
  loaders: Readonly<Record<string, unknown>> = GAME_SCENE_LOADERS,
): void {
  const ids = new Set<string>();
  const sceneKeys = new Set<string>();

  for (const entry of entries) {
    if (ids.has(entry.id)) throw new Error(`Duplicate game id "${entry.id}"`);
    if (sceneKeys.has(entry.sceneKey)) {
      throw new Error(`Duplicate game sceneKey "${entry.sceneKey}"`);
    }
    ids.add(entry.id);
    sceneKeys.add(entry.sceneKey);

    if (typeof loaders[entry.sceneKey] !== "function") {
      throw new Error(`Game "${entry.id}" has no scene loader for "${entry.sceneKey}"`);
    }
    const meta = metadata[entry.id];
    if (!meta) throw new Error(`Game "${entry.id}" has no DOM metadata`);
    if (meta.id !== entry.id) {
      throw new Error(`Metadata id "${meta.id}" does not match game "${entry.id}"`);
    }
    if (!Object.hasOwn(ICONS, meta.icon)) {
      throw new Error(`Game "${entry.id}" has unknown icon "${meta.icon}"`);
    }
    if (meta.controls.length === 0) {
      throw new Error(`Game "${entry.id}" has no control metadata`);
    }
    for (const control of meta.controls) {
      if (control.keys.length === 0) {
        throw new Error(`Game "${entry.id}" has a control without keys`);
      }
      for (const language of SUPPORTED_LANGUAGES) {
        if (!control.action[language]?.trim()) {
          throw new Error(`Game "${entry.id}" is missing ${language} control text`);
        }
      }
    }
    for (const language of SUPPORTED_LANGUAGES) {
      for (const suffix of ["", ".desc"]) {
        const key = `game.${entry.id}${suffix}`;
        if (typeof CATALOG[language][key] !== "string") {
          throw new Error(`Game "${entry.id}" is missing ${language} translation "${key}"`);
        }
      }
    }
  }

  const loaderKeys = Object.keys(loaders);
  if (loaderKeys.length !== sceneKeys.size || loaderKeys.some((key) => !sceneKeys.has(key))) {
    throw new Error("Scene loaders and game catalogue entries must match exactly");
  }
}
