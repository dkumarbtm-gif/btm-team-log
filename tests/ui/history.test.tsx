// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { OWNER } from '../../src/lib/access';
import { MEMBER, renderApp } from './helpers';

afterEach(cleanup);

const history = () => screen.getByRole('region', { name: 'History' });
const monthButton = (name: string) => within(history()).getByRole('button', { name });
const novemberDays = () => within(history()).queryAllByRole('region').filter((r) => / Nov$/.test(r.getAttribute('aria-label') ?? ''));

describe('monthly history', () => {
  it('keeps this month open and finished months collapsed', () => {
    renderApp(OWNER, '#/person/member1%40btm-financial.com');
    expect(monthButton('December 2026').getAttribute('aria-expanded')).toBe('true');
    expect(monthButton('November 2026').getAttribute('aria-expanded')).toBe('false');
    expect(novemberDays()).toEqual([]);
    expect(within(history()).getByRole('region', { name: 'Fri 18 Dec' })).toBeTruthy();
  });

  it('opens a finished month when it is clicked', async () => {
    renderApp(OWNER, '#/person/member1%40btm-financial.com');
    fireEvent.click(monthButton('November 2026'));
    expect(monthButton('November 2026').getAttribute('aria-expanded')).toBe('true');
    await screen.findAllByText(/./);
    expect(novemberDays().length).toBeGreaterThan(0);
  });

  it('lists months back to a week before the person was added, and says when one is empty', async () => {
    renderApp(OWNER, '#/person/member1%40btm-financial.com');
    const months = within(history()).getAllByRole('button').filter((b) => b.classList.contains('month-head')).map((b) => b.textContent);
    expect(months).toEqual(['December 2026', 'November 2026', 'October 2026', 'September 2026']);
    fireEvent.click(monthButton('September 2026'));
    expect(await within(history()).findByText('Nothing logged this month')).toBeTruthy();
  });

  it('is on everyone\'s own summary page', () => {
    renderApp(MEMBER, '#/summary');
    expect(monthButton('December 2026').getAttribute('aria-expanded')).toBe('true');
  });
});
