// Who can read what, enforced by row-level security in the Supabase database.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newDb, OWNER, refused, type Db } from './harness';

const ADMIN = 'ada@btm-financial.com';
const DIRECTOR = 'dina@btm-financial.com';
const LEADER = 'lea@btm-financial.com';
const MEMBER = 'mina@btm-financial.com';
const MEMBER2 = 'mo@btm-financial.com';
const OFF = 'olga@btm-financial.com';

let db: Db;
let memberLine: string;

beforeAll(async () => { db = await newDb(); });

beforeEach(async () => {
  await db.reset();
  await db.seedPerson(OWNER, { admin: true, name: 'Deepak Kumar' });
  await db.seedPerson(ADMIN, { admin: true });
  await db.seedPerson(DIRECTOR, { director: true });
  // The leader was added 48 hours ago; Mina's leader was set 24 hours ago, so it counts.
  await db.seedPerson(LEADER);
  await db.seedPerson(MEMBER, { lead: LEADER, lead_name: 'lea', lead_since: '2026-12-17T06:00:00Z' });
  await db.seedPerson(MEMBER2);
  await db.seedPerson(OFF, { active: false });
  memberLine = await db.seedItem(MEMBER);
  await db.seedItem(MEMBER2);
  await db.seedItem(OFF);
  await db.root(`insert into public.projects (id, name, active, sort_order, owner) values ('p1', 'Website', true, 1, '${MEMBER}')`);
});

const owners = async (email: string) =>
  (await db.as(email, 'select owner from public.items order by owner')).map((r) => r.owner);

describe('reading log lines', () => {
  it('a member reads only their own lines', async () => {
    expect(await owners(MEMBER)).toEqual([MEMBER]);
  });

  it('a leader reads their team (lead set after the leader was added)', async () => {
    expect(await owners(LEADER)).toEqual([MEMBER]);
    const people = (await db.as(LEADER, 'select email from public.people order by email')).map((r) => r.email);
    expect(people).toEqual([LEADER, MEMBER]);
  });

  it('a leader does not read someone whose lead_since is before the leader was added', async () => {
    await db.root(`update public.people set lead_since = '2026-12-15T06:00:00Z' where email = $1`, [MEMBER]);
    expect(await owners(LEADER)).toEqual([]);
  });

  it('Directors and admins read everyone', async () => {
    for (const who of [DIRECTOR, ADMIN, OWNER]) {
      expect(await owners(who)).toEqual([MEMBER, MEMBER2, OFF]);
      expect((await db.as(who, 'select count(*)::int as n from public.people'))[0].n).toBe(7);
    }
  });

  it('a switched-off person reads nothing but their own person row', async () => {
    expect(await owners(OFF)).toEqual([]);
    expect((await db.as(OFF, 'select email from public.people')).map((r) => r.email)).toEqual([OFF]);
    expect(await db.as(OFF, 'select id from public.projects')).toEqual([]);
  });

  it('a non-azure sign-in reads nothing', async () => {
    expect(await db.asProvider(MEMBER, 'email', 'select id from public.items')).toEqual([]);
    expect(await db.asProvider(MEMBER, 'email', 'select email from public.people')).toEqual([]);
    expect(await db.asProvider(OWNER, 'email', 'select id from public.items')).toEqual([]);
  });

  it('a non-BTM address reads nothing', async () => {
    expect(await db.as('mina@gmail.com', 'select id from public.items')).toEqual([]);
    expect(await db.as(null, 'select id from public.items')).toEqual([]);
  });

  it('someone who changed their account’s email to another person’s gets nothing', async () => {
    // A BTM account not on the team changes its Supabase email to Mina's. Its Microsoft identity
    // still says who it really is.
    const intruder = await db.claimsFor('intruder@btm-financial.com');
    const forged = { ...intruder, email: MEMBER };
    expect(await db.asClaims(forged, 'select id from public.items')).toEqual([]);
    expect(await db.asClaims(forged, 'select email from public.people')).toEqual([]);
    await refused(db.asClaims(forged, `select public.add_item('Forged line here', 'planned', null, '2026-12-18'::date, null)`));
  });

  it('a person’s projects are read by whoever can read their lines', async () => {
    const names = async (who: string) => (await db.as(who, 'select name from public.projects')).map((r) => r.name);
    expect(await names(MEMBER)).toEqual(['Website']);
    expect(await names(LEADER)).toEqual(['Website']);
    expect(await names(DIRECTOR)).toEqual(['Website']);
    expect(await names(MEMBER2)).toEqual([]);
  });
});

describe('reading comments', () => {
  it('comments are readable exactly by those who can read the line', async () => {
    await db.seedComment(memberLine, LEADER);
    const count = async (who: string) => (await db.as(who, 'select count(*)::int as n from public.comments'))[0].n;
    expect(await count(MEMBER)).toBe(1);
    expect(await count(LEADER)).toBe(1);
    expect(await count(DIRECTOR)).toBe(1);
    expect(await count(MEMBER2)).toBe(0);
  });
});

describe('writing directly', () => {
  it('no table accepts a direct insert, update or delete', async () => {
    const attempts = [
      `insert into public.items (owner, text, status, date, done_date) values ('${ADMIN}', 'Forged line', 'done', '2026-12-18', '2026-12-18')`,
      `update public.items set text = 'Changed directly'`,
      `delete from public.items`,
      `insert into public.people (email, name, added_by) values ('new@btm-financial.com', 'New', '${ADMIN}')`,
      `update public.people set admin = true where email = '${MEMBER}'`,
      `delete from public.people where email = '${MEMBER2}'`,
      `insert into public.projects (name) values ('Forged')`,
      `update public.projects set name = 'Changed'`,
      `insert into public.comments (item_id, author, author_name, body) values ('${memberLine}', '${ADMIN}', 'Ada', 'Hi')`,
      `delete from public.comments`,
    ];
    for (const sql of attempts) expect(await refused(db.as(ADMIN, sql))).toMatch(/permission denied/);
  });
});

describe('India time', () => {
  it('btm.today() is the India date', async () => {
    await db.setNow('2026-12-17T18:29:00Z'); // 23:59 in India
    expect((await db.as(MEMBER, 'select btm.today()::text as d'))[0].d).toBe('2026-12-17');
    await db.setNow('2026-12-17T18:31:00Z'); // 00:01 in India
    expect((await db.as(MEMBER, 'select btm.today()::text as d'))[0].d).toBe('2026-12-18');
  });
});
