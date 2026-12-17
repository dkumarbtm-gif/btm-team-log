import { render } from '@testing-library/preact';
import { App } from '../../src/ui/App';
import { createDemoStore } from '../../src/store/demo';
import { demoData } from '../fixtures/sample';

export const NOW = () => new Date('2026-12-18T06:00:00Z'); // 11:30 in India, Friday 18 Dec 2026
export const MEMBER = 'member1@btm-financial.com';
export const DIRECTOR = 'director@btm-financial.com';

/** Renders the app on a fresh demo store, viewing as `email`, at route `hash`. */
export function renderApp(email: string, hash = '#/today') {
  window.location.hash = hash;
  const store = createDemoStore({ now: NOW, storage: null, seed: demoData });
  store.viewAs(email);
  const view = render(<App store={store} appUrl="https://dkumarbtm-gif.github.io/btm-team-log/" autoTracker={false} />);
  return { store, ...view };
}
