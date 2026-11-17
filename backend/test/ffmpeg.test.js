const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('FFmpeg creates a real 720p MP4 with a video AND an audio stream', { timeout: 15000 }, t => {
  if (spawnSync('ffmpeg', ['-version']).status !== 0 || spawnSync('ffprobe', ['-version']).status !== 0) {
    t.skip('FFmpeg/ffprobe not installed in test environment');
    return;
  }
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytld-ffmpeg-'));
  const file = path.join(temp,'test.mp4');
  try {
    const make = spawnSync('ffmpeg', [
      '-hide_banner','-loglevel','error',
      '-f','lavfi','-i','color=c=blue:s=1280x720:r=1:d=1',
      '-f','lavfi','-i','sine=frequency=440:duration=1',
      '-c:v','mpeg4','-q:v','5','-c:a','aac','-shortest','-y',file,
    ], { timeout: 9000, encoding:'utf8' });
    assert.equal(make.status,0,make.stderr);
    const probe = spawnSync('ffprobe', ['-v','error','-show_entries','stream=codec_type,width,height','-of','json',file], { encoding:'utf8' });
    assert.equal(probe.status,0,probe.stderr);
    const streams = JSON.parse(probe.stdout).streams;
    assert.ok(streams.some(s => s.codec_type === 'video' && s.width === 1280 && s.height === 720));
    assert.ok(streams.some(s => s.codec_type === 'audio'));
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
});
