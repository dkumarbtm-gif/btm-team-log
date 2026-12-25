import { useEffect, useState } from 'preact/hooks';

export type Route =
  | { name: 'summary' | 'week' | 'inbox' | 'profile' | 'dashboard' | 'team' | 'team-week' | 'overdue' | 'people' | 'projects' }
  /** My day; `day` (YYYY-MM-DD) opens one of the last 7 days instead of today. */
  | { name: 'today'; day?: string }
  /** The Task overview; `id` opens that task. */
  | { name: 'tasks'; id?: string }
  /** A department's summary; without `department`, everyone's. */
  | { name: 'department'; department?: string }
  | { name: 'person'; email: string };

const SIMPLE = ['summary', 'today', 'week', 'inbox', 'profile', 'dashboard', 'team', 'team-week', 'overdue', 'people', 'projects', 'tasks'] as const;

/** The page the address names; `fallback` is what an address with no page (or an unknown one) means. */
export function parseRoute(hash: string, fallback: Route = { name: 'today' }): Route {
  const parts = hash.replace(/^#\/?/, '').split('/');
  if (parts[0] === 'person' && parts[1]) return { name: 'person', email: decodeURIComponent(parts[1]) };
  if (parts[0] === 'today' && /^\d{4}-\d{2}-\d{2}$/.test(parts[1] ?? '')) return { name: 'today', day: parts[1] };
  if (parts[0] === 'tasks' && parts[1]) return { name: 'tasks', id: decodeURIComponent(parts[1]) };
  if (parts[0] === 'department') return parts[1] ? { name: 'department', department: decodeURIComponent(parts[1]) } : { name: 'department' };
  return (SIMPLE as readonly string[]).includes(parts[0]) ? { name: parts[0] as (typeof SIMPLE)[number] } : fallback;
}

export function href(r: Route): string {
  if (r.name === 'person') return `#/person/${encodeURIComponent(r.email)}`;
  if (r.name === 'today' && r.day) return `#/today/${r.day}`;
  if (r.name === 'tasks' && r.id) return `#/tasks/${encodeURIComponent(r.id)}`;
  if (r.name === 'department' && r.department) return `#/department/${encodeURIComponent(r.department)}`;
  return `#/${r.name}`;
}

export function useRoute(fallback?: Route): Route {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return parseRoute(hash, fallback);
}
