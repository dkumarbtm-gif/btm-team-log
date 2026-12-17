import type { Item } from '../store/types';
import { isWeekday } from './dates';
import { isOverdue } from './items';

export type Summary = {
  doneCount: number;
  /** Monday to Friday days in the period with at least one line dated that day. */
  daysLogged: number;
  /** Monday to Friday days in the period. */
  workDays: number;
  openCount: number;
  overdueCount: number;
  done: Item[];
  progress: Item[];
  waiting: Item[];
  upNext: Item[];
  overdue: Item[];
  projects: Array<{ project: string | null; count: number }>;
};

/**
 * A person's week or month at a glance. `week` holds lines dated or finished in `days` (the period);
 * `open` holds all their lines that aren't done. Overdue lines appear only under Overdue.
 */
export function summarize(week: Item[], open: Item[], days: string[], today: string): Summary {
  const last = days[days.length - 1];
  const inWeek = (d: string | null) => d !== null && d >= days[0] && d <= last;
  const work = days.filter(isWeekday);
  const byTarget = (a: Item, b: Item) => (a.target ?? '9999').localeCompare(b.target ?? '9999');
  const done = week.filter((i) => i.status === 'done' && inWeek(i.doneDate))
    .sort((a, b) => a.doneDate!.localeCompare(b.doneDate!) || a.createdAt - b.createdAt);
  const overdue = open.filter((i) => isOverdue(i, today)).sort(byTarget);
  const notLate = open.filter((i) => !isOverdue(i, today));
  const counts = new Map<string | null, number>();
  week.filter((i) => inWeek(i.date) || inWeek(i.doneDate)).forEach((i) => counts.set(i.project, (counts.get(i.project) ?? 0) + 1));
  const projects = [...counts].map(([project, count]) => ({ project, count }))
    .sort((a, b) => b.count - a.count || Number(a.project === null) - Number(b.project === null));
  return {
    doneCount: done.length,
    daysLogged: work.filter((d) => week.some((i) => i.date === d)).length,
    workDays: work.length,
    openCount: open.length,
    overdueCount: overdue.length,
    done,
    progress: notLate.filter((i) => i.status === 'progress').sort((a, b) => a.date.localeCompare(b.date)),
    waiting: notLate.filter((i) => i.status === 'waiting').sort(byTarget),
    upNext: notLate.filter((i) => i.status === 'planned').sort(byTarget),
    overdue,
    projects,
  };
}
