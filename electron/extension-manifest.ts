import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export type ExtensionManifestInfo = {
  name: string;
  version: string;
};

export function readExtensionManifest(extensionDirectory: string): ExtensionManifestInfo {
  const manifestPath = join(extensionDirectory, 'manifest.json');
  if (!existsSync(manifestPath) || !statSync(manifestPath).isFile()) {
    throw new Error('Nella cartella selezionata non è presente manifest.json.');
  }

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    name?: unknown;
    version?: unknown;
    manifest_version?: unknown;
  };

  if (manifest.manifest_version !== 3) {
    throw new Error('Per questa versione sono accettate estensioni Manifest V3.');
  }

  if (typeof manifest.name !== 'string' || !manifest.name.trim() || typeof manifest.version !== 'string') {
    throw new Error('Il manifest dell’estensione non contiene nome e versione validi.');
  }

  return { name: manifest.name.trim(), version: manifest.version };
}
