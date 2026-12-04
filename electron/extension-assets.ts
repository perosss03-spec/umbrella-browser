import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';

type ExtensionIconManifest = {
  icons?: Record<string, string>;
  action?: { default_icon?: string | Record<string, string> };
  browser_action?: { default_icon?: string | Record<string, string> };
};

// Extension icons are immutable during normal browsing. Cache their Data URLs
// so unrelated tab/download events do not synchronously read and encode files
// again on Electron's main thread.
const iconDataUrlCache = new Map<string, string | undefined>();

export function clearExtensionIconDataUrlCache(extensionDirectory?: string) {
  if (extensionDirectory === undefined) {
    iconDataUrlCache.clear();
    return;
  }

  try {
    iconDataUrlCache.delete(realpathSync(extensionDirectory));
  } catch {
    iconDataUrlCache.delete(resolve(extensionDirectory));
  }
}

export function getExtensionIconDataUrl(extensionDirectory: string): string | undefined {
  try {
    const root = realpathSync(extensionDirectory);
    if (iconDataUrlCache.has(root)) return iconDataUrlCache.get(root);

    const manifestPath = join(root, 'manifest.json');
    if (!existsSync(manifestPath)) return undefined;

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as ExtensionIconManifest;
    const iconDefinitions = [manifest.action?.default_icon, manifest.browser_action?.default_icon, manifest.icons];
    const candidates = iconDefinitions.flatMap((definition) => {
      if (typeof definition === 'string') return [definition];
      if (!definition || typeof definition !== 'object') return [];
      return Object.entries(definition)
        .sort(([left], [right]) => Number(right) - Number(left))
        .map(([, iconPath]) => iconPath);
    });

    for (const candidate of candidates) {
      if (typeof candidate !== 'string' || isAbsolute(candidate)) continue;

      const requestedPath = resolve(root, candidate);
      if (!existsSync(requestedPath) || !statSync(requestedPath).isFile()) continue;

      const iconPath = realpathSync(requestedPath);
      const relativePath = relative(root, iconPath);
      if (!relativePath || relativePath === '..' || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) continue;

      const mimeType = ({ '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' } as Record<string, string>)[extname(iconPath).toLowerCase()];
      if (!mimeType || statSync(iconPath).size > 512 * 1024) continue;

      const dataUrl = `data:${mimeType};base64,${readFileSync(iconPath).toString('base64')}`;
      iconDataUrlCache.set(root, dataUrl);
      return dataUrl;
    }

    iconDataUrlCache.set(root, undefined);
  } catch (error) {
    console.warn('[Umbrella] Could not load an extension icon:', error);
  }

  return undefined;
}
