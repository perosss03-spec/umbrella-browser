import type { BrowserState } from '../electron/preload';

function valuesEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;

  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    return left.every((value, index) => valuesEqual(value, right[index]));
  }

  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') {
    return false;
  }

  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const keys = Object.keys(leftRecord);
  if (keys.length !== Object.keys(rightRecord).length) return false;
  return keys.every((key) => Object.hasOwn(rightRecord, key) && valuesEqual(leftRecord[key], rightRecord[key]));
}

/**
 * IPC sends a fresh copy of the complete browser snapshot for each update.
 * Reuse unchanged collections so memoized UI sections don't redraw for events
 * that only affect an unrelated part of the browser (for example download
 * progress or tracker counters).
 */
export function mergeBrowserState(current: BrowserState | null, next: Partial<BrowserState>): BrowserState {
  if (!current) return next as BrowserState;

  const merged: BrowserState = { ...current, ...next };

  if (next.tabs !== undefined && valuesEqual(current.tabs, next.tabs)) merged.tabs = current.tabs;
  if (next.bookmarks !== undefined && valuesEqual(current.bookmarks, next.bookmarks)) merged.bookmarks = current.bookmarks;
  if (next.startPageShortcuts !== undefined && valuesEqual(current.startPageShortcuts, next.startPageShortcuts)) {
    merged.startPageShortcuts = current.startPageShortcuts;
  }
  if (next.downloads !== undefined && valuesEqual(current.downloads, next.downloads)) merged.downloads = current.downloads;
  if (next.extensions !== undefined && valuesEqual(current.extensions, next.extensions)) merged.extensions = current.extensions;
  if (next.settings !== undefined && valuesEqual(current.settings, next.settings)) merged.settings = current.settings;
  if (next.sitePrivacy !== undefined && valuesEqual(current.sitePrivacy, next.sitePrivacy)) merged.sitePrivacy = current.sitePrivacy;

  // History is intentionally omitted from most state pushes. Spreading the
  // partial update over the current snapshot preserves it without comparing
  // the potentially large history array on every browser event.
  return merged;
}
