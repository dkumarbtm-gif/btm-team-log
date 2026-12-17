import { plural } from '../context';
import { parseTracker, TRACKER_URL, trackerLines } from '../../lib/tracker';
import type { Store } from '../../store/types';

/** Reads the public Daily Tracker and brings in what's new (owner only; safe to run any time). */
export async function syncTracker(store: Store, today: string): Promise<{ added: number; skipped: number; closed: number }> {
  let res: Response;
  try {
    res = await fetch(TRACKER_URL, { cache: 'no-store' });
  } catch {
    throw new Error('Couldn’t reach the Daily Tracker. Check your internet connection and try again.');
  }
  if (!res.ok) throw new Error(`Couldn’t read the Daily Tracker (${res.status}). Try again in a moment.`);
  const data = parseTracker(await res.text());
  const projects = data.projects.map((p, i) => ({ id: p.id, name: String(p.name).slice(0, 40), active: true, order: i + 1, about: p.about, link: p.link }));
  return store.importHistory({ projects, lines: trackerLines(data, today) });
}

export function syncMessage({ added, closed }: { added: number; closed: number }): string {
  const done = closed ? ` Marked ${plural(closed, 'Up next item')} done that left your tracker’s Up next.` : '';
  return added ? `Brought in ${plural(added, 'new task')} from your Daily Tracker.${done}` : `Nothing new: everything in your Daily Tracker is already here.${done}`;
}

const KEY = 'btm-team-log-tracker-sync';

/** Once a day per browser session: has today's automatic run already happened? Marks it if not. */
export function claimDailyRun(today: string): boolean {
  try {
    if (sessionStorage.getItem(KEY) === today) return false;
    sessionStorage.setItem(KEY, today);
  } catch { /* storage blocked: run anyway */ }
  return true;
}
