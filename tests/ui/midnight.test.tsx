// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from '../../src/ui/App';
import { createDemoStore } from '../../src/store/demo';
import { demoData } from '../fixtures/sample';
import type { Item } from '../../src/store/types';

afterEach(cleanup);

describe('a page left open past midnight in India', () => {
  it('files new lines under the new day and shows the new date', async () => {
    let clock = new Date('2026-12-18T18:20:00Z'); // 23:50 India time, Fri 18 Dec
    const store = createDemoStore({ now: () => clock, storage: null, seed: demoData });
    store.viewAs('member3@btm-financial.com');
    window.location.hash = '#/today';
    render(<App store={store} appUrl="" autoTracker={false} />);
    expect(screen.getByText('Fri 18 Dec · India time')).toBeTruthy();

    clock = new Date('2026-12-18T18:40:00Z'); // 00:10 India time, Sat 19 Dec
    act(() => { window.dispatchEvent(new Event('focus')); });
    expect(await screen.findByText('Sat 19 Dec · India time')).toBeTruthy();

    const input = screen.getByRole('textbox', { name: 'New task' });
    fireEvent.input(input, { target: { value: 'Late reply to a client email' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      let lines: Item[] = [];
      store.watchDays({ owner: 'member3@btm-financial.com', from: '2026-12-19', to: '2026-12-19' }, (v) => { lines = v; })();
      expect(lines.map((i) => i.date)).toEqual(['2026-12-19']);
    });
  });
});
