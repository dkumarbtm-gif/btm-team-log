// @vitest-environment jsdom
// The Dashboard: everyone (or a leader's team) at a glance, today and this week.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { DIRECTOR, MEMBER, renderApp } from './helpers';

afterEach(cleanup);
const KARAN = 'member2@btm-financial.com';
const cards = () => screen.getAllByRole('link', { name: /^Open .*’s page$/ });
const count = (label: string) => Number(within(screen.getByRole('group', { name: label })).getByText(/^\d+$/).textContent);

describe('the Dashboard', () => {
  it('shows Asha everyone, with today’s counts adding up', () => {
    renderApp(DIRECTOR, '#/dashboard');
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeTruthy();
    expect(count('On the team')).toBe(6);
    expect(count('Logged today') + count('Not logged yet')).toBe(6);
    expect(cards()).toHaveLength(7); // six on the team, and Vikram switched off
  });

  it('filters by department with the chips', () => {
    renderApp(DIRECTOR, '#/dashboard');
    const chips = screen.getByRole('group', { name: 'Department' });
    expect(within(chips).getAllByRole('button').map((b) => b.textContent)).toEqual(['All', 'Sales', 'No department']);
    fireEvent.click(within(chips).getByRole('button', { name: 'Sales' }));
    expect(cards().map((c) => c.getAttribute('aria-label'))).toEqual(['Open Karan Shah’s page', 'Open Meera Iyer’s page', 'Open Neha Gupta’s page']);
  });

  it('each card says how the person is doing today and this week, and opens their page', () => {
    renderApp(DIRECTOR, '#/dashboard');
    const meera = screen.getByRole('link', { name: 'Open Meera Iyer’s page' });
    expect(meera.getAttribute('href')).toBe('#/person/member1%40btm-financial.com');
    expect(within(meera).getByText('Sales')).toBeTruthy();
    expect(within(meera).getByText(/^(Logged today|Not logged yet|Overdue work)$/)).toBeTruthy();
    expect(within(meera).getByText(/^Done today: \d+$/)).toBeTruthy();
    expect(within(meera).getByRole('meter', { name: /^Days logged this week/ })).toBeTruthy();
    const vikram = screen.getByRole('link', { name: 'Open Vikram Das’s page' });
    expect(within(vikram).getByText('Switched off')).toBeTruthy();
  });

  it('a team leader sees only their team; members can’t open it', () => {
    renderApp(KARAN, '#/dashboard');
    expect(cards().map((c) => c.getAttribute('aria-label'))).toEqual(['Open Karan Shah’s page', 'Open Meera Iyer’s page', 'Open Neha Gupta’s page']);
    expect(within(screen.getByRole('group', { name: 'My team' })).getByRole('link', { name: 'Dashboard' })).toBeTruthy();
    cleanup();
    renderApp(MEMBER, '#/dashboard');
    expect(screen.queryByRole('heading', { name: 'Dashboard' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Dashboard' })).toBeNull();
  });
});
