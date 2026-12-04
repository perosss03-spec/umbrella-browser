import type { BrowserState } from '../electron/preload';

export type ManagedPanel = 'bookmarks' | 'history' | 'downloads' | 'extensions' | 'settings';

/**
 * ManagerPanel renders only one data-heavy area at a time. Compare only the
 * snapshot fields that area actually displays, so e.g. download progress does
 * not redraw Settings or the extension library.
 */
export function isSameManagerPanelState(
  panel: ManagedPanel,
  previous: BrowserState,
  next: BrowserState
): boolean {
  if (previous.settings.language !== next.settings.language) return false;

  switch (panel) {
    case 'bookmarks':
      return previous.bookmarks === next.bookmarks;
    case 'history':
      return previous.historyCount === next.historyCount
        && previous.history === next.history
        && previous.history[0]?.id === next.history[0]?.id;
    case 'downloads':
      return previous.downloads === next.downloads;
    case 'extensions':
      return previous.extensions === next.extensions;
    case 'settings':
      return previous.settings === next.settings
        && previous.wallpaperUrl === next.wallpaperUrl
        && previous.version === next.version
        && previous.adBlockReady === next.adBlockReady
        && previous.adBlockError === next.adBlockError;
  }
}
