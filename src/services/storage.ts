/**
 * Versioned JSON persistence over an injectable Storage-like backend.
 * Never throws: corrupt data, quota errors and missing storage all
 * degrade gracefully (DESIGN.md §7: 存档).
 */

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

/** In-memory backend — used in tests and as a fallback when localStorage is unavailable. */
export function createMemoryBackend(
  initial: Record<string, string> = {},
): StorageBackend {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

/**
 * Keep a session usable when a storage backend becomes unavailable.
 * Writes are mirrored to memory first; after a primary failure all subsequent
 * operations use that memory backend instead of returning stale primary data.
 */
export function createResilientBackend(primary: StorageBackend): StorageBackend {
  const fallback = createMemoryBackend();
  let useFallback = false;

  return {
    getItem: (key) => {
      if (useFallback) return fallback.getItem(key);
      try {
        const value = primary.getItem(key);
        if (value === null) fallback.removeItem?.(key);
        else fallback.setItem(key, value);
        return value;
      } catch {
        useFallback = true;
        return fallback.getItem(key);
      }
    },
    setItem: (key, value) => {
      fallback.setItem(key, value);
      if (useFallback) return;
      try {
        primary.setItem(key, value);
      } catch {
        useFallback = true;
      }
    },
  };
}

let sharedMemoryBackend: StorageBackend | undefined;

function memoryBackend(): StorageBackend {
  sharedMemoryBackend ??= createMemoryBackend();
  return sharedMemoryBackend;
}

/**
 * localStorage when usable (incl. private-mode probes), otherwise a
 * process-wide in-memory backend so the session still works.
 */
export function defaultBackend(): StorageBackend {
  try {
    const storage = globalThis.localStorage;
    if (storage) {
      storage.setItem("__pixelarcade_probe__", "1");
      storage.removeItem("__pixelarcade_probe__");
      return storage;
    }
  } catch {
    // Safari private mode / disabled storage — fall through.
  }
  return memoryBackend();
}

export interface Envelope<T> {
  version: number;
  data: T;
}

/**
 * Read a versioned envelope. Returns `fallback` for missing/corrupt/
 * future-versioned data; applies `migrate` for older versions.
 */
export function readEnvelope<T>(
  backend: StorageBackend,
  key: string,
  currentVersion: number,
  fallback: T,
  migrate?: (fromVersion: number, data: unknown) => T | undefined,
): T {
  let raw: string | null;
  try {
    raw = backend.getItem(key);
  } catch {
    return fallback;
  }
  if (raw === null) return fallback;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (typeof parsed !== "object" || parsed === null) return fallback;

  const envelope = parsed as Partial<Envelope<unknown>>;
  if (typeof envelope.version !== "number" || !("data" in envelope)) {
    return fallback;
  }
  if (envelope.version === currentVersion) return envelope.data as T;
  if (envelope.version < currentVersion && migrate) {
    try {
      const migrated = migrate(envelope.version, envelope.data);
      return migrated ?? fallback;
    } catch {
      return fallback;
    }
  }
  // Unknown or future schema — ignore rather than guess.
  return fallback;
}

/** Write a versioned envelope; returns false on quota/serialization errors. */
export function writeEnvelope<T>(
  backend: StorageBackend,
  key: string,
  version: number,
  data: T,
): boolean {
  try {
    backend.setItem(key, JSON.stringify({ version, data } satisfies Envelope<T>));
    return true;
  } catch {
    return false;
  }
}
