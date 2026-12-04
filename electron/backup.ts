// Encrypted local backup.
//
// The payload is JSON encrypted by the caller (Electron's safeStorage, i.e. the
// Windows DPAPI key of the current user). Everything here stays pure so the
// format can be tested without Electron.
export const BACKUP_FORMAT = 'umbrella-backup';
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_FILE_BYTES = 64 * 1024 * 1024;

export function isBackupFileSizeSupported(size: number) {
  return Number.isSafeInteger(size) && size >= 0 && size <= MAX_BACKUP_FILE_BYTES;
}

import { normalizeStartPageShortcuts } from './start-page-shortcuts.ts';

export type BackupVpnProfile = {
  name: string;
  config: string;
  meta: Record<string, unknown>;
};

export type BackupContents = {
  settings: Record<string, unknown>;
  bookmarks: unknown[];
  history: unknown[];
  startPageShortcuts: unknown[];
  vpnProfiles: BackupVpnProfile[];
};

export type UmbrellaBackup = BackupContents & {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  createdAt: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asArray = (value: unknown) => (Array.isArray(value) ? value : []);

export function createBackup(contents: BackupContents, now = Date.now()): UmbrellaBackup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: now,
    settings: isRecord(contents.settings) ? { ...contents.settings } : {},
    bookmarks: asArray(contents.bookmarks),
    history: asArray(contents.history),
    startPageShortcuts: asArray(contents.startPageShortcuts),
    vpnProfiles: asArray(contents.vpnProfiles).filter((profile): profile is BackupVpnProfile =>
      isRecord(profile) && typeof profile.name === 'string' && typeof profile.config === 'string'
    )
  };
}

export function serializeBackup(backup: UmbrellaBackup, encrypt: (plain: string) => string) {
  const serialized = JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: backup.createdAt,
    encrypted: encrypt(JSON.stringify(backup))
  });
  if (Buffer.byteLength(serialized, 'utf8') > MAX_BACKUP_FILE_BYTES) {
    throw new Error('Il backup supera il limite di 64 MB e non può essere esportato.');
  }
  return serialized;
}

export function parseBackup(raw: string, decrypt: (payload: string) => string): UmbrellaBackup {
  if (Buffer.byteLength(raw, 'utf8') > MAX_BACKUP_FILE_BYTES) {
    throw new Error('Il file di backup supera il limite di 64 MB.');
  }
  const envelope = JSON.parse(raw) as unknown;
  if (!isRecord(envelope) || envelope.format !== BACKUP_FORMAT) {
    throw new Error('Il file non è un backup di Umbrella.');
  }
  if (envelope.version !== BACKUP_VERSION) {
    throw new Error('Questo backup è stato creato da una versione non supportata.');
  }
  if (typeof envelope.encrypted !== 'string' || !envelope.encrypted) {
    throw new Error('Il backup non contiene dati cifrati.');
  }
  const payload = JSON.parse(decrypt(envelope.encrypted)) as unknown;
  if (!isRecord(payload) || payload.format !== BACKUP_FORMAT || payload.version !== BACKUP_VERSION) {
    throw new Error('Il contenuto del backup non è valido.');
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: typeof payload.createdAt === 'number' && Number.isFinite(payload.createdAt) && payload.createdAt >= 0
      ? payload.createdAt
      : Date.now(),
    settings: isRecord(payload.settings) ? payload.settings : {},
    bookmarks: asArray(payload.bookmarks),
    history: asArray(payload.history),
    startPageShortcuts: asArray(payload.startPageShortcuts),
    vpnProfiles: asArray(payload.vpnProfiles).filter((profile): profile is BackupVpnProfile =>
      isRecord(profile) && typeof profile.name === 'string' && typeof profile.config === 'string'
    )
  };
}

// Only flat, same-typed values are imported: nested structures (permissions,
// toolbar visibility, ...) keep the local configuration instead of being
// overwritten by a file of unknown provenance.
export function mergeImportedSettings<T extends Record<string, unknown>>(current: T, imported: Record<string, unknown>): T {
  const merged: Record<string, unknown> = { ...current };
  for (const [key, value] of Object.entries(imported)) {
    if (!(key in merged)) continue;
    const existing = merged[key];
    if (typeof existing !== typeof value) continue;
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      merged[key] = value;
    }
  }
  return merged as T;
}


type ImportedBookmarkRecord = { id: string; title: string; url: string; createdAt: number };
type ImportedHistoryRecord = { id: string; title: string; url: string; visitedAt: number };

function safeImportedHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim() || value.length > 2048) return null;
  try {
    const url = new URL(value.trim());
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function validImportedId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 128;
}

export function sanitizeImportedBookmarks(items: unknown[]): ImportedBookmarkRecord[] {
  const result: ImportedBookmarkRecord[] = [];
  const ids = new Set<string>();
  for (const item of items) {
    if (!isRecord(item) || !validImportedId(item.id)
      || typeof item.title !== 'string' || !item.title.trim()
      || typeof item.createdAt !== 'number' || !Number.isFinite(item.createdAt) || item.createdAt < 0) continue;
    const url = safeImportedHttpUrl(item.url);
    const id = item.id.trim();
    if (!url || ids.has(id)) continue;
    result.push({ id, title: item.title.trim().slice(0, 256), url, createdAt: item.createdAt });
    ids.add(id);
  }
  return result;
}

export function sanitizeImportedHistory(items: unknown[]): ImportedHistoryRecord[] {
  const result: ImportedHistoryRecord[] = [];
  const ids = new Set<string>();
  for (const item of items) {
    if (!isRecord(item) || !validImportedId(item.id)
      || typeof item.title !== 'string'
      || typeof item.visitedAt !== 'number' || !Number.isFinite(item.visitedAt) || item.visitedAt < 0) continue;
    const url = safeImportedHttpUrl(item.url);
    const id = item.id.trim();
    if (!url || ids.has(id)) continue;
    result.push({ id, title: item.title.trim().slice(0, 256), url, visitedAt: item.visitedAt });
    ids.add(id);
  }
  return result;
}

// Keep existing shortcuts first, then import only normalized, safe HTTP(S)
// entries. The shared normalizer enforces the four-shortcut limit and dedupes.
export function mergeImportedStartPageShortcuts(current: unknown[], imported: unknown[]) {
  const safeEntries = [...current, ...imported].filter((item) =>
    isRecord(item) && safeImportedHttpUrl(item.url) !== null
  );
  return normalizeStartPageShortcuts(safeEntries);
}
