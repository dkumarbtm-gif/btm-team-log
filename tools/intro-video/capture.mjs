// Records the app's real screens for the intro video: one clip per scene, paced by the voice-over timeline,
// plus camera "beats" (where the video should zoom and highlight). Needs `npx vite build` first.
//   node capture.mjs [scene ids, comma separated]
import fs from 'node:fs';
import path from 'node:path';
import { serve, launch, openApp, record, cursorFor, sleep, BUILD } from './lib.mjs';
import { buildTimeline } from './timeline.mjs';

const OWNER = 'dkumar@btm-financial.com';
const ASHA = 'arao.demo@btm-financial.com';
const BEN = 'bortiz.demo@btm-financial.com';
const tl = buildTimeline();
const only = process.argv[2] ? process.argv[2].split(',') : null;
const beatsFile = path.join(BUILD, 'beats.json');
const allBeats = fs.existsSync(beatsFile) ? JSON.parse(fs.readFileSync(beatsFile, 'utf8')) : {};
fs.mkdirSync(path.join(BUILD, 'clips'), { recursive: true });

const server = await serve();
const browser = await launch();

/** What to open and do in each scene. `S(k, f)` is the clip time a fraction f through sentence k. */
const scenes = {
  async dashboard({ page, cur, rec, S, cam }) {
    cam(0, null);
    await rec.until(S(0, 0.1));
    await cur.click(page.locator('a.nav-link', { hasText: /^Dashboard$/ }), 900);
    await page.waitForSelector('a.dash-card');
    await rec.until(S(1, 0));
    cam(S(1, 0), { x: 250, y: 20, w: 1150, h: 720 }); // everyone
    await cur.to(330, 150, 900); await cur.to(760, 150, 1100);
    await rec.until(S(2, 0));
    cam(S(2, 0), { x: 255, y: 120, w: 1140, h: 290 }, { ring: false });
    await rec.until(S(2, 0.12));
    await cur.click(page.getByRole('button', { name: 'Operations', exact: true }), 700);
    await rec.until(S(2, 0.52));
    await cur.click(page.getByRole('button', { name: 'Client Services', exact: true }), 700);
    await rec.until(S(2, 0.88));
    await cur.click(page.getByRole('button', { name: 'All', exact: true }), 600);
    await rec.until(S(3, 0));
    const ben = page.locator('a.dash-card', { hasText: 'Ben Ortiz' });
    const chloe = page.locator('a.dash-card', { hasText: 'Chloe Nguyen' });
    cam(S(3, 0), await cur.box(ben), { ring: true });
    await cur.over(ben, 900, 0.5, 0.75);
    await rec.until(S(3, 0.5));
    cam(S(3, 0.5), await cur.box(chloe), { ring: true });
    await cur.over(chloe, 900, 0.5, 0.75);
    await rec.until(S(3, 0.92));
    cam(S(3, 0.92), null);
  },

  async team({ page, cur, rec, S, cam }) {
    cam(0, null);
    await rec.until(S(0, 0.05));
    await cur.click(page.locator('a.nav-link', { hasText: /^Team today$/ }), 900);
    await page.waitForSelector('a.person-name');
    cam(S(0, 0.15), { x: 255, y: 115, w: 1140, h: 520 });
    await cur.to(700, 250, 1200);
    await rec.until(S(0, 0.7));
    cam(S(0, 0.7), { x: 255, y: 635, w: 700, h: 80 }, { ring: true }); // not logged yet
    await cur.to(430, 690, 1000);
    await rec.until(S(1, 0.0));
    await cur.click(page.locator('a.nav-link', { hasText: /^Team week$/ }), 900);
    await page.waitForSelector('table, [role=table], .week-grid, a.person-name');
    cam(S(1, 0.3), { x: 255, y: 115, w: 1140, h: 400 }, { ring: false });
    await cur.to(1000, 300, 1200);
    await rec.until(S(1, 0.7));
    cam(S(1, 0.7), { x: 255, y: 400, w: 1140, h: 410 });
    await cur.to(900, 600, 1200);
  },

  async person({ page, cur, rec, S, cam }) {
    cam(0, null);
    await rec.until(S(0, 0.15));
    await cur.click(page.locator('a.dash-card', { hasText: 'Asha Rao' }), 1000, 0.3, 0.2);
    await page.waitForSelector('button:has-text("Month")');
    await sleep(400);
    cam(S(0, 0.9), null);
    await rec.until(S(1, 0));
    cam(S(1, 0), { x: 700, y: 165, w: 700, h: 95 }, { ring: true });
    await rec.until(S(1, 0.12));
    await cur.click(page.getByRole('button', { name: 'Month', exact: true }), 800);
    await rec.until(S(1, 0.62));
    await cur.click(page.getByRole('button', { name: 'Week', exact: true }), 700);
    await rec.until(S(2, 0));
    cam(S(2, 0), { x: 1090, y: 250, w: 300, h: 560 }, { ring: true });
    await cur.to(1240, 400, 1000);
    await rec.until(S(2, 0.5));
    await cur.to(1160, 690, 1100);
    await rec.until(S(2, 0.85));
    await cur.to(1250, 780, 900);
  },

  async strip({ page, cur, rec, S, cam }) {
    cam(0, null);
    await rec.until(S(0, 0.1));
    cam(S(0, 0.1), { x: 255, y: 25, w: 1140, h: 130 }, { ring: true });
    await cur.to(520, 190, 1100);
    await rec.until(S(1, 0));
    const strip = page.locator('a.dept-person');
    await cur.over(strip.nth(0), 700, 0.5, 0.5);
    await rec.until(S(1, 0.4));
    await cur.over(strip.nth(1), 800, 0.5, 0.5);
    await rec.until(S(1, 0.75));
    await cur.over(strip.nth(2), 800, 0.5, 0.5);
    await rec.until(S(2, 0.05));
    await cur.over(strip.nth(1), 900, 0.5, 0.5);
    await rec.until(S(2, 0.42));
    await cur.click(strip.nth(1), 300);
    await sleep(500);
    await rec.until(S(2, 0.7));
    cam(S(2, 0.7), null);
    await cur.to(700, 420, 1000);
  },

  async log({ page, cur, rec, S, cam }) {
    cam(0, null);
    await rec.until(S(0, 0.3));
    await cur.click(page.locator('a.nav-link', { hasText: /^My day$/ }), 900);
    await page.waitForSelector('input[aria-label="New task"]');
    const task = 'Prepare the weekly reporting pack';
    await rec.until(S(1, 0.05));
    cam(S(1, 0), { x: 255, y: 150, w: 1140, h: 160 }, { ring: true });
    await cur.click(page.locator('input[aria-label="New task"]'), 800, 0.2, 0.5);
    await page.keyboard.type(task, { delay: Math.max(20, (S(1, 0.97) - rec.now()) * 1000 / task.length - 6) });
    await rec.until(S(2, 0.04));
    await cur.click(page.locator('input[aria-label="Project"]'), 900);
    const first = 'Client onboarding';
    await page.keyboard.type(first, { delay: 45 });
    await rec.until(S(2, 0.6));
    await page.keyboard.press('Meta+a');
    const second = 'Reporting pack';
    await page.keyboard.type(second, { delay: Math.max(25, (S(2, 0.97) - rec.now()) * 1000 / second.length - 6) });
    await rec.until(S(3, 0.02));
    await cur.click(page.getByRole('button', { name: 'Add details' }), 800);
    cam(S(3, 0.1), { x: 255, y: 150, w: 1140, h: 230 }, { ring: true });
    const note = 'Checklist v3 and the sign-off steps for Farah.';
    await page.waitForSelector('textarea[aria-label="Details"]');
    await cur.click(page.locator('textarea[aria-label="Details"]'), 600, 0.3, 0.5);
    await page.keyboard.type(note, { delay: Math.max(20, (S(3, 0.96) - rec.now()) * 1000 / note.length - 6) });
    await rec.until(S(4, 0.0));
    await cur.click(page.getByRole('button', { name: 'Log task' }), 900);
    await sleep(500);
    cam(S(4, 0.25), { x: 255, y: 150, w: 1140, h: 400 }, { ring: false });
    await cur.to(760, 450, 900);
    await rec.until(S(5, 0.0));
    cam(S(5, 0), null);
    await cur.click(page.locator('a.nav-link', { hasText: /^My projects$/ }), 700);
    await page.waitForSelector('button:has-text("Details")');
    // the new project is on the list: open its details
    const row = page.locator('tr', { hasText: 'Reporting pack' });
    await rec.until(S(5, 0.1));
    await cur.click(row.getByRole('button', { name: 'Details' }), 600);
    await page.waitForSelector('textarea[aria-label^="Description for"]');
    cam(S(5, 0.22), { x: 255, y: 200, w: 1140, h: 330 }, { ring: false });
    await cur.click(page.locator('textarea[aria-label^="Description for"]'), 450, 0.3, 0.5);
    await page.keyboard.type('The weekly pack leadership reads.', { delay: 16 });
    await rec.until(S(5, 0.46));
    await cur.click(page.getByRole('button', { name: 'Add link' }), 500);
    await page.waitForSelector('input[aria-label="Link 1 label"]');
    await cur.click(page.locator('input[aria-label="Link 1 label"]'), 400, 0.3, 0.5);
    await page.keyboard.type('Reports folder', { delay: 20 });
    await cur.click(page.locator('input[aria-label="Link 1 address"]'), 300, 0.3, 0.5);
    await page.keyboard.type('https://example.com/reports', { delay: 12 });
    await rec.until(S(5, 0.8));
    await cur.click(page.getByRole('button', { name: 'Save details' }), 450);
    await sleep(700);
  },
};

const viewOf = { dashboard: [OWNER, ''], team: [OWNER, '#/dashboard'], person: [OWNER, '#/dashboard'], strip: [OWNER, `#/person/${ASHA}`], log: [BEN, '#/summary'] };

for (const sc of tl.scenes) {
  if (sc.kind !== 'clip' || (only && !only.includes(sc.id))) continue;
  const [viewing, route] = viewOf[sc.id];
  console.log(`> ${sc.id} (${sc.dur.toFixed(1)}s)`);
  const { ctx, page } = await openApp(browser, { viewing, route });
  await page.waitForLoadState('networkidle');
  await sleep(700);
  const cur = cursorFor(page);
  await page.mouse.move(980, 520);
  const rec = await record(page, path.join(BUILD, 'frames', sc.id));
  const beats = [];
  const S = (k, f = 0) => sc.sentences[k].rel + f * sc.sentences[k].dur;
  const cam = (t, box, opts = {}) => beats.push({ t: Math.max(0, +t.toFixed(3)), box: box ? { x: box.x, y: box.y, w: box.w ?? box.width, h: box.h ?? box.height } : null, ring: !!opts.ring });
  try {
    await scenes[sc.id]({ page, cur, rec, S, cam, sc });
  } catch (e) {
    console.error('  scene failed:', e.message.split('\n')[0]);
  }
  const lateBy = rec.now() - sc.dur;
  if (lateBy > 0) console.log(`  actions ran ${lateBy.toFixed(1)}s past the scene's end (extra frames are cut)`);
  await rec.until(sc.dur);
  const info = await rec.stop(sc.dur, path.join(BUILD, 'clips', `${sc.id}.mp4`));
  beats.sort((a, b) => a.t - b.t);
  allBeats[sc.id] = beats;
  console.log(`  ${info.frames} frames, ${beats.length} beats`);
  await ctx.close();
}
fs.writeFileSync(beatsFile, JSON.stringify(allBeats, null, 1));
await browser.close();
server.close();
