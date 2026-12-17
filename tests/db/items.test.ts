// Adding, changing and deleting log lines through the database functions. Today is Fri 18 Dec 2026
// in India; the window is 12–18 Dec.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newDb, NOW, OWNER, refused, TODAY, type Db } from './harness';

const ADMIN = 'ada@btm-financial.com';
const MEMBER = 'mina@btm-financial.com';
const OFF = 'olga@btm-financial.com';

let db: Db;
beforeAll(async () => { db = await newDb(); });
beforeEach(async () => {
  await db.reset();
  await db.seedPerson(OWNER, { admin: true });
  await db.seedPerson(ADMIN, { admin: true });
  await db.seedPerson(MEMBER, { has_history: false });
  await db.seedPerson(OFF, { active: false });
});

const add = async (who: string, text: string, status: string, date: string, target: string | null = null) =>
  (await db.as(who, 'select public.add_item($1, $2, $3, $4::date, $5::date) as id', [text, status, null, date, target]))[0].id as string;
const update = (who: string, id: string, p: object) => db.as(who, 'select public.update_item($1, $2::jsonb)', [id, JSON.stringify(p)]);
const remove = (who: string, id: string) => db.as(who, 'select public.delete_item($1)', [id]);
const line = async (id: string) =>
  (await db.root(`select owner, text, status, date::text, target::text, done_date::text, created_at, updated_at from public.items where id = $1`, [id]))[0];

describe('adding lines', () => {
  it('adds a line in the window and marks the person as having history', async () => {
    const id = await add(MEMBER, 'Call the vendor about the quote', 'planned', TODAY);
    expect(await line(id)).toMatchObject({ owner: MEMBER, text: 'Call the vendor about the quote', status: 'planned', date: TODAY, done_date: null });
    expect(new Date((await line(id)).created_at).getTime()).toBe(Date.parse(NOW));
    expect((await db.root('select has_history from public.people where email = $1', [MEMBER]))[0].has_history).toBe(true);
    const done = await add(MEMBER, 'Sent the weekly report', 'done', '2026-12-16');
    expect((await line(done)).done_date).toBe('2026-12-16');
    await refused(add(OFF, 'Switched-off person adds a line', 'planned', TODAY));
  });

  it('refuses lines outside the window, except the owner back-dating; never the future', async () => {
    await refused(add(MEMBER, 'Too old for the window', 'planned', '2026-12-11'));
    await add(MEMBER, 'Oldest day in the window', 'planned', '2026-12-12');
    await refused(add(MEMBER, 'Tomorrow is not allowed', 'planned', '2026-12-19'));
    await add(OWNER, 'Owner back-dates a line', 'done', '2026-11-01');
    await refused(add(OWNER, 'Owner cannot add tomorrow', 'planned', '2026-12-19'));
  });

  it('refuses text under 3 or over 120 characters (owner 250), and unknown statuses', async () => {
    await refused(add(MEMBER, 'ab', 'planned', TODAY));
    await refused(add(MEMBER, 'x'.repeat(121), 'planned', TODAY));
    await add(MEMBER, 'x'.repeat(120), 'planned', TODAY);
    await add(OWNER, 'x'.repeat(250), 'planned', TODAY);
    await refused(add(OWNER, 'x'.repeat(251), 'planned', TODAY));
    await refused(add(MEMBER, 'Unknown status line', 'blocked', TODAY));
  });
});

describe('changing lines', () => {
  it('sets done_date to the India day when marked done and clears it when reopened', async () => {
    const id = await add(MEMBER, 'Prepare the proposal', 'planned', '2026-12-16');
    await update(MEMBER, id, { status: 'done' });
    expect((await line(id)).done_date).toBe(TODAY);
    await db.setNow('2026-12-18T19:00:00Z'); // 00:30 on Sat 19 Dec in India
    await update(MEMBER, id, { status: 'progress' });
    expect((await line(id)).done_date).toBeNull();
    await update(MEMBER, id, { status: 'done' });
    expect((await line(id)).done_date).toBe('2026-12-19');
    expect(new Date((await line(id)).updated_at).getTime()).toBe(Date.parse('2026-12-18T19:00:00Z'));
  });

  it('lines in the window change freely, but their date stays in the window', async () => {
    const id = await add(MEMBER, 'Draft the newsletter', 'planned', TODAY);
    const p1 = (await db.as(MEMBER, `select public.add_project('Newsletter') as r`))[0].r;
    await update(MEMBER, id, { text: 'Draft the December newsletter', project: p1, date: '2026-12-15', target: '2026-12-22' });
    expect(await line(id)).toMatchObject({ text: 'Draft the December newsletter', date: '2026-12-15', target: '2026-12-22' });
    await refused(update(MEMBER, id, { date: '2026-12-10' }));
    await refused(update(MEMBER, id, { text: 'no' }));
    await refused(update(MEMBER, id, { owner: ADMIN }));
  });

  it('old open lines change status and target only; old done lines are frozen', async () => {
    const open = await db.seedItem(MEMBER, { date: '2026-12-01', status: 'progress', done_date: null });
    await update(MEMBER, open, { target: '2026-12-20' });
    await refused(update(MEMBER, open, { text: 'New words for an old line' }));
    await refused(update(MEMBER, open, { date: TODAY }));
    const p1 = (await db.as(MEMBER, `select public.add_project('Newsletter') as r`))[0].r;
    await refused(update(MEMBER, open, { project: p1 }));
    await update(MEMBER, open, { status: 'done' });
    expect(await line(open)).toMatchObject({ status: 'done', done_date: TODAY, target: '2026-12-20' });

    const oldDone = await db.seedItem(MEMBER, { date: '2026-12-01', status: 'done', done_date: '2026-12-02' });
    await refused(update(MEMBER, oldDone, { status: 'progress' }));
    await refused(remove(MEMBER, oldDone));
    const oldOpen = await db.seedItem(MEMBER, { date: '2026-12-01', status: 'waiting', done_date: null });
    await remove(MEMBER, oldOpen);
    expect(await line(oldOpen)).toBeUndefined();
  });

  it('only the owner of a line changes or deletes it', async () => {
    const id = await add(MEMBER, 'Mina’s own line', 'planned', TODAY);
    await refused(update(ADMIN, id, { status: 'done' }));
    await refused(remove(ADMIN, id));
    await refused(remove(OWNER, id));
    await remove(MEMBER, id);
    expect(await line(id)).toBeUndefined();
  });
});
