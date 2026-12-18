/**
 * Settings model and validation (DESIGN.md §7): pure, unit-tested.
 * Persistence lives in services/settingsService.ts.
 */

export type Language = "zh-CN" | "en";

export interface Settings {
  masterVolume: number;
  sfxVolume: number;
  muted: boolean;
  language: Language;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  masterVolume: 1,
  sfxVolume: 1,
  muted: false,
  language: "zh-CN",
});

export const SUPPORTED_LANGUAGES: readonly Language[] = ["zh-CN", "en"];

function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

function normalizeLanguage(value: unknown, fallback: Language): Language {
  return (SUPPORTED_LANGUAGES as readonly unknown[]).includes(value)
    ? (value as Language)
    : fallback;
}

/**
 * Coerce arbitrary (possibly corrupt) stored data into a valid Settings object.
 * Unknown/invalid fields fall back to defaults — never throws.
 */
export function normalizeSettings(raw: unknown): Settings {
  const input: Partial<Record<keyof Settings, unknown>> =
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  return {
    masterVolume: clampVolume(input.masterVolume, DEFAULT_SETTINGS.masterVolume),
    sfxVolume: clampVolume(input.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    muted: typeof input.muted === "boolean" ? input.muted : DEFAULT_SETTINGS.muted,
    language: normalizeLanguage(input.language, DEFAULT_SETTINGS.language),
  };
}

/** Volume quantisation for UI steppers (25% steps). */
export const VOLUME_STEP = 0.25;

/**
 * Step a volume by `dir` (+1 / -1) on the 0/25/50/75/100% grid.
 * Non-finite input starts from the default. Result stays in [0, 1].
 */
export function stepVolume(current: number, dir: 1 | -1): number {
  const base = Number.isFinite(current)
    ? Math.round(current / VOLUME_STEP) * VOLUME_STEP
    : DEFAULT_SETTINGS.masterVolume;
  const next = base + dir * VOLUME_STEP;
  return Math.min(1, Math.max(0, Math.round(next * 100) / 100));
}
