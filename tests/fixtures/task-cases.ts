// What the Task overview promises, whichever store is behind it. Run against the local store
// (tests/store/demo-tasks.test.ts) and against the real database (tests/db/task-store.test.ts).
import { expect, it, vi } from 'vitest';
import { MSG } from '../../src/store/checks';
import type { InboxEntry, Store, Task, TaskChange, TaskPerson } from '../../src/store/types';
import { ASHA, KARAN, MEERA, NEHA, PRIYA, RAVI, SUNIL, TODAY, VIKRAM } from './task-team';

type As = (email: string) => Promise<Store>;

async function seen<T>(watch: (cb: (v: T) => void) => () => void): Promise<T> {
  let got: { v: T } | undefined;
  const stop = watch((v) => { got = { v }; });
  try {
    await vi.waitFor(() => { if (!got) throw new Error('nothing yet'); }, { timeout: 4000 });
    return got!.v;
  } finally { stop(); }
}

export function taskCases(as: As): void {
  const board = async (who: string) => { const s = await as(who); return seen<Task[]>((cb) => s.watchTasks('2026-11-18', cb)); };
  const find = async (who: string, text: string) => (await board(who)).find((t) => t.text === text)!;
  const give = async (who: string, to: string, text: string, o: Partial<Parameters<Store['assignTask']>[0]> = {}) => {
    await (await as(who)).assignTask({ to, text, project: null, target: null, ...o });
    return (await find(who, text)).id;
  };
  const change = async (who: string, id: string, p: Parameters<Store['updateTask']>[1]) => (await as(who)).updateTask(id, p);
  const history = async (who: string, id: string) => { const s = await as(who); return seen<TaskChange[]>((cb) => s.watchTaskChanges(id, cb)); };

  it('gives a task with a priority, status and ETA, and shows it to the people who should see it', async () => {
    await give(PRIYA, NEHA, 'Prepare the joining kit', { priority: 'P1', status: 'progress', target: '2026-12-22' });
    const t = await find(PRIYA, 'Prepare the joining kit');
    expect(t).toMatchObject({
      owner: NEHA, ownerName: 'Neha Gupta', department: 'HR', assignedByName: 'Priya Nair', status: 'progress', target: '2026-12-22',
      canManage: true, deps: [], task: { priority: 'P1', blocker: null, dependsOn: [], approvalFrom: null, originalEta: null },
    });
    expect((await find(NEHA, 'Prepare the joining kit')).canManage).toBe(false);
    expect((await find(ASHA, 'Prepare the joining kit')).canManage).toBe(false);
    for (const who of [KARAN, MEERA, SUNIL]) expect(await board(who)).toEqual([]);
  });

  it('refuses giving tasks to the wrong people, in plain words', async () => {
    const give = async (who: string, to: string) => (await as(who)).assignTask({ to, text: 'Prepare the joining kit', project: null, target: null });
    await expect(give(PRIYA, SUNIL)).rejects.toThrow(MSG.assignWho);
    await expect(give(PRIYA, VIKRAM)).rejects.toThrow();
    await expect(give(MEERA, NEHA)).rejects.toThrow(MSG.assignWho);
    await expect(give(KARAN, KARAN)).rejects.toThrow(MSG.assignSelf);
    await give(PRIYA, PRIYA);
    await give(RAVI, RAVI);
  });

  it('lists who you may give tasks to', async () => {
    const people = async (who: string) => { const s = await as(who); return (await seen<TaskPerson[]>((cb) => s.watchTaskPeople(cb))).map((p) => p.email).sort(); };
    expect(await people(PRIYA)).toEqual([MEERA, NEHA, PRIYA].sort());
    expect(await people(KARAN)).toEqual([MEERA]);
    expect(await people(SUNIL)).toEqual([]);
    expect(await people(RAVI)).not.toContain(VIKRAM);
  });

  it('the assignee updates progress and what holds the task up; the rest is refused in plain words', async () => {
    const id = await give(RAVI, MEERA, 'Prepare the joining kit');
    await change(MEERA, id, { status: 'waiting', latestUpdate: ' Sent to the vendor ', blocker: 'No reply yet', waitingOn: 'Vendor', dependency: 'Signed quote', approvalFrom: 'Head of HR', resolveBy: '2026-12-22' });
    expect(await find(MEERA, 'Prepare the joining kit')).toMatchObject({
      status: 'waiting', task: { latestUpdate: 'Sent to the vendor', blocker: 'No reply yet', waitingOn: 'Vendor', dependency: 'Signed quote', approvalFrom: 'Head of HR', resolveBy: '2026-12-22' },
    });
    await expect(change(MEERA, id, { priority: 'P1' })).rejects.toThrow(MSG.taskManagers);
    await expect(change(MEERA, id, { target: '2026-12-30', etaReason: 'More time' })).rejects.toThrow(MSG.taskManagers);
    await expect(change(MEERA, id, { owner: NEHA })).rejects.toThrow(MSG.taskManagers);
    await expect(change(MEERA, id, { approvalFrom: '  ' })).rejects.toThrow(MSG.approvalFrom);
    await expect(change(MEERA, id, { blocker: 'x'.repeat(301) })).rejects.toThrow(MSG.blockerLong);
    await expect(change(ASHA, id, { blocker: 'Directors only read' })).rejects.toThrow(MSG.taskNotYours);
    await change(MEERA, id, { blocker: '', approvalFrom: null });
    expect((await find(MEERA, 'Prepare the joining kit')).task).toMatchObject({ blocker: null, approvalFrom: null, waitingOn: 'Vendor' });
  });

  it('moving an ETA needs a reason and keeps the original', async () => {
    const id = await give(RAVI, MEERA, 'Prepare the joining kit', { target: '2026-11-30' });
    await expect(change(PRIYA, id, { target: '2026-12-31' })).rejects.toThrow(MSG.etaReason);
    await change(PRIYA, id, { target: '2026-12-31', etaReason: 'Vendor delay' });
    expect(await find(MEERA, 'Prepare the joining kit')).toMatchObject({ target: '2026-12-31', task: { originalEta: '2026-11-30', etaReason: 'Vendor delay' } });
    // The same from the person's page.
    await expect((await as(KARAN)).updateItem(id, { target: '2027-01-05' })).rejects.toThrow(MSG.etaReason);
    await (await as(KARAN)).updateItem(id, { target: '2027-01-05', etaReason: 'Office closed' });
    expect(await find(MEERA, 'Prepare the joining kit')).toMatchObject({ target: '2027-01-05', task: { originalEta: '2026-11-30', etaReason: 'Office closed' } });
  });

  it('taking an ETA away and setting another one still needs a reason', async () => {
    const id = await give(RAVI, MEERA, 'Prepare the joining kit', { target: '2026-12-20' });
    await change(PRIYA, id, { target: null, etaReason: 'On hold for now' });
    await expect(change(PRIYA, id, { target: '2027-02-28' })).rejects.toThrow(MSG.etaReason);
    await expect((await as(KARAN)).updateItem(id, { target: '2027-02-28' })).rejects.toThrow(MSG.etaReason);
    await change(PRIYA, id, { target: '2027-02-28', etaReason: 'Starting again' });
    expect(await find(MEERA, 'Prepare the joining kit')).toMatchObject({ target: '2027-02-28', task: { originalEta: '2026-12-20', etaReason: 'Starting again' } });
  });

  it('comments written before a task was given to you are not news to you', async () => {
    const id = await give(RAVI, MEERA, 'Prepare the joining kit');
    await (await as(RAVI)).addComment(id, 'Meera, please hurry');
    await change(PRIYA, id, { owner: NEHA });
    const inbox = async () => { const s = await as(NEHA); return (await seen<InboxEntry[]>((cb) => s.watchInbox(cb))).map((e) => e.kind); };
    expect(await inbox()).toEqual(['task']);
    await (await as(RAVI)).addComment(id, 'Neha, welcome');
    expect(await inbox()).toEqual(['comment', 'task']);
    expect((await find(NEHA, 'Prepare the joining kit')).date).toBe(TODAY);
  });

  it('reassigning moves it to the new person’s list and Inbox, from whoever moved it', async () => {
    const id = await give(RAVI, MEERA, 'Prepare the joining kit');
    await (await as(NEHA)).markInboxSeen();
    await expect(change(PRIYA, id, { owner: SUNIL })).rejects.toThrow(MSG.assignWho);
    await change(PRIYA, id, { owner: NEHA });
    expect(await board(MEERA)).toEqual([]);
    expect(await find(NEHA, 'Prepare the joining kit')).toMatchObject({ assignedByName: 'Priya Nair', ownerName: 'Neha Gupta' });
    const s = await as(NEHA);
    expect((await seen<InboxEntry[]>((cb) => s.watchInbox(cb))).map((e) => e.item.id)).toEqual([id]);
  });

  it('linked tasks show their name and state, clear when completed, and cannot loop', async () => {
    const first = await give(RAVI, SUNIL, 'Sign the vendor contract');
    const id = await give(RAVI, MEERA, 'Prepare the joining kit');
    await change(RAVI, id, { link: [first] });
    expect((await find(MEERA, 'Prepare the joining kit')).deps).toEqual([{ id: first, text: 'Sign the vendor contract', done: false, ownerName: 'Sunil Verma' }]);
    await expect(change(RAVI, first, { link: [id] })).rejects.toThrow(MSG.taskLoop);
    await expect(change(RAVI, first, { link: [first] })).rejects.toThrow(MSG.taskLoop);
    await change(SUNIL, first, { status: 'done' });
    expect((await find(MEERA, 'Prepare the joining kit')).deps[0].done).toBe(true);
    await change(MEERA, id, { unlink: [first] });
    expect((await find(MEERA, 'Prepare the joining kit')).deps).toEqual([]);
    await expect(change(MEERA, id, { link: [first] })).rejects.toThrow();
  });

  it('finds a loop that runs through a task you cannot see', async () => {
    const [mine, next, hidden] = [await give(RAVI, MEERA, 'Prepare the joining kit'), await give(RAVI, NEHA, 'Order the badges'), await give(RAVI, SUNIL, 'Sign the vendor contract')];
    await change(RAVI, next, { link: [hidden] });
    await change(RAVI, hidden, { link: [mine] });
    await expect(change(PRIYA, mine, { link: [next] })).rejects.toThrow(MSG.taskLoop);
  });

  it('links added by two people both stay', async () => {
    const [id, a, b] = [await give(RAVI, MEERA, 'Prepare the joining kit'), await give(RAVI, NEHA, 'Order the badges'), await give(RAVI, SUNIL, 'Sign the vendor contract')];
    await change(PRIYA, id, { link: [a] });
    await change(RAVI, id, { link: [b] });
    expect((await find(MEERA, 'Prepare the joining kit')).task.dependsOn).toEqual([a, b]);
  });

  it('withdrawing: whoever manages it, while it is open; tasks waiting for it stop waiting', async () => {
    const first = await give(RAVI, NEHA, 'Order the badges');
    const id = await give(RAVI, MEERA, 'Prepare the joining kit');
    await change(PRIYA, id, { link: [first] });
    await expect((await as(NEHA)).withdrawTask(first)).rejects.toThrow(MSG.taskNotYours);
    await (await as(PRIYA)).withdrawTask(first);
    expect(await find(MEERA, 'Prepare the joining kit')).toMatchObject({ deps: [], task: { dependsOn: [] } });
    await change(MEERA, id, { status: 'done' });
    await expect((await as(PRIYA)).withdrawTask(id)).rejects.toThrow(MSG.assignedDone);
  });

  it('a completed task has to be reopened before anything else changes', async () => {
    const id = await give(RAVI, MEERA, 'Prepare the joining kit');
    await change(MEERA, id, { status: 'done', latestUpdate: 'All handed over' });
    expect(await find(MEERA, 'Prepare the joining kit')).toMatchObject({ status: 'done', doneDate: TODAY });
    await expect(change(PRIYA, id, { priority: 'P1' })).rejects.toThrow(MSG.taskDone);
    await change(PRIYA, id, { status: 'progress', priority: 'P1' });
    expect(await find(MEERA, 'Prepare the joining kit')).toMatchObject({ status: 'progress', doneDate: null, task: { priority: 'P1' } });
  });

  it('keeps the history of every change, wherever it was made', async () => {
    const id = await give(RAVI, MEERA, 'Prepare the joining kit', { target: '2026-12-20' });
    await change(PRIYA, id, { priority: 'P2', target: '2026-12-31', etaReason: 'Vendor delay' });
    await (await as(MEERA)).updateItem(id, { status: 'progress' });
    await change(MEERA, id, { approvalFrom: 'Head of HR' });
    expect((await history(MEERA, id)).map((c) => [c.byName, c.field, c.from, c.to, c.note])).toEqual([
      ['Ravi Menon', 'created', null, 'Meera Iyer', null],
      ['Priya Nair', 'priority', 'P3', 'P2', null],
      ['Priya Nair', 'target', '2026-12-20', '2026-12-31', 'Vendor delay'],
      ['Meera Iyer', 'status', 'planned', 'progress', null],
      ['Meera Iyer', 'approval', null, 'Head of HR', null],
    ]);
  });

  it('a Project Manager comments on the department’s tasks', async () => {
    const id = await give(RAVI, MEERA, 'Prepare the joining kit');
    await (await as(PRIYA)).addComment(id, 'Please share the list');
    expect((await find(MEERA, 'Prepare the joining kit')).commentCount).toBe(1);
    await expect((await as(ASHA)).addComment(id, 'Directors read only')).rejects.toThrow(MSG.commentWho);
  });

  it('a Director who is also a Project Manager comments on that department’s tasks only', async () => {
    const id = await give(RAVI, MEERA, 'Prepare the joining kit');
    const other = await give(RAVI, SUNIL, 'Sign the vendor contract');
    await (await as(RAVI)).updatePerson(ASHA, { manages: ['HR'] });
    await (await as(ASHA)).addComment(id, 'Looks good');
    await expect((await as(ASHA)).addComment(other, 'Not my department')).rejects.toThrow(MSG.commentWho);
  });

  it('admins choose what someone is Project Manager of', async () => {
    await (await as(RAVI)).updatePerson(SUNIL, { manages: [' Sales ', 'sales', ''] });
    await give(RAVI, SUNIL, 'Call the new leads');
    expect((await find(SUNIL, 'Call the new leads')).canManage).toBe(true);
    await expect((await as(PRIYA)).updatePerson(PRIYA, { manages: ['Sales'] })).rejects.toThrow(MSG.admins);
    await expect((await as(RAVI)).updatePerson(SUNIL, { manages: ['x'.repeat(41)] })).rejects.toThrow(MSG.department);
  });
}
