// Runs against the auth and firestore emulators (npm run test:rules), with the real firestore.rules.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createFirebaseStore } from '../../src/store/firebase';
import { OWNER } from '../../src/lib/access';
import { addDays, istToday } from '../../src/lib/dates';
import type { Item, Person, Project, Session, Store } from '../../src/store/types';

const PROJECT = 'demo-btm-team-log';
const cfg = { firebase: { apiKey: 'fake-api-key', authDomain: 'localhost', projectId: PROJECT, appId: 'demo' }, tenantId: 'test-tenant' };
type TestStore = Store & { _signInWithCredentialForTest?: (email: string, name: string) => Promise<void>; _close?: () => Promise<void> };
const stores: TestStore[] = [];

async function wipe() {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
}
async function signedIn(email: string, name: string): Promise<TestStore> {
  const s = createFirebaseStore(cfg, { emulator: true }) as TestStore;
  stores.push(s);
  await s._signInWithCredentialForTest!(email, name);
  return s;
}
/** Waits until the watched value satisfies `ok`. */
function until<T>(watch: (cb: (v: T) => void) => () => void, ok: (v: T) => boolean, ms = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    let stop: (() => void) | undefined;
    const timer = setTimeout(() => { stop?.(); reject(new Error('timed out waiting')); }, ms);
    stop = watch((v) => { if (ok(v)) { clearTimeout(timer); queueMicrotask(() => stop?.()); resolve(v); } });
  });
}
const sessionIn = (s: Store) => until<Session>((cb) => s.onSession(cb), (x) => x.status === 'in' || x.status === 'out');

beforeEach(wipe);
afterEach(async () => { await Promise.all(stores.splice(0).map((s) => s._close?.())); });

describe('Firebase store on the emulators', () => {
  it('creates the owner\'s record, as admin, on their first sign-in', async () => {
    const owner = await signedIn(OWNER, 'Deepak Kumar');
    const s = await sessionIn(owner);
    expect(s).toMatchObject({ status: 'in', me: { email: OWNER, name: 'Deepak Kumar', admin: true, active: true } });
  });

  it('turns away a BTM person who is not on the team', async () => {
    const stranger = await signedIn('stranger@btm-financial.com', 'Stranger');
    expect(await sessionIn(stranger)).toEqual({ status: 'out', reason: 'not-on-team', email: 'stranger@btm-financial.com' });
  });

  it('turns away a switched-off person with the right reason', async () => {
    const owner = await signedIn(OWNER, 'Deepak Kumar');
    await sessionIn(owner);
    await owner.addPerson({ email: 'olga@btm-financial.com', name: 'Olga', admin: false, director: false });
    await owner.updatePerson('olga@btm-financial.com', { active: false });
    const olga = await signedIn('olga@btm-financial.com', 'Olga');
    expect(await sessionIn(olga)).toEqual({ status: 'out', reason: 'switched-off', email: 'olga@btm-financial.com' });
  });

  it('lets an added member log a first line, which only they and admins see', async () => {
    const owner = await signedIn(OWNER, 'Deepak Kumar');
    await sessionIn(owner);
    await owner.addPerson({ email: ' Mina@BTM-Financial.com ', name: 'Mina', admin: false, director: false });

    const mina = await signedIn('mina@btm-financial.com', 'Mina');
    expect(await sessionIn(mina)).toMatchObject({ status: 'in', me: { email: 'mina@btm-financial.com', hasHistory: false } });
    const today = istToday();
    await mina.addItem({ text: 'Website review with the vendor', status: 'progress', project: null, date: today, target: null });

    const mine = await until<Item[]>((cb) => mina.watchDays({ from: today, to: today }, cb), (v) => v.length === 1);
    expect(mine[0]).toMatchObject({ owner: 'mina@btm-financial.com', text: 'Website review with the vendor', status: 'progress', doneDate: null });
    expect(await sessionIn(mina)).toMatchObject({ me: { hasHistory: true } });

    const seen = await until<Item[]>((cb) => owner.watchDays({ from: today, to: today }, cb), (v) => v.length === 1);
    expect(seen[0].owner).toBe('mina@btm-financial.com');

    await mina.updateItem(mine[0].id, { status: 'done' });
    const done = await until<Item[]>((cb) => mina.watchDays({ from: today, to: today }, cb), (v) => v[0]?.status === 'done');
    expect(done[0].doneDate).toBe(today);
  });

  it('lets a team leader see their team member\'s lines, read-only', async () => {
    const owner = await signedIn(OWNER, 'Deepak Kumar');
    await sessionIn(owner);
    await owner.addPerson({ email: 'mina@btm-financial.com', name: 'Mina', admin: false, director: false });
    await owner.addPerson({ email: 'mo@btm-financial.com', name: 'Mo', admin: false, director: false });
    const mina = await signedIn('mina@btm-financial.com', 'Mina');
    await sessionIn(mina);
    const mo = await signedIn('mo@btm-financial.com', 'Mo');
    await sessionIn(mo);
    const today = istToday();
    await mina.addItem({ text: 'Client emails: follow-ups', status: 'progress', project: null, date: today, target: null });
    await until<Person[]>((cb) => owner.watchPeople(cb), (v) => v.find((p) => p.email === 'mo@btm-financial.com')?.lastSignInAt != null);

    await owner.updatePerson('mina@btm-financial.com', { lead: 'mo@btm-financial.com' });
    const s = await until<Session>((cb) => mo.onSession(cb), (x) => x.status === 'in' && x.team.length === 1);
    expect(s.status === 'in' && s.team[0]).toMatchObject({ email: 'mina@btm-financial.com', leadName: 'Mo' });

    const seen = await until<Item[]>((cb) => mo.watchDays({ from: today, to: today }, cb), (v) => v.length === 1);
    expect(seen[0].owner).toBe('mina@btm-financial.com');
    const open = await until<Item[]>((cb) => mo.watchOpen({}, cb), (v) => v.length === 1);
    expect(open[0].owner).toBe('mina@btm-financial.com');
    const people = await until<Person[]>((cb) => mo.watchPeople(cb), (v) => v.length === 2);
    expect(people.map((p) => p.email).sort()).toEqual(['mina@btm-financial.com', 'mo@btm-financial.com']);
    await expect(mo.updateItem(seen[0].id, { status: 'waiting' })).rejects.toThrow('You can only change your own lines.');
  });

  it('shows a new or returning leader their team without a reload, and clears a removed leader', async () => {
    const owner = await signedIn(OWNER, 'Deepak Kumar');
    await sessionIn(owner);
    // Lee signs in before being added, then is added while signed in.
    const lee = await signedIn('lee@btm-financial.com', 'Lee');
    expect(await sessionIn(lee)).toMatchObject({ status: 'out', reason: 'not-on-team' });
    await owner.addPerson({ email: 'lee@btm-financial.com', name: 'Lee', admin: false, director: false });
    await until<Session>((cb) => lee.onSession(cb), (x) => x.status === 'in');
    await owner.addPerson({ email: 'mina@btm-financial.com', name: 'Mina', admin: false, director: false });
    await until<Person[]>((cb) => owner.watchPeople(cb), (v) => v.find((p) => p.email === 'lee@btm-financial.com')?.lastSignInAt != null);
    await owner.updatePerson('mina@btm-financial.com', { lead: 'lee@btm-financial.com' });
    await until<Session>((cb) => lee.onSession(cb), (x) => x.status === 'in' && x.team.length === 1);

    // Switched off and on again: the team comes back without a reload.
    await owner.updatePerson('lee@btm-financial.com', { active: false });
    await until<Session>((cb) => lee.onSession(cb), (x) => x.status === 'out');
    await owner.updatePerson('lee@btm-financial.com', { active: true });
    await until<Session>((cb) => lee.onSession(cb), (x) => x.status === 'in' && x.team.length === 1);

    // Removed (no lines yet): their team no longer points at them.
    await owner.removePerson('lee@btm-financial.com');
    const people = await until<Person[]>((cb) => owner.watchPeople(cb), (v) => !v.some((p) => p.email === 'lee@btm-financial.com'));
    expect(people.find((p) => p.email === 'mina@btm-financial.com')).toMatchObject({ lead: null, leadName: null, leadSince: null });
  });

  it('brings in the owner\'s old history once, with its projects', async () => {
    const owner = await signedIn(OWNER, 'Deepak Kumar');
    await sessionIn(owner);
    const old = addDays(istToday(), -40);
    const lines = [
      { id: `tracker-${old}-0`, text: 'Set up Claude on the work PC, with plan and account switching', status: 'done' as const, project: 'it', date: old, target: null, doneDate: old },
      { id: 'tracker-next-0', text: 'Client emails: the rest of the list', status: 'progress' as const, project: 'it', date: istToday(), target: null, doneDate: null },
    ];
    const projects = [{ id: 'it', name: 'IT setup', active: true, order: 1 }];
    expect(await owner.importHistory({ projects, lines })).toEqual({ added: 2, skipped: 0, closed: 0 });
    expect(await owner.importHistory({ projects, lines })).toEqual({ added: 0, skipped: 2, closed: 0 });
    // When the Up next item leaves the tracker's list, the next run marks it done.
    expect(await owner.importHistory({ projects, lines: [lines[0]] })).toEqual({ added: 0, skipped: 1, closed: 1 });
    expect(await until<string | null>((cb) => owner.watchEarliest(OWNER, cb), (d) => d === old)).toBe(old);
    const p = await until<Project[]>((cb) => owner.watchProjects(cb), (v) => v.length === 1);
    expect(p[0]).toMatchObject({ id: 'it', name: 'IT setup' });
  });

  it('gives a plain message when a member asks for the team list', async () => {
    const owner = await signedIn(OWNER, 'Deepak Kumar');
    await sessionIn(owner);
    await owner.addPerson({ email: 'mo@btm-financial.com', name: 'Mo', admin: false, director: false });
    const mo = await signedIn('mo@btm-financial.com', 'Mo');
    await sessionIn(mo);
    expect(() => mo.watchPeople(() => {})).toThrow('Only Directors and admins can see the team.');
    const people = await until<Person[]>((cb) => owner.watchPeople(cb), (v) => v.length === 2);
    expect(people.map((p) => p.email).sort()).toEqual([OWNER, 'mo@btm-financial.com']);
  });
});
