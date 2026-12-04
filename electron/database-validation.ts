type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown, maxLength: number, allowEmpty = false): value is string {
  return typeof value === 'string'
    && value.length <= maxLength
    && (allowEmpty || value.trim().length > 0);
}

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export type ValidatedBookmark = { id: string; title: string; url: string; createdAt: number };
export type ValidatedVisit = { id: string; title: string; url: string; visitedAt: number };
export type ValidatedTab = { title: string; url: string };
export type ValidatedExtension = { id: string; name: string; version: string; path: string; enabled: boolean };

export function sanitizePersistedBookmarks(value: unknown): ValidatedBookmark[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  const result: ValidatedBookmark[] = [];
  for (const item of value) {
    if (!isRecord(item) || !isText(item.id, 128) || !isText(item.title, 1024, true)
      || !isText(item.url, 2048) || !isTimestamp(item.createdAt)) continue;
    if (ids.has(item.id)) continue;
    ids.add(item.id);
    result.push({ id: item.id, title: item.title, url: item.url, createdAt: item.createdAt });
  }
  return result;
}

export function sanitizePersistedHistory(value: unknown): ValidatedVisit[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  const result: ValidatedVisit[] = [];
  for (const item of value) {
    if (!isRecord(item) || !isText(item.id, 128) || !isText(item.title, 1024, true)
      || !isText(item.url, 2048) || !isTimestamp(item.visitedAt)) continue;
    if (ids.has(item.id)) continue;
    ids.add(item.id);
    result.push({ id: item.id, title: item.title, url: item.url, visitedAt: item.visitedAt });
  }
  return result;
}

export function sanitizePersistedTabs(value: unknown): ValidatedTab[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item) || !isText(item.title, 1024, true) || !isText(item.url, 2048)) return [];
    return [{ title: item.title, url: item.url }];
  }).slice(-30);
}

export function sanitizePersistedExtensions(value: unknown): ValidatedExtension[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  const result: ValidatedExtension[] = [];
  for (const item of value) {
    if (!isRecord(item) || !isText(item.id, 256) || !isText(item.name, 256)
      || !isText(item.version, 128) || !isText(item.path, 4096)
      || typeof item.enabled !== 'boolean') continue;
    if (ids.has(item.id)) continue;
    ids.add(item.id);
    result.push({
      id: item.id,
      name: item.name,
      version: item.version,
      path: item.path,
      enabled: item.enabled
    });
  }
  return result;
}
