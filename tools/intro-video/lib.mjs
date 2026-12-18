// Shared helpers: a small static server, Chrome with the sample team, a visible cursor, and a screen
// recorder built on Chrome's screencast (crisp JPEG frames with real timestamps -> constant-rate mp4).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
import { buildState } from './sample-data.mjs';

const require = createRequire(import.meta.url);
export const HERE = import.meta.dirname;
export const ROOT = path.resolve(HERE, '../..');
export const BUILD = path.join(HERE, 'build');
export const FFMPEG = require('@ffmpeg-installer/ffmpeg').path;
export const PORT = 5199;
export const APP = `http://localhost:${PORT}/btm-team-log/`;
export const W = 1440, H = 810; // the app is recorded as a 1440 x 810 browser window at 2x

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.vtt': 'text/vtt' };

/** Serves the built app under /btm-team-log/, the stage under /stage/ and generated files under /build/. */
export function serve(port = PORT) {
  const roots = [['/btm-team-log/', path.join(ROOT, 'dist')], ['/stage/', path.join(HERE, 'stage')], ['/build/', BUILD], ['/fonts/', path.join(ROOT, 'public/fonts')], ['/brand/', path.join(ROOT, 'public/brand')]];
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    const hit = roots.find(([p]) => url.startsWith(p));
    if (!hit) { res.writeHead(404); return res.end('not found'); }
    let file = path.join(hit[1], url.slice(hit[0].length));
    if (!file.startsWith(hit[1])) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
    const stat = fs.statSync(file);
    const type = MIME[path.extname(file)] || 'application/octet-stream';
    const range = req.headers.range;
    if (range) { // video seeking needs byte ranges
      const [a, b] = range.replace('bytes=', '').split('-');
      const start = parseInt(a, 10), end = b ? parseInt(b, 10) : stat.size - 1;
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}

export function launch(opts = {}) {
  return chromium.launch({ channel: 'chrome', headless: true, args: ['--force-device-scale-factor=2', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required'], ...opts });
}

const CURSOR_JS = `
(() => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="44" height="44" style="filter:drop-shadow(0 3px 5px rgba(20,20,40,.35))"><circle cx="7" cy="7" r="5" fill="#6d5cff" stroke="#fff" stroke-width="2"/><path d="M10 10l11 4-5 1.6L14.4 21z" fill="#14141b" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  const mount = () => {
    if (document.getElementById('__cursor')) return;
    const c = document.createElement('div');
    c.id = '__cursor';
    c.style.cssText = 'position:fixed;left:0;top:0;width:44px;height:44px;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);will-change:transform';
    c.innerHTML = svg;
    document.documentElement.appendChild(c);
    addEventListener('mousemove', (e) => { c.style.transform = 'translate(' + (e.clientX - 18) + 'px,' + (e.clientY - 18) + 'px)'; }, true);
    addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      r.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;border-radius:50%;border:3px solid #6d5cff;width:12px;height:12px;left:' + (e.clientX - 6) + 'px;top:' + (e.clientY - 6) + 'px';
      document.documentElement.appendChild(r);
      r.animate([{ transform: 'scale(1)', opacity: 0.9 }, { transform: 'scale(5)', opacity: 0 }], { duration: 520, easing: 'ease-out' }).onfinish = () => r.remove();
      c.animate([{ scale: '1' }, { scale: '0.82' }, { scale: '1' }], { duration: 220 });
    }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();`;

/** A fresh browser window showing the app with the sample team, signed in as `viewing`. */
export async function openApp(browser, { viewing, route = '' }) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, reducedMotion: 'no-preference' });
  // Empty keys put the app in its local-preview mode with sample data: no database is ever contacted.
  await ctx.route('**/app-config.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ supabaseUrl: '', supabaseKey: '', appUrl: APP }) }));
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort()); // nothing leaves this Mac
  await ctx.addInitScript({ content: `try { if (!localStorage.getItem('btm-team-log-local')) localStorage.setItem('btm-team-log-local', JSON.stringify((${buildState.toString()})(${JSON.stringify({ viewing })}))); } catch (e) {}` });
  await ctx.addInitScript({ content: CURSOR_JS });
  await ctx.addInitScript({ content: "document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.demo-banner{display:none!important}'; document.head.appendChild(s); });" });
  const page = await ctx.newPage();
  await page.goto(APP + route, { waitUntil: 'networkidle' });
  return { ctx, page };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

/** Cursor that glides (eased) and keeps its own position. */
export function cursorFor(page) {
  let cx = W * 0.62, cy = H * 0.5;
  const api = {
    async to(x, y, ms = 800) {
      const x0 = cx, y0 = cy, t0 = performance.now();
      for (;;) {
        const p = Math.min(1, (performance.now() - t0) / ms);
        const e = ease(p);
        await page.mouse.move(x0 + (x - x0) * e, y0 + (y - y0) * e);
        if (p >= 1) break;
        await sleep(8);
      }
      cx = x; cy = y;
    },
    async box(loc) { const b = await loc.first().boundingBox(); if (!b) throw new Error('no box for ' + loc); return b; },
    async over(loc, ms = 800, dx = 0.5, dy = 0.5) { const b = await api.box(loc); await api.to(b.x + b.width * dx, b.y + b.height * dy, ms); return b; },
    async click(loc, ms = 800, dx = 0.5, dy = 0.5) { const b = await api.over(loc, ms, dx, dy); await sleep(120); await page.mouse.down(); await sleep(70); await page.mouse.up(); return b; },
    pos: () => [cx, cy],
  };
  return api;
}

/** Records the page with Chrome's screencast. Time zero is the first frame. */
export async function record(page, dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const client = await page.context().newCDPSession(page);
  const stamps = [];
  let first = null;
  client.on('Page.screencastFrame', (ev) => {
    const i = stamps.length;
    stamps.push(ev.metadata.timestamp);
    if (first === null) first = ev.metadata.timestamp;
    fs.writeFileSync(path.join(dir, `f${String(i).padStart(5, '0')}.jpg`), Buffer.from(ev.data, 'base64'));
    client.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {});
  });
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 94, maxWidth: W * 2, maxHeight: H * 2, everyNthFrame: 1 });
  // Nudge the page so a first frame is produced at once, then wait for it.
  await page.evaluate(() => { document.body.style.outline = '0.1px solid transparent'; });
  for (let i = 0; i < 200 && first === null; i++) await sleep(20);
  if (first === null) throw new Error('no screencast frame');
  const zero = first * 1000; // epoch ms of clip time 0 (the frame timestamps are wall-clock seconds)
  return {
    zero,
    /** Clip seconds now. */
    now: () => (Date.now() - zero) / 1000,
    /** Wait until `sec` seconds of clip time. */
    async until(sec) { const ms = zero + sec * 1000 - Date.now(); if (ms > 0) await sleep(ms); },
    async stop(seconds, out, fps = 30) {
      await sleep(80);
      await client.send('Page.stopScreencast');
      const end = first + seconds;
      const lines = [];
      for (let i = 0; i < stamps.length; i++) {
        const t0 = stamps[i] - first;
        if (t0 >= seconds) break;
        const t1 = Math.min(i + 1 < stamps.length ? stamps[i + 1] - first : seconds, seconds);
        lines.push(`file 'f${String(i).padStart(5, '0')}.jpg'`, `duration ${Math.max(0.001, t1 - t0).toFixed(4)}`);
      }
      lines.push(`file 'f${String(Math.min(stamps.length - 1, lines.length / 2 - 1)).padStart(5, '0')}.jpg'`); // concat needs the last file repeated
      fs.writeFileSync(path.join(dir, 'list.txt'), lines.join('\n'));
      const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-vf', `fps=${fps},scale=${W * 2}:${H * 2}:flags=lanczos`, '-t', String(seconds), '-c:v', 'libx264', '-crf', '14', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-g', '30', '-movflags', '+faststart', out], { stdio: 'inherit' });
      if (r.status !== 0) throw new Error('ffmpeg failed');
      return { frames: stamps.length, wallMinusFrame: Date.now() / 1000 - stamps[stamps.length - 1] };
    },
  };
}
