import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { clearExtensionIconDataUrlCache, getExtensionIconDataUrl } from './extension-assets.ts';

function withExtensionDirectory(run: (directory: string, parent: string) => void) {
  const parent = mkdtempSync(join(tmpdir(), 'umbrella-extension-assets-'));
  const directory = join(parent, 'extension');
  mkdirSync(directory);
  try {
    run(directory, parent);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}

function writeManifest(directory: string, value: unknown) {
  writeFileSync(join(directory, 'manifest.json'), JSON.stringify(value), 'utf8');
}

test('prefers the action icon and returns a correctly typed data URL', () => {
  withExtensionDirectory((directory) => {
    const actionIcon = Buffer.from('action icon');
    writeFileSync(join(directory, 'action.png'), actionIcon);
    writeFileSync(join(directory, 'browser-action.jpg'), 'browser action');
    writeFileSync(join(directory, 'general.webp'), 'general icon');
    writeManifest(directory, {
      action: { default_icon: 'action.png' },
      browser_action: { default_icon: 'browser-action.jpg' },
      icons: { '128': 'general.webp' }
    });

    assert.equal(
      getExtensionIconDataUrl(directory),
      `data:image/png;base64,${actionIcon.toString('base64')}`
    );
  });
});

test('selects the largest numeric icon size first', () => {
  withExtensionDirectory((directory) => {
    writeFileSync(join(directory, 'icon-16.png'), 'small');
    const largeIcon = Buffer.from('large webp');
    writeFileSync(join(directory, 'icon-128.webp'), largeIcon);
    writeManifest(directory, {
      icons: {
        '16': 'icon-16.png',
        '128': 'icon-128.webp'
      }
    });

    assert.equal(
      getExtensionIconDataUrl(directory),
      `data:image/webp;base64,${largeIcon.toString('base64')}`
    );
  });
});

test('rejects absolute and parent-directory paths outside the extension folder', () => {
  withExtensionDirectory((directory, parent) => {
    const outsidePath = join(parent, 'outside.png');
    writeFileSync(outsidePath, 'outside icon');
    writeManifest(directory, {
      icons: {
        '128': '../outside.png',
        '64': outsidePath
      }
    });

    assert.equal(getExtensionIconDataUrl(directory), undefined);
  });
});

test('ignores unsupported file types and icons larger than 512 KiB', () => {
  withExtensionDirectory((directory) => {
    writeFileSync(join(directory, 'unsupported.gif'), 'gif');
    writeFileSync(join(directory, 'too-large.png'), Buffer.alloc(512 * 1024 + 1));
    writeManifest(directory, {
      icons: {
        '128': 'unsupported.gif',
        '64': 'too-large.png'
      }
    });

    assert.equal(getExtensionIconDataUrl(directory), undefined);
  });
});


test('caches extension icons until the owning extension is invalidated', () => {
  withExtensionDirectory((directory) => {
    writeFileSync(join(directory, 'icon.png'), 'first icon');
    writeManifest(directory, { icons: { '128': 'icon.png' } });

    const first = getExtensionIconDataUrl(directory);
    writeFileSync(join(directory, 'icon.png'), 'updated icon');

    assert.equal(getExtensionIconDataUrl(directory), first);
    clearExtensionIconDataUrlCache(directory);
    assert.equal(
      getExtensionIconDataUrl(directory),
      `data:image/png;base64,${Buffer.from('updated icon').toString('base64')}`
    );
  });
});

test('returns undefined when there is no manifest or no usable icon', () => {
  withExtensionDirectory((directory) => {
    assert.equal(getExtensionIconDataUrl(directory), undefined);

    writeManifest(directory, { name: 'No icons', version: '1.0' });
    assert.equal(getExtensionIconDataUrl(directory), undefined);
  });
});
