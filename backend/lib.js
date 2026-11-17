'use strict';
const path = require('node:path');

const FORMATS = Object.freeze({
  mp4_1080p: { height: 1080, extension: 'mp4' },
  mp4_720p: { height: 720, extension: 'mp4' },
  mp4_480p: { height: 480, extension: 'mp4' },
  mp3_audio: { extension: 'mp3' },
});

function playlistIdFromUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const u = new URL(value);
    const host = u.hostname.toLowerCase();
    if (u.protocol !== 'https:' || !['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) return null;
    const id = u.searchParams.get('list');
    return id && /^[A-Za-z0-9_-]{10,64}$/.test(id) ? id : null;
  } catch { return null; }
}

function isVideoId(id) { return typeof id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(id); }

function safeName(text) {
  const cleaned = String(text || 'Playlist')
    .replace(/[\\/<>:"|?*\x00-\x1f]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 100);
  const finalName = cleaned.replace(/[. ]+$/g, '');
  if (!finalName || finalName === '.' || finalName === '..' || /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(finalName)) return 'Playlist';
  return finalName;
}

function selectFormat(preset) {
  if (!Object.hasOwn(FORMATS, preset)) throw new Error('Unsupported quality selection');
  if (preset === 'mp3_audio') return 'bestaudio/best';
  const h = FORMATS[preset].height;
  // Exact target (including separate video/audio) takes priority. Then the
  // highest available quality below the chosen ceiling, never above it.
  return [
    `bv[height=${h}][ext=mp4]+ba[ext=m4a]`,
    `bv[height=${h}]+ba`,
    `b[height=${h}][ext=mp4]`,
    `bv[height<=${h}]+ba`,
    `b[height<=${h}]`,
  ].join('/');
}

function videoArgs(videoId, preset, dir) {
  const isAudio = preset === 'mp3_audio';
  const template = path.join(dir, '%(title).140B [%(id)s].%(ext)s');
  const args = [
    '--ignore-config', '--no-playlist', '--no-warnings',
    '--js-runtimes', 'node',
    '--newline', '--windows-filenames', '--no-mtime',
    '--retries', '5', '--fragment-retries', '5',
    '--format', selectFormat(preset),
    '--output', template,
    '--print', 'after_move:FILE:%(filepath)s',
  ];
  if (isAudio) {
    args.push('--extract-audio', '--audio-format', 'mp3', '--audio-quality', '0');
  } else {
    // FFmpeg joins adaptive video and audio streams. If YouTube supplies a
    // different container, yt-dlp/FFmpeg converts it to MP4 when necessary.
    args.push('--merge-output-format', 'mp4', '--recode-video', 'mp4');
  }
  args.push(`https://www.youtube.com/watch?v=${videoId}`);
  return args;
}

function normalizePlaylist(raw, id) {
  if (!raw || !Array.isArray(raw.entries)) throw new Error('No playlist items were returned');
  const videos = raw.entries.filter(Boolean).map((entry, index) => ({
    videoId: entry.id || entry.url,
    title: String(entry.title || `Video ${index + 1}`).slice(0, 300),
    duration: typeof entry.duration === 'number' ? entry.duration : null,
    channel: String(entry.channel || entry.uploader || '').slice(0, 120),
  })).filter(v => isVideoId(v.videoId));
  return {
    id,
    title: String(raw.title || 'YouTube Playlist').slice(0, 200),
    channel: String(raw.channel || raw.uploader || '').slice(0, 120),
    totalVideos: videos.length,
    totalDuration: videos.every(v => v.duration != null) ? videos.reduce((s,v) => s + v.duration, 0) : null,
    videos,
  };
}

module.exports = { FORMATS, playlistIdFromUrl, isVideoId, safeName, selectFormat, videoArgs, normalizePlaylist };
