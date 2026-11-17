#!/usr/bin/env node
// Test-only stand-in. Does not access YouTube or produce real media.
const fs = require('node:fs');
const path = require('node:path');
const argv = process.argv.slice(2);
if (argv.includes('--version')) { console.log('test-yt-dlp'); process.exit(0); }
if (argv.includes('--dump-single-json')) {
  console.log(JSON.stringify({ title:'Sample Playlist / Test', channel:'Sample Author', entries:[
    { id:'abcdefghijk', title:'First Video', duration:60 },
    { id:'lmnopqrstuv', title:'Second Video', duration:61 },
    { id:'ZZZZZZZZZZZ', title:'Long Video', duration:62 },
  ] }));
} else if (argv.includes('--output')) {
  const id = argv.at(-1).split('v=')[1];
  const template = argv[argv.indexOf('--output') + 1];
  const ext = argv.includes('--extract-audio') ? 'mp3' : 'mp4';
  const filename = template.replace('%(title).140B','Fake Video').replace('%(id)s',id).replace('%(ext)s',ext);
  let progress = 0;
  const timer = setInterval(() => {
    progress += 50;
    console.log(`[download] ${progress}% of test video`);
    if (progress >= 100) {
      clearInterval(timer);
      fs.mkdirSync(path.dirname(filename), { recursive:true });
      fs.writeFileSync(filename, 'TEST-ONLY-NOT-REAL-MEDIA');
      console.log('FILE:' + filename);
    }
  }, id === 'ZZZZZZZZZZZ' ? 900 : 60);
} else { process.stderr.write('Invalid mock command'); process.exitCode = 1; }
