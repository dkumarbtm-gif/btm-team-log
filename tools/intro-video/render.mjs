// Plays the stage frame by frame and encodes the MP4 (with the voice-over when it exists) and the captions.
//   node render.mjs --at 2,9.5,20          stills into build/preview/ (and a contact sheet)
//   node render.mjs --out out/intro.mp4    the whole film   [--from 10 --to 30 --fps 30 --crf 23]
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { serve, launch, FFMPEG, BUILD, HERE, PORT } from './lib.mjs';
import { buildTimeline } from './timeline.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] ?? true); };
const tl = buildTimeline();
const fps = +arg('fps', 30);

function vtt() {
  const ts = (s) => { const ms = Math.round(s * 1000); const p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`; };
  const cues = [];
  for (const sc of tl.scenes) for (const s of sc.sentences) {
    const parts = s.text.length > 62 ? s.text.split(/(?<=[,:])\s+/) : [s.text];
    const total = parts.reduce((n, p) => n + p.length, 0);
    let at = s.start;
    for (const p of parts) { const d = s.dur * p.length / total; cues.push(`${ts(at)} --> ${ts(at + d)}\n${p}`); at += d; }
  }
  return 'WEBVTT\n\n' + cues.map((c, i) => `${i + 1}\n${c}`).join('\n\n') + '\n';
}

function voiceTrack() {
  const files = tl.scenes.flatMap((s) => s.sentences.filter((x) => x.file));
  if (!files.length) return null;
  const out = path.join(BUILD, 'vo.wav');
  const inputs = files.flatMap((s) => ['-i', path.join(BUILD, s.file)]);
  const chains = files.map((s, i) => `[${i}:a]aresample=44100,adelay=${Math.round(s.start * 1000)}|${Math.round(s.start * 1000)}[a${i}]`).join(';');
  const mix = files.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${files.length}:normalize=0:duration=longest,apad=whole_dur=${tl.total.toFixed(2)},atrim=0:${tl.total.toFixed(2)}[v]`;
  const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', `${chains};${mix}`, '-map', '[v]', '-ac', '1', out], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('voice mix failed');
  return out;
}

const server = await serve();
const browser = await launch({ args: ['--hide-scrollbars', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage();
page.on('response', (r) => { if (r.status() >= 400) console.error('http', r.status(), r.url()); });
page.on('pageerror', (e) => console.error('page error:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
await page.goto(`http://localhost:${PORT}/stage/index.html`);
await page.evaluate(() => window.load());

if (arg('at')) {
  const dir = path.join(BUILD, 'preview'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const times = String(arg('at')).split(',').map(Number);
  for (const t of times) { await page.evaluate((x) => window.seek(x), t); await page.screenshot({ path: path.join(dir, `t${t.toFixed(2).padStart(7, '0')}.png`) }); }
  const cols = +arg('cols', 3), rows = Math.ceil(times.length / cols);
  spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-pattern_type', 'glob', '-i', path.join(dir, 't*.png'), '-vf', `scale=640:-1,tile=${cols}x${rows}`, '-frames:v', '1', '-q:v', '3', path.join(BUILD, 'shots', 'preview-sheet.jpg')]);
  console.log('stills:', times.join(', '), '-> build/shots/preview-sheet.jpg');
} else {
  fs.mkdirSync(path.join(HERE, 'out'), { recursive: true });
  const out = path.resolve(HERE, arg('out', 'out/intro.mp4'));
  const from = +arg('from', 0), to = Math.min(+arg('to', tl.total), tl.total);
  fs.writeFileSync(path.join(HERE, 'out', 'captions.vtt'), vtt());
  const voice = from === 0 && to >= tl.total ? voiceTrack() : null;
  const args = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-'];
  if (voice) args.push('-i', voice);
  args.push('-c:v', 'libx264', '-preset', 'slow', '-crf', String(arg('crf', 24)), '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart');
  if (voice) args.push('-c:a', 'aac', '-b:a', '128k', '-shortest');
  args.push(out);
  const ff = spawn(FFMPEG, args, { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round((to - from) * fps), t0 = Date.now();
  for (let i = 0; i < n; i++) {
    const t = from + i / fps;
    await page.evaluate((x) => window.seek(x), t);
    const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 90 === 0) console.log(`frame ${i}/${n} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  console.log('wrote', out, (fs.statSync(out).size / 1e6).toFixed(1) + ' MB', voice ? 'with voice' : 'silent');
}
await browser.close();
server.close();
