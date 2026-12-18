// The stage: window.seek(t) paints frame t of the film. Everything is a pure function of time.
const W = 1440, H = 810, AR = 16 / 9, SCALE = 1536 / 1440;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const eio = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const eout = (p) => 1 - Math.pow(1 - p, 3);
const back = (p) => { const c1 = 1.25, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const $ = (id) => document.getElementById(id);
const DOTS = ['#5ec47c', '#fcc83f', 'linear-gradient(135deg,#b06bff,#ff6fa6)', '#7fbfff'];

let TL, BEATS;

function viewOf(box, ring) {
  if (!box) return { x: 0, y: 0, w: W, h: H };
  const pad = ring ? 70 : 34; // a highlighted box gets room around it
  let x = box.x - pad, y = box.y - pad, w = box.w + 2 * pad, h = box.h + 2 * pad;
  if (w / h > AR) { const nh = w / AR; y -= (nh - h) / 2; h = nh; } else { const nw = h * AR; x -= (nw - w) / 2; w = nw; }
  if (w < 760) { const cx = x + w / 2, cy = y + h / 2; w = 760; h = w / AR; x = cx - w / 2; y = cy - h / 2; }
  if (w >= W) return { x: 0, y: 0, w: W, h: H };
  return { x: clamp(x, 0, W - w), y: clamp(y, 0, H - h), w, h };
}
function mix(a, b, p) {
  const lw = Math.log(a.w) + (Math.log(b.w) - Math.log(a.w)) * p;
  const w = Math.exp(lw), h = w / AR;
  const cx = a.x + a.w / 2 + (b.x + b.w / 2 - a.x - a.w / 2) * p, cy = a.y + a.h / 2 + (b.y + b.h / 2 - a.y - a.h / 2) * p;
  return { x: clamp(cx - w / 2, 0, W - w), y: clamp(cy - h / 2, 0, H - h), w, h };
}
const FULL = { x: 0, y: 0, w: W, h: H };
function camTo(beats, tau, i) {
  if (i < 0) return FULL;
  const b = beats[i];
  const from = camTo(beats, b.t, i - 1);
  return mix(from, viewOf(b.box, b.ring), eio(clamp((tau - b.t) / 1.1)));
}
/** The view at clip time tau: each beat glides from wherever the previous one had got to. */
function camAt(beats, tau) {
  let i = -1;
  for (let k = 0; k < beats.length; k++) if (beats[k].t <= tau) i = k;
  return camTo(beats, tau, i);
}

let cur = { A: null, B: null };
async function setTime(v, key, t) {
  const want = Math.max(0, t);
  if (cur[key] !== null && Math.abs(cur[key] - want) < 1e-4) return;
  cur[key] = want;
  if (v.readyState < 1) await new Promise((r) => v.addEventListener('loadedmetadata', r, { once: true }));
  await new Promise((r) => { const done = () => { v.removeEventListener('seeked', done); r(); }; v.addEventListener('seeked', done); v.currentTime = want; });
}

const clips = ['dashboard', 'team', 'person', 'strip', 'log'];
let vids;

window.load = async () => {
  TL = await (await fetch('/build/timeline.json', { cache: 'no-store' })).json();
  BEATS = await (await fetch('/build/beats.json', { cache: 'no-store' })).json();
  await document.fonts.ready;
  $('vA').remove(); $('vB').remove();
  for (const s of TL.scenes) if (s.kind === 'clip') {
    const w = document.createElement('div'); w.className = 'cw';
    const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = `/build/clips/${s.id}.mp4`;
    const r = document.createElement('div'); r.className = 'ring';
    w.append(v, r); $('vwrap').appendChild(w); s.wrap = w; s.el = v; s.ringEl = r;
  }
  await Promise.all(TL.scenes.filter((s) => s.el).map((s) => new Promise((r) => { if (s.el.readyState >= 2) r(); else s.el.addEventListener('loadeddata', r, { once: true }); })));
  return TL.total;
};

function animateSignin(root, local) {
  root.getAnimations({ subtree: true }).forEach((a) => { try { a.pause(); a.currentTime = Math.max(0, local * 1000); } catch (e) {} });
}

window.seek = async (t) => {
  const scenes = TL.scenes;
  const first = scenes.find((s) => s.kind === 'clip'), lastClip = [...scenes].reverse().find((s) => s.kind === 'clip');
  const closeS = scenes.find((s) => s.kind === 'close'), titleS = scenes.find((s) => s.kind === 'title');

  // Backdrop shapes drift
  const d = (id, a, ph, sp = 0.9) => { $(id).style.transform = `translate(${Math.sin(t * sp * 0.7 + ph) * a * 0.6}px, ${Math.sin(t * sp + ph) * a}px) rotate(${Math.sin(t * sp * 0.5 + ph) * 4}deg)`; };
  d('c-green', 10, 0); d('c-yellow', 12, 1.4); d('p-grad', 8, 2.2); d('twin', 9, 3.1);
  ['sp1', 'sp2', 'sp3', 'sp4'].forEach((id, i) => { const e = $(id); e.style.transform = `scale(${0.75 + 0.25 * Math.sin(t * 2.1 + i * 1.7)}) rotate(${t * 40 + i * 50}deg)`; });
  Object.assign($('sp1').style, { left: '120px', top: '520px' }); Object.assign($('sp2').style, { right: '120px', top: '330px' });
  Object.assign($('sp3').style, { left: '60px', top: '330px' }); Object.assign($('sp4').style, { right: '170px', top: '960px' });

  // Title card: the sign-in page, rising and then lifting away as the screen card comes in
  const tOut = first.start;
  const tp = clamp((t - tOut) / 0.9);
  $('title').style.opacity = t < tOut + 0.9 ? 1 - eio(tp) : 0;
  $('title').style.transform = `translateY(${-eio(tp) * 160}px) scale(${1 - eio(tp) * 0.06})`;
  animateSignin($('title'), t - titleS.start);

  // Close card
  const cin = clamp((t - closeS.start) / 0.9);
  $('close').style.opacity = eout(cin);
  $('close').style.transform = `translateY(${(1 - eout(cin)) * 220}px)`;
  animateSignin($('close'), t - closeS.start);

  // The screen card: rises in at the first clip, leaves at the close
  const din = clamp((t - first.start) / 0.95), dout = clamp((t - closeS.start) / 0.8);
  const flatBase = 1;
  const deck = $('deck');
  deck.style.opacity = t >= first.start - 0.01 && t < closeS.start + 0.9 ? 1 : 0;

  // which clip is showing (the one before it fades out underneath for 0.4 s)
  const sc = scenes.find((s) => s.kind === 'clip' && t >= s.start && t < s.start + s.dur) || (t < first.start ? first : lastClip);
  const idx = scenes.indexOf(sc), prev = scenes[idx - 1], prevClip = prev && prev.kind === 'clip' ? prev : null;
  const XF = 0.4;
  const fade = prevClip ? clamp((t - sc.start) / XF) : 1;
  const showPrev = prevClip && fade < 1;
  let zoom = 1;
  for (const s of scenes) {
    if (!s.wrap) continue;
    const on = s === sc || (showPrev && s === prevClip);
    s.wrap.style.opacity = on ? (s === sc ? fade : 1) : 0;
    s.wrap.style.zIndex = s === sc ? 2 : 1;
    if (!on) continue;
    const tau = clamp(t - s.start, 0, s.dur - 1 / 30);
    await setTime(s.el, s.id, tau);
    const beats = BEATS[s.id] || [];
    const v = camAt(beats, tau);
    if (s === sc) zoom = W / v.w;
    s.wrap.style.transform = `scale(${SCALE * W / v.w}) translate(${-v.x}px, ${-v.y}px)`;
    // ring / spotlight
    let ringOn = 0, rbox = null, bi = -1;
    for (let i = 0; i < beats.length; i++) if (beats[i].t <= tau) bi = i;
    if (bi >= 0 && beats[bi].ring && beats[bi].box) {
      const b = beats[bi], nx = beats[bi + 1];
      const inn = clamp((tau - (b.t + 0.55)) / 0.35), out = nx ? clamp((tau - (nx.t - 0.05)) / 0.3) : clamp((tau - (s.dur - 0.5)) / 0.4);
      ringOn = eout(inn) * (1 - out); rbox = b.box;
    }
    const ring = s.ringEl;
    if (rbox && ringOn > 0.01) {
      const g = 8;
      Object.assign(ring.style, { left: rbox.x - g + 'px', top: rbox.y - g + 'px', width: rbox.w + 2 * g + 'px', height: rbox.h + 2 * g + 'px', opacity: ringOn, transform: `scale(${0.97 + 0.03 * ringOn})` });
    } else ring.style.opacity = 0;
  }

  // 3-D tilt: slanted when the view is wide, flat when zoomed in
  const flat = clamp((zoom - 1.05) / 0.5);
  const drift = Math.sin(t * 0.45);
  const ry = (-6 + drift * 0.9) * (1 - flat), rx = (3 + Math.sin(t * 0.37) * 0.5) * (1 - flat);
  const rise = (1 - eio(din)) * 1000 + eio(dout) * -1100;
  const sc2 = 0.97 + 0.03 * flat;
  const tilt = $('tilt');
  tilt.style.transform = `translateY(${rise}px) rotateY(${ry}deg) rotateX(${rx}deg) scale(${sc2})`;

  // label
  const all = TL.scenes.flatMap((s) => s.sentences.filter((x) => x.label).map((x, j) => ({ ...x, sceneIdx: scenes.indexOf(s) })));
  let li = -1; for (let i = 0; i < all.length; i++) if (all[i].start - 0.12 <= t) li = i;
  const label = $('label');
  if (li >= 0) {
    const L = all[li], nxt = all[li + 1];
    const sameScene = nxt && nxt.sceneIdx === L.sceneIdx;
    const endT = sameScene ? nxt.start - 0.12 : L.start + L.dur + 0.5;
    const inp = clamp((t - (L.start - 0.12)) / 0.5), outp = clamp((t - (endT - 0.25)) / 0.25);
    const on = t < endT && t < closeS.start ? eout(inp) * (sameScene ? 1 : 1 - outp) : 0;
    $('ltxt').textContent = L.label;
    $('ldot').style.background = DOTS[li % DOTS.length];
    label.style.opacity = clamp(on * 1.2);
    label.style.transform = `translateX(-50%) translateY(${(1 - back(clamp(inp))) * 36}px) scale(${0.94 + 0.06 * eout(inp)})`;
    if (t < first.start + 0.4) label.style.opacity = 0;
  } else label.style.opacity = 0;

  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
};
