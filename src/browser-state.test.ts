import assert from 'node:assert/strict';
import test from 'node:test';
import type { BrowserState } from '../electron/preload';
import { mergeBrowserState } from './browser-state.ts';

function makeState(): BrowserState {
  return {
    version: '0.5.0-dev.1',
    tabs: [{
      id: 'tab-1',
      title: 'Umbrella',
      url: 'https://example.com/',
      isNewTab: false,
      loading: false,
      canGoBack: false,
      canGoForward: false,
      audible: false,
      incognito: false,
      faviconUrl: null,
      suspended: false
    }],
    activeTabId: 'tab-1',
    bookmarks: [{ id: 'bookmark-1', title: 'Example', url: 'https://example.com/' }],
    startPageShortcuts: [{ id: 'shortcut-1', title: 'Example', url: 'https://example.com/' }],
    history: [{ id: 'visit-1', title: 'Example', url: 'https://example.com/', visitedAt: 1 }],
    historyCount: 1,
    downloads: [],
    settings: { theme: 'dark', sidebarItems: { bookmarks: true }, toolbarItems: { extensions: true } } as BrowserState['settings'],
    wallpaperUrl: null,
    extensions: [{ id: 'extension-1', name: 'Example', version: '1.0', enabled: true, iconDataUrl: undefined }],
    adBlockReady: true,
    adBlockError: null,
    sitePrivacy: {
      origin: 'https://example.com',
      permissions: { notifications: true },
      adBlockEnabled: true,
      adBlockExcluded: false,
      blockedRequestCount: 2,
      pageRequestCount: 5,
      connectedDomainCount: 2,
      knownDomainCount: 3,
      blockedTotal: 10,
      requestTotal: 20,
      blockedPagePercent: 40,
      blockedTotalPercent: 50,
      blockedTrackers: [{ hostname: 'tracker.example', count: 2 }]
    }
  } as unknown as BrowserState;
}

test('reuses unchanged tab data when an unrelated browser state changes', () => {
  const current = makeState();
  const next = {
    ...current,
    tabs: current.tabs.map((tab) => ({ ...tab })),
    downloads: [{ id: 'download-1', state: 'progressing' }]
  } as unknown as BrowserState;

  const merged = mergeBrowserState(current, next);

  assert.strictEqual(merged.tabs, current.tabs);
  assert.notStrictEqual(merged.downloads, current.downloads);
});

test('reuses unchanged settings and site privacy objects', () => {
  const current = makeState();
  const next = {
    ...current,
    settings: { ...current.settings, sidebarItems: { ...current.settings.sidebarItems }, toolbarItems: { ...current.settings.toolbarItems } },
    sitePrivacy: {
      ...current.sitePrivacy,
      permissions: { ...current.sitePrivacy.permissions },
      blockedTrackers: current.sitePrivacy.blockedTrackers.map((tracker) => ({ ...tracker }))
    }
  } as BrowserState;

  const merged = mergeBrowserState(current, next);

  assert.strictEqual(merged.settings, current.settings);
  assert.strictEqual(merged.sitePrivacy, current.sitePrivacy);
});

test('does not reuse a collection when one of its visible values changed', () => {
  const current = makeState();
  const next = {
    ...current,
    tabs: current.tabs.map((tab) => ({ ...tab, title: 'Updated title' }))
  };

  const merged = mergeBrowserState(current, next);

  assert.notStrictEqual(merged.tabs, current.tabs);
  assert.equal(merged.tabs[0].title, 'Updated title');
});

test('preserves unchanged tab objects when one tab changes', () => {
  const current = makeState();
  current.tabs.push({ ...current.tabs[0], id: 'tab-2', title: 'Second tab' });
  const next = {
    ...current,
    tabs: current.tabs.map((tab) => ({ ...tab, ...(tab.id === 'tab-1' ? { title: 'Updated title' } : {}) }))
  };

  const merged = mergeBrowserState(current, next);

  assert.notStrictEqual(merged.tabs, current.tabs);
  assert.notStrictEqual(merged.tabs[0], current.tabs[0]);
  assert.strictEqual(merged.tabs[1], current.tabs[1]);
});

test('preserves unchanged tab objects when the tab list shrinks', () => {
  const current = makeState();
  current.tabs.push({ ...current.tabs[0], id: 'tab-2', title: 'Second tab' });
  const next = { ...current, tabs: [{ ...current.tabs[1] }] };

  const merged = mergeBrowserState(current, next);

  assert.notStrictEqual(merged.tabs, current.tabs);
  assert.strictEqual(merged.tabs[0], current.tabs[1]);
});

test('preserves history when a partial state update omits it', () => {
  const current = makeState();
  const merged = mergeBrowserState(current, { version: '0.5.0-dev.2' });

  assert.strictEqual(merged.history, current.history);
  assert.equal(merged.version, '0.5.0-dev.2');
});
