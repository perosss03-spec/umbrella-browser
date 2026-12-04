import assert from 'node:assert/strict';
import test from 'node:test';
import {
  sanitizePersistedBookmarks,
  sanitizePersistedExtensions,
  sanitizePersistedHistory,
  sanitizePersistedTabs
} from './database-validation.ts';

test('keeps valid bookmarks and history while dropping malformed or duplicate records', () => {
  assert.deepEqual(sanitizePersistedBookmarks([
    { id: 'b1', title: 'Saved', url: 'https://example.com', createdAt: 1 },
    { id: 'b1', title: 'Duplicate', url: 'https://duplicate.example', createdAt: 2 },
    { id: 'b2', title: 'Bad date', url: 'https://example.org', createdAt: 'yesterday' },
    null
  ]), [
    { id: 'b1', title: 'Saved', url: 'https://example.com', createdAt: 1 }
  ]);

  assert.deepEqual(sanitizePersistedHistory([
    { id: 'h1', title: 'Visited', url: 'https://example.com', visitedAt: 10 },
    { id: 'h2', title: '', url: 'https://example.org', visitedAt: 20 },
    { id: 'h3', title: 'Invalid', url: 'https://example.net', visitedAt: Number.NaN }
  ]), [
    { id: 'h1', title: 'Visited', url: 'https://example.com', visitedAt: 10 },
    { id: 'h2', title: '', url: 'https://example.org', visitedAt: 20 }
  ]);
});

test('sanitizes the last session and limits it to the most recent thirty tabs', () => {
  const tabs = Array.from({ length: 32 }, (_, index) => ({
    title: `Tab ${index}`,
    url: `https://example.com/${index}`
  }));
  tabs.push({ title: 123 as unknown as string, url: 'https://invalid.example' });

  const result = sanitizePersistedTabs(tabs);
  assert.equal(result.length, 30);
  assert.equal(result[0]?.title, 'Tab 2');
  assert.equal(result[29]?.title, 'Tab 31');
});

test('keeps structurally valid installed extensions and rejects malformed entries', () => {
  assert.deepEqual(sanitizePersistedExtensions([
    { id: 'extension-one', name: 'One', version: '1.0', path: 'C:/Extensions/one', enabled: true },
    { id: 'extension-one', name: 'Duplicate', version: '1.0', path: 'C:/Extensions/two', enabled: false },
    { id: 'extension-two', name: 'Two', version: '1.0', path: 'C:/Extensions/two', enabled: 'yes' },
    null
  ]), [
    { id: 'extension-one', name: 'One', version: '1.0', path: 'C:/Extensions/one', enabled: true }
  ]);
});
