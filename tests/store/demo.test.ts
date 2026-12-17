import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoStore } from '../../src/store/demo';
import { demoData } from '../fixtures/sample';
import { OWNER } from '../../src/lib/access';
import type { Item, Person, Project, Session } from '../../src/store/types';

const NOW = () => new Date('2026-12-18T06:00:00Z'); // 11:30 in India, Friday 18 Dec 2026
const MEMBER = 'member1@btm-financial.com';
const DIRECTOR = 'director@btm-financial.com';

let s: ReturnType<typeof createDemoStore>;
beforeEach(() => { s = createDemoStore({ now: NOW, storage: null, seed: demoData }); });

const latest = <T,>(watch: (cb: (v: T) => void) => () => void): T => {
  let v: T | undefined;
  const stop = watch((x) => { v = x; });
  stop();
  return v as T;
};
const session = () => latest<Session>((cb) => s.onSession(cb));
const me = (): Person => { const x = session(); if (x.status !== 'in') throw new Error('not in'); return x.me; };
const week = (q: { owner?: string } = {}) => latest<Item[]>((cb) => s.watchDays({ ...q, from: '2026-12-14', to: '2026-12-20' }, cb));
const valid = { text: 'Website review with the vendor', status: 'done' as const, project: null, date: '2026-12-18', target: null };

describe('demo store', () => {
  it('uses the India date from its clock', () => {
    expect(s.today()).toBe('2026-12-18');
  });

  it('shows a member only their own lines', () => {
    s.viewAs(MEMBER);
    const items = week();
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.owner === MEMBER)).toBe(true);
  });

  it('refuses a member asking for someone else\'s lines', () => {
    s.viewAs(MEMBER);
    expect(() => s.watchDays({ owner: DIRECTOR, from: '2026-12-14', to: '2026-12-20' }, () => {})).toThrow('You can only see your own log.');
  });

  it('shows a Director everyone\'s lines', () => {
    s.viewAs(DIRECTOR);
    expect(new Set(week().map((i) => i.owner)).size).toBeGreaterThanOrEqual(3);
  });

  it('adds a cleaned line, done today, and marks the person as having history', async () => {
    s.viewAs('member3@btm-financial.com');
    expect(me().hasHistory).toBe(false);
    await s.addItem({ ...valid, text: '  Website review\nwith vendor ' });
    const added = latest<Item[]>((cb) => s.watchDays({ from: '2026-12-18', to: '2026-12-18' }, cb));
    expect(added.map((i) => [i.text, i.status, i.doneDate])).toEqual([['Website review with vendor', 'done', '2026-12-18']]);
    expect(me().hasHistory).toBe(true);
  });

  it('refuses lines outside the 7-day window and bad text', async () => {
    s.viewAs(MEMBER);
    await expect(s.addItem({ ...valid, date: '2026-12-11' })).rejects.toThrow('You can add lines for the last 7 days only.');
    await expect(s.addItem({ ...valid, date: '2026-12-19' })).rejects.toThrow('You can add lines for the last 7 days only.');
    await expect(s.addItem({ ...valid, text: 'ab' })).rejects.toThrow('Write at least 3 characters.');
  });

  it('lets an old open line be finished but not reworded', async () => {
    s.viewAs(MEMBER);
    const open = latest<Item[]>((cb) => s.watchOpen({}, cb));
    const old = open.find((i) => i.date < '2026-12-12');
    expect(old).toBeDefined();
    await expect(s.updateItem(old!.id, { text: 'new words here' })).rejects.toThrow('This line is more than 7 days old, so only its status and target date can change.');
    await s.updateItem(old!.id, { status: 'done' });
    const done = latest<Item[]>((cb) => s.watchDays({ from: '2026-12-18', to: '2026-12-18' }, cb)).find((i) => i.id === old!.id);
    expect(done?.doneDate).toBe('2026-12-18');
  });

  it('refuses changes to someone else\'s line, even for the owner', async () => {
    s.viewAs(OWNER);
    const other = week({ owner: MEMBER })[0];
    await expect(s.updateItem(other.id, { status: 'waiting' })).rejects.toThrow('You can only change your own lines.');
  });

  it('adds people by normalised BTM email only', async () => {
    s.viewAs(OWNER);
    await s.addPerson({ email: ' Arun.M@BTM-Financial.com ', name: 'Arun', admin: false, director: false });
    const people = latest<Person[]>((cb) => s.watchPeople(cb));
    expect(people.find((p) => p.email === 'arun.m@btm-financial.com')).toMatchObject({ active: true, hasHistory: false, invitedAt: null });
    await expect(s.addPerson({ email: 'x@gmail.com', name: 'X', admin: false, director: false })).rejects.toThrow('Only @btm-financial.com addresses can be added.');
  });

  it('protects the owner and people with history', async () => {
    s.viewAs(OWNER);
    await expect(s.updatePerson(OWNER, { active: false })).rejects.toThrow('The owner can’t be switched off or lose admin.');
    await expect(s.removePerson(MEMBER)).rejects.toThrow('This person has log lines. Switch them off instead, so their history is kept.');
    await s.removePerson('member3@btm-financial.com');
    expect(latest<Person[]>((cb) => s.watchPeople(cb)).some((p) => p.email === 'member3@btm-financial.com')).toBe(false);
  });

  it('gives roles only after a first sign-in, and adds new people as members (other admins)', async () => {
    s.viewAs('admin@btm-financial.com');
    await expect(s.updatePerson('member3@btm-financial.com', { director: true })).rejects.toThrow('They need to sign in once before they can be made admin or Director.');
    await expect(s.addPerson({ email: 'new@btm-financial.com', name: 'New', admin: true, director: false })).rejects.toThrow('New people start as members. Only the owner can add someone as admin or Director straight away.');
    await s.updatePerson('member2@btm-financial.com', { director: true });
    expect(latest<Person[]>((cb) => s.watchPeople(cb)).find((p) => p.email === 'member2@btm-financial.com')?.director).toBe(true);
  });

  it('lets the owner add an admin straight away', async () => {
    s.viewAs(OWNER);
    await s.addPerson({ email: 'pnair@btm-financial.com', name: 'Priya Nair', admin: true, director: false });
    await s.updatePerson('member3@btm-financial.com', { director: true });
    const people = latest<Person[]>((cb) => s.watchPeople(cb));
    expect(people.find((p) => p.email === 'pnair@btm-financial.com')?.admin).toBe(true);
    expect(people.find((p) => p.email === 'member3@btm-financial.com')?.director).toBe(true);
  });

  it('lets only admins manage people', async () => {
    s.viewAs(DIRECTOR);
    await expect(s.addPerson({ email: 'new@btm-financial.com', name: 'New', admin: false, director: false })).rejects.toThrow('Only admins can manage people.');
  });

  it('records when an invite was opened', async () => {
    s.viewAs(OWNER);
    await s.markInvited(MEMBER);
    expect(latest<Person[]>((cb) => s.watchPeople(cb)).find((p) => p.email === MEMBER)?.invitedAt).toBe(NOW().getTime());
  });

  it('lets a team leader see their team, and only their team', () => {
    s.viewAs('member2@btm-financial.com');
    const owners = new Set(week().map((i) => i.owner));
    expect([...owners].every((o) => ['member1@btm-financial.com', 'member2@btm-financial.com', 'member3@btm-financial.com'].includes(o))).toBe(true);
    expect(owners.has('member1@btm-financial.com')).toBe(true);
    expect(() => s.watchDays({ owner: DIRECTOR, from: '2026-12-14', to: '2026-12-20' }, () => {})).toThrow('You can only see your own log and your team’s.');
    expect(latest<Person[]>((cb) => s.watchPeople(cb)).map((p) => p.email).sort()).toEqual(['member1@btm-financial.com', 'member2@btm-financial.com', 'member3@btm-financial.com']);
  });

  it('never lets a team leader change their team\'s lines', async () => {
    s.viewAs('member2@btm-financial.com');
    const meeras = week({ owner: MEMBER })[0];
    await expect(s.updateItem(meeras.id, { status: 'waiting' })).rejects.toThrow('You can only change your own lines.');
  });

  it('sets team leaders only to people who are switched on and have signed in, never to themselves', async () => {
    s.viewAs(OWNER);
    await expect(s.updatePerson(MEMBER, { lead: 'member3@btm-financial.com' })).rejects.toThrow('Pick someone who is switched on and has signed in at least once.');
    await expect(s.updatePerson(MEMBER, { lead: 'off@btm-financial.com' })).rejects.toThrow('Pick someone who is switched on and has signed in at least once.');
    await expect(s.updatePerson(MEMBER, { lead: MEMBER })).rejects.toThrow('Someone can’t be their own team leader.');
    await s.updatePerson(MEMBER, { lead: DIRECTOR });
    const meera = () => latest<Person[]>((cb) => s.watchPeople(cb)).find((p) => p.email === MEMBER)!;
    expect([meera().lead, meera().leadName]).toEqual([DIRECTOR, 'Asha Rao']);
    await s.updatePerson(MEMBER, { lead: null });
    expect([meera().lead, meera().leadName]).toEqual([null, null]);
  });

  it('clears a removed leader from their team', async () => {
    s.viewAs(OWNER);
    await s.addPerson({ email: 'lee@btm-financial.com', name: 'Lee', admin: false, director: false });
    s.viewAs('lee@btm-financial.com');
    s.viewAs(OWNER);
    await s.updatePerson('member3@btm-financial.com', { lead: 'lee@btm-financial.com' });
    await s.removePerson('lee@btm-financial.com');
    const neha = latest<Person[]>((cb) => s.watchPeople(cb)).find((p) => p.email === 'member3@btm-financial.com')!;
    expect([neha.lead, neha.leadName, neha.leadSince]).toEqual([null, null, null]);
  });

  it('tells a leader who is on their team', () => {
    s.viewAs('member2@btm-financial.com');
    const x = session();
    expect(x.status === 'in' && x.team.map((p) => p.email).sort()).toEqual(['member1@btm-financial.com', 'member3@btm-financial.com']);
  });

  it('starts with only the owner when there is no sample', () => {
    const empty = createDemoStore({ now: NOW, storage: null });
    const x = latest<Session>((cb) => empty.onSession(cb));
    expect(x.status === 'in' && x.me.email).toBe(OWNER);
    expect(latest<Person[]>((cb) => empty.watchPeople(cb)).map((p) => p.email)).toEqual([OWNER]);
  });

  it('brings in history once, then only what is new, for the owner only', async () => {
    s.viewAs(OWNER);
    const projects: Project[] = [{ id: 'it', name: 'IT setup', active: true, order: 1 }];
    const lines = [{ id: 'tracker-2026-11-05-0', text: 'Set up Claude on the work PC', status: 'done' as const, project: 'it', date: '2026-11-05', target: null, doneDate: '2026-11-05' }];
    expect(await s.importHistory({ projects, lines })).toEqual({ added: 1, skipped: 0, closed: 0 });
    expect(await s.importHistory({ projects, lines })).toEqual({ added: 0, skipped: 1, closed: 0 });
    s.viewAs(MEMBER);
    await expect(s.importHistory({ projects, lines })).rejects.toThrow('Only the owner can bring in the Daily Tracker history.');
  });

  it('saves your own profile, cleaned and checked', async () => {
    s.viewAs(MEMBER);
    await s.updateProfile({ name: '  Meera  Iyer ', title: ' Sales associate ', phone: '+91 98765 43210', photo: 'data:image/jpeg;base64,/9j/AAAA' });
    expect(me()).toMatchObject({ name: 'Meera Iyer', title: 'Sales associate', phone: '+91 98765 43210', photo: 'data:image/jpeg;base64,/9j/AAAA' });
    await s.updateProfile({ title: '  ', phone: '' });
    expect(me()).toMatchObject({ title: null, phone: null });
    await expect(s.updateProfile({ phone: 'call me' })).rejects.toThrow('Use digits, spaces and + ( ) - only for the phone number.');
    await expect(s.updateProfile({ photo: 'data:image/png;base64,AAAA' })).rejects.toThrow('That photo couldn’t be used. Try a different picture.');
    await expect(s.updateProfile({ photo: 'data:image/jpeg;base64,' + 'A'.repeat(40000) })).rejects.toThrow('That photo is too large. Try a smaller picture.');
    await expect(s.updateProfile({ name: ' ' })).rejects.toThrow('Add their name.');
  });

  it('marks Up next items done when they leave the tracker\'s Up next', async () => {
    s.viewAs(OWNER);
    const nx = (id: string, text: string) => ({ id, text, status: 'progress' as const, project: null, date: '2026-12-18', target: null, doneDate: null });
    await s.importHistory({ projects: [], lines: [nx('tracker-next-aaaa0001', 'Bank call prep'), nx('tracker-next-aaaa0002', 'Q1 plan')] });
    expect(await s.importHistory({ projects: [], lines: [nx('tracker-next-aaaa0003', 'Board pack')] })).toEqual({ added: 1, skipped: 0, closed: 2 });
    const open = latest<Item[]>((cb) => s.watchOpen({}, cb)).map((i) => i.id);
    expect(open).toContain('tracker-next-aaaa0003');
    expect(open).not.toContain('tracker-next-aaaa0001');
  });

  it('lets the owner change the status of a long imported line', async () => {
    s.viewAs(OWNER);
    const text = 'x'.repeat(200);
    await s.importHistory({ projects: [], lines: [{ id: 'tracker-2026-12-16-00', text, status: 'progress', project: null, date: '2026-12-16', target: null, doneDate: null }] });
    await s.updateItem('tracker-2026-12-16-00', { text, status: 'done' });
    expect(latest<Item[]>((cb) => s.watchDays({ from: '2026-12-16', to: '2026-12-18' }, cb)).find((i) => i.id === 'tracker-2026-12-16-00')?.status).toBe('done');
  });

  it('can\'t send test emails from the preview on this Mac', async () => {
    s.viewAs(OWNER);
    await expect(s.sendTestEmail({ subject: 'x', html: '<p>x</p>', inline: [] })).rejects.toThrow('Sending works on the live site, where you sign in with Microsoft.');
    s.viewAs(MEMBER);
    await expect(s.sendTestEmail({ subject: 'x', html: '<p>x</p>', inline: [] })).rejects.toThrow('Only admins can manage people.');
  });

  it('turns away a switched-off person', () => {
    s.viewAs('off@btm-financial.com');
    expect(session()).toEqual({ status: 'out', reason: 'switched-off', email: 'off@btm-financial.com' });
  });
});
