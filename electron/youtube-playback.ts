/**
 * YouTube serves the actual player stream from per-video googlevideo.com hosts.
 * Some filter lists occasionally classify these media segments as ad requests,
 * leaving the player black. Keep the exception restricted to YouTube pages and
 * the dedicated video-delivery path; scripts, API calls, images and trackers
 * continue through the normal blocker.
 */
export function shouldBypassAdBlockForYouTubeMedia(
  requestUrl: string,
  pageUrl: string,
  resourceType: string
): boolean {
  if (resourceType !== 'media') return false;

  try {
    const page = new URL(pageUrl);
    const request = new URL(requestUrl);
    const isYouTubePage = page.protocol === 'https:'
      && (page.hostname === 'youtube.com' || page.hostname.endsWith('.youtube.com'));
    const isGoogleVideoHost = request.protocol === 'https:'
      && (request.hostname === 'googlevideo.com' || request.hostname.endsWith('.googlevideo.com'));

    return isYouTubePage && isGoogleVideoHost && request.pathname === '/videoplayback';
  } catch {
    return false;
  }
}
