// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/preact';
import { App } from '../../src/ui/App';
import { createDemoStore } from '../../src/store/demo';
import { demoData } from '../fixtures/sample';
import type { Store } from '../../src/store/types';
import { DIRECTOR, NOW } from './helpers';

afterEach(cleanup);

/** Delivers every live query a little later, the way Firestore does. */
function slow(store: Store): Store {
  return new Proxy(store, {
    get(target, key) {
      const value = (target as unknown as Record<string | symbol, unknown>)[key];
      if (typeof key === 'string' && key.startsWith('watch') && typeof value === 'function') {
        return (...args: unknown[]) => {
          let live = true;
          let stop = () => {};
          setTimeout(() => { if (live) stop = (value as (...a: unknown[]) => () => void).apply(target, args); }, 30);
          return () => { live = false; stop(); };
        };
      }
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
    },
  });
}

function renderSlow(hash: string) {
  window.location.hash = hash;
  const store = createDemoStore({ now: NOW, storage: null, seed: demoData });
  store.viewAs(DIRECTOR);
  render(<App store={slow(store)} appUrl="" autoTracker={false} />);
}

describe('while live data is on its way', () => {
  it('Team today says Loading, not that nobody has logged', async () => {
    renderSlow('#/team');
    expect(screen.queryByText('Nobody has logged anything yet today.')).toBeNull();
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(await screen.findByText('Asha Rao')).toBeTruthy();
  });

  it('My day says Loading, not that nothing was logged', async () => {
    renderSlow('#/today');
    expect(screen.queryByText('Nothing logged yet today.')).toBeNull();
    expect(screen.queryByText('Nothing open. Nice.')).toBeNull();
    expect(await screen.findByRole('region', { name: 'Today' })).toBeTruthy();
  });

  it('Overdue says Loading, not that nothing is overdue', async () => {
    renderSlow('#/overdue');
    expect(screen.queryByText('Nothing overdue.')).toBeNull();
    expect(await screen.findByRole('region', { name: 'Deepak Kumar' })).toBeTruthy();
  });

  it('Team week waits for data before drawing the grid', async () => {
    renderSlow('#/team-week');
    expect(screen.queryByRole('table')).toBeNull();
    expect(await screen.findByRole('row', { name: /Meera Iyer/ })).toBeTruthy();
  });
});
