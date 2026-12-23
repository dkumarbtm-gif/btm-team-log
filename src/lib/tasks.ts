// The Task overview's rules and wording: priorities, what holds a task up, the order and the groups.
import type { Priority, Task, TaskChange, TaskDep, TaskFields } from '../store/types';
import type { Status } from './items';
import { isOpen, isOverdue } from './items';

export const PRIORITIES: Priority[] = ['P1', 'P2', 'P3'];
export const PRIORITY_LABEL: Record<Priority, string> = { P1: 'Critical', P2: 'High', P3: 'Normal' };

/** The log's statuses, in the Task overview's order and words. */
export const TASK_STATUSES: Status[] = ['planned', 'progress', 'waiting', 'done'];
export const TASK_STATUS_LABEL: Record<Status, string> = { planned: 'Not Started', progress: 'In Progress', waiting: 'On Hold', done: 'Completed' };

/** Completed tasks stay in the Task overview for this many days. */
export const COMPLETED_DAYS = 30;

export const NEW_TASK: TaskFields = {
  priority: 'P3', latestUpdate: null, blocker: null, dependsOn: [], dependency: null, approvalFrom: null, waitingOn: null,
  resolveBy: null, originalEta: null, etaReason: null, assignedAt: null,
};

/** The linked tasks that aren't completed yet. */
export const openDeps = (t: Task): TaskDep[] => t.deps.filter((d) => !d.done);

export function isBlocked(t: Task): boolean {
  return isOpen(t) && !!(t.task.blocker || t.task.dependency || t.task.waitingOn || openDeps(t).length);
}
export const awaitsApproval = (t: Task): boolean => isOpen(t) && t.task.approvalFrom !== null;

/** What colours the row: completed, overdue, held up (blocked or waiting for approval), or on track. */
export type RowState = 'done' | 'overdue' | 'held' | 'ok';
export function rowState(t: Task, today: string): RowState {
  if (!isOpen(t)) return 'done';
  if (isOverdue(t, today)) return 'overdue';
  return isBlocked(t) || awaitsApproval(t) ? 'held' : 'ok';
}

/** Late first, then by priority, then the nearest ETA; completed last, newest first. */
export function sortTasks(tasks: Task[], today: string): Task[] {
  const rank = (t: Task) => (!isOpen(t) ? 2 : isOverdue(t, today) ? 0 : 1);
  return [...tasks].sort((a, b) => rank(a) - rank(b)
    || (isOpen(a)
      ? a.task.priority.localeCompare(b.task.priority) || (a.target ?? '9999').localeCompare(b.target ?? '9999')
      : (b.doneDate ?? '').localeCompare(a.doneDate ?? ''))
    || a.createdAt - b.createdAt);
}

export const sameDepartment = (a: string | null | undefined, b: string | null | undefined): boolean => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** One group per department, A to Z; people with no department last. */
export function groupByDepartment(tasks: Task[]): Array<{ department: string | null; tasks: Task[] }> {
  const groups: Array<{ department: string | null; tasks: Task[] }> = [];
  for (const t of tasks) {
    const g = groups.find((x) => (t.department ? sameDepartment(x.department, t.department) : x.department === null));
    if (g) g.tasks.push(t); else groups.push({ department: t.department || null, tasks: [t] });
  }
  return groups.sort((a, b) => (a.department === null ? 1 : b.department === null ? -1 : a.department.localeCompare(b.department)));
}

export function countTasks(tasks: Task[], today: string) {
  const n = (f: (t: Task) => boolean) => tasks.filter(f).length;
  return { open: n(isOpen), overdue: n((t) => isOverdue(t, today)), blocked: n(isBlocked), approval: n(awaitsApproval), done: n((t) => !isOpen(t)) };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** For example "31 Dec", or "5 Jan 2027" when it isn't this year. */
export function shortDay(day: string, today: string): string {
  const [y, m, d] = day.split('-');
  return `${Number(d)} ${MONTHS[Number(m) - 1]}${y === today.slice(0, 4) ? '' : ` ${y}`}`;
}

const FIELD_LABEL: Record<TaskChange['field'], string> = {
  created: 'Assigned to', text: 'Task', details: 'Details', priority: 'Priority', owner: 'Assigned to', target: 'ETA', status: 'Status',
  latest_update: 'Latest update', blocker: 'Blocker', depends_on: 'Depends on', dependency: 'Other dependency',
  approval: 'Waiting for approval by', waiting_on: 'Waiting on', resolve_by: 'Expected resolution',
};

/** One line of a task's history in plain words. */
export function changeWords(c: TaskChange, today: string): { label: string; from: string | null; to: string } {
  const say = (v: string | null): string => {
    if (v === null) return 'None';
    if (c.field === 'target' || c.field === 'resolve_by') return shortDay(v, today);
    if (c.field === 'priority') return `${v} ${PRIORITY_LABEL[v as Priority] ?? ''}`.trim();
    if (c.field === 'status') return TASK_STATUS_LABEL[v as Status] ?? v;
    return v;
  };
  return { label: FIELD_LABEL[c.field] ?? c.field, from: c.field === 'created' ? null : say(c.from), to: say(c.to) };
}
