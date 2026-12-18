/**
 * SFX playback helper — applies persisted volume/mute settings
 * (DESIGN.md §7 音频: SettingsService consumed here).
 */
import type Phaser from "phaser";
import { settingsService } from "./index";
import type { SoundKey } from "./sounds";

/** Play a sound effect honouring master/sfx volume and mute. */
export function playSfx(scene: Phaser.Scene, key: SoundKey): void {
  const settings = settingsService.get();
  if (settings.muted) return;
  const volume = settings.masterVolume * settings.sfxVolume;
  if (volume <= 0) return;
  scene.sound.play(key, { volume });
}
