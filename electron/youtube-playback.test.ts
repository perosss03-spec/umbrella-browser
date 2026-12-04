import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldBypassAdBlockForYouTubePlayback } from './youtube-playback.ts';

const youtubePage = 'https://www.youtube.com/watch?v=video-id';
const videoStream = 'https://rr3---sn-a5mekn7l.googlevideo.com/videoplayback?itag=22';

test('allows video chunks delivered over media and XHR/fetch requests', () => {
  assert.equal(shouldBypassAdBlockForYouTubePlayback(videoStream, youtubePage, 'media'), true);
  assert.equal(shouldBypassAdBlockForYouTubePlayback(videoStream, youtubePage, 'xhr'), true);
  assert.equal(shouldBypassAdBlockForYouTubePlayback(
    'https://googlevideo.com/videoplayback?itag=18',
    'https://m.youtube.com/watch?v=video-id',
    'xhr'
  ), true);
});

test('allows the YouTube player API and video manifest endpoints', () => {
  assert.equal(shouldBypassAdBlockForYouTubePlayback(
    'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
    youtubePage,
    'xhr'
  ), true);
  assert.equal(shouldBypassAdBlockForYouTubePlayback(
    'https://manifest.googlevideo.com/api/manifest/hls_variant/abc',
    youtubePage,
    'xhr'
  ), true);
});

test('does not bypass scripts, API calls unrelated to playback, images, or pings', () => {
  assert.equal(shouldBypassAdBlockForYouTubePlayback(videoStream, youtubePage, 'script'), false);
  assert.equal(shouldBypassAdBlockForYouTubePlayback(videoStream, youtubePage, 'image'), false);
  assert.equal(shouldBypassAdBlockForYouTubePlayback(
    'https://www.youtube.com/youtubei/v1/next',
    youtubePage,
    'xhr'
  ), false);
  assert.equal(shouldBypassAdBlockForYouTubePlayback(
    'https://www.youtube.com/youtubei/v1/player',
    youtubePage,
    'ping'
  ), false);
  assert.equal(shouldBypassAdBlockForYouTubePlayback(
    'https://rr3.googlevideo.com/pagead/video',
    youtubePage,
    'media'
  ), false);
});

test('does not bypass playback-shaped requests initiated by non-YouTube pages', () => {
  assert.equal(shouldBypassAdBlockForYouTubePlayback(videoStream, 'https://example.com/', 'xhr'), false);
  assert.equal(shouldBypassAdBlockForYouTubePlayback(
    'https://www.youtube.com/youtubei/v1/player',
    'https://youtube.com.example.org/',
    'xhr'
  ), false);
});

test('does not trust lookalike delivery hosts or non-HTTPS URLs', () => {
  assert.equal(shouldBypassAdBlockForYouTubePlayback(
    'https://googlevideo.com.attacker.example/videoplayback',
    youtubePage,
    'xhr'
  ), false);
  assert.equal(shouldBypassAdBlockForYouTubePlayback(
    'http://rr3.googlevideo.com/videoplayback',
    youtubePage,
    'xhr'
  ), false);
  assert.equal(shouldBypassAdBlockForYouTubePlayback('not a url', youtubePage, 'xhr'), false);
});
