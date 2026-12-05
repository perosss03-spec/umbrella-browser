const YOUTUBE_REQUEST_TYPES = new Set(['media', 'xhr']);

/**
 * YouTube obtains player metadata from /youtubei/v1/player and streams chunks
 * from googlevideo.com. The latter are often XHR/fetch requests (MSE), not
 * Chromium "media" requests. Keep this compatibility exception limited to
 * playback-critical endpoints and requests initiated by a YouTube document.
 */
export function shouldBypassAdBlockForYouTubePlayback(
  requestUrl: string,
  pageUrl: string,
  resourceType: string
): boolean {
  if (!YOUTUBE_REQUEST_TYPES.has(resourceType)) return false;

  try {
    const page = new URL(pageUrl);
    const request = new URL(requestUrl);
    const isYouTubePage = page.protocol === 'https:'
      && (page.hostname === 'youtube.com' || page.hostname.endsWith('.youtube.com'));
    if (!isYouTubePage || request.protocol !== 'https:') return false;

    const isGoogleVideoHost = request.hostname === 'googlevideo.com'
      || request.hostname.endsWith('.googlevideo.com');
    const isVideoChunk = isGoogleVideoHost && request.pathname === '/videoplayback';
    const isVideoManifest = isGoogleVideoHost && request.pathname.startsWith('/api/manifest/');
    const isYouTubePlayerApi = (
      request.hostname === 'youtube.com' || request.hostname.endsWith('.youtube.com')
    ) && request.pathname === '/youtubei/v1/player' && resourceType === 'xhr';

    return isVideoChunk || isVideoManifest || isYouTubePlayerApi;
  } catch {
    return false;
  }
}
