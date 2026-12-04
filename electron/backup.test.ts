import assert from 'node:assert/strict';
import test from 'node:test';
import { createBackup, isBackupFileSizeSupported, MAX_BACKUP_FILE_BYTES, mergeImportedSettings, mergeImportedStartPageShortcuts, parseBackup, sanitizeImportedBookmarks, sanitizeImportedHistory, serializeBackup } from './backup.ts';

// In the app these come from Electron safeStorage; here they only prove the
// format round-trips, so base64 is enough.
const encrypt = (plain: string) => Buffer.from(plain, 'utf8').toString('base64');
const decrypt = (payload: string) => Buffer.from(payload, 'base64').toString('utf8');

const contents = {
  settings: { theme: 'light', tabSuspendAfterMinutes: 15 },
  bookmarks: [{ id: 'b1', title: 'Esempio', url: 'https://example.com' }],
  history: [{ id: 'h1', url: 'https://example.com', visitedAt: 1 }],
  startPageShortcuts: [{ id: 's1', title: 'Esempio', url: 'https://example.com' }],
  vpnProfiles: [{ name: 'Proton NL', config: '[Interface]\nPrivateKey = test', meta: { country: 'NL' } }]
};

test('esporta e reimporta lo stesso contenuto', () => {
  const backup = createBackup(contents, 1234);
  const restored = parseBackup(serializeBackup(backup, encrypt), decrypt);
  assert.equal(restored.createdAt, 1234);
  assert.deepEqual(restored.bookmarks, contents.bookmarks);
  assert.deepEqual(restored.history, contents.history);
  assert.deepEqual(restored.vpnProfiles, contents.vpnProfiles);
  assert.deepEqual(restored.settings, contents.settings);
});

test('il file esportato non contiene i dati in chiaro', () => {
  const raw = serializeBackup(createBackup(contents), encrypt);
  assert.equal(raw.includes('example.com'), false);
  assert.equal(raw.includes('PrivateKey'), false);
});

test('rifiuta file che non sono backup Umbrella', () => {
  assert.throws(() => parseBackup('{"hello":true}', decrypt), /non è un backup/);
  assert.throws(() => parseBackup(JSON.stringify({ format: 'umbrella-backup', version: 99, encrypted: 'x' }), decrypt), /versione/);
  assert.throws(() => parseBackup(JSON.stringify({ format: 'umbrella-backup', version: 1 }), decrypt), /cifrati/);
});

test('scarta i profili VPN malformati', () => {
  const backup = createBackup({ ...contents, vpnProfiles: [{ name: 'ok', config: 'x', meta: {} }, { name: 'no' }] as never });
  const restored = parseBackup(serializeBackup(backup, encrypt), decrypt);
  assert.equal(restored.vpnProfiles.length, 1);
});

test('importa solo valori semplici già presenti nelle impostazioni', () => {
  const current = { theme: 'dark', tabSuspendAfterMinutes: 30, sitePermissions: {} as Record<string, boolean> };
  const merged = mergeImportedSettings(current, {
    theme: 'light',
    tabSuspendAfterMinutes: '60',
    sitePermissions: { 'https://evil.test': true },
    unknownKey: true
  });
  assert.equal(merged.theme, 'light');
  assert.equal(merged.tabSuspendAfterMinutes, 30);
  assert.deepEqual(merged.sitePermissions, {});
  assert.equal('unknownKey' in merged, false);
});


test('rejects a payload whose inner version does not match the envelope', () => {
  const payload = { ...createBackup(contents, 1234), version: 99 };
  const raw = JSON.stringify({
    format: 'umbrella-backup',
    version: 1,
    createdAt: 1234,
    encrypted: encrypt(JSON.stringify(payload))
  });
  assert.throws(() => parseBackup(raw, decrypt), /contenuto.*non è valido/i);
});

test('sanitizes imported bookmarks and history to valid HTTP(S) records', () => {
  const bookmarks = sanitizeImportedBookmarks([
    { id: 'b1', title: '  Safe  ', url: 'https://example.com', createdAt: 1 },
    { id: 'b2', title: 'Bad scheme', url: 'javascript:alert(1)', createdAt: 2 },
    { id: 'b3', title: 'Credentials', url: 'https://user:pass@example.com', createdAt: 3 },
    { id: 'b4', title: 'Missing timestamp', url: 'https://example.org' },
    { id: 'b1', title: 'Duplicate id', url: 'https://other.example', createdAt: 4 }
  ]);
  assert.deepEqual(bookmarks, [
    { id: 'b1', title: 'Safe', url: 'https://example.com/', createdAt: 1 }
  ]);

  const history = sanitizeImportedHistory([
    { id: 'h1', title: 'Site', url: 'https://example.com', visitedAt: 100 },
    { id: 'h2', title: 'Bad scheme', url: 'file:///secret.txt', visitedAt: 200 },
    { id: 'h3', title: 'Bad timestamp', url: 'https://example.org', visitedAt: Infinity }
  ]);
  assert.deepEqual(history, [
    { id: 'h1', title: 'Site', url: 'https://example.com/', visitedAt: 100 }
  ]);
});

test('merges imported shortcuts safely, deduplicates and keeps the four-item limit', () => {
  const current = [
    { id: 's1', title: 'One', url: 'https://one.example' },
    { id: 's2', title: 'Two', url: 'https://two.example' }
  ];
  const imported = [
    { id: 's2', title: 'Duplicate id', url: 'https://other.example' },
    { id: 's3', title: 'Three', url: 'https://three.example' },
    { id: 's4', title: 'Four', url: 'https://four.example' },
    { id: 's5', title: 'Five', url: 'https://five.example' },
    { id: 'bad', title: 'Unsafe', url: 'javascript:alert(1)' }
  ];
  assert.deepEqual(mergeImportedStartPageShortcuts(current, imported), [
    { id: 's1', title: 'One', url: 'https://one.example/' },
    { id: 's2', title: 'Two', url: 'https://two.example/' },
    { id: 's3', title: 'Three', url: 'https://three.example/' },
    { id: 's4', title: 'Four', url: 'https://four.example/' }
  ]);
});

test('enforces the documented 64 MB backup file limit', () => {
  assert.equal(isBackupFileSizeSupported(0), true);
  assert.equal(isBackupFileSizeSupported(MAX_BACKUP_FILE_BYTES), true);
  assert.equal(isBackupFileSizeSupported(MAX_BACKUP_FILE_BYTES + 1), false);
  assert.equal(isBackupFileSizeSupported(-1), false);
  assert.equal(isBackupFileSizeSupported(Number.POSITIVE_INFINITY), false);
  assert.throws(
    () => parseBackup('x'.repeat(MAX_BACKUP_FILE_BYTES + 1), decrypt),
    /supera il limite di 64 MB/
  );
});
