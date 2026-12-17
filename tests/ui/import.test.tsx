// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { OWNER } from '../../src/lib/access';
import { App } from '../../src/ui/App';
import { createDemoStore } from '../../src/store/demo';
import { FILE } from '../fixtures/tracker-file';
import { MEMBER, NOW, renderApp } from './helpers';

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, text: async () => FILE })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('bringing in the Daily Tracker history', () => {
  it('starts the app on this Mac with only you', () => {
    window.location.hash = '#/people';
    render(<App store={createDemoStore({ now: NOW, storage: null })} appUrl="" />);
    expect(screen.getAllByRole('row').length).toBe(2); // header and you
    expect(screen.getByRole('row', { name: /dkumar@btm-financial\.com/ })).toBeTruthy();
  });

  it('lets the owner bring in their tracker history from My summary', async () => {
    window.location.hash = '#/summary';
    render(<App store={createDemoStore({ now: NOW, storage: null })} appUrl="" />);
    fireEvent.click(screen.getByRole('button', { name: 'Bring in my Daily Tracker history' }));
    expect(await screen.findByText('Brought in 5 lines from your Daily Tracker.')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'History' })).getByRole('button', { name: 'November 2026' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bring in my Daily Tracker history' }));
    expect(await screen.findByText('Nothing new: everything in your Daily Tracker is already here.')).toBeTruthy();
  });

  it('isn\'t offered to anyone else', () => {
    renderApp(MEMBER, '#/summary');
    expect(screen.queryByRole('button', { name: 'Bring in my Daily Tracker history' })).toBeNull();
    cleanup();
    renderApp(OWNER, '#/person/member1%40btm-financial.com');
    expect(screen.queryByRole('button', { name: 'Bring in my Daily Tracker history' })).toBeNull();
  });
});
