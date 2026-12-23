// The Task overview's rules in the database: who sees and changes which tasks, ETA changes, blockers,
// approvals, reassigning, Project Managers and the change history. Today is Fri 18 Dec 2026 in India.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newDb, OWNER, refused, TODAY, type Db, type Row } from './harness';

const ADMIN = 'ravi@btm-financial.com';
const DIRECTOR = 'asha@btm-financial.com';
const LEADER = 'karan@btm-financial.com'; // leads Meera
const PM = 'priya@btm-financial.com'; // Project Manager of HR, and works in HR
const MEMBER = 'meera@btm-financial.com'; // HR
const MEMBER2 = 'neha@btm-financial.com'; // HR, no leader
const SALES = 'sunil@btm-financial.com'; // Sales
const OFF = 'vikram@btm-financial.com'; // HR, switched off

let db: Db;
beforeAll(async () => { db = await newDb(); });
beforeEach(async () => {
  await db.reset();
  await db.seedPerson(OWNER, { admin: true, name: 'Deepak Kumar' });
  await db.seedPerson(ADMIN, { admin: true, name: 'Ravi Menon' });
  await db.seedPerson(DIRECTOR, { director: true, name: 'Asha Rao' });
  await db.seedPerson(LEADER, { name: 'Karan Shah' });
  await db.seedPerson(PM, { name: 'Priya Nair', department: 'HR', manages: ['HR'] });
  await db.seedPerson(MEMBER, { name: 'Meera Iyer', department: 'HR', lead: LEADER, lead_name: 'Karan Shah', lead_since: '2026-12-17T06:00:00Z' });
  await db.seedPerson(MEMBER2, { name: 'Neha Gupta', department: 'hr', has_history: false });
  await db.seedPerson(SALES, { name: 'Sunil Verma', department: 'Sales' });
  await db.seedPerson(OFF, { name: 'Vikram Das', department: 'HR', active: false });
});

const assign = async (who: string, to: string, o: { text?: string; target?: string | null; priority?: string; status?: string } = {}) =>
  (await db.as(who, `select public.assign_task(p_to => $1, p_text => $2, p_project => null, p_target => $3::date, p_priority => $4, p_status => $5) as id`,
    [to, o.text ?? 'Prepare the joining kit', o.target ?? null, o.priority ?? 'P3', o.status ?? 'planned']))[0].id as string;
const change = (who: string, id: string, p: object) => db.as(who, 'select public.update_task($1, $2::jsonb)', [id, JSON.stringify(p)]);
const board = (who: string, from = '2026-11-18') =>
  db.as(who, 'select x.e from public.task_board($1::date) as x(e)', [from]).then((r) => r.map((x) => x.e as Row));
const texts = async (who: string) => (await board(who)).map((t) => t.text).sort();
const row = async (who: string, id: string) => (await board(who)).find((t) => t.id === id)!;
const raw = async (id: string) => (await db.root(`select *, target::text as target, original_eta::text as original_eta, resolve_by::text as resolve_by, done_date::text as done_date from public.items where id = $1`, [id]))[0];
const history = async (id: string) =>
  (await db.root('select field, from_value, to_value, note, by_name from public.task_changes where item_id = $1 order by id', [id]))
    .map((h) => [h.field, h.from_value, h.to_value, h.note, h.by_name]);

describe('who sees which tasks', () => {
  beforeEach(async () => {
    await assign(ADMIN, MEMBER, { text: 'Task for Meera' });
    await assign(ADMIN, MEMBER2, { text: 'Task for Neha' });
    await assign(ADMIN, SALES, { text: 'Task for Sunil' });
    await db.seedItem(MEMBER, { text: 'An ordinary log line' });
  });

  it('each role gets its own rows, and ordinary log lines never appear', async () => {
    const all = ['Task for Meera', 'Task for Neha', 'Task for Sunil'];
    expect(await texts(OWNER)).toEqual(all);
    expect(await texts(ADMIN)).toEqual(all);
    expect(await texts(DIRECTOR)).toEqual(all);
    expect(await texts(PM)).toEqual(['Task for Meera', 'Task for Neha']);
    expect(await texts(LEADER)).toEqual(['Task for Meera']);
    expect(await texts(MEMBER)).toEqual(['Task for Meera']);
    expect(await texts(SALES)).toEqual(['Task for Sunil']);
    await db.root('update public.people set active = false where email = $1', [PM]);
    expect(await texts(PM)).toEqual([]);
  });

  it('a Project Manager reads the department’s tasks but not its people’s logs, records or projects', async () => {
    await db.as(MEMBER, `select public.add_project('Payroll')`);
    const lines = await db.as(PM, 'select text from public.items');
    expect(lines.map((l) => l.text).sort()).toEqual(['Task for Meera', 'Task for Neha']);
    expect((await db.as(PM, 'select email from public.people')).map((p) => p.email)).toEqual([PM]);
    expect(await db.as(PM, 'select name from public.projects')).toEqual([]);
  });

  it('a row says who has it, their department, who assigned it and whether you manage it', async () => {
    const [mine] = await board(MEMBER);
    expect(mine).toMatchObject({ owner_name: 'Meera Iyer', owner_department: 'HR', assigned_by_name: 'Ravi Menon', priority: 'P3', can_manage: false, deps: [] });
    const managed = async (who: string) => (await board(who)).filter((t) => t.can_manage).map((t) => t.text).sort();
    expect(await managed(PM)).toEqual(['Task for Meera', 'Task for Neha']);
    expect(await managed(LEADER)).toEqual(['Task for Meera']);
    expect(await managed(DIRECTOR)).toEqual([]);
    expect(await managed(ADMIN)).toHaveLength(3);
  });

  it('completed tasks stay from the day asked for', async () => {
    const old = await assign(ADMIN, SALES, { text: 'Finished long ago' });
    await db.root(`update public.items set status = 'done', date = '2026-11-01', done_date = '2026-11-17' where id = $1`, [old]);
    expect(await texts(SALES)).toEqual(['Task for Sunil']);
    expect((await board(SALES, '2026-11-17')).map((t) => t.text).sort()).toEqual(['Finished long ago', 'Task for Sunil']);
    // One older task by name, only for those who may see it.
    const withOld = async (who: string) => (await db.as(who, `select x.e from public.task_board('2026-11-18', $1) as x(e)`, [old])).map((r) => (r.e as Row).text);
    expect(await withOld(SALES)).toContain('Finished long ago');
    expect(await withOld(MEMBER)).not.toContain('Finished long ago');
  });

  it('only the database functions write: no direct changes, and strangers get nothing', async () => {
    await refused(db.as(ADMIN, `update public.items set priority = 'P1'`));
    await refused(db.as(ADMIN, `insert into public.task_changes (item_id, by_email, by_name, field) select id, 'x', 'x', 'text' from public.items`));
    expect(await db.as(null, 'select x.e from public.task_board(null) as x(e)').then((r) => r.length)).toBe(0);
    expect(await db.asProvider(ADMIN, 'email', 'select x.e from public.task_board(null) as x(e)').then((r) => r.length)).toBe(0);
  });
});

describe('giving tasks', () => {
  const people = (who: string) => db.as(who, 'select x.e from public.task_people() as x(e)').then((r) => r.map((x) => x.e.email).sort());

  it('lists the people you may give tasks to', async () => {
    expect(await people(PM)).toEqual([MEMBER, MEMBER2, PM].sort());
    expect(await people(LEADER)).toEqual([MEMBER]);
    expect(await people(ADMIN)).toEqual([OWNER, ADMIN, DIRECTOR, LEADER, PM, MEMBER, MEMBER2, SALES].sort());
    expect(await people(MEMBER)).toEqual([]);
    expect(await people(DIRECTOR)).toEqual([]);
    expect(Object.keys((await db.as(PM, 'select x.e from public.task_people() as x(e)'))[0].e).sort()).toEqual(['department', 'email', 'name']);
  });

  it('a Project Manager gives tasks inside their department only, themself included', async () => {
    await assign(PM, MEMBER2);
    await assign(PM, PM);
    await refused(assign(PM, SALES));
    await refused(assign(PM, OFF));
    await refused(assign(LEADER, LEADER));
    await refused(assign(MEMBER, MEMBER));
  });

  it('takes a priority and a status; without them it is P3 and not started', async () => {
    const id = await assign(PM, MEMBER2, { priority: 'P1', status: 'done', target: '2026-12-20' });
    expect(await raw(id)).toMatchObject({ priority: 'P1', status: 'done', done_date: TODAY, target: '2026-12-20', assigned_by: PM });
    expect((await db.root('select has_history from public.people where email = $1', [MEMBER2]))[0].has_history).toBe(true);
    // The way the published website calls it today.
    const old = (await db.as(ADMIN, `select public.assign_task(p_to => $1, p_text => 'Old style call', p_project => null, p_target => null, p_details => null) as id`, [MEMBER]))[0].id;
    expect(await raw(old)).toMatchObject({ priority: 'P3', status: 'planned' });
    await refused(assign(PM, MEMBER2, { priority: 'P9' }));
  });
});

describe('changing a task', () => {
  it('the assignee updates progress and blockers, but not priority, ETA, owner or words', async () => {
    const id = await assign(ADMIN, MEMBER, { target: '2026-12-20' });
    await change(MEMBER, id, {
      status: 'waiting', latest_update: ' Sent to the vendor ', blocker: 'Vendor has not replied', waiting_on: 'Vendor',
      dependency: 'Signed quote', approval_from: 'Head of HR', resolve_by: '2026-12-22',
    });
    expect(await raw(id)).toMatchObject({
      status: 'waiting', latest_update: 'Sent to the vendor', blocker: 'Vendor has not replied', waiting_on: 'Vendor',
      dependency: 'Signed quote', approval_from: 'Head of HR', resolve_by: '2026-12-22',
    });
    await refused(change(MEMBER, id, { priority: 'P1' }));
    await refused(change(MEMBER, id, { target: '2026-12-30', eta_reason: 'Need more time' }));
    await refused(change(MEMBER, id, { owner: MEMBER2 }));
    await refused(change(MEMBER, id, { text: 'Different words here' }));
    await refused(change(MEMBER, id, { details: 'Extra details' }));
  });

  it('admins, the Project Manager and the leader change everything; Directors and others nothing', async () => {
    const id = await assign(ADMIN, MEMBER);
    await change(PM, id, { priority: 'P1', text: 'Prepare all the joining kits', status: 'progress' });
    await change(LEADER, id, { priority: 'P2', details: 'Two boxes each' });
    await change(ADMIN, id, { target: '2026-12-31' });
    expect(await raw(id)).toMatchObject({ priority: 'P2', text: 'Prepare all the joining kits', status: 'progress', details: 'Two boxes each', target: '2026-12-31' });
    for (const who of [DIRECTOR, MEMBER2, SALES]) await refused(change(who, id, { blocker: 'Not my task' }));
    const sales = await assign(ADMIN, SALES);
    await refused(change(PM, sales, { priority: 'P1' }));
  });

  it('refuses ordinary log lines, unknown fields and text that is too long', async () => {
    const own = await db.seedItem(MEMBER, { status: 'planned', done_date: null });
    await refused(change(MEMBER, own, { blocker: 'This is only a log line' }));
    await refused(change(ADMIN, own, { priority: 'P1' }));
    const id = await assign(ADMIN, MEMBER);
    await refused(change(ADMIN, id, { assigned_by: MEMBER }));
    await refused(change(ADMIN, id, { text: 'x'.repeat(121) }));
    await refused(change(ADMIN, id, { priority: 'P4' }));
    await refused(change(ADMIN, id, { blocker: 'x'.repeat(301) }));
    await refused(change(ADMIN, id, { depends_on: 'not a list' }));
  });

  it('waits for approval while it has an approver’s name', async () => {
    const id = await assign(ADMIN, MEMBER);
    await change(MEMBER, id, { approval_from: 'Finance head' });
    expect((await raw(id)).approval_from).toBe('Finance head');
    await change(MEMBER, id, { approval_from: null });
    expect((await raw(id)).approval_from).toBeNull();
  });

  it('a completed task changes only by being reopened: managers any time, the assignee for 7 days', async () => {
    const id = await assign(ADMIN, MEMBER);
    await change(MEMBER, id, { status: 'done', latest_update: 'All handed over' });
    expect(await raw(id)).toMatchObject({ done_date: TODAY, latest_update: 'All handed over' });
    await refused(change(MEMBER, id, { blocker: 'Too late' }));
    await refused(change(ADMIN, id, { priority: 'P1' }));
    await change(MEMBER, id, { status: 'progress' });
    expect((await raw(id)).done_date).toBeNull();
    await change(MEMBER, id, { status: 'done' });
    await db.setNow('2026-12-26T06:00:00Z');
    await refused(change(MEMBER, id, { status: 'progress' }));
    await change(PM, id, { status: 'progress', priority: 'P1' });
    expect(await raw(id)).toMatchObject({ status: 'progress', priority: 'P1' });
  });
});

describe('ETA changes', () => {
  it('moving an ETA needs a reason, and the first ETA is kept as the original', async () => {
    const id = await assign(ADMIN, MEMBER, { target: '2026-11-30' });
    await refused(change(ADMIN, id, { target: '2026-12-15' }));
    await refused(change(ADMIN, id, { target: '2026-12-15', eta_reason: '   ' }));
    await change(ADMIN, id, { target: '2026-12-15', eta_reason: 'Vendor delay' });
    await change(PM, id, { target: '2026-12-31', eta_reason: 'Holidays' });
    expect(await raw(id)).toMatchObject({ target: '2026-12-31', original_eta: '2026-11-30', eta_reason: 'Holidays' });
  });

  it('setting the first ETA needs no reason and is not a revision; going back to the original clears it', async () => {
    const id = await assign(ADMIN, MEMBER);
    await change(ADMIN, id, { target: '2026-12-20' });
    expect(await raw(id)).toMatchObject({ target: '2026-12-20', original_eta: null });
    await change(ADMIN, id, { target: '2026-12-25', eta_reason: 'Moved out' });
    await change(ADMIN, id, { target: '2026-12-20', eta_reason: 'Back on plan' });
    expect((await raw(id)).original_eta).toBeNull();
  });

  it('taking an ETA away and setting another one still needs a reason each time', async () => {
    const id = await assign(ADMIN, MEMBER, { target: '2026-12-20' });
    await refused(change(ADMIN, id, { target: null }));
    await change(ADMIN, id, { target: null, eta_reason: 'On hold for now' });
    await refused(change(ADMIN, id, { target: '2027-02-28' }));
    await change(ADMIN, id, { target: '2027-02-28', eta_reason: 'Starting again' });
    expect(await raw(id)).toMatchObject({ target: '2027-02-28', original_eta: '2026-12-20', eta_reason: 'Starting again' });
  });

  it('a due date changed on the person’s page needs a reason and is tracked too', async () => {
    const id = await assign(ADMIN, MEMBER, { target: '2026-12-20' });
    await change(ADMIN, id, { target: '2026-12-25', eta_reason: 'Vendor delay' });
    await refused(db.as(LEADER, 'select public.update_item($1, $2::jsonb)', [id, JSON.stringify({ target: '2026-12-28' })]));
    await db.as(LEADER, 'select public.update_item($1, $2::jsonb)', [id, JSON.stringify({ target: '2026-12-29', eta_reason: 'Karan’s reason' })]);
    await db.as(LEADER, 'select public.update_item($1, $2::jsonb)', [id, JSON.stringify({ text: 'Prepare the new joining kit' })]);
    expect((await raw(id)).eta_reason).toBe('Karan’s reason');
    expect((await history(id)).filter((h) => h[0] === 'target')).toEqual([
      ['target', '2026-12-20', '2026-12-25', 'Vendor delay', 'Ravi Menon'],
      ['target', '2026-12-25', '2026-12-29', 'Karan’s reason', 'Karan Shah'],
    ]);
  });
});

describe('reassigning', () => {
  it('moves the task, clears the project, says who did it and tells the new person', async () => {
    const id = await assign(ADMIN, MEMBER);
    await db.as(MEMBER2, 'select public.mark_inbox_seen()');
    const p = (await db.as(MEMBER, `select public.add_project('Payroll') as r`))[0].r;
    await db.as(ADMIN, 'select public.update_item($1, $2::jsonb)', [id, JSON.stringify({ project: p })]);
    await db.setNow('2026-12-18T07:00:00Z');
    await change(PM, id, { owner: MEMBER2 });
    expect(await raw(id)).toMatchObject({ owner: MEMBER2, project: null, assigned_by: PM, assigned_by_name: 'Priya Nair' });
    expect(await texts(MEMBER)).toEqual([]);
    const inbox = (await db.as(MEMBER2, 'select x.e from public.inbox() as x(e)')).map((r) => r.e);
    expect(inbox).toHaveLength(1);
    expect(inbox[0].item.id).toBe(id);
    expect((await db.root('select has_history from public.people where email = $1', [MEMBER2]))[0].has_history).toBe(true);
  });

  it('starts afresh for the new person: today’s date, and no old comments in their Inbox', async () => {
    const id = await assign(ADMIN, MEMBER);
    await db.root(`update public.items set date = '2026-12-10' where id = $1`, [id]);
    await db.as(ADMIN, `select public.add_comment($1, 'Meera, please hurry')`, [id]);
    await db.setNow('2026-12-18T07:00:00Z');
    await change(PM, id, { owner: MEMBER2 });
    const inbox = async () => (await db.as(MEMBER2, 'select x.e from public.inbox() as x(e)')).map((r) => (r.e as Row).kind);
    expect((await db.root('select date::text as d from public.items where id = $1', [id]))[0].d).toBe(TODAY);
    expect(await inbox()).toEqual(['task']);
    await db.setNow('2026-12-18T07:05:00Z');
    await db.as(ADMIN, `select public.add_comment($1, 'Neha, welcome')`, [id]);
    expect(await inbox()).toEqual(['comment', 'task']);
  });

  it('only to someone switched on that you may give tasks to', async () => {
    const id = await assign(ADMIN, MEMBER);
    await refused(change(PM, id, { owner: SALES }));
    await refused(change(PM, id, { owner: OFF }));
    await refused(change(LEADER, id, { owner: LEADER }));
    await refused(change(ADMIN, id, { owner: 'ghost@btm-financial.com' }));
    await change(ADMIN, id, { owner: SALES });
    expect((await raw(id)).owner).toBe(SALES);
  });
});

describe('dependencies', () => {
  it('a linked task shows its name and state even to someone who cannot open it', async () => {
    const first = await assign(ADMIN, SALES, { text: 'Sign the vendor contract' });
    const id = await assign(ADMIN, MEMBER);
    await change(ADMIN, id, { link: [first] });
    expect((await row(MEMBER, id)).deps).toEqual([{ id: first, text: 'Sign the vendor contract', done: false, owner_name: 'Sunil Verma' }]);
    await change(SALES, first, { status: 'done' });
    expect((await row(MEMBER, id)).deps[0].done).toBe(true);
    // Meera keeps the link she can't open while changing something else, and may remove it.
    await change(MEMBER, id, { link: [first], blocker: 'Room not booked' });
    await change(MEMBER, id, { unlink: [first] });
    expect((await raw(id)).depends_on).toEqual([]);
    await refused(change(MEMBER, id, { link: [first] }));
  });

  it('links added by two people at once both stay', async () => {
    const [id, a, b] = [await assign(ADMIN, MEMBER), await assign(ADMIN, MEMBER2), await assign(ADMIN, SALES)];
    await change(PM, id, { link: [a] });
    await change(ADMIN, id, { link: [b] });
    expect((await raw(id)).depends_on).toEqual([a, b]);
    await change(PM, id, { unlink: [a] });
    expect((await raw(id)).depends_on).toEqual([b]);
  });

  it('never opens a window onto a line you cannot see, however the request is written', async () => {
    const [id, mine] = [await assign(ADMIN, MEMBER), await assign(ADMIN, MEMBER, { text: 'My other task' })];
    const secret = await db.seedItem(SALES, { text: 'A private log line' });
    const theirs = await assign(ADMIN, SALES, { text: 'A task in Sales' });
    await change(MEMBER, id, { link: [mine] });
    for (const link of [[secret], [null], [mine, null], [mine, null, secret], [null, theirs], [mine, 7], [{ id: secret }], [[secret]], secret, null, { 0: secret }]) {
      await refused(change(MEMBER, id, { link }));
    }
    for (const unlink of [[null], null, mine]) await refused(change(MEMBER, id, { unlink }));
    await refused(change(MEMBER, id, { depends_on: [mine, null, secret] }));
    expect((await raw(id)).depends_on).toEqual([mine]);
    await refused(db.root('update public.items set depends_on = array[null]::text[] where id = $1', [id]));
    // Even if such a link were ever stored, neither the table nor the history says what the line is.
    await db.root('update public.items set depends_on = array[$2, $3] where id = $1', [id, mine, secret]);
    expect((await row(MEMBER, id)).deps.map((d: Row) => d.text)).toEqual(['My other task']);
    expect(JSON.stringify(await history(id))).not.toContain('private');
  });

  it('refuses a task that depends on itself, a loop, a log line and more than 10 links', async () => {
    const [a, b, c] = [await assign(ADMIN, MEMBER), await assign(ADMIN, MEMBER2), await assign(ADMIN, SALES)];
    await refused(change(ADMIN, a, { link: [a] }));
    await change(ADMIN, a, { link: [b] });
    await change(ADMIN, b, { link: [c] });
    const err = await db.as(ADMIN, 'select public.update_task($1, $2::jsonb)', [c, JSON.stringify({ link: [a] })]).catch((e) => e);
    expect(err.code).toBe('BTM01');
    const line = await db.seedItem(MEMBER);
    await refused(change(ADMIN, a, { link: [line] }));
    const many = [];
    for (let i = 0; i < 11; i++) many.push(await assign(ADMIN, SALES));
    await refused(change(ADMIN, a, { link: many }));
  });

  it('withdrawing a task unlinks it from the tasks that were waiting for it', async () => {
    const first = await assign(ADMIN, SALES, { text: 'Sign the vendor contract' });
    const id = await assign(ADMIN, MEMBER);
    await change(ADMIN, id, { link: [first] });
    await db.as(ADMIN, 'select public.delete_item($1)', [first]);
    expect((await raw(id)).depends_on).toEqual([]);
    expect((await history(id)).at(-1)).toEqual(['depends_on', 'Sign the vendor contract', null, null, 'Ravi Menon']);
  });
});

describe('withdrawing', () => {
  it('admins, the leader and the Project Manager withdraw an open task; the assignee cannot', async () => {
    const id = await assign(ADMIN, MEMBER);
    for (const who of [MEMBER, MEMBER2, DIRECTOR]) await refused(db.as(who, 'select public.delete_item($1)', [id]));
    await db.as(PM, 'select public.delete_item($1)', [id]);
    expect(await raw(id)).toBeUndefined();
    const own = await assign(PM, PM);
    await db.as(PM, 'select public.delete_item($1)', [own]);
    const line = await db.seedItem(MEMBER, { status: 'planned', done_date: null });
    await refused(db.as(PM, 'select public.delete_item($1)', [line]));
  });
});

describe('the change history', () => {
  it('keeps every change with who, what and from-to, starting with who assigned it', async () => {
    const id = await assign(ADMIN, MEMBER, { target: '2026-12-20' });
    await change(PM, id, { priority: 'P1', target: '2026-12-31', eta_reason: 'Vendor delay', owner: MEMBER2 });
    await db.as(MEMBER2, 'select public.update_item($1, $2::jsonb)', [id, JSON.stringify({ status: 'progress' })]);
    await change(MEMBER2, id, { approval_from: 'Head of HR' });
    expect(await history(id)).toEqual([
      ['created', null, 'Meera Iyer', null, 'Ravi Menon'],
      ['priority', 'P3', 'P1', null, 'Priya Nair'],
      ['owner', 'Meera Iyer', 'Neha Gupta', null, 'Priya Nair'],
      ['target', '2026-12-20', '2026-12-31', 'Vendor delay', 'Priya Nair'],
      ['status', 'planned', 'progress', null, 'Neha Gupta'],
      ['approval', null, 'Head of HR', null, 'Neha Gupta'],
    ]);
  });

  it('is read by whoever can see the task, and ordinary log lines have none', async () => {
    const id = await assign(ADMIN, MEMBER);
    const read = (who: string) => db.as(who, 'select field from public.task_changes where item_id = $1', [id]).then((r) => r.length);
    for (const who of [ADMIN, DIRECTOR, PM, LEADER, MEMBER]) expect(await read(who)).toBe(1);
    for (const who of [MEMBER2, SALES]) expect(await read(who)).toBe(0);
    await db.as(MEMBER, `select public.add_item('An ordinary log line', 'planned', null, $1::date, null)`, [TODAY]);
    expect((await db.root('select count(*)::int as n from public.task_changes'))[0].n).toBe(1);
  });

  it('saving with nothing changed adds nothing', async () => {
    const id = await assign(ADMIN, MEMBER);
    await change(ADMIN, id, { priority: 'P3', blocker: '', link: [], unlink: [] });
    expect(await history(id)).toHaveLength(1);
  });
});

describe('comments on tasks', () => {
  it('a Project Manager comments on the department’s tasks, not on log lines', async () => {
    const id = await assign(ADMIN, MEMBER);
    await db.as(PM, `select public.add_comment($1, 'Please share the list')`, [id]);
    expect(await db.as(PM, 'select body from public.comments')).toEqual([{ body: 'Please share the list' }]);
    const line = await db.seedItem(MEMBER);
    await db.seedComment(line, MEMBER);
    await refused(db.as(PM, `select public.add_comment($1, 'Can I see this?')`, [line]));
    expect(await db.as(PM, 'select body from public.comments')).toHaveLength(1);
  });
});

describe('making someone a Project Manager', () => {
  const set = (who: string, email: string, manages: unknown) => db.as(who, 'select public.update_person($1, $2::jsonb)', [email, JSON.stringify({ manages })]);
  const get = async (email: string) => (await db.root('select manages from public.people where email = $1', [email]))[0].manages;

  it('admins set the departments; names are tidied and repeats dropped', async () => {
    await set(ADMIN, SALES, [' Sales ', 'sales', '', 'Client Services']);
    expect(await get(SALES)).toEqual(['Sales', 'Client Services']);
    await set(ADMIN, SALES, []);
    expect(await get(SALES)).toEqual([]);
  });

  it('nobody else can, and not for someone who has never signed in unless the owner does it', async () => {
    for (const who of [PM, LEADER, DIRECTOR, MEMBER]) await refused(set(who, MEMBER2, ['HR']));
    await refused(db.as(PM, `select public.update_profile('{"manages": ["Sales"]}'::jsonb)`));
    await db.root('update public.people set last_sign_in_at = null where email = $1', [SALES]);
    await refused(set(ADMIN, SALES, ['Sales']));
    await set(OWNER, SALES, ['Sales']);
    expect(await get(SALES)).toEqual(['Sales']);
  });

  it('refuses a list that is too long, a name that is too long, or something that is not a list', async () => {
    await refused(set(ADMIN, SALES, Array.from({ length: 11 }, (_, i) => `Dept ${i}`)));
    await refused(set(ADMIN, SALES, ['x'.repeat(41)]));
    await refused(set(ADMIN, SALES, 'Sales'));
  });
});
