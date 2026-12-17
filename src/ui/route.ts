import { useEffect, useState } from 'preact/hooks';

export type Route =
  | { name: 'summary' | 'week' | 'inbox' | 'profile' | 'dashboard' | 'team' | 'team-week' | 'overdue' | 'people' | 'projects' }
  /** My day; `day` (YYYY-MM-DD) opens one of the last 7 days instead of today. */
  | { name: 'today'; day?: string }
  | { name: 'person'; email: string };

const SIMPLE = ['summary', 'today', 'week', 'inbox', 'profile', 'dashboard', 'team', 'team-week', 'overdue', 'people', 'projects'] as const;

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/');
  if (parts[0] === 'person' && parts[1]) return { name: 'person', email: decodeURIComponent(parts[1]) };
  if (parts[0] === 'today' && /^\d{4}-\d{2}-\d{2}$/.test(parts[1] ?? '')) return { name: 'today', day: parts[1] };
  const name = (SIMPLE as readonly string[]).includes(parts[0]) ? (parts[0] as (typeof SIMPLE)[number]) : 'today';
  return { name };
}

export function href(r: Route): string {
  if (r.name === 'person') return `#/person/${encodeURIComponent(r.email)}`;
  if (r.name === 'today' && r.day) return `#/today/${r.day}`;
  return `#/${r.name}`;
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
