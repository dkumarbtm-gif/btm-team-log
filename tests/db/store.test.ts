// The real Supabase store, end to end against the real database rules (PGlite through tests/db/pgapi).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseStore } from '../../src/store/supabase';
import { MSG } from '../../src/store/checks';
import type { Comment, InboxEntry, Item, Person, Project, Session, Store } from '../../src/store/types';
import { newDb, NOW, OWNER, TODAY, type Db } from './harness';
import { createPgApi, type PgApi } from './pgapi';

const RAVI = 'ravi@btm-financial.com'; // admin
const ASHA = 'asha@btm-financial.com'; // Director
const KARAN = 'karan@btm-financial.com'; // leads Meera
const MEERA = 'meera@btm-financial.com';
const OFF = 'vikram@btm-financial.com';

let db: Db;
let stores: Array<{ _close?: () => void }> = [];
beforeAll(async () => { db = await newDb(); });
beforeEach(async () => {
  await db.reset();
  await db.seedPerson(RAVI, { admin: true, name: 'Ravi Menon' });
  await db.seedPerson(ASHA, { director: true, name: 'Asha Rao' });
  await db.seedPerson(KARAN, { name: 'Karan Shah' });
  await db.seedPerson(MEERA, { name: 'Meera Iyer', lead: KARAN, lead_name: 'Karan Shah', lead_since: '2026-12-17T06:00:00Z' });
  await db.seedPerson(OFF, { name: 'Vikram Das', active: false });
});
afterEach(() => { stores.forEach((s) => s._close?.()); stores = []; vi.unstubAllGlobals(); });

/** A store signed in as `email` (Microsoft unless another provider is given), once the session settles. */
async function open(email: string, o: { provider?: string; name?: string } = {}): Promise<{ store: Store & { _close?: () => void }; api: PgApi; session: Session }> {
  const api = createPgApi(db);
  api.signInAs(email, o);
  const store = createSupabaseStore(api, { now: () => new Date(NOW), debounceMs: 0 });
  stores.push(store);
  const session = await settled(store);
  return { store, api, session };
}
function settled(store: Store): Promise<Session> {
  return new Promise((resolve) => {
    const stop = store.onSession((s) => {
      if (s.status !== 'loading') { queueMicrotask(() => stop()); resolve(s); }
    });
  });
}
/** The newest value a watch gives that passes `ok`. */
async function seen<T>(watch: (cb: (v: T) => void) => () => void, ok: (v: T) => boolean = () => true): Promise<T> {
  let last: T | undefined;
  const stop = watch((v) => { last = v; });
  try {
    await vi.waitFor(() => { if (last === undefined || !ok(last)) throw new Error('not yet'); }, { timeout: 4000 });
    return last as T;
  } finally { stop(); }
}
const week = (s: Store, owner?: string) => seen<Item[]>((cb) => s.watchDays({ owner, from: '2026-12-14', to: '2026-12-20' }, cb));

describe('signing in', () => {
  it('the owner’s first sign-in creates their record and signs them in as admin', async () => {
    const { session } = await open(OWNER, { name: 'Deepak Kumar' });
    expect(session).toMatchObject({ status: 'in', me: { email: OWNER, name: 'Deepak Kumar', admin: true }, access: { isOwner: true, seesAll: true } });
    expect((await db.root('select admin from public.people where email = $1', [OWNER]))[0].admin).toBe(true);
  });

  it('turns away someone not on the team, switched off, or not signed in with Microsoft', async () => {
    expect((await open('stranger@btm-financial.com')).session).toEqual({ status: 'out', reason: 'not-on-team', email: 'stranger@btm-financial.com' });
    expect((await open(OFF)).session).toEqual({ status: 'out', reason: 'switched-off', email: OFF });
    expect((await open(MEERA, { provider: 'email' })).session).toMatchObject({ status: 'out', reason: 'wrong-provider' });
    expect((await open('someone@gmail.com')).session).toMatchObject({ status: 'out', reason: 'wrong-domain' });
  });

  it('a leader’s session carries their team, and watchPeople gives them and their team', async () => {
    const { store, session } = await open(KARAN);
    expect(session.status === 'in' && session.team.map((p) => p.email)).toEqual([MEERA]);
    expect((await seen<Person[]>((cb) => store.watchPeople(cb))).map((p) => p.email)).toEqual([KARAN, MEERA]);
  });

  it('the same person reported again (tab back in view, hourly refresh) changes nothing and writes nothing', async () => {
    const { store, api } = await open(MEERA);
    const statuses: string[] = [];
    const stop = store.onSession((s) => statuses.push(s.status));
    await db.setNow('2026-12-18T07:00:00Z');
    api.signInAs(MEERA);
    api.signInAs(MEERA);
    await new Promise((r) => setTimeout(r, 100));
    stop();
    expect(new Set(statuses)).toEqual(new Set(['in'])); // never back to Loading
    const stamp = (await db.root('select last_sign_in_at from public.people where email = $1', [MEERA]))[0].last_sign_in_at;
    expect(new Date(stamp).getTime()).toBe(Date.parse(NOW));
  });

  it('signing out ends the session', async () => {
    const { store } = await open(MEERA);
    await store.signOut();
    expect(await seen<Session>((cb) => store.onSession(cb))).toEqual({ status: 'signed-out' });
  });
});

describe('log lines', () => {
  it('adds, changes and deletes a line, and the week follows', async () => {
    const { store } = await open(MEERA);
    await store.addItem({ text: 'Call the vendor about the quote', status: 'planned', project: null, date: TODAY, target: '2026-12-22' });
    const line = (await seen<Item[]>((cb) => store.watchDays({ from: '2026-12-14', to: '2026-12-20' }, cb), (v) => v.length === 1))[0];
    expect(line).toMatchObject({ owner: MEERA, text: 'Call the vendor about the quote', status: 'planned', date: TODAY, target: '2026-12-22', assignedBy: null, commentCount: 0 });
    expect(line.createdAt).toBe(Date.parse(NOW));
    await store.updateItem(line.id, { status: 'done' });
    expect((await seen<Item[]>((cb) => store.watchOpen({}, cb)))).toEqual([]);
    expect((await week(store))[0]).toMatchObject({ status: 'done', doneDate: TODAY });
    await store.deleteItem(line.id);
    expect(await seen<Item[]>((cb) => store.watchDays({ from: '2026-12-14', to: '2026-12-20' }, cb), (v) => v.length === 0)).toEqual([]);
  });

  it('reads lines that finished in the range though they started before it, and a log newest first', async () => {
    const early = await db.seedItem(MEERA, { date: '2026-12-01', status: 'done', done_date: '2026-12-15' });
    await db.seedItem(MEERA, { date: '2026-12-02', status: 'progress', done_date: null, text: 'Still going' });
    const { store } = await open(MEERA);
    expect((await week(store)).map((i) => i.id)).toEqual([early]);
    const log = await seen<{ items: Item[]; more: boolean }>((cb) => store.watchLog(MEERA, 1, (items, more) => cb({ items, more })));
    expect(log.items.map((i) => i.date)).toEqual(['2026-12-02']);
    expect(log.more).toBe(true);
    expect(await seen<string | null>((cb) => store.watchEarliest(MEERA, cb))).toBe('2026-12-01');
  });

  it('a member asking for someone else’s lines is refused in plain words', async () => {
    const { store } = await open(MEERA);
    expect(() => store.watchDays({ owner: RAVI, from: '2026-12-14', to: '2026-12-20' }, () => {})).toThrow(MSG.ownLog);
  });

  it('old done lines show the app’s message; a refusal by the database shows the permission message', async () => {
    const old = await db.seedItem(MEERA, { date: '2026-12-01', status: 'done', done_date: '2026-12-01' });
    const { store } = await open(MEERA);
    await expect(store.updateItem(old, { status: 'progress' })).rejects.toThrow(MSG.oldDone);
    await db.root('update public.people set active = false where email = $1', [MEERA]); // switched off mid-session
    await expect(store.addItem({ text: 'After being switched off', status: 'planned', project: null, date: TODAY, target: null })).rejects.toThrow(MSG.denied);
  });
});

describe('assigned tasks, comments and the Inbox', () => {
  it('Karan assigns Meera a task; it reaches her week and her Inbox until she opens it', async () => {
    const karan = (await open(KARAN)).store;
    await karan.assignTask({ to: MEERA, text: 'Review the Q4 numbers', project: null, target: '2026-12-22' });
    await expect(karan.assignTask({ to: ASHA, text: 'Not my team', project: null, target: null })).rejects.toThrow(MSG.assignWho);
    const meera = (await open(MEERA)).store;
    expect((await week(meera))[0]).toMatchObject({ text: 'Review the Q4 numbers', status: 'planned', assignedBy: KARAN, assignedByName: 'Karan Shah' });
    const inbox = await seen<InboxEntry[]>((cb) => meera.watchInbox(cb), (v) => v.length > 0);
    expect(inbox.map((e) => [e.kind, e.item.text])).toEqual([['task', 'Review the Q4 numbers']]);
    await meera.markInboxSeen();
    expect(await seen<InboxEntry[]>((cb) => meera.watchInbox(cb), (v) => v.length === 0)).toEqual([]);
    const task = (await week(meera))[0];
    await expect(meera.updateItem(task.id, { text: 'Meera rewords it' })).rejects.toThrow(MSG.assignedOnly);
    await meera.updateItem(task.id, { status: 'progress' });
    await karan.updateItem(task.id, { text: 'Review the Q3 and Q4 numbers' });
    await karan.deleteItem(task.id);
    expect(await seen<Item[]>((cb) => meera.watchDays({ from: '2026-12-14', to: '2026-12-20' }, cb), (v) => v.length === 0)).toEqual([]);
  });

  it('comments go both ways, with counts, and only the author deletes theirs', async () => {
    const line = await db.seedItem(MEERA);
    const meera = (await open(MEERA)).store;
    const karan = (await open(KARAN)).store;
    const asha = (await open(ASHA)).store;
    await meera.addComment(line, '  Done, see the shared folder ');
    await karan.addComment(line, 'Thanks, looks good');
    await expect(asha.addComment(line, 'Directors read only')).rejects.toThrow(MSG.commentWho);
    const thread = await seen<Comment[]>((cb) => asha.watchComments(line, cb), (v) => v.length === 2);
    expect(thread.map((c) => [c.authorName, c.body])).toEqual([['Meera Iyer', 'Done, see the shared folder'], ['Karan Shah', 'Thanks, looks good']]);
    expect((await week(meera))[0].commentCount).toBe(2);
    const inbox = await seen<InboxEntry[]>((cb) => karan.watchInbox(cb));
    expect(inbox.map((e) => e.kind === 'comment' && e.comment.body)).toEqual(['Done, see the shared folder']);
    await expect(meera.deleteComment(thread[1].id)).rejects.toThrow(MSG.commentNotYours);
    await karan.deleteComment(thread[1].id);
    expect((await seen<Comment[]>((cb) => meera.watchComments(line, cb), (v) => v.length === 1))).toHaveLength(1);
  });
});

describe('people, projects, profile and import', () => {
  it('an admin adds a person, sets a leader and a project; a person edits their profile', async () => {
    const ravi = (await open(RAVI)).store;
    await ravi.addPerson({ email: 'New.Person@btm-financial.com', name: 'New Person', admin: false, director: false });
    await expect(ravi.addPerson({ email: 'new.person@btm-financial.com', name: 'Again', admin: false, director: false })).rejects.toThrow(MSG.exists);
    await ravi.updatePerson('new.person@btm-financial.com', { lead: KARAN });
    const people = await seen<Person[]>((cb) => ravi.watchPeople(cb), (v) => v.some((p) => p.email === 'new.person@btm-financial.com' && p.lead === KARAN));
    expect(people.find((p) => p.email === 'new.person@btm-financial.com')).toMatchObject({ leadName: 'Karan Shah', leadSince: Date.parse(NOW) });
    await ravi.addProject('  Website  ');
    const projects = await seen<Project[]>((cb) => ravi.watchProjects(cb), (v) => v.length === 1);
    expect(projects[0]).toMatchObject({ name: 'Website', active: true, order: 1 });
    await ravi.updateProject(projects[0].id, { name: 'BTM Website', order: 3 });
    expect((await seen<Project[]>((cb) => ravi.watchProjects(cb), (v) => v[0]?.name === 'BTM Website'))[0].order).toBe(3);

    const meera = (await open(MEERA)).store;
    await meera.updateProfile({ title: 'Analyst', phone: '+91 98765 43210' });
    expect(await seen<Session>((cb) => meera.onSession(cb), (s) => s.status === 'in' && s.me.title === 'Analyst')).toMatchObject({ me: { phone: '+91 98765 43210' } });
    await expect(meera.addPerson({ email: 'x@btm-financial.com', name: 'X', admin: false, director: false })).rejects.toThrow(MSG.admins);
  });

  it('the owner imports the Daily Tracker', async () => {
    const { store } = await open(OWNER);
    const lines = [{ id: 'tracker-2026-12-10-01', text: 'Old tracker line', status: 'done' as const, project: 'p-web', date: '2026-12-10', target: null, doneDate: '2026-12-10' }];
    const projects = [{ id: 'p-web', name: 'Website', active: true, order: 1 }];
    expect(await store.importHistory({ projects, lines })).toEqual({ added: 1, skipped: 0, closed: 0 });
    expect(await store.importHistory({ projects, lines })).toEqual({ added: 0, skipped: 1, closed: 0 });
  });
});

describe('sending invites from Outlook', () => {
  const mail = { subject: 'You’re invited to BTM Team Log', html: '<p>Hi</p>', inline: [] };

  it('without Microsoft’s permission it asks for it and sends nothing', async () => {
    const { store, api } = await open(RAVI);
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await expect(store.sendInvite({ email: MEERA, name: 'Meera Iyer' } as Person, mail)).rejects.toThrow(MSG.mailAllow);
    expect(api.signInCalls).toEqual([['email', 'Mail.Send']]);
    expect(fetchSpy).not.toHaveBeenCalled();

    api.setProviderToken('token-without-mail-send');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 403 })));
    await expect(store.sendInvite({ email: MEERA, name: 'Meera Iyer' } as Person, mail)).rejects.toThrow(MSG.mailAllow);
    expect((await db.root('select invited_at from public.people where email = $1', [MEERA]))[0].invited_at).toBeNull();
  });

  it('with permission it sends from the admin’s Outlook and marks them invited', async () => {
    const { store, api } = await open(RAVI);
    api.setProviderToken('graph-token');
    const fetchSpy = vi.fn(async () => new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', fetchSpy);
    await store.sendInvite({ email: MEERA, name: 'Meera Iyer' } as Person, mail);
    expect(fetchSpy).toHaveBeenCalledOnce();
    expect((fetchSpy.mock.calls[0] as unknown[])[1]).toMatchObject({ headers: { Authorization: 'Bearer graph-token' } });
    expect((await db.root('select invited_at from public.people where email = $1', [MEERA]))[0].invited_at).not.toBeNull();
  });
});

describe('departments, personal projects and details (Supabase store)', () => {
  it('adds a person with a department and a leader; personal projects; details round trip', async () => {
    const ravi = (await open(RAVI)).store;
    await ravi.addPerson({ email: 'sam@btm-financial.com', name: 'Sam Roy', admin: false, director: false, department: 'Sales', lead: KARAN });
    const sam = (await seen<Person[]>((cb) => ravi.watchPeople(cb), (v) => v.some((p) => p.email === 'sam@btm-financial.com')))
      .find((p) => p.email === 'sam@btm-financial.com');
    expect(sam).toMatchObject({ department: 'Sales', lead: KARAN, leadName: 'Karan Shah' });
    await ravi.updatePerson(MEERA, { department: 'Sales' });

    const meera = (await open(MEERA)).store;
    const id = await meera.addProject('Newsletter');
    expect(await meera.addProject(' newsletter ')).toBe(id);
    expect((await seen<Project[]>((cb) => meera.watchProjects(cb), (v) => v.length === 1))[0]).toMatchObject({ id, name: 'Newsletter', owner: MEERA });
    await meera.addItem({ text: 'Draft the December newsletter', status: 'progress', project: id, date: TODAY, target: null, details: 'Sections: events, wins.' });
    const line = (await week(meera))[0];
    expect(line).toMatchObject({ project: id, details: 'Sections: events, wins.' });
    await meera.updateItem(line.id, { details: 'Sections: events, wins, joiners.' });
    expect((await seen<Item[]>((cb) => meera.watchDays({ from: '2026-12-14', to: '2026-12-20' }, cb), (v) => v[0]?.details === 'Sections: events, wins, joiners.'))[0].details)
      .toBe('Sections: events, wins, joiners.');

    await meera.updateProject(id, { description: 'Monthly newsletter', links: [{ label: 'Drafts', url: 'https://example.com/drafts' }] });
    expect((await seen<Project[]>((cb) => meera.watchProjects(cb), (v) => v[0]?.description === 'Monthly newsletter'))[0])
      .toMatchObject({ description: 'Monthly newsletter', links: [{ label: 'Drafts', url: 'https://example.com/drafts' }] });
    await expect(meera.updateProject(id, { links: [{ label: 'Run', url: 'javascript:alert(1)' }] })).rejects.toThrow(/web address/);

    const karan = (await open(KARAN)).store;
    expect((await seen<Project[]>((cb) => karan.watchProjects(cb), (v) => v.length === 1))[0].name).toBe('Newsletter');
    const karans = await karan.addProject('Leads');
    await expect(karan.assignTask({ to: MEERA, text: 'Use Karan’s project', project: karans, target: null })).rejects.toThrow(MSG.projectNotYours);
    await karan.assignTask({ to: MEERA, text: 'Review the Q4 numbers', project: id, target: null, details: 'Start with the summary tab' });
    expect((await seen<Item[]>((cb) => meera.watchDays({ from: '2026-12-14', to: '2026-12-20' }, cb), (v) => v.length === 2))
      .find((i) => i.text === 'Review the Q4 numbers')).toMatchObject({ project: id, details: 'Start with the summary tab' });
    const asha = (await open(ASHA)).store;
    expect((await seen<Project[]>((cb) => asha.watchProjects(cb), (v) => v.length === 2)).map((p) => p.name).sort()).toEqual(['Leads', 'Newsletter']);
  });
});
