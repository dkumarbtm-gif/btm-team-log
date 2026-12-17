// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { summarize } from '../../src/lib/summary';
import { monthDays, weekDays } from '../../src/lib/dates';
import type { Item, Store } from '../../src/store/types';
import { DIRECTOR, MEMBER, renderApp } from './helpers';
import { OWNER } from '../../src/lib/access';

afterEach(cleanup);

const tile = (name: string) => screen.getByRole('group', { name }).textContent ?? '';
function expected(store: Store, owner: string, day: string, month = false) {
  const days = month ? monthDays(day) : weekDays(day);
  let week: Item[] = [];
  let open: Item[] = [];
  store.watchDays({ owner, from: days[0], to: days[days.length - 1] }, (v) => { week = v; })();
  store.watchOpen({ owner }, (v) => { open = v; })();
  return summarize(week, open, days, '2026-12-18');
}

describe('My summary', () => {
  it('shows the week in four numbers', () => {
    const { store } = renderApp(MEMBER, '#/summary');
    const s = expected(store, MEMBER, '2026-12-18');
    expect(tile('Done this week')).toContain(String(s.doneCount));
    expect(tile('Days logged')).toContain(`${s.daysLogged} of 5`);
    expect(tile('Open now')).toContain(String(s.openCount));
    expect(tile('Overdue now')).toContain(String(s.overdueCount));
    expect(screen.getByText('Open now and Overdue now show where things stand today, whichever week you look at.')).toBeTruthy();
  });

  it('lays the lines out as sticky notes in six sections', () => {
    renderApp(MEMBER, '#/summary');
    for (const name of ['Done this week', 'In progress', 'Waiting', 'Up next', 'Overdue', 'Projects this week']) {
      expect(screen.getByRole('region', { name })).toBeTruthy();
    }
    expect(within(screen.getByRole('region', { name: 'Done this week' })).getAllByRole('listitem').length).toBeGreaterThan(0);
  });

  it('shows who leads the person', () => {
    renderApp(MEMBER, '#/summary');
    expect(screen.getByText('Team leader: Karan Shah')).toBeTruthy();
  });

  it('switches weeks', () => {
    const { store } = renderApp(MEMBER, '#/summary');
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(tile('Done this week')).toContain(String(expected(store, MEMBER, '2026-12-11').doneCount));
  });

  it('switches to a month view', () => {
    const { store } = renderApp(MEMBER, '#/summary');
    fireEvent.click(screen.getByRole('button', { name: 'Month' }));
    const s = expected(store, MEMBER, '2026-12-18', true);
    expect(tile('Done this month')).toContain(String(s.doneCount));
    expect(tile('Days logged')).toContain(`${s.daysLogged} of 23`);
    expect(screen.getByRole('region', { name: 'Projects this month' })).toBeTruthy();
    expect(screen.getByText('December 2026', { selector: 'strong' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByText('November 2026', { selector: 'strong' })).toBeTruthy();
    expect(tile('Done this month')).toContain(String(expected(store, MEMBER, '2026-11-10', true).doneCount));
  });

  it('says so when there is nothing to show', () => {
    renderApp('member3@btm-financial.com', '#/summary');
    for (const word of ['Nothing done', 'Nothing in progress', 'Nothing waiting', 'Nothing planned', 'Nothing overdue', 'No lines this week']) {
      expect(screen.getByText(word)).toBeTruthy();
    }
    expect(tile('Days logged')).toContain('0 of 5');
  });

  it('keeps a long line readable on its note', async () => {
    const { store } = renderApp('member3@btm-financial.com', '#/summary');
    const text = 'Client onboarding: ' + 'x'.repeat(101);
    await store.addItem({ text, status: 'done', project: null, date: '2026-12-18', target: null });
    const note = (await within(screen.getByRole('region', { name: 'Done this week' })).findByTitle(text));
    expect(note).toBeTruthy();
  });
});

describe('a person\'s page', () => {
  it('opens on their summary, with their log below', () => {
    renderApp(OWNER, '#/person/member1%40btm-financial.com');
    expect(screen.getByRole('heading', { name: 'Meera Iyer' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Done this week' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Fri 18 Dec' })).toBeTruthy();
  });

  it('puts My summary first in the menu', () => {
    renderApp(MEMBER);
    const me = screen.getByRole('group', { name: 'Me' });
    expect(within(me).getAllByRole('link')[0].textContent).toBe('My summary');
  });
});

describe('the right-hand column', () => {
  it('holds the profile and the person’s active projects with their description and links', async () => {
    const { store } = renderApp(MEMBER, '#/summary');
    await act(async () => {
      await store.updateProject('p1-member1', { description: 'Sales app for bank leads', links: [{ label: 'Live site', url: 'https://growth.example.com' }] });
      await store.updateProject('p8-member1', { active: false });
    });
    const side = screen.getByRole('complementary', { name: 'About Meera Iyer' });
    expect(within(side).getByRole('region', { name: 'Profile' })).toBeTruthy();
    const card = within(side).getByRole('region', { name: 'Projects' });
    expect(within(card).getByText('Sales app for bank leads')).toBeTruthy();
    const link = within(card).getByRole('link', { name: 'Live site' });
    expect(link.getAttribute('href')).toBe('https://growth.example.com');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(within(card).queryByText('Films')).toBeNull(); // retired
    // On the right: after the board in the page.
    const board = document.querySelector('.board')!;
    expect(board.compareDocumentPosition(side) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(board as HTMLElement).queryByRole('region', { name: 'Profile' })).toBeNull();
  });

  it('shows the same on someone else’s page', () => {
    renderApp(DIRECTOR, '#/person/member1%40btm-financial.com');
    const side = screen.getByRole('complementary', { name: 'About Meera Iyer' });
    expect(within(within(side).getByRole('region', { name: 'Projects' })).getByText('Growth Desk')).toBeTruthy();
  });
});
