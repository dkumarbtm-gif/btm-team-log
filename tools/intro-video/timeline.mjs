// Turns script.json into build/timeline.json: when every scene and sentence starts and how long it lasts.
// With a recorded voice (build/vo/<scene>-<n>.wav, one file per sentence) the real lengths are used; without
// one, lengths are estimated from the word count so a silent draft can still be made.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERE, BUILD } from './lib.mjs';

const GAP = 0.4;

export function wavSeconds(file) {
  const b = fs.readFileSync(file);
  let p = 12, rate = 24000 * 2;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4), size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') rate = b.readUInt32LE(p + 16);
    if (id === 'data') return Math.min(size, b.length - p - 8) / rate;
    p += 8 + size + (size % 2);
  }
  throw new Error('no data in ' + file);
}

export function buildTimeline() {
  const script = JSON.parse(fs.readFileSync(path.join(HERE, 'script.json'), 'utf8'));
  let t = 0, real = true;
  const scenes = script.scenes.map((sc) => {
    let rel = sc.lead;
    const sentences = sc.sentences.map((s, i) => {
      const f = path.join(BUILD, 'vo', `${sc.id}-${i}.wav`);
      let dur;
      if (fs.existsSync(f)) dur = wavSeconds(f);
      else { real = false; dur = s.text.split(/\s+/).length / 2.55 + 0.25; }
      const out = { ...s, rel, dur, file: fs.existsSync(f) ? `vo/${sc.id}-${i}.wav` : null };
      rel += dur + GAP;
      return out;
    });
    const dur = rel - GAP + sc.tail;
    const scene = { id: sc.id, kind: sc.kind, start: t, dur, sentences: sentences.map((s) => ({ ...s, start: t + s.rel })) };
    t += dur;
    return scene;
  });
  const tl = { total: t, realVoice: real, scenes };
  fs.mkdirSync(BUILD, { recursive: true });
  fs.writeFileSync(path.join(BUILD, 'timeline.json'), JSON.stringify(tl, null, 1));
  return tl;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tl = buildTimeline();
  console.log(`total ${tl.total.toFixed(1)}s, voice ${tl.realVoice ? 'recorded' : 'estimated'}`);
  tl.scenes.forEach((s) => console.log(s.id.padEnd(10), s.start.toFixed(1).padStart(6), s.dur.toFixed(1).padStart(5)));
}
