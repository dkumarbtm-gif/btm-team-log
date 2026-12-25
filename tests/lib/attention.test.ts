// What a department's summary shows: only what needs someone's attention, and why, in words.
import { describe, expect, it } from 'vitest';
import { departmentsOf, needsAttention, reasonsFor, why } from '../../src/lib/attention';
import { NEW_TASK } from '../../src/lib/tasks';
import type { Item, Person, Task, TaskFields } from '../../src/store/types';

const TODAY = '2026-12-18';
const line = (id: string, o: Partial<Item> = {}): Item => ({
  id, owner: 'meera@btm-financial.com', text: id, status: 'progress', project: null, date: '2026-12-10', target: null, doneDate: null,
  createdAt: 1, updatedAt: 1, assignedBy: null, assignedByName: null, commentCount: 0, details: null, ...o,
} as Item);
const task = (id: string, o: Partial<Task> = {}, f: Partial<TaskFields> = {}): Task => ({
  ...line(id), assignedBy: 'ravi@btm-financial.com', assignedByName: 'Ravi Menon', task: { ...NEW_TASK, ...f },
  ownerName: 'Meera Iyer', department: 'HR', canManage: true, deps: [], ...o,
} as Task);
const reasons = (t: Task) => reasonsFor(t, t, TODAY);

describe('what needs attention', () => {
  it('late, critical, held up, waiting for approval, or due within 3 days', () => {
    expect(reasons(task('a', { target: '2026-12-17' }))).toEqual(['overdue']);
    expect(reasons(task('b', {}, { priority: 'P1' }))).toEqual(['critical']);
    expect(reasons(task('c', {}, { blocker: 'No budget' }))).toEqual(['held']);
    expect(reasons(task('d', {}, { approvalFrom: 'Head of HR' }))).toEqual(['approval']);
    for (const target of ['2026-12-18', '2026-12-21']) expect(reasons(task('e', { target }))).toEqual(['due']);
    expect(reasons(task('f', { target: '2026-12-13' }, { priority: 'P1', blocker: 'No budget' }))).toEqual(['overdue', 'critical', 'held']);
  });

  it('nothing that is on track or completed', () => {
    expect(reasons(task('a', { target: '2026-12-22' }, { priority: 'P2' }))).toEqual([]);
    expect(reasons(task('b', { status: 'done', doneDate: TODAY, target: '2026-12-01' }, { priority: 'P1', blocker: 'x', approvalFrom: 'y' }))).toEqual([]);
    expect(reasonsFor(line('c'), null, TODAY)).toEqual([]);
  });

  it('a log line counts too: late, waiting, or due soon', () => {
    expect(reasonsFor(line('a', { target: '2026-12-01' }), null, TODAY)).toEqual(['overdue']);
    expect(reasonsFor(line('b', { status: 'waiting' }), null, TODAY)).toEqual(['held']);
    expect(reasonsFor(line('c', { target: TODAY }), null, TODAY)).toEqual(['due']);
  });

  it('a task waiting only for tasks that are completed is not held up', () => {
    const dep = (done: boolean) => task('a', { deps: [{ id: 'x', text: 'Order the printer', done, ownerName: 'Sunil Verma' }] }, { dependsOn: ['x'] });
    expect(reasons(dep(false))).toEqual(['held']);
    expect(reasons(dep(true))).toEqual([]);
  });

  it('lists only these people’s, each once, the most pressing first', () => {
    const open = [
      line('due', { target: '2026-12-19' }), line('fine'), line('late', { target: '2026-12-16' }), line('later', { target: '2026-12-10' }),
      line('blocked'), line('other', { owner: 'sunil@btm-financial.com', target: '2026-12-01' }),
    ];
    const list = needsAttention(open, [task('blocked', {}, { blocker: 'No budget' })], new Set(['meera@btm-financial.com']), TODAY);
    expect(list.map((a) => a.item.id)).toEqual(['later', 'late', 'blocked', 'due']);
    expect(list.map((a) => !!a.task)).toEqual([false, false, true, false]);
  });
});

describe('why, in words', () => {
  const say = (t: Task) => why({ item: t, task: t, reasons: reasons(t) }, TODAY).map((w) => w.words);
  it('says how late, what blocks it and who must approve', () => {
    expect(say(task('a', { target: '2026-12-13' }, { priority: 'P1' }))).toEqual(['5 days late']);
    expect(say(task('b', { target: '2026-12-17' }))).toEqual(['1 day late']);
    expect(say(task('c', { deps: [{ id: 'x', text: 'Order the printer', done: false, ownerName: 'Sunil Verma' }] }, { blocker: 'No budget', waitingOn: 'IT', dependency: 'the new form' })))
      .toEqual(['Blocked: No budget', 'Needs “Order the printer”', 'Needs the new form', 'Waiting on IT']);
    expect(say(task('d', {}, { approvalFrom: 'Head of HR' }))).toEqual(['Waiting for approval by Head of HR']);
    expect(say(task('e', { target: TODAY }))).toEqual(['Due today']);
    expect(say(task('f', { target: '2026-12-19' }))).toEqual(['Due tomorrow']);
    expect(say(task('g', { target: '2026-12-21' }))).toEqual(['Due Mon 21 Dec']);
    expect(say(task('h', { status: 'waiting' }))).toEqual(['On hold']);
  });
});

it('departments: A to Z, once each whatever the capitals, only where someone is switched on', () => {
  const p = (department: string | null, active = true) => ({ department, active }) as Person;
  expect(departmentsOf([p('Sales'), p('HR'), p('sales'), p(null), p('Films', false), p('Client Services')])).toEqual(['Client Services', 'HR', 'Sales']);
});
