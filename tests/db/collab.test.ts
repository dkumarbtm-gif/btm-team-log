// Assigned tasks, two-way comments and the Inbox, through the database functions.
// Today is Fri 18 Dec 2026 in India (11:30).
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newDb, OWNER, refused, TODAY, type Db } from './harness';

const ADMIN = 'ravi@btm-financial.com';
const DIRECTOR = 'asha@btm-financial.com';
const LEADER = 'karan@btm-financial.com';
const LEADER2 = 'lea@btm-financial.com';
const MEMBER = 'meera@btm-financial.com';
const MEMBER2 = 'neha@btm-financial.com';
const OFF = 'vikram@btm-financial.com';

let db: Db;
beforeAll(async () => { db = await newDb(); });
beforeEach(async () => {
  await db.reset();
  await db.seedPerson(OWNER, { admin: true, name: 'Deepak Kumar' });
  await db.seedPerson(ADMIN, { admin: true, name: 'Ravi Menon' });
  await db.seedPerson(DIRECTOR, { director: true, name: 'Asha Rao' });
  await db.seedPerson(LEADER, { name: 'Karan Shah' });
  await db.seedPerson(LEADER2, { name: 'Lea Two' });
  // Karan (added 48 hours ago) became Meera's leader 24 hours ago.
  await db.seedPerson(MEMBER, { name: 'Meera Iyer', has_history: false, lead: LEADER, lead_name: 'Karan Shah', lead_since: '2026-12-17T06:00:00Z' });
  await db.seedPerson(MEMBER2, { name: 'Neha Gupta' });
  await db.seedPerson(OFF, { name: 'Vikram Das', active: false });
});

const assign = async (who: string, to: string, text = 'Review the Q4 numbers', project: string | null = null, target: string | null = null) =>
  (await db.as(who, 'select public.assign_task($1, $2, $3, $4::date) as id', [to, text, project, target]))[0].id as string;
const update = (who: string, id: string, p: object) => db.as(who, 'select public.update_item($1, $2::jsonb)', [id, JSON.stringify(p)]);
const withdraw = (who: string, id: string) => db.as(who, 'select public.delete_item($1)', [id]);
const comment = async (who: string, item: string, body: string) =>
  (await db.as(who, 'select public.add_comment($1, $2) as id', [item, body]))[0].id as string;
const uncomment = (who: string, id: string) => db.as(who, 'select public.delete_comment($1)', [id]);
const inbox = (who: string) => db.as(who, 'select * from public.inbox() as e').then((rows) => rows.map((r) => r.e));
const line = async (id: string) =>
  (await db.root(`select owner, text, status, project, date::text, target::text, done_date::text, assigned_by, assigned_by_name, comment_count from public.items where id = $1`, [id]))[0];

describe('assigning tasks', () => {
  it('an admin assigns to anyone switched on; a leader to their team only; a member to nobody', async () => {
    await assign(ADMIN, MEMBER2, 'Prepare the client deck');
    await assign(LEADER, MEMBER);
    await refused(assign(LEADER, MEMBER2));
    await refused(assign(MEMBER, MEMBER2));
    await refused(assign(DIRECTOR, MEMBER));
  });

  it('an admin may give themself a task; a leader may not; nobody assigns to someone switched off', async () => {
    await assign(ADMIN, ADMIN);
    await refused(assign(LEADER, LEADER));
    await refused(assign(ADMIN, OFF));
    await refused(assign(ADMIN, 'ghost@btm-financial.com'));
  });

  it('the assigned line is planned, dated the India day, and says who assigned it', async () => {
    const p1 = (await db.as(MEMBER, `select public.add_project('Finance') as r`))[0].r;
    const id = await assign(LEADER, MEMBER, 'Review the Q4 numbers', p1, '2026-12-22');
    expect(await line(id)).toEqual({
      owner: MEMBER, text: 'Review the Q4 numbers', status: 'planned', project: p1, date: TODAY, target: '2026-12-22',
      done_date: null, assigned_by: LEADER, assigned_by_name: 'Karan Shah', comment_count: 0,
    });
    expect((await db.root('select has_history from public.people where email = $1', [MEMBER]))[0].has_history).toBe(true);
    await refused(assign(LEADER, MEMBER, 'x'.repeat(121)));
    await refused(assign(LEADER, MEMBER, 'ab'));
  });

  it('an assignment at 23:59 India time is that India day; at 00:01 the next', async () => {
    await db.setNow('2026-12-18T18:29:00Z');
    expect((await line(await assign(ADMIN, MEMBER))).date).toBe('2026-12-18');
    await db.setNow('2026-12-18T18:31:00Z');
    expect((await line(await assign(ADMIN, MEMBER))).date).toBe('2026-12-19');
  });

  it('the assignee changes the status only, and cannot delete the task', async () => {
    const id = await assign(LEADER, MEMBER);
    await update(MEMBER, id, { status: 'progress' });
    await update(MEMBER, id, { status: 'done' });
    expect(await line(id)).toMatchObject({ status: 'done', done_date: TODAY });
    await refused(update(MEMBER, id, { text: 'Changed by Meera herself' }));
    await refused(update(MEMBER, id, { target: '2026-12-30' }));
    const p2 = (await db.as(MEMBER, `select public.add_project('Reports') as r`))[0].r;
    await refused(update(MEMBER, id, { project: p2 }));
    await refused(withdraw(MEMBER, id));
  });

  it('admins and the current leader edit or withdraw an open task; not once it is done', async () => {
    const id = await assign(LEADER, MEMBER);
    await update(LEADER, id, { text: 'Review the Q3 and Q4 numbers', target: '2026-12-23' });
    const p2 = (await db.as(MEMBER, `select public.add_project('Reports') as r`))[0].r;
    await update(ADMIN, id, { project: p2 });
    expect(await line(id)).toMatchObject({ text: 'Review the Q3 and Q4 numbers', target: '2026-12-23', project: p2, status: 'planned' });
    await refused(update(LEADER, id, { status: 'done' }));
    await refused(update(LEADER, id, { date: '2026-12-17' }));
    await refused(update(MEMBER2, id, { text: 'Neha changes it' }));
    await refused(withdraw(MEMBER2, id));
    await refused(withdraw(DIRECTOR, id));
    await update(MEMBER, id, { status: 'done' });
    await refused(update(LEADER, id, { text: 'Too late to change' }));
    await refused(withdraw(LEADER, id));

    const id2 = await assign(ADMIN, MEMBER, 'Book the venue for January');
    await withdraw(LEADER, id2);
    expect(await line(id2)).toBeUndefined();
    const own = await db.seedItem(MEMBER, { status: 'planned', done_date: null });
    await refused(update(LEADER, own, { text: 'Leader edits her own line' }));
    await refused(withdraw(ADMIN, own));
  });

  it('after the leader changes, the old leader cannot edit or withdraw; the new one can', async () => {
    const id = await assign(LEADER, MEMBER);
    await db.root(`update public.people set lead = $1, lead_name = 'Lea Two', lead_since = '2026-12-18T05:00:00Z' where email = $2`, [LEADER2, MEMBER]);
    await refused(update(LEADER, id, { text: 'Old leader edits it' }));
    await refused(withdraw(LEADER, id));
    await update(LEADER2, id, { text: 'New words from the new leader' });
    await withdraw(LEADER2, id);
    expect(await line(id)).toBeUndefined();
  });

  it('a leader removed and added again cannot assign to or comment on their old team', async () => {
    // Karan's current record is newer than the day he was set as Meera's leader.
    await db.root(`update public.people set added_at = '2026-12-18T05:00:00Z' where email = $1`, [LEADER]);
    await refused(assign(LEADER, MEMBER));
    const mine = await db.seedItem(MEMBER);
    await refused(comment(LEADER, mine, 'Can I see this?'));
    expect(await db.as(LEADER, 'select id from public.items')).toEqual([]);
  });
});

describe('comments', () => {
  it('the owner, their leader and admins comment; Directors and others cannot', async () => {
    const mine = await db.seedItem(MEMBER);
    await comment(MEMBER, mine, 'Done, see the shared folder');
    const c = await comment(LEADER, mine, 'Thanks, looks good');
    await comment(ADMIN, mine, 'Agreed');
    await refused(comment(DIRECTOR, mine, 'Directors read only'));
    await refused(comment(MEMBER2, mine, 'Not my line or team'));
    expect((await db.root('select author, author_name from public.comments where id = $1', [c]))[0]).toEqual({ author: LEADER, author_name: 'Karan Shah' });
    const directorsOwn = await db.seedItem(DIRECTOR);
    await comment(DIRECTOR, directorsOwn, 'A note on my own line');
  });

  it('comments are 1–500 characters; only the author deletes theirs; counts follow', async () => {
    const mine = await db.seedItem(MEMBER);
    await refused(comment(MEMBER, mine, '   '));
    await refused(comment(MEMBER, mine, 'x'.repeat(501)));
    await comment(MEMBER, mine, 'x'.repeat(500));
    const trimmed = await comment(MEMBER, mine, '  Thanks  ');
    expect((await db.root('select body from public.comments where id = $1', [trimmed]))[0].body).toBe('Thanks');
    const c = await comment(LEADER, mine, 'One from Karan');
    expect((await line(mine)).comment_count).toBe(3);
    await refused(uncomment(MEMBER, c));
    await refused(uncomment(ADMIN, c));
    await uncomment(LEADER, c);
    expect((await line(mine)).comment_count).toBe(2);
  });

  it('a switched-off person cannot comment or assign; admins still read their comments', async () => {
    const mine = await db.seedItem(MEMBER);
    await comment(MEMBER, mine, 'My last note before leaving');
    await db.root('update public.people set active = false where email in ($1, $2)', [MEMBER, ADMIN]);
    await refused(comment(MEMBER, mine, 'Still here?'));
    await refused(assign(ADMIN, MEMBER2));
    await refused(comment(ADMIN, mine, 'Switched-off admin'));
    const read = (who: string) => db.as(who, 'select body from public.comments').then((r) => r.map((x) => x.body));
    expect(await read(DIRECTOR)).toEqual(['My last note before leaving']);
    expect(await read(OWNER)).toEqual(['My last note before leaving']);
    expect(await read(MEMBER)).toEqual([]);
  });

  it('withdrawing a task removes its comments and its Inbox entries', async () => {
    const id = await assign(LEADER, MEMBER);
    await comment(LEADER, id, 'Please start with the summary');
    expect(await inbox(MEMBER)).toHaveLength(2);
    await withdraw(LEADER, id);
    expect((await db.root('select count(*)::int as n from public.comments'))[0].n).toBe(0);
    expect(await inbox(MEMBER)).toEqual([]);
  });
});

describe('the Inbox', () => {
  it('the Inbox lists new tasks and others’ comments, and empties after mark_inbox_seen', async () => {
    const id = await assign(LEADER, MEMBER);
    await db.setNow('2026-12-18T06:01:00Z');
    await comment(LEADER, id, 'Start with Q4');
    await db.setNow('2026-12-18T06:02:00Z');
    await comment(MEMBER, id, 'On it');

    const meera = await inbox(MEMBER);
    expect(meera.map((e) => e.kind)).toEqual(['comment', 'task']);
    expect(meera[0].comment).toMatchObject({ body: 'Start with Q4', author_name: 'Karan Shah' });
    expect(meera[1].item).toMatchObject({ id, text: 'Review the Q4 numbers', assigned_by_name: 'Karan Shah' });
    const karan = await inbox(LEADER);
    expect(karan.map((e) => [e.kind, e.comment?.body])).toEqual([['comment', 'On it']]);
    expect(await inbox(DIRECTOR)).toEqual([]);

    await db.as(MEMBER, 'select public.mark_inbox_seen()');
    expect(await inbox(MEMBER)).toEqual([]);
    await db.setNow('2026-12-18T06:03:00Z');
    await comment(LEADER, id, 'Thanks');
    expect((await inbox(MEMBER)).map((e) => e.comment.body)).toEqual(['Thanks']);
  });
});
