const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const timeout = ms => new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out')), ms));
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

test('HTTP analysis -> job -> output verification -> pause/resume/cancel', { timeout: 20000 }, async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytld-test-'));
  const server = spawn(process.execPath, [path.resolve(__dirname,'../server.js')], {
    env: { ...process.env, DOWNLOAD_DIR: temp, YT_DLP_BIN: process.execPath,
      YT_DLP_PREFIX: path.resolve(__dirname,'mock-ytdlp.cjs'), PORT: '3001' },
    stdio:['ignore','pipe','pipe'],
  });
  let logs = '';
  server.stderr.on('data', d => { logs += d.toString(); });
  const base = 'http://127.0.0.1:3001';
  async function req(route, body) {
    const response = await fetch(base + route, body === undefined ? {} : {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)});
    return { status:response.status, value:await response.json() };
  }
  async function waitFor(fn, ms=7000) {
    const start = Date.now();
    while (Date.now() - start < ms) { const value = await fn(); if (value) return value; await pause(80); }
    throw new Error('Wait condition not met ' + logs);
  }
  try {
    await Promise.race([waitFor(async () => {try{return (await req('/health')).value.status === 'OK';}catch{return false;}},4000), timeout(5000)]);
    const page = await fetch(base + '/');
    assert.equal(page.status,200);
    assert.ok((await page.text()).includes('YT List Downloader'));
    const rejected = await req('/api/analyze', {url:'https://youtube.com.attacker.com/playlist?list=PL123456789012345'});
    assert.equal(rejected.status, 400);
    const parsed = await req('/api/analyze',{url:'https://www.youtube.com/playlist?list=PL123456789012345'});
    assert.equal(parsed.status,200);
    assert.equal(parsed.value.playlist.videos.length,3);
    const empty = await req('/api/jobs',{playlistTitle:'Good',videoIds:[],format:'mp4_1080p'});
    assert.equal(empty.status,400);
    const created = await req('/api/jobs',{playlistTitle:'Sample Playlist / Test',videoIds:['abcdefghijk','lmnopqrstuv'],format:'mp4_1080p'});
    assert.equal(created.status,202);
    const id = created.value.job.id;
    const conflict = await req('/api/jobs',{playlistTitle:'Other',videoIds:['abcdefghijk'],format:'mp4_720p'});
    assert.equal(conflict.status,409);
    const completed = await waitFor(async () => {
      const job = (await req(`/api/jobs/${id}`)).value.job;
      return job.status === 'completed' ? job : false;
    });
    assert.equal(completed.completed,2);
    assert.equal(completed.failed,0);
    assert.equal(completed.results.length,2);
    assert.ok(completed.results.every(r => fs.existsSync(r.file)));
    assert.ok(completed.results.every(r => r.file.includes('Sample Playlist _ Test')));
    const latest = await req('/api/jobs/latest');
    assert.equal(latest.value.job.id,id);

    const slowJob = await req('/api/jobs',{playlistTitle:'Slow',videoIds:['ZZZZZZZZZZZ','abcdefghijk'],format:'mp3_audio'});
    assert.equal(slowJob.status,202);
    const slowId = slowJob.value.job.id;
    await waitFor(async () => (await req(`/api/jobs/${slowId}`)).value.job.current);
    const paused = await req(`/api/jobs/${slowId}/pause`,{});
    assert.equal(paused.value.job.status,'paused');
    await waitFor(async () => (await req(`/api/jobs/${slowId}`)).value.job.completed === 1,5000);
    const hold = (await req(`/api/jobs/${slowId}`)).value.job;
    assert.equal(hold.status,'paused');
    await pause(250);
    assert.equal((await req(`/api/jobs/${slowId}`)).value.job.completed,1);
    await req(`/api/jobs/${slowId}/resume`,{});
    const finish = await waitFor(async () => {
      const j = (await req(`/api/jobs/${slowId}`)).value.job;
      return j.status === 'completed' ? j : null;
    });
    assert.equal(finish.completed,2);
    assert.ok(finish.results.every(r => r.file.endsWith('.mp3')));

    const toCancel = await req('/api/jobs',{playlistTitle:'Cancel',videoIds:['ZZZZZZZZZZZ','abcdefghijk'],format:'mp4_720p'});
    const cancelId = toCancel.value.job.id;
    await waitFor(async () => (await req(`/api/jobs/${cancelId}`)).value.job.current);
    const cancelResponse = await req(`/api/jobs/${cancelId}/cancel`,{});
    assert.equal(cancelResponse.value.job.status,'cancelled');
    await pause(300);
    assert.equal((await req(`/api/jobs/${cancelId}`)).value.job.completed,0);
  } finally {
    server.kill();
    fs.rmSync(temp,{recursive:true,force:true});
  }
});
