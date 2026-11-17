const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { playlistIdFromUrl, safeName, selectFormat, videoArgs, normalizePlaylist } = require('../lib');

test('accepts ordinary playlist/watch URL but rejects arbitrary hosts and schemes', () => {
  assert.equal(playlistIdFromUrl('https://www.youtube.com/playlist?list=PL123456789012345'), 'PL123456789012345');
  assert.equal(playlistIdFromUrl('https://www.youtube.com/watch?v=abcdefghijk&list=PL123456789012345'), 'PL123456789012345');
  for (const invalid of ['https://evil.youtube.com/playlist?list=PL123456789012345', 'http://youtube.com/playlist?list=PL123456789012345', 'file:///playlist?list=PL123456789012345']) assert.equal(playlistIdFromUrl(invalid), null);
});
test('sanitizes names and prevents traversal/Windows reserved device names', () => {
  assert.equal(safeName('../../Bad\\Name:Video'), '.._.._Bad_Name_Video');
  assert.equal(safeName('CON'), 'Playlist');
  assert.equal(safeName('...'), 'Playlist');
  assert.ok(!safeName('folder/name').includes('/'));
});
test('video format selection includes separate video and audio before combined fallback', () => {
  for (const h of [1080,720,480]) {
    const selector = selectFormat(`mp4_${h}p`);
    assert.ok(selector.startsWith(`bv[height=${h}][ext=mp4]+ba[ext=m4a]/bv[height=${h}]+ba`));
    assert.ok(selector.includes(`height<=${h}`));
    assert.ok(selector.endsWith(`b[height<=${h}]`));
  }
  assert.equal(selectFormat('mp3_audio'), 'bestaudio/best');
  assert.throws(() => selectFormat('bestvideo+unknown'));
});
test('video args explicitly enable FFmpeg merging and MP3 conversion', () => {
  const video = videoArgs('abcdefghijk','mp4_1080p',path.resolve('tmp'));
  assert.ok(video.includes('--merge-output-format'));
  assert.ok(video.includes('--recode-video'));
  assert.ok(video.includes('node'));
  assert.ok(video.includes('after_move:FILE:%(filepath)s'));
  assert.ok(video.at(-1).includes('abcdefghijk'));
  const audio = videoArgs('abcdefghijk','mp3_audio',path.resolve('tmp'));
  assert.ok(audio.includes('--extract-audio'));
  assert.ok(audio.includes('mp3'));
  assert.ok(!audio.includes('--merge-output-format'));
});
test('flat playlist JSON handles unavailable and malformed entries', () => {
  const parsed = normalizePlaylist({ title:'T', entries:[null,{id:'abcdefghijk',title:'OK',duration:12},{id:'bad'}]}, 'PL123456789012345');
  assert.equal(parsed.totalVideos,1);
  assert.equal(parsed.totalDuration,12);
});
