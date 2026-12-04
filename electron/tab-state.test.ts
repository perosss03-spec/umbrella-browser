import assert from 'node:assert/strict';
import test from 'node:test';
import { hasTabPatchChanged } from './tab-state.ts';

type TestTab = {
  title: string;
  loading: boolean;
  faviconUrl: string | null;
};

const tab = (overrides: Partial<TestTab> = {}): TestTab => ({
  title: 'Example',
  loading: false,
  faviconUrl: null,
  ...overrides
});

test('does not report changes for empty or identical patches', () => {
  const current = tab();
  assert.equal(hasTabPatchChanged(current, {}), false);
  assert.equal(hasTabPatchChanged(current, {
    title: 'Example',
    loading: false,
    faviconUrl: null
  }), false);
});

test('detects a changed field in a patch that also contains unchanged fields', () => {
  const current = tab();
  assert.equal(hasTabPatchChanged(current, {
    title: 'Updated title',
    loading: false
  }), true);
});

test('detects changes between null and a concrete value', () => {
  assert.equal(hasTabPatchChanged(tab(), { faviconUrl: 'https://example.com/favicon.ico' }), true);
  assert.equal(hasTabPatchChanged(tab({ faviconUrl: 'https://example.com/favicon.ico' }), { faviconUrl: null }), true);
});
