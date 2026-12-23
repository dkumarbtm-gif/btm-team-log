// The Task overview's rules: what counts as late, blocked or waiting, the order, the groups and the wording.
import { describe, expect, it } from 'vitest';
import { changeWords, countTasks, groupByDepartment, isBlocked, NEW_TASK, openDeps, rowState, shortDay, sortTasks } from '../../src/lib/tasks';
import type { Task, TaskChange, TaskFields } from '../../src/store/types';

const TODAY = '2026-12-18';
let n = 0;
const task = (o: Partial<Task> = {}, f: Partial<TaskFields> = {}): Task => ({
  id: `t${++n}`, owner: 'meera@btm-financial.com', ownerName: 'Meera Iyer', department: 'HR', canManage: false, deps: [],
  text: 'Prepare the joining kit', status: 'planned', project: null, date: TODAY, target: null, doneDate: null, createdAt: n, updatedAt: n,
  assignedBy: 'ravi@btm-financial.com', assignedByName: 'Ravi Menon', commentCount: 0, details: null, task: { ...NEW_TASK, ...f }, ...o,
});
const dep = (done: boolean) => ({ id: 'd', text: 'Sign the contract', done, ownerName: 'Sunil Verma' });

describe('what holds a task up', () => {
  it('a blocker, an unfinished linked task, another deliverable or someone it waits on', () => {
    expect(isBlocked(task())).toBe(false);
    expect(isBlocked(task({}, { blocker: 'No budget yet' }))).toBe(true);
    expect(isBlocked(task({}, { dependency: 'Signed quote' }))).toBe(true);
    expect(isBlocked(task({}, { waitingOn: 'Legal team' }))).toBe(true);
    expect(isBlocked(task({ deps: [dep(false)] }))).toBe(true);
    expect(isBlocked(task({ deps: [dep(true)] }))).toBe(false);
    expect(openDeps(task({ deps: [dep(true), dep(false)] }))).toHaveLength(1);
  });
  it('nothing holds up a completed task', () => {
    expect(isBlocked(task({ status: 'done', doneDate: TODAY }, { blocker: 'No budget yet' }))).toBe(false);
  });
});

describe('the row’s colour', () => {
  it('completed, then overdue, then blocked or waiting for approval, then on track', () => {
    const late = { target: '2026-12-17' };
    expect(rowState(task({ ...late, status: 'done', doneDate: TODAY }), TODAY)).toBe('done');
    expect(rowState(task(late, { blocker: 'x' }), TODAY)).toBe('overdue');
    expect(rowState(task({ target: TODAY }, { approvalFrom: 'Head of HR' }), TODAY)).toBe('held');
    expect(rowState(task({}, { blocker: 'x' }), TODAY)).toBe('held');
    expect(rowState(task({ target: TODAY }), TODAY)).toBe('ok');
  });
});

describe('order, groups and counts', () => {
  it('late first, then priority, then the nearest ETA, completed last', () => {
    const list = [
      task({ text: 'done', status: 'done', doneDate: TODAY }),
      task({ text: 'P3 no date' }),
      task({ text: 'P2 later', target: '2026-12-30' }, { priority: 'P2' }),
      task({ text: 'P2 soon', target: '2026-12-20' }, { priority: 'P2' }),
      task({ text: 'P1', target: '2027-01-30' }, { priority: 'P1' }),
      task({ text: 'P3 late', target: '2026-12-01' }),
    ];
    expect(sortTasks(list, TODAY).map((t) => t.text)).toEqual(['P3 late', 'P1', 'P2 soon', 'P2 later', 'P3 no date', 'done']);
  });
  it('one group per department A to Z, ignoring capitals, and no department last', () => {
    const groups = groupByDepartment([task({ department: null }), task({ department: 'Sales' }), task({ department: 'hr' }), task({ department: 'HR' })]);
    expect(groups.map((g) => [g.department?.toUpperCase() ?? null, g.tasks.length])).toEqual([['HR', 2], ['SALES', 1], [null, 1]]);
  });
  it('counts what is open, late, blocked, waiting for approval and completed', () => {
    expect(countTasks([
      task({ target: '2026-12-01' }, { blocker: 'x' }), task({}, { approvalFrom: 'Head of HR' }), task(), task({ status: 'done', doneDate: TODAY }),
    ], TODAY)).toEqual({ open: 3, overdue: 1, blocked: 1, approval: 1, done: 1 });
  });
});

describe('wording', () => {
  it('short dates show the year only when it is not this year', () => {
    expect(shortDay('2026-12-31', TODAY)).toBe('31 Dec');
    expect(shortDay('2027-01-05', TODAY)).toBe('5 Jan 2027');
  });
  it('history lines are in plain words', () => {
    const c = (field: TaskChange['field'], from: string | null, to: string | null) => changeWords({ id: '1', itemId: 't', at: 0, byName: 'Ravi', field, from, to, note: null }, TODAY);
    expect(c('created', null, 'Meera Iyer')).toEqual({ label: 'Assigned to', from: null, to: 'Meera Iyer' });
    expect(c('priority', 'P3', 'P1')).toEqual({ label: 'Priority', from: 'P3 Normal', to: 'P1 Critical' });
    expect(c('status', 'planned', 'waiting')).toEqual({ label: 'Status', from: 'Not Started', to: 'On Hold' });
    expect(c('target', '2026-11-30', '2027-01-05')).toEqual({ label: 'ETA', from: '30 Nov', to: '5 Jan 2027' });
    expect(c('blocker', null, 'No budget')).toEqual({ label: 'Blocker', from: 'None', to: 'No budget' });
    expect(c('approval', 'Head of HR', null)).toEqual({ label: 'Waiting for approval by', from: 'Head of HR', to: 'None' });
  });
});
