// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { DIRECTOR, MEMBER, renderApp } from './helpers';

afterEach(cleanup);

describe('Team today', () => {
  it('lists people who haven\'t logged yet', () => {
    renderApp(DIRECTOR, '#/team');
    const waiting = screen.getByRole('region', { name: 'Not logged yet' });
    expect(within(waiting).getByText('Neha Gupta')).toBeTruthy();
  });

  it('keeps switched-off people out of the day, but links to their history', () => {
    renderApp(DIRECTOR, '#/team');
    expect(within(screen.getByRole('region', { name: 'Not logged yet' })).queryByText('Vikram Das')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Vikram Das' })).toBeNull();
    const off = screen.getByRole('region', { name: 'Switched off' });
    expect(within(off).getByRole('link', { name: /Vikram Das/ }).getAttribute('href')).toBe('#/person/off%40btm-financial.com');
  });

  it('filters lines by project', () => {
    renderApp(DIRECTOR, '#/team');
    fireEvent.change(screen.getByRole('combobox', { name: 'Project filter' }), { target: { value: 'BTM Website' } });
    const tags = [...document.querySelectorAll('.cards-grid .tag')].map((t) => t.textContent);
    expect(tags.length).toBeGreaterThan(0);
    expect(new Set(tags)).toEqual(new Set(['BTM Website']));
  });
});

describe('Team week', () => {
  it('shows Monday to Friday when nobody logged at the weekend', () => {
    renderApp(DIRECTOR, '#/team-week');
    const heads = screen.getAllByRole('columnheader').map((h) => h.textContent);
    expect(heads).toEqual(['Team member', 'Mon 14 Dec', 'Tue 15 Dec', 'Wed 16 Dec', 'Thu 17 Dec', 'Fri 18 Dec']);
  });

  it('opens a person from their row', () => {
    renderApp(DIRECTOR, '#/team-week');
    fireEvent.click(screen.getByRole('row', { name: /Meera Iyer/ }));
    expect(window.location.hash).toBe('#/person/member1%40btm-financial.com');
  });
});

describe('Overdue', () => {
  it('lists overdue lines oldest target first, with days late', () => {
    renderApp(DIRECTOR, '#/overdue');
    const groups = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'));
    expect(groups).toEqual(['Deepak Kumar', 'Asha Rao', 'Ravi Menon']);
    expect(within(screen.getByRole('region', { name: 'Deepak Kumar' })).getByText(/3 days late/)).toBeTruthy();
  });

  it('leaves switched-off people out', () => {
    renderApp(DIRECTOR, '#/overdue');
    expect(screen.queryByRole('region', { name: 'Vikram Das' })).toBeNull();
  });
});

describe('One person', () => {
  it('shows their open and overdue lines and their log', () => {
    renderApp(DIRECTOR, '#/person/admin%40btm-financial.com');
    expect(screen.getByRole('heading', { name: 'Ravi Menon' })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Overdue' })).getAllByRole('listitem').length).toBe(1);
    expect(screen.getByRole('region', { name: 'Thu 17 Dec' })).toBeTruthy();
  });
});

describe('access', () => {
  it('sends members to My day instead of team screens', () => {
    renderApp(MEMBER, '#/team');
    expect(screen.getByText(/^Your log is visible to you/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Not logged yet' })).toBeNull();
  });
});
