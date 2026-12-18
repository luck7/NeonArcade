/**
 * Settings persistence: localStorage IO + core/settings.ts validation.
 * Schema: { version: 1, data: Settings } — corrupt data falls back to
 * defaults, partial updates are validated before being written.
 */
import { DEFAULT_SETTINGS, normalizeSettings, type Settings } from "../core/settings";
import { defaultBackend, readEnvelope, writeEnvelope, type StorageBackend } from "./storage";

const STORAGE_KEY = "pixelarcade.settings";
const SCHEMA_VERSION = 1;

export class SettingsService {
  private cache: Settings | null = null;

  constructor(private readonly backend: StorageBackend = defaultBackend()) {}

  /** Current settings (loaded once, then cached). */
  get(): Settings {
    this.cache ??= normalizeSettings(
      readEnvelope<unknown>(this.backend, STORAGE_KEY, SCHEMA_VERSION, DEFAULT_SETTINGS),
    );
    return this.cache;
  }

  /** Validate + merge a patch, persist, and return the resulting settings. */
  update(patch: Partial<Settings>): Settings {
    const next = normalizeSettings({ ...this.get(), ...patch });
    this.cache = next;
    writeEnvelope(this.backend, STORAGE_KEY, SCHEMA_VERSION, next);
    return next;
  }

  /** Restore defaults and persist. */
  reset(): Settings {
    const next = { ...DEFAULT_SETTINGS };
    this.cache = next;
    writeEnvelope(this.backend, STORAGE_KEY, SCHEMA_VERSION, next);
    return next;
  }
}
