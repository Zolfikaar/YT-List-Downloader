'use strict';
const express = require('express');
const cors = require('cors');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {
  FORMATS, playlistIdFromUrl, isVideoId, safeName, videoArgs, normalizePlaylist,
} = require('./lib');

const PORT = Number(process.env.PORT || 3001);
const HOST = '127.0.0.1'; // Never expose a local machine's file-control API on the LAN.
const downloadRoot = process.env.DOWNLOAD_DIR || path.join(os.homedir(), 'Downloads', 'YouTube Downloads');
const YTDLP_CMD = process.env.YT_DLP_BIN || process.env.PYTHON_CMD || (process.platform === 'win32' ? 'python' : 'python3');
const YTDLP_PREFIX = process.env.YT_DLP_PREFIX ? [process.env.YT_DLP_PREFIX] : process.env.YT_DLP_BIN ? [] : ['-m', 'yt_dlp'];
const MAX_ENTRIES = 2000;
const jobs = new Map();
let mostRecentJobId = null;
let activeJobId = null;

function allowedOrigin(origin) {
  if (!origin) return true;
  return origin.startsWith('chrome-extension://') || origin === `http://127.0.0.1:${PORT}` || origin === `http://localhost:${PORT}`;
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => allowedOrigin(req.get('Origin')) ? next() : res.status(403).json({ error: 'Origin is not allowed' }));
  app.use(cors({ origin: (origin, cb) => cb(null, allowedOrigin(origin)), methods: ['GET', 'POST'] }));
  app.use(express.json({ limit: '64kb' }));
  app.get('/', (_req, res) => res.sendFile(path.join(__dirname, '..', 'index.html')));
  app.get('/popup.js', (_req, res) => res.sendFile(path.join(__dirname, '..', 'popup.js')));
  app.get('/popup.css', (_req, res) => res.sendFile(path.join(__dirname, '..', 'popup.css')));
  app.use('/icons', express.static(path.join(__dirname, '..', 'icons'), { index: false }));

  app.get('/health', async (_req, res) => {
    const [ytDlp, ffmpeg, node] = await Promise.all([
      probe(YTDLP_CMD, [...YTDLP_PREFIX, '--version']),
      probe(process.env.FFMPEG_BIN || 'ffmpeg', ['-version']),
      Promise.resolve({ available: Number(process.versions.node.split('.')[0]) >= 22, version: process.version }),
    ]);
    res.json({ status: ytDlp.available && ffmpeg.available && node.available ? 'OK' : 'MISSING_DEPENDENCIES',
      tools: { ytDlp, ffmpeg, node }, downloadRoot });
  });

  app.post('/api/analyze', async (req, res) => {
    const id = playlistIdFromUrl(req.body?.url);
    if (!id) return res.status(400).json({ error: 'Enter a valid HTTPS YouTube playlist URL with a list ID.' });
    try {
      const url = `https://www.youtube.com/playlist?list=${id}`;
      const stdout = await runCapture(YTDLP_CMD, [...YTDLP_PREFIX, '--ignore-config', '--js-runtimes', 'node', '--flat-playlist', '--dump-single-json', '--skip-download', '--no-warnings', url], 180000);
      const result = normalizePlaylist(JSON.parse(stdout), id);
      if (!result.videos.length) return res.status(422).json({ error: 'No accessible videos were found. Private or deleted videos may not appear.' });
      if (result.videos.length > MAX_ENTRIES) return res.status(422).json({ error: `Playlist exceeds the ${MAX_ENTRIES} video limit.` });
      res.json({ success: true, playlist: result });
    } catch (err) { res.status(502).json({ error: friendlyError(err) }); }
  });

  app.post('/api/jobs', (req, res) => {
    const { playlistTitle, videoIds, format } = req.body || {};
    if (!Object.hasOwn(FORMATS, format) || !Array.isArray(videoIds) || !videoIds.length || videoIds.length > MAX_ENTRIES || !videoIds.every(isVideoId)) {
      return res.status(400).json({ error: 'Invalid video list or download format.' });
    }
    if (typeof playlistTitle !== 'string' || playlistTitle.length > 300) return res.status(400).json({ error: 'Invalid playlist name.' });
    if (activeJobId && ['running', 'paused', 'queued'].includes(jobs.get(activeJobId)?.status)) {
      return res.status(409).json({ error: 'A download job is already active. Finish or cancel it first.' });
    }
    const job = {
      id: require('node:crypto').randomUUID(),
      playlistTitle: safeName(playlistTitle), videoIds: [...new Set(videoIds)], format,
      status: 'queued', completed: 0, failed: 0, processed: 0, current: null,
      percent: 0, results: [], createdAt: new Date().toISOString(),
      cancelRequested: false, pauseRequested: false, child: null,
    };
    jobs.set(job.id, job);
    mostRecentJobId = job.id;
    activeJobId = job.id;
    setImmediate(() => processJob(job).catch(e => {
      job.status = 'failed'; job.results.push({ error: friendlyError(e) });
      if (activeJobId === job.id) activeJobId = null;
    }));
    res.status(202).json({ success: true, job: publicJob(job) });
  });

  app.get('/api/jobs/latest', (_req, res) => {
    const job = mostRecentJobId && jobs.get(mostRecentJobId);
    res.json({ job: job ? publicJob(job) : null });
  });

  app.get('/api/jobs/:id', (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found.' });
    res.json({ job: publicJob(job) });
  });

  app.post('/api/jobs/:id/:action', (req, res, next) => {
    const { id, action } = req.params;
    if (!['pause', 'resume', 'cancel'].includes(action)) return next();
    const job = jobs.get(id);
    if (!job) return res.status(404).json({ error: 'Job not found.' });
    if (action === 'pause' && ['running', 'queued'].includes(job.status)) {
      job.pauseRequested = true;
      job.status = 'paused'; // Currently running video is allowed to finish.
    } else if (action === 'resume' && job.status === 'paused') {
      job.pauseRequested = false;
      job.status = 'running';
    } else if (action === 'cancel' && ['queued', 'paused', 'running'].includes(job.status)) {
      job.cancelRequested = true;
      job.pauseRequested = false;
      job.status = 'cancelled';
      if (job.child) stopChild(job.child);
    }
    res.json({ job: publicJob(job) });
  });

  app.post('/api/jobs/:id/open-folder', (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found.' });
    const dir = path.join(downloadRoot, job.playlistTitle);
    if (!fs.existsSync(dir)) return res.status(404).json({ error: 'Download folder does not exist yet.' });
    const command = process.platform === 'win32' ? 'explorer' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    try {
      const proc = spawn(command, [dir], { detached: true, stdio: 'ignore' });
      proc.on('error', err => console.error('Folder opening error:', err.message));
      proc.unref();
      res.json({ success: true, folder: dir });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  app.use((err, _req, res, _next) => res.status(400).json({ error: err.message || 'Bad request' }));
  return app;
}

function publicJob(job) {
  return {
    id: job.id, playlistTitle: job.playlistTitle, format: job.format,
    status: job.status, total: job.videoIds.length, completed: job.completed,
    failed: job.failed, processed: job.processed, current: job.current,
    percent: job.percent, results: job.results, createdAt: job.createdAt,
  };
}

async function processJob(job) {
  const folder = path.join(downloadRoot, job.playlistTitle);
  fs.mkdirSync(folder, { recursive: true });
  job.status = job.pauseRequested ? 'paused' : 'running';
  try {
    for (const id of job.videoIds) {
      while (job.pauseRequested && !job.cancelRequested) await delay(200);
      if (job.cancelRequested) break;
      job.status = 'running';
      job.current = { videoId: id, percent: 0 };
      job.percent = 0;
      try {
        const filepath = await downloadOne(job, id, folder);
        if (job.cancelRequested) break;
        job.completed++;
        job.results.push({ videoId: id, status: 'completed', file: filepath });
      } catch (err) {
        if (job.cancelRequested) break;
        job.failed++;
        job.results.push({ videoId: id, status: 'failed', error: friendlyError(err) });
      }
      job.processed++;
      job.current = null;
      job.percent = 0;
    }
    if (!job.cancelRequested) job.status = job.failed > 0 ? 'completed_with_errors' : 'completed';
  } finally {
    job.current = null;
    job.child = null;
    if (activeJobId === job.id) activeJobId = null;
  }
}

function downloadOne(job, id, folder) {
  return new Promise((resolve, reject) => {
    const proc = spawn(YTDLP_CMD, [...YTDLP_PREFIX, ...videoArgs(id, job.format, folder)], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    job.child = proc;
    let output = '', errors = '', filepath = null;
    const receiveLine = (line) => {
      const fileMarker = line.indexOf('FILE:');
      if (fileMarker >= 0) filepath = line.slice(fileMarker + 5).trim();
      const m = line.match(/(?:PROGRESS:|\[download\]\s+)(\d+(?:\.\d+)?)%/);
      if (m && job.current) job.current.percent = Math.min(100, Number(m[1]));
    };
    proc.stdout.setEncoding('utf8');
    proc.stderr.setEncoding('utf8');
    proc.stdout.on('data', data => {
      output += data;
      let idx;
      while ((idx = output.indexOf('\n')) !== -1) { receiveLine(output.slice(0, idx)); output = output.slice(idx + 1); }
      if (output.length > 10000) output = output.slice(-10000);
    });
    proc.stderr.on('data', data => { errors = (errors + data).slice(-4000); });
    proc.on('error', reject);
    proc.on('close', code => {
      if (job.child === proc) job.child = null;
      if (output) receiveLine(output);
      if (job.cancelRequested) return reject(new Error('Cancelled'));
      if (code !== 0) return reject(new Error(errors.trim() || `yt-dlp exited with code ${code}`));
      // after_move:filepath can be inconsistent across yt-dlp versions.
      // Only accept a file that really exists and belongs to this video ID.
      const verified = filepath && fs.existsSync(filepath) ? filepath : findOutput(folder, id, job.format);
      if (!verified) return reject(new Error('yt-dlp did not produce a verified output file. ' + errors.slice(-600)));
      resolve(verified);
    });
  });
}

function findOutput(folder, videoId, format) {
  const extension = format === 'mp3_audio' ? '.mp3' : '.mp4';
  try {
    const suffix = `[${videoId}]${extension}`;
    const files = fs.readdirSync(folder).filter(name => name.endsWith(suffix));
    if (!files.length) return null;
    return path.join(folder, files.sort()[0]);
  } catch { return null; }
}

function runCapture(command, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', resolved = false;
    const timeout = setTimeout(() => { stopChild(child); reject(new Error('The operation timed out.')); }, timeoutMs);
    function finish(err, value) { if (!resolved) { resolved = true; clearTimeout(timeout); err ? reject(err) : resolve(value); } }
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stdout.on('data', d => { stdout += d; if (stdout.length > 16_000_000) { stopChild(child); finish(new Error('Playlist response too large.')); } });
    child.stderr.on('data', d => { stderr = (stderr + d).slice(-4000); });
    child.on('error', finish);
    child.on('close', code => finish(code === 0 ? null : new Error(stderr || `yt-dlp exited with code ${code}`), stdout));
  });
}

function probe(command, args) {
  return new Promise(resolve => {
    let settled = false;
    try {
      const child = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      let text = '';
      const timeout = setTimeout(() => { stopChild(child); done(false, 'Timed out'); }, 6000);
      function done(available, version) { if (!settled) { settled = true; clearTimeout(timeout); resolve({ available, version }); } }
      child.stdout.on('data', d => text += d.toString());
      child.on('error', err => done(false, err.message));
      child.on('close', code => done(code === 0, text.split('\n')[0].trim().slice(0, 160)));
    } catch (err) { if (!settled) resolve({ available: false, version: err.message }); }
  });
}

function stopChild(child) {
  if (!child?.pid) return;
  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
    killer.on('error', () => child.kill());
  } else child.kill('SIGTERM');
}

function friendlyError(err) {
  const message = String(err?.message || err || 'Unknown error');
  if (err?.code === 'ENOENT') return 'yt-dlp or Python executable not found. Check installation and PATH.';
  if (/ffmpeg.*not found|ffprobe.*not found/i.test(message)) return 'FFmpeg is missing. Install it and ensure it is on PATH.';
  if (/Sign in to confirm|not a bot|HTTP Error 403|PO Token/i.test(message)) return 'YouTube refused this request. Update yt-dlp and check the video accessibility. ' + message.slice(-350);
  return message.slice(-650);
}
function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

if (require.main === module) {
  createApp().listen(PORT, HOST, () => {
    console.log(`YT List Downloader: http://${HOST}:${PORT}`);
    console.log(`Downloads: ${downloadRoot}`);
  });
}
module.exports = { createApp, publicJob, runCapture, friendlyError };
