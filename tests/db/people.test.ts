// Changing people, profiles and projects, and the owner's Daily Tracker import, through the
// database functions (the only way to write).
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newDb, NOW, OWNER, refused, TODAY, type Db } from './harness';

const ADMIN = 'ada@btm-financial.com';
const LEADER = 'lea@btm-financial.com';
const MEMBER = 'mina@btm-financial.com';
const NEW = 'nell@btm-financial.com'; // added, never signed in
const OFF = 'olga@btm-financial.com';

let db: Db;
beforeAll(async () => { db = await newDb(); });
beforeEach(async () => {
  await db.reset();
  await db.seedPerson(ADMIN, { admin: true });
  await db.seedPerson(LEADER, { name: 'Lea Leader', has_history: false });
  await db.seedPerson(MEMBER, { lead: LEADER, lead_name: 'Lea Leader', lead_since: '2026-12-17T06:00:00Z' });
  await db.seedPerson(NEW, { last_sign_in_at: null, has_history: false });
  await db.seedPerson(OFF, { active: false, last_sign_in_at: null });
});

const person = async (email: string) => (await db.root('select * from public.people where email = $1', [email]))[0];
const call = (who: string, fn: string, ...args: unknown[]) =>
  db.as(who, `select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(', ')}) as r`, args);
const patch = (who: string, fn: string, key: string, p: object) =>
  db.as(who, `select public.${fn}($1, $2::jsonb)`, [key, JSON.stringify(p)]);
const ms = (t: Date | string | null) => (t === null ? null : new Date(t).getTime());

describe('signing in', () => {
  it('ensure_me creates the owner as admin once, and stamps sign-in time', async () => {
    await call(OWNER, 'ensure_me');
    await call(OWNER, 'ensure_me');
    const owner = await person(OWNER);
    expect(owner).toMatchObject({ admin: true, director: false, active: true, name: 'Deepak Kumar', has_history: false });
    expect(ms(owner.last_sign_in_at)).toBe(Date.parse(NOW));
    expect((await db.root('select count(*)::int as n from public.people where email = $1', [OWNER]))[0].n).toBe(1);

    await call(NEW, 'ensure_me');
    expect(ms((await person(NEW)).last_sign_in_at)).toBe(Date.parse(NOW));
    await call(OFF, 'ensure_me');
    expect((await person(OFF)).last_sign_in_at).toBeNull();
    await call('stranger@btm-financial.com', 'ensure_me');
    expect(await person('stranger@btm-financial.com')).toBeUndefined();
  });
});

describe('adding and changing people', () => {
  it('only admins add people; BTM addresses only; non-owners add plain members', async () => {
    await db.seedPerson(OWNER, { admin: true });
    await refused(call(MEMBER, 'add_person', 'new2@btm-financial.com', 'New Two', false, false));
    await call(ADMIN, 'add_person', ' New2@BTM-financial.com ', 'New Two', false, false);
    expect(await person('new2@btm-financial.com')).toMatchObject({ name: 'New Two', added_by: ADMIN, has_history: false, active: true, admin: false, lead: null });
    await refused(call(ADMIN, 'add_person', 'new2@btm-financial.com', 'Again', false, false));
    await refused(call(ADMIN, 'add_person', 'someone@gmail.com', 'Outside', false, false));
    await refused(call(ADMIN, 'add_person', 'new3@btm-financial.com', 'New Three', true, false));
    await refused(call(ADMIN, 'add_person', 'new3@btm-financial.com', 'New Three', false, true));
    await call(OWNER, 'add_person', 'new4@btm-financial.com', 'New Four', true, false);
    expect((await person('new4@btm-financial.com')).admin).toBe(true);
  });

  it('roles are given only after first sign-in, unless by the owner', async () => {
    await db.seedPerson(OWNER, { admin: true });
    await refused(patch(ADMIN, 'update_person', NEW, { admin: true }));
    await refused(patch(ADMIN, 'update_person', NEW, { director: true }));
    await patch(OWNER, 'update_person', NEW, { director: true });
    expect((await person(NEW)).director).toBe(true);
    await patch(ADMIN, 'update_person', MEMBER, { admin: true });
    await patch(ADMIN, 'update_person', MEMBER, { admin: false, name: 'Mina Rao' });
    expect(await person(MEMBER)).toMatchObject({ admin: false, name: 'Mina Rao' });
    await refused(patch(MEMBER, 'update_person', MEMBER, { name: 'Me' }));
    await refused(patch(ADMIN, 'update_person', MEMBER, { has_history: false }));
  });

  it('the owner is never switched off, demoted or removed', async () => {
    await db.seedPerson(OWNER, { admin: true, has_history: false });
    await refused(patch(ADMIN, 'update_person', OWNER, { active: false }));
    await refused(patch(ADMIN, 'update_person', OWNER, { admin: false }));
    await refused(call(ADMIN, 'remove_person', OWNER));
    expect(await person(OWNER)).toMatchObject({ active: true, admin: true });
  });

  it('a leader must be switched on and signed in; lead_since is the server time', async () => {
    await refused(patch(ADMIN, 'update_person', MEMBER, { lead: NEW }));
    await refused(patch(ADMIN, 'update_person', MEMBER, { lead: OFF }));
    await refused(patch(ADMIN, 'update_person', MEMBER, { lead: MEMBER }));
    await refused(patch(MEMBER, 'update_person', MEMBER, { lead: ADMIN }));
    await patch(ADMIN, 'update_person', NEW, { lead: LEADER });
    expect(await person(NEW)).toMatchObject({ lead: LEADER, lead_name: 'Lea Leader' });
    expect(ms((await person(NEW)).lead_since)).toBe(Date.parse(NOW));
    await db.setNow('2026-12-18T07:00:00Z');
    await patch(ADMIN, 'update_person', NEW, { lead: LEADER });
    expect(ms((await person(NEW)).lead_since)).toBe(Date.parse(NOW));
    await patch(ADMIN, 'update_person', NEW, { lead: null });
    expect(await person(NEW)).toMatchObject({ lead: null, lead_name: null, lead_since: null });
  });

  it('people with history are switched off, not removed; removing clears them as leader', async () => {
    await refused(call(ADMIN, 'remove_person', MEMBER));
    await refused(call(MEMBER, 'remove_person', NEW));
    await call(ADMIN, 'remove_person', LEADER);
    expect(await person(LEADER)).toBeUndefined();
    expect(await person(MEMBER)).toMatchObject({ lead: null, lead_name: null, lead_since: null });
    await patch(ADMIN, 'update_person', MEMBER, { active: false });
    expect((await person(MEMBER)).active).toBe(false);
  });

  it('only admins mark someone invited', async () => {
    await refused(call(MEMBER, 'mark_invited', NEW));
    await call(ADMIN, 'mark_invited', NEW);
    expect(ms((await person(NEW)).invited_at)).toBe(Date.parse(NOW));
  });
});

describe('profiles', () => {
  it('each person edits only their own name, title, phone and photo, within the limits', async () => {
    const mine = (p: object) => db.as(MEMBER, 'select public.update_profile($1::jsonb)', [JSON.stringify(p)]);
    await mine({ title: 'Analyst', phone: '+91 98765 43210', photo: 'data:image/jpeg;base64,AAAA' });
    expect(await person(MEMBER)).toMatchObject({ title: 'Analyst', phone: '+91 98765 43210', photo: 'data:image/jpeg;base64,AAAA', admin: false });
    await refused(mine({ phone: 'call me' }));
    await refused(mine({ title: 'x'.repeat(81) }));
    await refused(mine({ photo: 'data:image/png;base64,AAAA' }));
    await refused(mine({ photo: 'data:image/jpeg;base64,' + 'A'.repeat(40000) }));
    await refused(mine({ name: '' }));
    await refused(mine({ admin: true }));
    await mine({ title: null });
    expect((await person(MEMBER)).title).toBeNull();
    await refused(db.as(OFF, 'select public.update_profile($1::jsonb)', [JSON.stringify({ title: 'Back' })]));
  });
});

describe('projects', () => {
  it('each person adds and renames their own projects, in their own order; names 1–40', async () => {
    const id = (await call(MEMBER, 'add_project', 'Website'))[0].r;
    const id2 = (await call(MEMBER, 'add_project', 'Sales'))[0].r;
    await call(ADMIN, 'add_project', 'Admin’s own');
    const rows = await db.root('select id, name, sort_order from public.projects where owner = $1 order by sort_order', [MEMBER]);
    expect(rows.map((r) => [r.id, r.name, r.sort_order])).toEqual([[id, 'Website', 1], [id2, 'Sales', 2]]);
    await patch(MEMBER, 'update_project', id, { name: 'Site', active: false });
    expect((await db.root('select name, active from public.projects where id = $1', [id]))[0]).toEqual({ name: 'Site', active: false });
    await refused(patch(MEMBER, 'update_project', id, { name: 'x'.repeat(41) }));
    await refused(call(MEMBER, 'add_project', ''));
    await refused(patch(ADMIN, 'update_project', id, { name: 'Not his' }));
    await refused(call(OFF, 'add_project', 'Switched off'));
  });
});

describe('the Daily Tracker import', () => {
  const lines = [
    { id: 'tracker-2026-12-10-01', text: 'Old tracker line from last week', status: 'done', project: 'p-web', date: '2026-12-10', target: null, doneDate: '2026-12-10' },
    { id: 'tracker-next-abc', text: 'Up next thing', status: 'planned', project: null, date: TODAY, target: null, doneDate: null },
  ];
  const projects = [{ id: 'p-web', name: 'Website', active: true, order: 1 }];
  const run = async (who: string, l: object[], p: object[] = projects) =>
    (await db.as(who, 'select public.import_history($1::jsonb, $2::jsonb) as r', [JSON.stringify(p), JSON.stringify(l)]))[0].r;

  it('only the owner imports; tracker-* ids only from import; old Up next lines close; re-import adds nothing', async () => {
    await db.seedPerson(OWNER, { admin: true, has_history: false });
    await refused(run(ADMIN, lines));
    expect(await run(OWNER, lines)).toEqual({ added: 2, skipped: 0, closed: 0 });
    expect((await person(OWNER)).has_history).toBe(true);
    expect((await db.root('select name from public.projects where id = $1', ['p-web']))[0].name).toBe('Website');
    expect(await run(OWNER, lines)).toEqual({ added: 0, skipped: 2, closed: 0 });

    expect(await run(OWNER, [lines[0]])).toEqual({ added: 0, skipped: 1, closed: 1 });
    const next = (await db.root(`select status, done_date::text as d from public.items where id = 'tracker-next-abc'`))[0];
    expect(next).toEqual({ status: 'done', d: TODAY });

    await refused(run(OWNER, [{ ...lines[0], id: 'other-1' }]));
    await refused(run(OWNER, [{ ...lines[0], id: 'tracker-future', date: '2026-12-19', doneDate: '2026-12-19' }]));
    await refused(run(OWNER, [{ ...lines[0], id: 'tracker-long', text: 'x'.repeat(251) }]));
  });
});
