import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoStore } from '../../src/store/demo';
import { demoData } from '../fixtures/sample';
import { OWNER } from '../../src/lib/access';
import type { Comment, InboxEntry, Item, Person, Project, Session } from '../../src/store/types';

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
    await expect(s.updatePerson('member3@btm-financial.com', { director: true })).rejects.toThrow('They need to sign in once before they can be made admin, Director or Project Manager.');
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
    const projects = [{ id: 'it', name: 'IT setup', active: true, order: 1 }];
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

describe('assigned tasks, comments and the Inbox (local store)', () => {
  const KARAN = 'member2@btm-financial.com';
  const NEHA = 'member3@btm-financial.com';
  const RAVI = 'admin@btm-financial.com';
  const comments = (itemId: string) => latest<Comment[]>((cb) => s.watchComments(itemId, cb));
  const inbox = () => latest<InboxEntry[]>((cb) => s.watchInbox(cb));
  const assigned = async (by = KARAN, text = 'Review the Q4 numbers') => {
    s.viewAs(by);
    await s.assignTask({ to: MEMBER, text, project: 'p1-member1', target: '2026-12-22' });
    s.viewAs(MEMBER);
    return week().find((i) => i.text === text)!;
  };

  it('Karan assigns Meera a task; it is in her day, planned, marked From Karan Shah', async () => {
    const t = await assigned();
    expect(t).toMatchObject({
      owner: MEMBER, status: 'planned', date: '2026-12-18', project: 'p1-member1', target: '2026-12-22',
      assignedBy: KARAN, assignedByName: 'Karan Shah', commentCount: 0, doneDate: null,
    });
  });

  it('refuses assigning outside your team, to yourself, to someone switched off, or as a member or Director', async () => {
    const task = (to: string) => s.assignTask({ to, text: 'Prepare the client deck', project: null, target: null });
    s.viewAs(KARAN);
    await expect(task(DIRECTOR)).rejects.toThrow('You can assign tasks only to your own team or department.');
    await expect(task(KARAN)).rejects.toThrow('Add it to your own day instead.');
    s.viewAs(RAVI);
    await expect(task('off@btm-financial.com')).rejects.toThrow('That person is switched off.');
    await expect(s.assignTask({ to: MEMBER, text: 'ab', project: null, target: null })).rejects.toThrow('Write at least 3 characters.');
    s.viewAs(MEMBER);
    await expect(task(NEHA)).rejects.toThrow('You can assign tasks only to your own team or department.');
    s.viewAs(DIRECTOR);
    await expect(task(MEMBER)).rejects.toThrow('You can assign tasks only to your own team or department.');
  });

  it('the assignee changes only the status, and cannot delete the task', async () => {
    const t = await assigned();
    await expect(s.updateItem(t.id, { text: 'Meera rewords her task' })).rejects.toThrow('This task was assigned to you, so only its status can change.');
    await expect(s.updateItem(t.id, { target: '2026-12-30' })).rejects.toThrow('This task was assigned to you, so only its status can change.');
    await expect(s.deleteItem(t.id)).rejects.toThrow('This task was assigned to you, so it can’t be deleted. Ask whoever assigned it.');
    await s.updateItem(t.id, { status: 'done' });
    expect(week().find((i) => i.id === t.id)).toMatchObject({ status: 'done', doneDate: '2026-12-18' });
  });

  it('the leader edits and withdraws an open task, with its comments; not once it is done', async () => {
    const t = await assigned();
    s.viewAs(KARAN);
    await s.updateItem(t.id, { text: 'Review the Q3 and Q4 numbers', target: '2026-12-23', etaReason: 'The bank sent the numbers late' });
    await s.addComment(t.id, 'Start with Q4');
    s.viewAs(NEHA);
    await expect(s.deleteItem(t.id)).rejects.toThrow('You can only change your own lines.');
    s.viewAs(RAVI);
    await s.deleteItem(t.id);
    s.viewAs(MEMBER);
    expect(week().find((i) => i.id === t.id)).toBeUndefined();
    expect(inbox()).toEqual([]);

    const t2 = await assigned(KARAN, 'Book the venue for January');
    await s.updateItem(t2.id, { status: 'done' });
    s.viewAs(KARAN);
    await expect(s.updateItem(t2.id, { text: 'Too late to change it' })).rejects.toThrow('This task is done, so it can’t be changed or withdrawn.');
    await expect(s.deleteItem(t2.id)).rejects.toThrow('This task is done, so it can’t be changed or withdrawn.');
  });

  it('comments: the owner, their leader and admins write; Directors read; counts follow; only the author deletes', async () => {
    s.viewAs(MEMBER);
    const line = week()[0];
    await s.addComment(line.id, '  Done, see the shared folder  ');
    s.viewAs(KARAN);
    await s.addComment(line.id, 'Thanks, looks good');
    s.viewAs(DIRECTOR);
    await expect(s.addComment(line.id, 'Directors read only')).rejects.toThrow('Only the person, their team leader and admins can comment here.');
    expect(comments(line.id).map((c) => [c.authorName, c.body])).toEqual([['Meera Iyer', 'Done, see the shared folder'], ['Karan Shah', 'Thanks, looks good']]);
    expect(week().find((i) => i.id === line.id)?.commentCount).toBe(2);
    s.viewAs(MEMBER);
    await expect(s.addComment(line.id, '   ')).rejects.toThrow('Write a comment of up to 500 characters.');
    await expect(s.addComment(line.id, 'x'.repeat(501))).rejects.toThrow('Write a comment of up to 500 characters.');
    const karans = comments(line.id)[1];
    await expect(s.deleteComment(karans.id)).rejects.toThrow('You can delete only your own comments.');
    s.viewAs(KARAN);
    await s.deleteComment(karans.id);
    expect(comments(line.id)).toHaveLength(1);
    expect(week().find((i) => i.id === line.id)?.commentCount).toBe(1);
    s.viewAs(NEHA);
    expect(() => s.watchComments(line.id, () => {})).toThrow('You can only see your own log.');
  });

  it('the Inbox lists new tasks and others’ comments until it is marked seen', async () => {
    const t = await assigned();
    s.viewAs(KARAN);
    await s.addComment(t.id, 'Start with Q4');
    s.viewAs(MEMBER);
    await s.addComment(t.id, 'On it');
    expect(inbox().map((e) => (e.kind === 'comment' ? `comment: ${e.comment.body}` : `task: ${e.item.text}`)))
      .toEqual(['comment: Start with Q4', 'task: Review the Q4 numbers']);
    s.viewAs(KARAN);
    expect(inbox().map((e) => e.kind === 'comment' && e.comment.body)).toEqual(['On it']);
    s.viewAs(MEMBER);
    await s.markInboxSeen();
    expect(inbox()).toEqual([]);
    s.viewAs(KARAN);
    await s.addComment(t.id, 'Thanks');
    s.viewAs(MEMBER);
    expect(inbox().map((e) => e.kind === 'comment' && e.comment.body)).toEqual(['Thanks']);
  });

  it('a saved local preview from before comments existed still loads', () => {
    const saved = { people: [{ ...me(), inboxSeenAt: undefined }], items: [{ ...week()[0], assignedBy: undefined, assignedByName: undefined, commentCount: undefined }], projects: [], viewing: OWNER };
    const storage = { getItem: () => JSON.stringify(saved), setItem: () => {} } as unknown as Storage;
    s = createDemoStore({ now: NOW, storage });
    const line = latest<Item[]>((cb) => s.watchOpen({}, cb)).concat(week())[0];
    expect(line).toMatchObject({ assignedBy: null, assignedByName: null, commentCount: 0 });
    expect(comments(line.id)).toEqual([]);
    expect(inbox()).toEqual([]);
  });
});

describe('departments, personal projects and details (local store)', () => {
  it('a saved local preview from before personal projects gives other people’s lines their own copy', () => {
    const mine = week({ owner: MEMBER })[0];
    const saved = {
      people: s.listPeople(), comments: [], viewing: MEMBER,
      items: [{ ...mine, project: 'p-shared' }, { ...mine, id: 'x-owner', owner: OWNER, project: 'p-shared' }],
      projects: [{ id: 'p-shared', name: 'Website', active: true, order: 1 }],
    };
    s = createDemoStore({ now: NOW, storage: { getItem: () => JSON.stringify(saved), setItem: () => {} } as unknown as Storage });
    const projects = latest<Project[]>((cb) => s.watchProjects(cb));
    expect(projects.map((p) => [p.owner, p.name])).toEqual([[MEMBER, 'Website']]);
    expect(week({ owner: MEMBER }).find((i) => i.id === mine.id)!.project).toBe(projects[0].id);
  });

  const KARAN = 'member2@btm-financial.com';
  const NEHA = 'member3@btm-financial.com'; // has never signed in
  const RAVI = 'admin@btm-financial.com';
  const projects = () => latest<Project[]>((cb) => s.watchProjects(cb));
  const today = { status: 'progress' as const, date: '2026-12-18', target: null };

  it('an admin adds a person with a department and a team leader who has signed in', async () => {
    s.viewAs(RAVI);
    await s.addPerson({ email: 'sam@btm-financial.com', name: 'Sam Roy', admin: false, director: false, department: ' Sales ', lead: KARAN });
    expect(s.listPeople().find((p) => p.email === 'sam@btm-financial.com')).toMatchObject({ department: 'Sales', lead: KARAN, leadName: 'Karan Shah' });
    await expect(s.addPerson({ email: 'tia@btm-financial.com', name: 'Tia', admin: false, director: false, department: null, lead: NEHA }))
      .rejects.toThrow('Pick someone who is switched on and has signed in at least once.');
    await expect(s.addPerson({ email: 'uma@btm-financial.com', name: 'Uma', admin: false, director: false, department: 'x'.repeat(41), lead: null }))
      .rejects.toThrow('Keep the department name to 40 characters.');
    await s.updatePerson(MEMBER, { department: 'Operations' });
    expect(s.listPeople().find((p) => p.email === MEMBER)?.department).toBe('Operations');
  });

  it('each person keeps their own projects; leaders see their team’s, members only their own', async () => {
    s.viewAs(MEMBER);
    const id = await s.addProject('Newsletter');
    expect(await s.addProject(' newsletter ')).toBe(id);
    expect(projects().find((p) => p.id === id)).toMatchObject({ name: 'Newsletter', owner: MEMBER, active: true });
    s.viewAs(KARAN);
    expect(projects().some((p) => p.id === id)).toBe(true);
    await expect(s.updateProject(id, { name: 'Karan renames it' })).rejects.toThrow('That project isn’t on this person’s list.');
    s.viewAs(NEHA);
    expect(projects().some((p) => p.id === id)).toBe(false);
    expect(projects().every((p) => p.owner === NEHA)).toBe(true);
  });

  it('a project’s owner sets its description and links; unsafe addresses are refused', async () => {
    s.viewAs(MEMBER);
    const id = await s.addProject('Finance');
    expect(projects().find((p) => p.id === id)).toMatchObject({ description: null, links: [] });
    await s.updateProject(id, { description: '  Budget work  ', links: [{ label: ' Sheet ', url: ' https://example.com/sheet ' }] });
    expect(projects().find((p) => p.id === id)).toMatchObject({ description: 'Budget work', links: [{ label: 'Sheet', url: 'https://example.com/sheet' }] });
    await expect(s.updateProject(id, { links: [{ label: 'Run', url: 'javascript:alert(1)' }] })).rejects.toThrow(/web address/);
    await expect(s.updateProject(id, { links: Array.from({ length: 6 }, (_, i) => ({ label: `L${i}`, url: 'https://example.com' })) })).rejects.toThrow('Up to 5 links per project.');
    await expect(s.updateProject(id, { description: 'x'.repeat(301) })).rejects.toThrow('Keep the description to 300 characters.');
    await s.updateProject(id, { description: '   ' });
    expect(projects().find((p) => p.id === id)?.description).toBeNull();
    s.viewAs(NEHA);
    await expect(s.updateProject(id, { description: 'Not mine' })).rejects.toThrow('That project isn’t on this person’s list.');
  });

  it('the Daily Tracker import fills empty project details, never overwriting', async () => {
    s.viewAs(OWNER);
    const mine = projects().filter((p) => p.owner === OWNER);
    const films = mine.find((p) => p.name === 'Films')!;
    await s.updateProject(films.id, { description: 'My words' });
    await s.importHistory({ projects: [
      { id: 'trk-films', name: 'films', active: true, order: 1, about: 'Tracker words', link: 'https://films.example.com/x' },
      { id: 'trk-it', name: 'IT setup', active: true, order: 2, about: 'Computer setup', link: 'javascript:alert(1)' },
    ], lines: [] });
    expect(projects().find((p) => p.id === films.id)).toMatchObject({ description: 'My words', links: [] }); // edited: left alone
    expect(projects().find((p) => p.id === 'trk-films')).toMatchObject({ description: 'Tracker words', links: [{ label: 'films.example.com', url: 'https://films.example.com/x' }] });
    expect(projects().find((p) => p.owner === OWNER && p.name === 'IT setup')).toMatchObject({ description: 'Computer setup', links: [] });
  });

  it('a line uses only its owner’s projects, and carries details', async () => {
    s.viewAs(NEHA);
    const nehas = await s.addProject('Payroll');
    s.viewAs(MEMBER);
    const mine = await s.addProject('Newsletter');
    await expect(s.addItem({ text: 'Using Neha’s project', project: nehas, ...today })).rejects.toThrow('That project isn’t on this person’s list.');
    await s.addItem({ text: 'Draft the December newsletter', project: mine, ...today, details: 'Sections: events, wins.\nSend to Karan first.' });
    const line = week().find((i) => i.text === 'Draft the December newsletter')!;
    expect(line).toMatchObject({ project: mine, details: 'Sections: events, wins.\nSend to Karan first.' });
    await expect(s.updateItem(line.id, { details: 'x'.repeat(1001) })).rejects.toThrow('Keep the details to 1,000 characters.');
    await s.updateItem(line.id, { details: '' });
    expect(week().find((i) => i.id === line.id)?.details).toBeNull();
  });

  it('assigning: details, and only the assignee’s projects; the assignee can’t change the details', async () => {
    s.viewAs(MEMBER);
    const meeras = await s.addProject('Finance');
    s.viewAs(KARAN);
    const karans = await s.addProject('Leads');
    await expect(s.assignTask({ to: MEMBER, text: 'Review the Q4 numbers', project: karans, target: null })).rejects.toThrow('That project isn’t on this person’s list.');
    await s.assignTask({ to: MEMBER, text: 'Review the Q4 numbers', project: meeras, target: null, details: 'Start with the summary tab' });
    s.viewAs(MEMBER);
    const task = week().find((i) => i.text === 'Review the Q4 numbers')!;
    expect(task).toMatchObject({ project: meeras, details: 'Start with the summary tab' });
    await expect(s.updateItem(task.id, { details: 'Meera edits it' })).rejects.toThrow('This task was assigned to you, so only its status can change.');
  });

  it('details on an old finished line can’t change', async () => {
    s.viewAs(MEMBER);
    const old = latest<Item[]>((cb) => s.watchDays({ from: '2026-12-01', to: '2026-12-10' }, cb)).find((i) => i.status === 'done')!;
    await expect(s.updateItem(old.id, { details: 'Too late' })).rejects.toThrow();
  });
});
