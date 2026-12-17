// Departments, adding a person with a leader, personal projects and task details (second migration).
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newDb, NOW, OWNER, refused, TODAY, type Db } from './harness';

const ADMIN = 'ravi@btm-financial.com';
const DIRECTOR = 'asha@btm-financial.com';
const LEADER = 'karan@btm-financial.com';
const MEMBER = 'meera@btm-financial.com';
const MEMBER2 = 'neha@btm-financial.com';
const NEW = 'nell@btm-financial.com'; // added, never signed in

let db: Db;
beforeAll(async () => { db = await newDb(); });
beforeEach(async () => {
  await db.reset();
  await db.seedPerson(OWNER, { admin: true, name: 'Deepak Kumar' });
  await db.seedPerson(ADMIN, { admin: true, name: 'Ravi Menon' });
  await db.seedPerson(DIRECTOR, { director: true, name: 'Asha Rao' });
  await db.seedPerson(LEADER, { name: 'Karan Shah' });
  await db.seedPerson(MEMBER, { name: 'Meera Iyer', lead: LEADER, lead_name: 'Karan Shah', lead_since: '2026-12-17T06:00:00Z' });
  await db.seedPerson(MEMBER2, { name: 'Neha Gupta' });
  await db.seedPerson(NEW, { last_sign_in_at: null, has_history: false });
});

const person = async (email: string) => (await db.root('select * from public.people where email = $1', [email]))[0];
const fn = (who: string, name: string, args: Record<string, unknown>) => {
  const keys = Object.keys(args);
  return db.as(who, `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`,
    keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k])));
};
const project = async (who: string, name: string) => (await fn(who, 'add_project', { p_name: name }))[0].r as string;
const addLine = async (who: string, o: Record<string, unknown> = {}) =>
  (await fn(who, 'add_item', { p_text: 'Draft the December newsletter', p_status: 'progress', p_project: null, p_date: TODAY, p_target: null, ...o }))[0].r as string;
const update = (who: string, id: string, p: object) => db.as(who, 'select public.update_item($1, $2::jsonb)', [id, JSON.stringify(p)]);
const line = async (id: string) => (await db.root('select project, details from public.items where id = $1', [id]))[0];

describe('departments and adding people', () => {
  it('an admin adds a person with a department and a leader who has signed in', async () => {
    await fn(ADMIN, 'add_person', { p_email: 'sam@btm-financial.com', p_name: 'Sam Roy', p_admin: false, p_director: false, p_department: ' Sales ', p_lead: LEADER });
    expect(await person('sam@btm-financial.com')).toMatchObject({ department: 'Sales', lead: LEADER, lead_name: 'Karan Shah' });
    expect(new Date((await person('sam@btm-financial.com')).lead_since).getTime()).toBe(Date.parse(NOW));
    await refused(fn(ADMIN, 'add_person', { p_email: 'tia@btm-financial.com', p_name: 'Tia', p_admin: false, p_director: false, p_department: null, p_lead: NEW }));
    expect(await person('tia@btm-financial.com')).toBeUndefined();
    await refused(fn(ADMIN, 'add_person', { p_email: 'uma@btm-financial.com', p_name: 'Uma', p_admin: false, p_director: false, p_department: 'x'.repeat(41), p_lead: null }));
    await fn(ADMIN, 'add_person', { p_email: 'vik@btm-financial.com', p_name: 'Vik', p_admin: false, p_director: false, p_department: '  ', p_lead: null });
    expect((await person('vik@btm-financial.com')).department).toBeNull();
    // The website already live calls it with four arguments; that keeps working.
    await db.as(ADMIN, `select public.add_person('old@btm-financial.com', 'Old Call', false, false)`);
    expect((await person('old@btm-financial.com')).department).toBeNull();
  });

  it('admins change a department; others cannot', async () => {
    const set = (who: string, p: object) => db.as(who, 'select public.update_person($1, $2::jsonb)', [MEMBER, JSON.stringify(p)]);
    await set(ADMIN, { department: 'Operations' });
    expect((await person(MEMBER)).department).toBe('Operations');
    await set(ADMIN, { department: null });
    expect((await person(MEMBER)).department).toBeNull();
    await refused(set(MEMBER, { department: 'Mine' }));
    await refused(set(LEADER, { department: 'Sales' }));
  });
});

describe('personal projects', () => {
  it('everyone keeps their own projects; typing an existing name again reuses it', async () => {
    const meeras = await project(MEMBER, 'Website');
    expect(await project(MEMBER, ' website ')).toBe(meeras);
    const nehas = await project(MEMBER2, 'Website');
    expect(nehas).not.toBe(meeras);
    const rows = await db.root('select id, owner, name from public.projects order by owner');
    expect(rows.map((r) => [r.owner, r.name])).toEqual([[MEMBER, 'Website'], [MEMBER2, 'Website']]);
  });

  it('only a project’s owner renames or retires it', async () => {
    const id = await project(MEMBER, 'Website');
    const rename = (who: string, p: object) => db.as(who, 'select public.update_project($1, $2::jsonb)', [id, JSON.stringify(p)]);
    await rename(MEMBER, { name: 'Company site', active: false });
    expect((await db.root('select name, active from public.projects where id = $1', [id]))[0]).toEqual({ name: 'Company site', active: false });
    await refused(rename(ADMIN, { name: 'Admin renames it' }));
    await refused(rename(MEMBER2, { name: 'Neha renames it' }));
  });

  it('project names are seen only by those who can see the person’s lines', async () => {
    await project(MEMBER, 'Website');
    await project(MEMBER2, 'Payroll');
    const seen = async (who: string) => (await db.as(who, 'select name from public.projects order by name')).map((r) => r.name);
    expect(await seen(MEMBER2)).toEqual(['Payroll']);
    expect(await seen(LEADER)).toEqual(['Website']);
    expect(await seen(DIRECTOR)).toEqual(['Payroll', 'Website']);
  });

  it('a line can use only its owner’s projects', async () => {
    const meeras = await project(MEMBER, 'Website');
    const nehas = await project(MEMBER2, 'Payroll');
    await refused(addLine(MEMBER, { p_project: nehas }));
    const id = await addLine(MEMBER, { p_project: meeras });
    expect((await line(id)).project).toBe(meeras);
    await addLine(MEMBER, { p_project: 'other' }); // older lines used "Other"
    await refused(update(MEMBER, id, { project: nehas }));
  });

  it('an assigner uses the assignee’s projects only', async () => {
    const meeras = await project(MEMBER, 'Website');
    const karans = await project(LEADER, 'Leads');
    const assign = (p: string | null) => fn(LEADER, 'assign_task', { p_to: MEMBER, p_text: 'Review the Q4 numbers', p_project: p, p_target: null, p_details: null });
    await assign(meeras);
    await refused(assign(karans));
  });

  it('projects that already exist become the owner’s when the update is applied', async () => {
    const old = await newDb({ before: '20261218' });
    await old.root(`insert into public.projects (id, name, active, sort_order) values ('p-web', 'Website', true, 1)`);
    await old.migrateRest();
    expect((await old.root('select owner from public.projects'))[0].owner).toBe(OWNER);
  });

  it('lines other people logged on the old shared projects keep them, as their own copy', async () => {
    const old = await newDb({ before: '20261218' });
    await old.seedPerson(MEMBER);
    await old.seedPerson(MEMBER2);
    await old.root(`insert into public.projects (id, name, active, sort_order) values ('p-web', 'Website', true, 1), ('p-old', 'Old work', false, 2)`);
    const own = await old.seedItem(OWNER, { project: 'p-web' });
    const a = await old.seedItem(MEMBER, { project: 'p-web' });
    const b = await old.seedItem(MEMBER, { project: 'p-web', text: 'Second website line' });
    const c = await old.seedItem(MEMBER, { project: 'p-old' });
    const d = await old.seedItem(MEMBER2, { project: 'p-web' });
    const e = await old.seedItem(MEMBER2, { project: 'other' });
    await old.migrateRest();
    const pid = async (id: string) => (await old.root('select project from public.items where id = $1', [id]))[0].project as string;
    const proj = async (id: string) => (await old.root('select p.owner, p.name, p.active from public.items i join public.projects p on p.id = i.project where i.id = $1', [id]))[0];
    expect(await pid(own)).toBe('p-web');
    expect(await proj(a)).toEqual({ owner: MEMBER, name: 'Website', active: true });
    expect(await pid(b)).toBe(await pid(a));
    expect(await proj(c)).toEqual({ owner: MEMBER, name: 'Old work', active: false });
    expect(await proj(d)).toEqual({ owner: MEMBER2, name: 'Website', active: true });
    expect(await pid(d)).not.toBe(await pid(a));
    expect(await pid(e)).toBe('other');
    expect((await old.as(MEMBER, 'select name from public.projects order by name')).map((r) => r.name)).toEqual(['Old work', 'Website']);
  });
});

describe('task details', () => {
  it('up to 1,000 characters, set when logging and edited like the words', async () => {
    const id = await addLine(MEMBER, { p_details: 'Sections: events, wins, new joiners.\nSend to Karan first.' });
    expect((await line(id)).details).toBe('Sections: events, wins, new joiners.\nSend to Karan first.');
    await refused(addLine(MEMBER, { p_details: 'x'.repeat(1001) }));
    await update(MEMBER, id, { details: 'x'.repeat(1000) });
    await update(MEMBER, id, { details: null });
    expect((await line(id)).details).toBeNull();
    // The website already live calls add_item without details; that keeps working.
    await db.as(MEMBER, `select public.add_item('Old call without details', 'planned', null, '${TODAY}'::date, null)`);

    const old = await db.seedItem(MEMBER, { date: '2026-12-01', status: 'done', done_date: '2026-12-01' });
    await refused(update(MEMBER, old, { details: 'Too late' }));
    const oldOpen = await db.seedItem(MEMBER, { date: '2026-12-01', status: 'progress', done_date: null });
    await refused(update(MEMBER, oldOpen, { details: 'Old open lines change status and target only' }));
  });

  it('on an assigned task, details are set by those who manage it, not by the assignee', async () => {
    const id = (await fn(LEADER, 'assign_task', { p_to: MEMBER, p_text: 'Review the Q4 numbers', p_project: null, p_target: null, p_details: 'Start with the summary tab' }))[0].r as string;
    expect((await line(id)).details).toBe('Start with the summary tab');
    await refused(update(MEMBER, id, { details: 'Meera edits the details' }));
    await update(LEADER, id, { details: 'Start with Q4, then Q3' });
    expect((await line(id)).details).toBe('Start with Q4, then Q3');
    // The website already live calls assign_task with four arguments.
    await db.as(ADMIN, `select public.assign_task('${MEMBER}', 'Old call to assign', null, null)`);
  });
});
