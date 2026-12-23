// @vitest-environment jsdom
// What people who see everyone (Directors, admins and the owner) get first: the Dashboard, the Team menu on top,
// and the month before the week. Team leaders and members keep what they had.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { OWNER } from '../../src/lib/access';
import { introSeenKey } from '../../src/lib/intro-video';
import { DIRECTOR, MEMBER, renderApp } from './helpers';

const ADMIN = 'admin@btm-financial.com';
const LEADER = 'member2@btm-financial.com'; // Karan: a team leader
const EVERYONE = [DIRECTOR, ADMIN, OWNER];

// The intro video opens by itself on a first sign-in; these tests are about the pages.
beforeEach(() => { for (const e of [...EVERYONE, MEMBER, LEADER]) localStorage.setItem(introSeenKey(e), '1'); });
afterEach(cleanup);

const current = () => screen.getByRole('navigation', { name: 'Main' }).querySelector('[aria-current="page"]')?.textContent;
const groups = () => within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('group').map((g) => g.getAttribute('aria-label'));

describe('where people land', () => {
  it('Directors, admins and the owner land on the Dashboard when the address names no page, or one that doesn’t exist', () => {
    for (const who of EVERYONE) {
      renderApp(who, '');
      expect(screen.getByRole('heading', { name: 'Dashboard' }), who).toBeTruthy();
      expect(current()).toBe('Dashboard');
      cleanup();
      renderApp(who, '#/nonsense');
      expect(screen.getByRole('heading', { name: 'Dashboard' }), who).toBeTruthy();
      cleanup();
    }
  });

  it('keeps any page that is asked for, whoever asks', () => {
    renderApp(DIRECTOR, '#/summary');
    expect(current()).toBe('My summary');
    cleanup();
    renderApp(DIRECTOR, '#/today');
    expect(current()).toBe('My day');
  });

  it('leaves team leaders and members landing on My day', () => {
    for (const who of [MEMBER, LEADER]) {
      renderApp(who, '');
      expect(current(), who).toBe('My day');
      expect(screen.queryByRole('heading', { name: 'Dashboard' })).toBeNull();
      cleanup();
    }
  });
});

describe('the side menu', () => {
  it('puts the Team group at the top for Directors, admins and the owner', () => {
    renderApp(DIRECTOR);
    expect(groups()).toEqual(['Team', 'Me']);
    cleanup();
    renderApp(ADMIN);
    expect(groups()).toEqual(['Team', 'Me', 'Admin']);
    cleanup();
    renderApp(OWNER);
    expect(groups()).toEqual(['Team', 'Me', 'Admin']);
    const team = within(screen.getByRole('group', { name: 'Team' })).getAllByRole('link').map((l) => l.textContent);
    expect(team).toEqual(['Dashboard', 'Task overview', 'Team today', 'Team week', 'Overdue']);
  });

  it('leaves everyone else’s menu as it was', () => {
    renderApp(LEADER);
    expect(groups()).toEqual(['Me', 'My team']);
    cleanup();
    renderApp(MEMBER);
    expect(groups()).toEqual(['Me']);
  });
});

describe('month before week', () => {
  const periods = () => within(screen.getByRole('group', { name: 'Period' })).getAllByRole('button');
  const names = () => periods().map((b) => b.textContent);
  const pressed = () => periods().find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent;

  it('is Month · Week, opening on the month, on every summary Directors, admins and the owner open', () => {
    for (const who of EVERYONE) {
      renderApp(who, '#/summary');
      expect(names(), who).toEqual(['Month', 'Week']);
      expect(pressed(), who).toBe('Month');
      expect(screen.getByRole('group', { name: 'Done this month' })).toBeTruthy();
      cleanup();
      renderApp(who, '#/person/member1%40btm-financial.com');
      expect(names(), who).toEqual(['Month', 'Week']);
      expect(pressed(), who).toBe('Month');
      cleanup();
    }
  });

  it('still lets them switch to the week, and back', () => {
    renderApp(DIRECTOR, '#/summary');
    fireEvent.click(periods()[1]);
    expect(pressed()).toBe('Week');
    expect(screen.getByRole('group', { name: 'Done this week' })).toBeTruthy();
    fireEvent.click(periods()[0]);
    expect(pressed()).toBe('Month');
  });

  it('stays Week · Month, opening on the week, for team leaders and members', () => {
    for (const who of [MEMBER, LEADER]) {
      renderApp(who, '#/summary');
      expect(names(), who).toEqual(['Week', 'Month']);
      expect(pressed(), who).toBe('Week');
      cleanup();
    }
  });
});
