import assert from 'node:assert/strict';
import test from 'node:test';
import type { BrowserState } from '../electron/preload';
import { isSameManagerPanelState } from './manager-panel-state.ts';

function createState(overrides: Partial<BrowserState> = {}): BrowserState {
  return {
    version: '0.5.0-dev.1',
    tabs: [],
    activeTabId: '',
    bookmarks: [{ id: 'b1', title: 'Example', url: 'https://example.com', createdAt: 1 }],
    startPageShortcuts: [],
    history: [{ id: 'h1', title: 'Example', url: 'https://example.com', visitedAt: 1 }],
    historyCount: 1,
    downloads: [{ id: 'd1' } as BrowserState['downloads'][number]],
    settings: { language: 'it' } as BrowserState['settings'],
    wallpaperUrl: null,
    extensions: [{ id: 'e1' } as BrowserState['extensions'][number]],
    adBlockReady: true,
    adBlockError: null,
    sitePrivacy: {} as BrowserState['sitePrivacy'],
    ...overrides
  } as BrowserState;
}

test('bookmarks view ignores unrelated downloads and tab events', () => {
  const state = createState();
  const next = createState({
    tabs: [{ id: 'tab-2' } as BrowserState['tabs'][number]],
    bookmarks: state.bookmarks,
    downloads: [{ id: 'd2' } as BrowserState['downloads'][number]]
  });
  assert.equal(isSameManagerPanelState('bookmarks', state, next), true);
});

test('history view refreshes when history count or newest entry changes', () => {
  const state = createState();
  assert.equal(isSameManagerPanelState('history', state, createState({ historyCount: 2 })), false);
  assert.equal(isSameManagerPanelState('history', state, createState({
    history: [{ id: 'h2', title: 'New', url: 'https://new.example', visitedAt: 2 }]
  })), false);
});

test('history view refreshes when visible history changes without changing count or newest id', () => {
  const state = createState();
  const next = createState({
    history: [{ ...state.history[0], title: 'Updated title' }]
  });
  assert.equal(isSameManagerPanelState('history', state, next), false);
});

test('downloads and extensions views track only their own collections', () => {
  const state = createState();
  assert.equal(isSameManagerPanelState('downloads', state, createState({ downloads: state.downloads })), true);
  assert.equal(isSameManagerPanelState('downloads', state, createState({ downloads: [] })), false);
  assert.equal(isSameManagerPanelState('extensions', state, createState({ extensions: state.extensions })), true);
  assert.equal(isSameManagerPanelState('extensions', state, createState({ extensions: [] })), false);
});

test('settings view updates for settings, wallpaper, version and ad blocker status', () => {
  const state = createState();
  const unchangedSettings = {
    settings: state.settings,
    wallpaperUrl: state.wallpaperUrl,
    version: state.version,
    adBlockReady: state.adBlockReady,
    adBlockError: state.adBlockError
  };
  assert.equal(isSameManagerPanelState('settings', state, createState({ ...unchangedSettings, downloads: [] })), true);
  assert.equal(isSameManagerPanelState('settings', state, createState({
    ...unchangedSettings,
    settings: { language: 'it', theme: 'light' } as BrowserState['settings']
  })), false);
  assert.equal(isSameManagerPanelState('settings', state, createState({ ...unchangedSettings, wallpaperUrl: 'file:///wallpaper.jpg' })), false);
  assert.equal(isSameManagerPanelState('settings', state, createState({ ...unchangedSettings, version: '0.5.0-dev.2' })), false);
  assert.equal(isSameManagerPanelState('settings', state, createState({ ...unchangedSettings, adBlockReady: false })), false);
});

test('every manager view updates when the interface language changes', () => {
  const state = createState();
  const next = createState({ settings: { language: 'en' } as BrowserState['settings'] });
  for (const panel of ['bookmarks', 'history', 'downloads', 'extensions', 'settings'] as const) {
    assert.equal(isSameManagerPanelState(panel, state, next), false);
  }
});
