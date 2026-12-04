import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldBypassAdBlockForYouTubeMedia } from './youtube-playback.ts';

const youtubePage = 'https://www.youtube.com/watch?v=video-id';
const videoStream = 'https://rr3---sn-a5mekn7l.googlevideo.com/videoplayback?itag=22';

test('allows YouTube video media segments so the player can render', () => {
  assert.equal(shouldBypassAdBlockForYouTubeMedia(videoStream, youtubePage, 'media'), true);
  assert.equal(shouldBypassAdBlockForYouTubeMedia(
    'https://googlevideo.com/videoplayback?itag=18',
    'https://m.youtube.com/watch?v=video-id',
    'media'
  ), true);
});

test('does not bypass scripts, API requests, images, or non-video paths', () => {
  assert.equal(shouldBypassAdBlockForYouTubeMedia(videoStream, youtubePage, 'script'), false);
  assert.equal(shouldBypassAdBlockForYouTubeMedia(videoStream, youtubePage, 'xhr'), false);
  assert.equal(shouldBypassAdBlockForYouTubeMedia(videoStream, youtubePage, 'image'), false);
  assert.equal(shouldBypassAdBlockForYouTubeMedia(
    'https://rr3.googlevideo.com/pagead/video',
    youtubePage,
    'media'
  ), false);
});

test('does not bypass matching media requests from non-YouTube pages', () => {
  assert.equal(shouldBypassAdBlockForYouTubeMedia(videoStream, 'https://example.com/', 'media'), false);
  assert.equal(shouldBypassAdBlockForYouTubeMedia(videoStream, 'https://youtube.com.example.org/', 'media'), false);
});

test('does not trust lookalike delivery hosts or non-HTTPS URLs', () => {
  assert.equal(shouldBypassAdBlockForYouTubeMedia(
    'https://googlevideo.com.attacker.example/videoplayback',
    youtubePage,
    'media'
  ), false);
  assert.equal(shouldBypassAdBlockForYouTubeMedia(
    'http://rr3.googlevideo.com/videoplayback',
    youtubePage,
    'media'
  ), false);
  assert.equal(shouldBypassAdBlockForYouTubeMedia('not a url', youtubePage, 'media'), false);
});
