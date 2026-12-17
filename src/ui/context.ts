import { createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import type { Project, Session, Store, Unsub } from '../store/types';

export const StoreContext = createContext<Store | null>(null);
export const SessionContext = createContext<Extract<Session, { status: 'in' }> | null>(null);
export const AppUrlContext = createContext('');

export function useStore(): Store {
  const s = useContext(StoreContext);
  if (!s) throw new Error('No store');
  return s;
}
export function useSession(): Extract<Session, { status: 'in' }> {
  const s = useContext(SessionContext);
  if (!s) throw new Error('Not signed in');
  return s;
}
export const useAppUrl = () => useContext(AppUrlContext);

/** Subscribes to a live store query while the component is shown. */
export function useWatch<T>(subscribe: (cb: (v: T) => void) => Unsub, deps: unknown[], initial: T): T {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    try {
      return subscribe(setValue);
    } catch (e) {
      console.error(e);
      setValue(initial);
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}


export function useProjects(): Project[] {
  const store = useStore();
  return useWatch<Project[]>((cb) => store.watchProjects(cb), [store], []);
}

export function projectLabel(projects: Project[], id: string | null): string | null {
  if (!id) return null;
  if (id === 'other') return 'Other';
  return projects.find((p) => p.id === id)?.name ?? null;
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Today's India date, kept fresh: a page left open past midnight in India moves to the new day
 * (checked every 30 seconds, and whenever the window gets focus or becomes visible again).
 */
export function useToday(): string {
  const store = useStore();
  const [today, setToday] = useState(() => store.today());
  useEffect(() => {
    const check = () => setToday(store.today());
    const timer = window.setInterval(check, 30000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [store]);
  return today;
}
