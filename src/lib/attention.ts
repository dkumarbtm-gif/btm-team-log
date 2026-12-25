// A department's summary holds only what needs someone's attention, and says why in words.
import type { Item, Person, Task } from '../store/types';
import { addDays, daysBetween, formatDay } from './dates';
import { isOpen, isOverdue } from './items';
import { awaitsApproval, isBlocked, openDeps, sameDepartment } from './tasks';

/** Most pressing first. */
export type Reason = 'overdue' | 'critical' | 'held' | 'approval' | 'due';
const REASONS: Reason[] = ['overdue', 'critical', 'held', 'approval', 'due'];
/** Something due this many days from now, or sooner, is worth a look. */
export const DUE_SOON_DAYS = 3;

/** An open line or assigned task that needs attention. `task` holds what only assigned tasks have. */
export type Attention = { item: Item; task: Task | null; reasons: Reason[] };

/** Why this needs attention, most pressing first; nothing when it's on track or completed. */
export function reasonsFor(item: Item, task: Task | null, today: string): Reason[] {
  if (!isOpen(item)) return [];
  const is: Record<Reason, boolean> = {
    overdue: isOverdue(item, today),
    critical: task?.task.priority === 'P1',
    held: item.status === 'waiting' || (!!task && isBlocked(task)),
    approval: !!task && awaitsApproval(task),
    due: item.target !== null && item.target >= today && item.target <= addDays(today, DUE_SOON_DAYS),
  };
  return REASONS.filter((r) => is[r]);
}

/** What needs attention among these people's open lines. `tasks` adds what the lines don't carry (is a linked task completed yet?). */
export function needsAttention(open: Item[], tasks: Task[], owners: Set<string>, today: string): Attention[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const rank = (a: Attention) => REASONS.indexOf(a.reasons[0]);
  return open
    .filter((i) => owners.has(i.owner))
    .map((i) => { const task = byId.get(i.id) ?? null; return { item: task ?? i, task, reasons: reasonsFor(task ?? i, task, today) }; })
    .filter((a) => a.reasons.length > 0)
    .sort((a, b) => rank(a) - rank(b) || (a.item.target ?? '9999').localeCompare(b.item.target ?? '9999') || a.item.createdAt - b.item.createdAt);
}

/** The reasons in words, for example "5 days late" or "Blocked: No budget". Critical isn't here: the priority label says it. */
export function why({ item, task, reasons }: Attention, today: string): Array<{ reason: Reason; words: string }> {
  const say = (reason: Reason): string[] => {
    if (reason === 'overdue') { const n = daysBetween(item.target!, today); return [`${n} day${n === 1 ? '' : 's'} late`]; }
    if (reason === 'approval') return [`Waiting for approval by ${task!.task.approvalFrom}`];
    if (reason === 'due') return [item.target === today ? 'Due today' : item.target === addDays(today, 1) ? 'Due tomorrow' : `Due ${formatDay(item.target!)}`];
    if (reason === 'critical') return [];
    const f = task?.task;
    const words = [
      f?.blocker && `Blocked: ${f.blocker}`, ...(task ? openDeps(task).map((d) => `Needs “${d.text}”`) : []),
      f?.dependency && `Needs ${f.dependency}`, f?.waitingOn && `Waiting on ${f.waitingOn}`,
    ].filter((w): w is string => !!w);
    return words.length ? words : ['On hold'];
  };
  return reasons.flatMap((reason) => say(reason).map((words) => ({ reason, words })));
}

/** The departments with someone switched on in them, A to Z. */
export function departmentsOf(people: Array<Pick<Person, 'department' | 'active'>>): string[] {
  const found: string[] = [];
  for (const { department, active } of people) if (active && department && !found.some((d) => sameDepartment(d, department))) found.push(department);
  return found.sort((a, b) => a.localeCompare(b));
}
