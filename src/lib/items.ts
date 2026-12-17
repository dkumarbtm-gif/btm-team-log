import type { Item } from '../store/types';
import { daysBetween, inWindow } from './dates';

export type Status = 'done' | 'progress' | 'planned' | 'waiting';

export const STATUSES: Status[] = ['done', 'progress', 'planned', 'waiting'];

export const STATUS_LABEL: Record<Status, string> = {
  done: 'Done',
  progress: 'In progress',
  planned: 'Planned',
  waiting: 'Waiting',
};

export const TEXT_MIN = 3;
export const TEXT_MAX = 120;

/** One line: trims and collapses spaces and line breaks. */
export function cleanText(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

/** A plain-English problem with the text, or null when it's fine. */
export function textError(s: string): string | null {
  const t = cleanText(s);
  if (t.length < TEXT_MIN) return 'Write at least 3 characters.';
  if (t.length > TEXT_MAX) return 'Keep it to one short line (120 characters at most).';
  return null;
}

export function isOpen(i: Pick<Item, 'status'>): boolean {
  return i.status !== 'done';
}

export function isOverdue(i: Item, today: string): boolean {
  return isOpen(i) && i.target !== null && i.target < today;
}

export function daysOpen(i: Item, today: string): number {
  return Math.max(0, daysBetween(i.date, today));
}

/** Text, date, project, status and target can all change. */
export function canEditFully(i: Item, today: string): boolean {
  return inWindow(i.date, today);
}

/** Status and target can change (always true for open lines, so carried-over work can be finished). */
export function canChangeStatus(i: Item, today: string): boolean {
  return canEditFully(i, today) || isOpen(i);
}

export function canDelete(i: Item, today: string): boolean {
  return canEditFully(i, today) || isOpen(i);
}

/** The lines dated `day`, then older lines that were finished on `day`. */
export function linesForDay(items: Item[], day: string): Item[] {
  const own = items.filter((i) => i.date === day);
  const finished = items.filter((i) => i.date < day && i.doneDate === day);
  const byCreated = (a: Item, b: Item) => a.createdAt - b.createdAt;
  return [...own.sort(byCreated), ...finished.sort(byCreated)];
}
