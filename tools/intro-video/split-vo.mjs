// Splits each scene's voice-over recording (build/vo-src/<scene>.mp3) into one WAV per sentence
// (build/vo/<scene>-<n>.wav), cutting in the pauses between sentences and trimming the silence at each end.
//   node split-vo.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { FFMPEG, BUILD, HERE } from './lib.mjs';

const script = JSON.parse(fs.readFileSync(path.join(HERE, 'script.json'), 'utf8'));
fs.mkdirSync(path.join(BUILD, 'vo'), { recursive: true });
let bad = 0;
for (const sc of script.scenes) {
  const src = path.join(BUILD, 'vo-src', `${sc.id}.mp3`);
  const n = sc.sentences.length;
  const each = sc.sentences.map((_, i) => path.join(BUILD, 'vo-src', `${sc.id}-${i}.mp3`));
  if (each.every((f) => fs.existsSync(f))) { // one recording per sentence: only trim the silence at both ends
    const lens = each.map((f, i) => {
      const out = path.join(BUILD, 'vo', `${sc.id}-${i}.wav`);
      const trim = 'silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0.06,areverse';
      if (spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', f, '-af', trim, '-ar', '44100', '-ac', '1', out]).status !== 0) { console.error('ffmpeg failed', sc.id, i); bad++; }
      return (fs.readFileSync(out).length - 44) / (44100 * 2);
    });
    console.log(sc.id.padEnd(10), lens.map((l) => l.toFixed(2) + 's').join('  '), '(one file per sentence)');
    continue;
  }
  const probe = spawnSync(FFMPEG, ['-hide_banner', '-i', src, '-af', 'silencedetect=noise=-36dB:d=0.22', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const total = +/Duration: (\d+):(\d+):([\d.]+)/.exec(probe).slice(1).reduce((a, v, i) => a + (+v) * [3600, 60, 1][i], 0).toFixed(3);
  const sil = [...probe.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)].map((m) => ({ s: +m[1], e: +m[2], d: +m[3] }));
  // pauses inside the recording, not the lead-in or tail
  const inner = sil.filter((x) => x.s > 0.3 && x.e < total - 0.1);
  const cuts = n === 1 ? [] : inner.sort((a, b) => b.d - a.d).slice(0, n - 1).sort((a, b) => a.s - b.s);
  if (cuts.length !== n - 1) { console.error(`${sc.id}: found ${cuts.length} pauses, need ${n - 1}`); bad++; continue; }
  const edges = [0, ...cuts.map((c) => (c.s + c.e) / 2), total];
  const lens = [];
  for (let i = 0; i < n; i++) {
    const out = path.join(BUILD, 'vo', `${sc.id}-${i}.wav`);
    const trim = 'silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0.06,areverse';
    const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-ss', String(edges[i]), '-to', String(edges[i + 1]), '-i', src, '-af', trim, '-ar', '44100', '-ac', '1', out]);
    if (r.status !== 0) { console.error('ffmpeg failed', sc.id, i); bad++; }
    const b = fs.readFileSync(out); lens.push(((b.length - 44) / (44100 * 2)));
  }
  const chars = sc.sentences.map((s) => s.text.length), tc = chars.reduce((a, b) => a + b, 0), tl = lens.reduce((a, b) => a + b, 0);
  console.log(sc.id.padEnd(10), lens.map((l, i) => `${l.toFixed(2)}s (${(100 * l / tl).toFixed(0)}% vs ${(100 * chars[i] / tc).toFixed(0)}% of text)`).join('  '));
}
process.exit(bad ? 1 : 0);
