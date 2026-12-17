import { useEffect, useState } from 'preact/hooks';

export type Route =
  | { name: 'summary' | 'today' | 'week' | 'inbox' | 'profile' | 'team' | 'team-week' | 'overdue' | 'people' | 'projects' }
  | { name: 'person'; email: string };

const SIMPLE = ['summary', 'today', 'week', 'inbox', 'profile', 'team', 'team-week', 'overdue', 'people', 'projects'] as const;

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/');
  if (parts[0] === 'person' && parts[1]) return { name: 'person', email: decodeURIComponent(parts[1]) };
  const name = (SIMPLE as readonly string[]).includes(parts[0]) ? (parts[0] as (typeof SIMPLE)[number]) : 'today';
  return { name };
}

export function href(r: Route): string {
  return r.name === 'person' ? `#/person/${encodeURIComponent(r.email)}` : `#/${r.name}`;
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
