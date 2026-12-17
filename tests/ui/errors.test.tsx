// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/preact';
import { App } from '../../src/ui/App';
import { createDemoStore } from '../../src/store/demo';
import { demoData } from '../fixtures/sample';
import { MSG } from '../../src/store/checks';
import type { Store } from '../../src/store/types';
import { MEMBER, NOW } from './helpers';

afterEach(cleanup);

/** A store whose open-lines query fails, the way Firestore reports a failed live query. */
function failingOpen(store: Store): Store {
  const listeners = new Set<(m: string) => void>();
  return new Proxy(store, {
    get(target, key) {
      if (key === 'onError') return (cb: (m: string) => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
      if (key === 'watchOpen') return () => { setTimeout(() => listeners.forEach((l) => l(MSG.loadFailed)), 0); return () => {}; };
      const value = (target as unknown as Record<string | symbol, unknown>)[key];
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
    },
  });
}

describe('when live data fails to load', () => {
  it('says so instead of showing an empty list', async () => {
    window.location.hash = '#/today';
    const store = createDemoStore({ now: NOW, storage: null, seed: demoData });
    store.viewAs(MEMBER);
    render(<App store={failingOpen(store)} appUrl="" autoTracker={false} />);
    expect((await screen.findByRole('alert')).textContent).toContain('couldn’t load');
    expect(screen.queryByText('Nothing open. Nice.')).toBeNull();
  });
});
