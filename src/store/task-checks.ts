// The checks both stores run before changing an assigned task, so people get the same plain-English
// messages whichever store is in use. The database (update_task) enforces the same rules.
import { inWindow } from '../lib/dates';
import { cleanText, STATUSES, textError } from '../lib/items';
import { checkDetails, checkEtaReason, checkPriority, ETA_REASON_MAX, MSG } from './checks';
import type { Item, Task, TaskPatch } from './types';

export const TASK_MAX = { latestUpdate: 500, blocker: 300, dependency: 300, waitingOn: 120, approvalFrom: 80, etaReason: ETA_REASON_MAX, links: 10 } as const;

const fail = (m: string): never => { throw new Error(m); };
const short = (v: string | null | undefined, max: number, tooLong: string): string | null => {
  const s = (v ?? '').trim();
  if (s.length > max) fail(tooLong);
  return s || null;
};

/** Following links from `ids`, would we come back to `id`? */
export function loops(id: string, ids: string[], board: Array<Pick<Item, 'id' | 'task'>>): boolean {
  const seen = new Set<string>();
  const next = [...ids];
  while (next.length) {
    const x = next.pop()!;
    if (x === id) return true;
    if (seen.has(x)) continue;
    seen.add(x);
    next.push(...(board.find((t) => t.id === x)?.task?.dependsOn ?? []));
  }
  return false;
}

/**
 * Only the fields that really change, cleaned, or an error saying why not. `me` is asking; `board` is the
 * tasks they can see. Whether they may give it to a new person is checked by the store.
 */
export function planTaskUpdate(t: Task, me: string, p: TaskPatch, today: string, board: Task[]): TaskPatch {
  if (!t.canManage && t.owner !== me) fail(MSG.taskNotYours);
  const next: TaskPatch = {};
  const set = <K extends keyof TaskPatch>(k: K, v: TaskPatch[K], was: unknown) => { if (v !== was) next[k] = v; };
  const f = t.task;
  if (p.text !== undefined && cleanText(p.text) !== t.text) {
    const err = textError(p.text);
    if (err) fail(err);
    next.text = cleanText(p.text);
  }
  if (p.details !== undefined) set('details', checkDetails(p.details), t.details);
  if (p.priority !== undefined) set('priority', checkPriority(p.priority), f.priority);
  if (p.owner !== undefined) set('owner', p.owner, t.owner);
  if (p.target !== undefined) set('target', p.target || null, t.target);
  if (p.status !== undefined) { if (!STATUSES.includes(p.status)) fail(MSG.status); set('status', p.status, t.status); }
  if (p.latestUpdate !== undefined) set('latestUpdate', short(p.latestUpdate, TASK_MAX.latestUpdate, MSG.updateLong), f.latestUpdate);
  if (p.blocker !== undefined) set('blocker', short(p.blocker, TASK_MAX.blocker, MSG.blockerLong), f.blocker);
  if (p.dependency !== undefined) set('dependency', short(p.dependency, TASK_MAX.dependency, MSG.dependencyLong), f.dependency);
  if (p.waitingOn !== undefined) set('waitingOn', short(p.waitingOn, TASK_MAX.waitingOn, MSG.waitingOnLong), f.waitingOn);
  if (p.resolveBy !== undefined) set('resolveBy', p.resolveBy || null, f.resolveBy);
  if (p.approvalFrom !== undefined) {
    const from = short(p.approvalFrom, TASK_MAX.approvalFrom, MSG.approvalFromLong);
    if (p.approvalFrom !== null && !from) fail(MSG.approvalFrom);
    set('approvalFrom', from, f.approvalFrom);
  }
  const kept = f.dependsOn.filter((id) => !p.unlink?.includes(id));
  const added = [...new Set(p.link ?? [])].filter((id) => !kept.includes(id));
  if (kept.length < f.dependsOn.length) next.unlink = f.dependsOn.filter((id) => !kept.includes(id));
  if (added.length) {
    if (kept.length + added.length > TASK_MAX.links) fail(MSG.taskLinks);
    if (loops(t.id, added, board)) fail(MSG.taskLoop);
    if (added.some((id) => !board.some((x) => x.id === id))) fail(MSG.taskLinkWho);
    next.link = added;
  }

  const managed = ['text', 'details', 'priority', 'owner', 'target'] as const;
  if (!t.canManage && managed.some((k) => k in next)) fail(MSG.taskManagers);
  if (t.status === 'done' && Object.keys(next).length) {
    if (next.status === undefined) fail(MSG.taskDone);
    if (!t.canManage && !(t.doneDate && inWindow(t.doneDate, today))) fail(MSG.taskDoneOld);
  }
  if ('target' in next) {
    const reason = checkEtaReason(t.target ?? f.originalEta, p.etaReason);
    if (reason) next.etaReason = reason;
  }
  return next;
}
