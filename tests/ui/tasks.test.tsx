// @vitest-environment jsdom
// The Task overview: one table per department, who can do what with a task, and its history.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { OWNER } from '../../src/lib/access';
import { NEW_TASK } from '../../src/lib/tasks';
import { createDemoStore } from '../../src/store/demo';
import type { Item, TaskFields } from '../../src/store/types';
import { App } from '../../src/ui/App';
import { ASHA, KARAN, MEERA, NEHA, NOW, PRIYA, RAVI, SUNIL, TASK_TEAM } from '../fixtures/task-team';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const item = (id: string, owner: string, text: string, o: Partial<Item> = {}, f: Partial<TaskFields> = {}): Item => ({
  id, owner, text, status: 'planned', project: null, date: '2026-12-10', target: null, doneDate: null, createdAt: NOW - 1000, updatedAt: NOW - 1000,
  assignedBy: RAVI, assignedByName: 'Ravi Menon', commentCount: 0, details: null, task: { ...NEW_TASK, ...f }, ...o,
});
const seed = () => ({
  people: structuredClone(TASK_TEAM), projects: [],
  items: [
    item('t1', MEERA, 'Prepare the joining kits', { target: '2026-12-13', status: 'progress' }, { priority: 'P1', latestUpdate: 'Bags have arrived' }),
    item('t2', NEHA, 'Update the leave policy', { target: '2026-12-31' }, { priority: 'P2', originalEta: '2026-11-30', etaReason: 'Legal review took longer', approvalFrom: 'Head of HR' }),
    item('t3', MEERA, 'Print the badges', {}, { blocker: 'Printer is broken', dependsOn: ['t4'], waitingOn: 'IT helpdesk', resolveBy: '2026-12-22' }),
    item('t4', SUNIL, 'Order the badge printer', { target: '2027-01-05' }),
    item('t5', SUNIL, 'Send the price list', { status: 'done', doneDate: '2026-12-16' }),
    item('t6', MEERA, 'Set up the payroll folder', { date: '2026-10-01', status: 'done', doneDate: '2026-10-02' }),
  ],
});
function open(who: string, hash = '#/tasks') {
  window.location.hash = hash;
  const store = createDemoStore({ now: () => new Date(NOW), storage: null, seed });
  store.viewAs(who);
  const view = render(<App store={store} appUrl="https://example.test/" autoTracker={false} />);
  return { store, ...view };
}
const table = (department: string) => screen.getByRole('region', { name: `${department} tasks` });
const row = (text: string) => screen.getByRole('button', { name: text }).closest('tr') as HTMLElement;
const names = () => screen.queryAllByRole('row').map((r) => r.querySelector('.task-name')?.textContent).filter(Boolean);
const panel = () => screen.getByRole('dialog');
const click = (el: HTMLElement) => act(async () => { fireEvent.click(el); });
const type = (el: HTMLElement, value: string) => fireEvent.input(el, { target: { value } });
const pick = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const openTask = (text: string) => click(screen.getByRole('button', { name: text }));
const save = () => click(within(panel()).getByRole('button', { name: 'Save changes' }));

describe('the tables', () => {
  it('one per department, with the nine columns', () => {
    open(RAVI);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Task overview');
    expect(screen.getAllByRole('table')).toHaveLength(2);
    expect(within(table('HR')).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Row', 'Task', 'Priority', 'Assigned To', 'Assigned By', 'ETA', 'Status', 'Blocker / Dependency', 'Waiting for Approval By',
    ]);
    // Late first, then by priority.
    expect(names()).toEqual(['Prepare the joining kits', 'Update the leave policy', 'Print the badges', 'Order the badge printer', 'Send the price list']);
  });

  it('says in words what each colour means: late, held up, moved, completed', () => {
    open(RAVI);
    const late = row('Prepare the joining kits');
    expect(late.dataset.state).toBe('overdue');
    expect(late.textContent).toContain('5 days late');
    expect(late.textContent).toContain('Bags have arrived');
    expect(late.textContent).toContain('P1 Critical');
    expect(late.textContent).toContain('In Progress');
    const moved = row('Update the leave policy');
    expect(moved.dataset.state).toBe('held');
    expect(moved.textContent).toContain('30 Nov → 31 Dec');
    expect(moved.textContent).toContain('Legal review took longer');
    expect(moved.lastElementChild!.textContent).toContain('Head of HR');
    const blocked = row('Print the badges');
    expect(blocked.dataset.state).toBe('held');
    for (const words of ['Printer is broken', 'Order the badge printer', 'IT helpdesk', '22 Dec']) expect(blocked.textContent).toContain(words);
    expect(row('Order the badge printer').textContent).toContain('5 Jan 2027');
    expect(row('Send the price list').dataset.state).toBe('done');
    expect(row('Send the price list').textContent).toContain('Completed');
  });

  it('each person sees their own part', () => {
    open(MEERA);
    expect(names()).toEqual(['Prepare the joining kits', 'Print the badges']);
    expect(screen.queryByRole('button', { name: 'Add task' })).toBeNull();
    cleanup();
    open(PRIYA);
    expect(names()).toEqual(['Prepare the joining kits', 'Update the leave policy', 'Print the badges']);
    expect(screen.getByRole('button', { name: 'Add task' })).toBeTruthy();
    cleanup();
    open(KARAN);
    expect(names()).toEqual(['Prepare the joining kits', 'Print the badges']);
    cleanup();
    open(ASHA);
    expect(names()).toHaveLength(5);
    expect(screen.queryByRole('button', { name: 'Add task' })).toBeNull();
  });

  it('filters by department and by what needs attention', async () => {
    open(RAVI);
    const show = screen.getByRole('group', { name: 'Show' });
    await click(within(show).getByRole('button', { name: /^Overdue/ }));
    expect(names()).toEqual(['Prepare the joining kits']);
    await click(within(show).getByRole('button', { name: /^Blocked/ }));
    expect(names()).toEqual(['Print the badges']);
    await click(within(show).getByRole('button', { name: /^Waiting for approval/ }));
    expect(names()).toEqual(['Update the leave policy']);
    await click(within(show).getByRole('button', { name: /^Completed/ }));
    expect(names()).toEqual(['Send the price list']);
    await click(within(show).getByRole('button', { name: /^All/ }));
    await click(within(screen.getByRole('group', { name: 'Department' })).getByRole('button', { name: /^Sales/ }));
    expect(names()).toEqual(['Order the badge printer', 'Send the price list']);
  });

  it('is in everyone’s menu, and a Project Manager is named as one', () => {
    open(MEERA, '#/today');
    expect(within(screen.getByRole('group', { name: 'Me' })).getByRole('link', { name: 'Task overview' })).toBeTruthy();
    cleanup();
    open(PRIYA, '#/today');
    expect(within(screen.getByRole('group', { name: 'My department' })).getByRole('link', { name: 'Task overview' })).toBeTruthy();
    expect(within(screen.getByRole('navigation', { name: 'Main' })).getByText('Project Manager')).toBeTruthy();
    cleanup();
    open(RAVI, '#/today');
    expect(within(screen.getByRole('group', { name: 'Team' })).getByRole('link', { name: 'Task overview' })).toBeTruthy();
  });
});

describe('adding a task', () => {
  it('a Project Manager gives someone in the department a task with a priority, ETA and status', async () => {
    open(PRIYA);
    await click(screen.getByRole('button', { name: 'Add task' }));
    const form = within(panel());
    expect([...form.getByLabelText<HTMLSelectElement>('Assigned to').options].map((o) => o.text).filter((t) => t !== 'Choose a person')).toEqual(['Meera Iyer', 'Neha Gupta', 'Priya Nair']);
    type(form.getByLabelText('Task'), 'Plan the induction day');
    pick(form.getByLabelText('Assigned to'), NEHA);
    pick(form.getByLabelText('Priority'), 'P1');
    type(form.getByLabelText('ETA'), '2026-12-28');
    pick(form.getByLabelText('Status'), 'progress');
    await click(form.getByRole('button', { name: 'Add task' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    const added = row('Plan the induction day').textContent!;
    for (const words of ['P1 Critical', 'Neha Gupta', 'Priya Nair', '28 Dec', 'In Progress']) expect(added).toContain(words);
  });

  it('says what is missing and keeps what was typed', async () => {
    open(PRIYA);
    await click(screen.getByRole('button', { name: 'Add task' }));
    type(within(panel()).getByLabelText('Task'), 'Plan the induction day');
    await click(within(panel()).getByRole('button', { name: 'Add task' }));
    expect(within(panel()).getByRole('alert').textContent).toBe('Choose who it’s for.');
    expect(within(panel()).getByLabelText<HTMLInputElement>('Task').value).toBe('Plan the induction day');
  });
});

describe('opening a task', () => {
  it('the person who has it updates progress and what holds it up, and sees every change', async () => {
    open(MEERA);
    await openTask('Prepare the joining kits');
    const p = within(panel());
    for (const label of ['Priority', 'ETA', 'Assigned to']) expect(p.queryByLabelText(label)).toBeNull();
    pick(p.getByLabelText('Status'), 'waiting');
    type(p.getByLabelText('Latest update'), 'Two kits left');
    type(p.getByLabelText('Blocker'), 'No name cards yet');
    fireEvent.click(p.getByLabelText('Waiting for approval'));
    type(p.getByLabelText('Approval from'), 'Head of HR');
    type(p.getByLabelText('Expected resolution date'), '2026-12-21');
    await save();
    expect(screen.queryByRole('dialog')).toBeNull();
    const words = row('Prepare the joining kits').textContent!;
    for (const w of ['On Hold', 'Two kits left', 'No name cards yet', 'Head of HR', '21 Dec']) expect(words).toContain(w);
    await openTask('Prepare the joining kits');
    const history = within(panel()).getByRole('region', { name: 'History' }).textContent!;
    for (const w of ['Meera Iyer', 'In Progress → On Hold', 'Bags have arrived → Two kits left', 'None → Head of HR']) expect(history).toContain(w);
  });

  it('moving the ETA asks why, and both dates show', async () => {
    open(PRIYA);
    await openTask('Prepare the joining kits');
    expect(within(panel()).queryByLabelText('Why is the ETA changing?')).toBeNull();
    type(within(panel()).getByLabelText('ETA'), '2026-12-24');
    await save();
    expect(within(panel()).getByRole('alert').textContent).toBe('Say why the ETA is changing.');
    type(within(panel()).getByLabelText('Why is the ETA changing?'), 'Vendor delay');
    await save();
    expect(row('Prepare the joining kits').textContent).toContain('13 Dec → 24 Dec');
  });

  it('saving sends only what you changed, so someone else’s update made meanwhile stays', async () => {
    const { store } = open(PRIYA);
    await openTask('Prepare the joining kits');
    // The same task, changed somewhere else while this one is open.
    await act(async () => { await store.updateTask('t1', { status: 'waiting', blocker: 'No name cards yet' }); });
    pick(within(panel()).getByLabelText('Priority'), 'P2');
    await save();
    const words = row('Prepare the joining kits').textContent!;
    for (const w of ['P2 High', 'On Hold', 'No name cards yet']) expect(words).toContain(w);
  });

  it('keeps up while it is open: others’ changes show, and what you typed stays', async () => {
    const { store } = open(PRIYA);
    await openTask('Print the badges');
    const field = (name: string) => within(panel()).getByLabelText<HTMLInputElement>(name);
    type(field('Latest update'), 'Asked the front desk');
    pick(field('Add a task it depends on'), 't2');
    // Meanwhile: a first ETA, another link and a new blocker, all from somewhere else.
    await act(async () => { await store.updateTask('t3', { target: '2026-12-28', link: ['t1'], blocker: 'Paper is out' }); });
    expect(field('ETA').value).toBe('2026-12-28');
    expect(field('Blocker').value).toBe('Paper is out');
    expect(field('Latest update').value).toBe('Asked the front desk');
    type(field('ETA'), '2026-12-30');
    type(field('Why is the ETA changing?'), 'Waiting for paper');
    await save();
    expect(screen.queryByRole('dialog')).toBeNull();
    const words = row('Print the badges').textContent!;
    for (const w of ['Asked the front desk', '28 Dec → 30 Dec', 'Update the leave policy', 'Prepare the joining kits', 'Order the badge printer', 'Paper is out']) expect(words).toContain(w);
  });

  it('completed by someone else while it is open: it says so, and can be reopened', async () => {
    const { store } = open(PRIYA);
    await openTask('Print the badges');
    type(within(panel()).getByLabelText('Latest update'), 'Asked the front desk');
    await act(async () => { await store.updateTask('t3', { status: 'done' }); });
    expect(within(panel()).getByLabelText<HTMLSelectElement>('Status').value).toBe('done');
    expect(within(panel()).queryByLabelText('Latest update')).toBeNull();
    pick(within(panel()).getByLabelText('Status'), 'progress');
    expect(within(panel()).getByLabelText<HTMLTextAreaElement>('Latest update').value).toBe('Asked the front desk');
    await save();
    expect(row('Print the badges').textContent).toContain('In Progress');
    expect(row('Print the badges').textContent).toContain('Asked the front desk');
  });

  it('withdrawn or given away while it is open: it says so and stops offering changes', async () => {
    const { store } = open(PRIYA);
    await openTask('Print the badges');
    await act(async () => { await store.withdrawTask('t3'); });
    expect(within(panel()).getByText(/isn’t on your list any more/)).toBeTruthy();
    for (const name of ['Save changes', 'Withdraw task', 'Post']) expect(within(panel()).queryByRole('button', { name })).toBeNull();
    const ask = vi.spyOn(window, 'confirm');
    await click(within(panel()).getByRole('button', { name: 'Close' }));
    expect(ask).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens an old completed task from its link, to read or reopen, without listing it', async () => {
    open(KARAN, '#/tasks/t6');
    expect(panel().getAttribute('aria-label')).toBe('Set up the payroll folder');
    expect(names()).not.toContain('Set up the payroll folder');
    pick(within(panel()).getByLabelText('Status'), 'progress');
    await save();
    expect(row('Set up the payroll folder').textContent).toContain('In Progress');
  });

  it('links the tasks it depends on, and refuses a loop', async () => {
    open(RAVI);
    await openTask('Order the badge printer');
    pick(within(panel()).getByLabelText('Add a task it depends on'), 't3');
    await save();
    expect(within(panel()).getByRole('alert').textContent).toMatch(/waiting for each other/);
    await click(within(panel()).getByRole('button', { name: 'Remove Print the badges' }));
    pick(within(panel()).getByLabelText('Add a task it depends on'), 't2');
    await save();
    expect(row('Order the badge printer').textContent).toContain('Update the leave policy');
  });

  it('reassigning moves it to the other person', async () => {
    open(PRIYA);
    await openTask('Print the badges');
    pick(within(panel()).getByLabelText('Assigned to'), NEHA);
    await save();
    expect(row('Print the badges').textContent).toContain('Neha Gupta');
    expect(row('Print the badges').textContent).toContain('Priya Nair');
  });

  it('a Director reads everything and changes nothing', async () => {
    open(ASHA);
    await openTask('Update the leave policy');
    const p = within(panel());
    expect(p.queryByRole('button', { name: 'Save changes' })).toBeNull();
    expect(p.queryByRole('button', { name: 'Withdraw task' })).toBeNull();
    expect(p.queryAllByRole('combobox')).toEqual([]);
    expect(p.queryAllByRole('textbox')).toEqual([]);
    expect(panel().textContent).toContain('Head of HR');
  });

  it('a completed task opens locked until its status changes', async () => {
    open(RAVI);
    await openTask('Send the price list');
    const p = within(panel());
    expect(p.queryByLabelText('Priority')).toBeNull();
    expect(p.queryByRole('button', { name: 'Withdraw task' })).toBeNull();
    pick(p.getByLabelText('Status'), 'progress');
    pick(p.getByLabelText('Priority'), 'P1');
    await save();
    expect(row('Send the price list').textContent).toContain('P1 Critical');
    expect(row('Send the price list').textContent).toContain('In Progress');
  });

  it('withdraws after asking', async () => {
    open(PRIYA);
    await openTask('Print the badges');
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await click(within(panel()).getByRole('button', { name: 'Withdraw task' }));
    expect(ask).toHaveBeenCalledTimes(1);
    expect(panel()).toBeTruthy();
    ask.mockReturnValue(true);
    await click(within(panel()).getByRole('button', { name: 'Withdraw task' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(names()).not.toContain('Print the badges');
  });

  it('closes with Escape, gives focus back, and asks first when something is not saved', async () => {
    open(PRIYA);
    screen.getByRole('button', { name: 'Print the badges' }).focus();
    await openTask('Print the badges');
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await act(async () => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(ask).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement?.textContent).toBe('Print the badges');
    await openTask('Print the badges');
    type(within(panel()).getByLabelText('Blocker'), 'Something new');
    await act(async () => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(panel()).toBeTruthy();
  });

  it('asks before losing a comment that isn’t posted, also after saving', async () => {
    open(PRIYA);
    await openTask('Print the badges');
    type(within(panel()).getByLabelText('Write a comment'), 'Try the office on floor 2');
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await act(async () => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(ask).toHaveBeenCalledTimes(1);
    pick(within(panel()).getByLabelText('Priority'), 'P2');
    await save();
    expect(row('Print the badges').textContent).toContain('P2 High');
    expect(within(panel()).getByLabelText<HTMLTextAreaElement>('Write a comment').value).toBe('Try the office on floor 2');
    await click(within(panel()).getByRole('button', { name: 'Post' }));
    await act(async () => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a Project Manager comments on it, and the reply’s Inbox link opens the task', async () => {
    const { store } = open(PRIYA);
    await openTask('Print the badges');
    type(within(panel()).getByLabelText('Write a comment'), 'Try the office on floor 2');
    await click(within(panel()).getByRole('button', { name: 'Post' }));
    expect(within(panel()).getByText('Try the office on floor 2')).toBeTruthy();
    await act(async () => { store.viewAs(MEERA); await store.addComment('t3', 'Thanks, it worked'); store.viewAs(PRIYA); });
    await act(async () => { window.location.hash = '#/inbox'; window.dispatchEvent(new HashChangeEvent('hashchange')); });
    const link = screen.getByRole<HTMLAnchorElement>('link', { name: 'Open the task' });
    expect(link.getAttribute('href')).toBe('#/tasks/t3');
    await act(async () => { window.location.hash = '#/tasks/t3'; window.dispatchEvent(new HashChangeEvent('hashchange')); });
    expect(within(panel()).getByText('Thanks, it worked')).toBeTruthy();
  });
});

describe('the same task elsewhere', () => {
  it('shows its priority and a link to the task in the person’s day', () => {
    open(MEERA, '#/today/2026-12-18');
    const line = screen.getAllByText('Prepare the joining kits').map((e) => e.closest('li.line')).find(Boolean) as HTMLElement;
    expect(within(line).getByText('P1 Critical')).toBeTruthy();
    expect(within(line).getByRole('link', { name: 'Open task' }).getAttribute('href')).toBe('#/tasks/t1');
  });

  it('on their page, a task is given with a priority, and moving a due date asks why', async () => {
    open(KARAN, `#/person/${encodeURIComponent(MEERA)}`);
    const form = screen.getByRole('region', { name: 'Assign a task to Meera Iyer' });
    type(within(form).getByRole('textbox', { name: 'Task for Meera Iyer' }), 'Book the room');
    pick(within(form).getByLabelText('Priority'), 'P2');
    await click(within(form).getByRole('button', { name: 'Assign task' }));
    const line = (text: string) => screen.getAllByText(text).map((e) => e.closest('li.line')).find(Boolean) as HTMLElement;
    expect(within(line('Book the room')).getByText('P2 High')).toBeTruthy();
    await click(within(line('Prepare the joining kits')).getByRole('button', { name: 'Edit' }));
    const edit = screen.getByRole('textbox', { name: 'Line text' }).closest('li') as HTMLElement;
    expect(within(edit).queryByLabelText('Why is the due date changing?')).toBeNull();
    type(within(edit).getByLabelText('Due date'), '2026-12-24');
    type(within(edit).getByLabelText('Why is the due date changing?'), 'Vendor delay');
    await click(within(edit).getByRole('button', { name: 'Save' }));
    expect(line('Prepare the joining kits').textContent).toContain('Thu 24 Dec');
  });
});

describe('editing a task on the person’s page', () => {
  it('changes only what you changed, so someone else’s wording made meanwhile stays', async () => {
    const { store } = open(KARAN, `#/person/${encodeURIComponent(MEERA)}`);
    const line = (text: string) => screen.getAllByText(text).map((e) => e.closest('li.line')).find(Boolean) as HTMLElement;
    await click(within(line('Prepare the joining kits')).getByRole('button', { name: 'Edit' }));
    await act(async () => { await store.updateTask('t1', { text: 'Prepare 20 joining kits', details: 'Bags and badges' }); });
    const edit = screen.getByRole('textbox', { name: 'Line text' }).closest('li') as HTMLElement;
    type(within(edit).getByLabelText('Due date'), '2026-12-24');
    type(within(edit).getByLabelText('Why is the due date changing?'), 'Vendor delay');
    await click(within(edit).getByRole('button', { name: 'Save' }));
    expect(line('Prepare 20 joining kits').textContent).toContain('Thu 24 Dec');
    await click(within(line('Prepare 20 joining kits')).getByRole('button', { name: 'Details' }));
    expect(line('Prepare 20 joining kits').textContent).toContain('Bags and badges');
  });
});

describe('choosing Project Managers on People', () => {
  const cell = (name: string) => screen.getByRole('group', { name: `Project Manager of: ${name}` });
  it('an admin adds and removes a department', async () => {
    const { store } = open(RAVI, '#/people');
    pick(within(cell('Sunil Verma')).getByRole('combobox'), 'Sales');
    await act(async () => {});
    expect(within(cell('Sunil Verma')).getByText('Sales', { selector: '.pm-chip *' })).toBeTruthy();
    expect(store.listPeople().find((p) => p.email === SUNIL)!.manages).toEqual(['Sales']);
    await click(within(cell('Priya Nair')).getByRole('button', { name: 'Stop Priya Nair being Project Manager of HR' }));
    expect(store.listPeople().find((p) => p.email === PRIYA)!.manages).toEqual([]);
  });

  it('waits for the first sign-in, unless the owner does it', () => {
    const fresh = () => ({ ...seed(), people: seed().people.map((p) => (p.email === NEHA ? { ...p, lastSignInAt: null } : p)) });
    for (const [who, off] of [[RAVI, true], [OWNER, false]] as const) {
      window.location.hash = '#/people';
      const store = createDemoStore({ now: () => new Date(NOW), storage: null, seed: fresh });
      store.viewAs(who);
      render(<App store={store} appUrl="https://example.test/" autoTracker={false} />);
      expect(within(cell('Neha Gupta')).getByRole<HTMLSelectElement>('combobox').disabled).toBe(off);
      cleanup();
    }
  });
});
