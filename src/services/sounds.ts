/**
 * Sound asset URLs — generated 8-bit style WAVs in assets/audio.
 * Imported through Vite's asset pipeline (hashed URLs in production).
 */
import brickUrl from "../../assets/audio/brick.wav?url";
import dieUrl from "../../assets/audio/die.wav?url";
import eatUrl from "../../assets/audio/eat.wav?url";
import hitUrl from "../../assets/audio/hit.wav?url";
import selectUrl from "../../assets/audio/select.wav?url";
import starUrl from "../../assets/audio/star.wav?url";
import hurtUrl from "../../assets/audio/hurt.wav?url";
import winUrl from "../../assets/audio/win.wav?url";

export const SOUNDS = {
  select: selectUrl,
  eat: eatUrl,
  die: dieUrl,
  hit: hitUrl,
  brick: brickUrl,
  star: starUrl,
  hurt: hurtUrl,
  win: winUrl,
} as const;

export type SoundKey = keyof typeof SOUNDS;
