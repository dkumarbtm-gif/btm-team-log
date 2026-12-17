// Deepak's Daily Tracker (a separate app) publishes its data as a small JavaScript file. These helpers
// read it as data (never run it) and turn it into log lines for the one-off, re-runnable import.
import { cleanText, STATUSES, type Status } from './items';

export const TRACKER_URL = 'https://dkumarbtm-gif.github.io/btm-daily-tracker/data.js';
const MAX = 250;
const NOT_TRACKER = 'That doesn’t look like the Daily Tracker’s data file.';

type TrackerItem = { p?: string; t: string; s?: string };
export type TrackerData = {
  projects: Array<{ id: string; name: string; about?: string; link?: string }>;
  next: TrackerItem[];
  days: Array<{ date: string; items: TrackerItem[] }>;
};

export type ImportLine = { id: string; text: string; status: Status; project: string | null; date: string; target: null; doneDate: string | null };

const ID = /^[A-Za-z0-9_-]{1,40}$/;
const isDate = (d: unknown): d is string => {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const [y, m, day] = d.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, day));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === day;
};
const isItem = (x: unknown): x is TrackerItem => !!x && typeof x === 'object' && typeof (x as TrackerItem).t === 'string';

/** The object between the first "{" and the last "}", read with JSON.parse; damaged entries are dropped. */
export function parseTracker(text: string): TrackerData {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  let data: unknown;
  try {
    data = start >= 0 && end > start ? JSON.parse(text.slice(start, end + 1)) : null;
  } catch {
    data = null;
  }
  const d = data as Partial<TrackerData> | null;
  if (!d || !Array.isArray(d.days) || !Array.isArray(d.projects)) throw new Error(NOT_TRACKER);
  return {
    projects: d.projects.filter((p) => p && typeof p.id === 'string' && ID.test(p.id) && typeof p.name === 'string')
      .map((p) => ({ id: p.id, name: p.name, about: typeof p.about === 'string' ? p.about : undefined, link: typeof p.link === 'string' ? p.link : undefined })),
    next: Array.isArray(d.next) ? d.next.filter(isItem) : [],
    days: d.days.filter((x) => x && isDate(x.date) && Array.isArray(x.items)).map((x) => ({ date: x.date, items: x.items.filter(isItem) })),
  };
}

/** A short, stable name for an Up next item from its words (FNV-1a), so reordering doesn't duplicate it. */
function wordsId(text: string): string {
  let h = 0x811c9dc5;
  for (const ch of text.toLowerCase()) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

const shorten = (s: string) => (s.length > MAX ? `${s.slice(0, MAX - 1).trimEnd()}…`.slice(0, MAX) : s);

/**
 * Every finished day's items on their dates, as done (today's wait for a later run, once the day is
 * over), then "Up next" as open lines dated today, each named by its words.
 */
export function trackerLines(data: TrackerData, today: string): ImportLine[] {
  const ids = new Set(data.projects.map((p) => p.id));
  // A past day's items are what was worked on that day, so they come in as done on that day; the
  // tracker's current open work is its "Up next" list, which keeps its statuses (dated today).
  const line = (id: string, it: TrackerItem, date: string): ImportLine | null => {
    const text = shorten(cleanText(String(it.t ?? '')));
    if (text.length < 3) return null;
    const given: Status = STATUSES.includes(it.s as Status) ? (it.s as Status) : 'done';
    const status: Status = date < today ? 'done' : given;
    return { id, text, status, project: it.p && ids.has(it.p) ? it.p : null, date, target: null, doneDate: status === 'done' ? date : null };
  };
  const out: ImportLine[] = [];
  for (const day of data.days) {
    if (day.date >= today) continue;
    day.items.forEach((it, i) => { const l = line(`tracker-${day.date}-${String(i).padStart(2, '0')}`, it, day.date); if (l) out.push(l); });
  }
  const seen = new Set<string>();
  data.next.forEach((it) => {
    const l = line(`tracker-next-${wordsId(cleanText(String(it.t ?? '')))}`, it, today);
    if (l && !seen.has(l.id)) { seen.add(l.id); out.push(l); }
  });
  return out;
}
