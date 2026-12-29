/**
 * Scene-facing translation helper — resolves the active language from
 * SettingsService on every call, so a language switch applies on the next
 * scene (re)creation without any event wiring.
 */
import { t as translate, tOr as translateOr, type TranslationParams } from "../core/i18n";
import { settingsService } from "./index";

/** Translate `key` in the currently selected language. */
export function t(key: string, params?: TranslationParams): string {
  return translate(settingsService.get().language, key, params);
}

/** Translate with a caller-provided fallback (e.g. a registry title). */
export function tOr(key: string, fallback: string, params?: TranslationParams): string {
  return translateOr(settingsService.get().language, key, fallback, params);
}

/** Keep the document language in sync with the persisted UI language. */
export function syncDocumentLanguage(language = settingsService.get().language): void {
  if (typeof document !== "undefined") document.documentElement.lang = language;
}
