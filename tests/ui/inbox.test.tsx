// @vitest-environment jsdom
// The Inbox: new tasks and others' comments, with a count in the menu until it's opened.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, screen, within } from '@testing-library/preact';
import { formatDay } from '../../src/lib/dates';
import type { Item } from '../../src/store/types';
import { DIRECTOR, MEMBER, renderApp } from './helpers';

afterEach(cleanup);
const KARAN = 'member2@btm-financial.com';

const go = (hash: string) => act(() => {
  window.location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
});

/** Karan assigns Meera a task and comments on it; returns the store and the task's id. */
async function karanAssignsAndComments() {
  const r = renderApp(KARAN, '#/today');
  await act(async () => { await r.store.assignTask({ to: MEMBER, text: 'Review the Q4 numbers', project: null, target: null }); });
  let task: Item | undefined;
  r.store.watchDays({ owner: MEMBER, from: '2026-12-18', to: '2026-12-18' }, (v) => { task = v.find((i) => i.text === 'Review the Q4 numbers'); })();
  await act(async () => { await r.store.addComment(task!.id, 'Start with Q4'); });
  return { ...r, taskId: task!.id };
}

describe('the Inbox', () => {
  it('counts Karan’s task and comment for Meera, lists them, and clears the count once opened', async () => {
    const { store } = await karanAssignsAndComments();
    act(() => { store.viewAs(MEMBER); });
    expect(screen.getByRole('link', { name: 'Inbox, 2 new' })).toBeTruthy();
    go('#/inbox');
    const page = screen.getByRole('region', { name: 'Inbox' });
    expect(page.textContent).toContain('Karan Shah assigned you a task');
    expect(page.textContent).toContain('Karan Shah commented on your line');
    expect(within(page).getAllByText('Review the Q4 numbers').length).toBeGreaterThan(0);
    expect(within(page).getByText('Start with Q4')).toBeTruthy();
    expect(await screen.findByRole('link', { name: 'Inbox' })).toBeTruthy();
    expect(within(page).getByText('Start with Q4')).toBeTruthy(); // still listed while the page is open
  });

  it('shows Karan Meera’s reply, linking to her page', async () => {
    const { store, taskId } = await karanAssignsAndComments();
    act(() => { store.viewAs(MEMBER); });
    await act(async () => { await store.addComment(taskId, 'On it'); });
    act(() => { store.viewAs(KARAN); });
    expect(screen.getByRole('link', { name: 'Inbox, 1 new' })).toBeTruthy();
    go('#/inbox');
    const page = screen.getByRole('region', { name: 'Inbox' });
    expect(page.textContent).toContain('Meera Iyer commented on their line');
    expect(within(page).getByText('On it')).toBeTruthy();
    expect(within(page).getByRole('link', { name: 'Open Meera Iyer’s page' }).getAttribute('href')).toBe('#/person/member1%40btm-financial.com');
  });

  it('links a comment on one of your earlier lines to that day, or to My summary once it’s past the week', async () => {
    const r = renderApp(MEMBER, '#/today');
    let lines: Item[] = [];
    r.store.watchDays({ owner: MEMBER, from: '2026-12-01', to: '2026-12-18' }, (v) => { lines = v; })();
    // One of her lines from earlier this week (not today or yesterday), and one older than the 7-day window.
    const wed = lines.find((i) => i.date >= '2026-12-12' && i.date <= '2026-12-16')!;
    const old = lines.find((i) => i.date < '2026-12-12')!;
    const tab = formatDay(wed.date).split(' ').slice(0, 2).join(' '); // e.g. 'Wed 16'
    act(() => { r.store.viewAs(KARAN); });
    await act(async () => { await r.store.addComment(wed.id, 'Nice work on Wednesday'); });
    await act(async () => { await r.store.addComment(old.id, 'About the start of the month'); });
    act(() => { r.store.viewAs(MEMBER); });
    go('#/inbox');
    const page = screen.getByRole('region', { name: 'Inbox' });
    const entry = (text: string) => within(page).getByText(text).closest('li') as HTMLElement;
    expect(within(entry('Nice work on Wednesday')).getByRole('link', { name: 'Open My day' }).getAttribute('href')).toBe(`#/today/${wed.date}`);
    expect(within(entry('About the start of the month')).getByRole('link', { name: 'Open My summary' }).getAttribute('href')).toBe('#/summary');
    go(`#/today/${wed.date}`);
    expect(screen.getByRole('button', { name: tab }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByText(wed.text).length).toBeGreaterThan(0);
  });

  it('says when there is nothing new', () => {
    renderApp(DIRECTOR, '#/inbox');
    expect(within(screen.getByRole('region', { name: 'Inbox' })).getByText(/Nothing new/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Inbox' })).toBeTruthy();
  });
});
