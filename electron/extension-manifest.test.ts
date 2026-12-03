import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { readExtensionManifest } from './extension-manifest.ts';

function withExtensionDirectory(run: (directory: string) => void) {
  const directory = mkdtempSync(join(tmpdir(), 'umbrella-extension-manifest-'));
  try {
    run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function writeManifest(directory: string, value: unknown) {
  writeFileSync(join(directory, 'manifest.json'), JSON.stringify(value), 'utf8');
}

test('reads Manifest V3 metadata and trims the extension name', () => {
  withExtensionDirectory((directory) => {
    writeManifest(directory, {
      manifest_version: 3,
      name: '  Test Extension  ',
      version: '1.2.3'
    });

    assert.deepEqual(readExtensionManifest(directory), {
      name: 'Test Extension',
      version: '1.2.3'
    });
  });
});

test('rejects a missing manifest and a manifest path that is not a file', () => {
  withExtensionDirectory((directory) => {
    assert.throws(
      () => readExtensionManifest(directory),
      { message: 'Nella cartella selezionata non è presente manifest.json.' }
    );

    mkdirSync(join(directory, 'manifest.json'));
    assert.throws(
      () => readExtensionManifest(directory),
      { message: 'Nella cartella selezionata non è presente manifest.json.' }
    );
  });
});

test('rejects unsupported manifest versions and invalid metadata', () => {
  withExtensionDirectory((directory) => {
    writeManifest(directory, { manifest_version: 2, name: 'Legacy', version: '1.0' });
    assert.throws(
      () => readExtensionManifest(directory),
      { message: 'Per questa versione sono accettate estensioni Manifest V3.' }
    );

    writeManifest(directory, { manifest_version: 3, name: '   ', version: '1.0' });
    assert.throws(
      () => readExtensionManifest(directory),
      { message: 'Il manifest dell’estensione non contiene nome e versione validi.' }
    );

    writeManifest(directory, { manifest_version: 3, name: 'Missing version' });
    assert.throws(
      () => readExtensionManifest(directory),
      { message: 'Il manifest dell’estensione non contiene nome e versione validi.' }
    );
  });
});

test('does not silently accept malformed JSON', () => {
  withExtensionDirectory((directory) => {
    writeFileSync(join(directory, 'manifest.json'), '{invalid json', 'utf8');
    assert.throws(() => readExtensionManifest(directory), SyntaxError);
  });
});
