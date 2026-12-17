// @vitest-environment jsdom
// The department strip on someone's page: quick access to others in the same department.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, screen, within } from '@testing-library/preact';
import { OWNER } from '../../src/lib/access';
import { DIRECTOR, MEMBER, renderApp } from './helpers';

afterEach(cleanup);
const KARAN = 'member2@btm-financial.com';
const RAVI = 'admin@btm-financial.com';
const MEERAS_PAGE = '#/person/member1%40btm-financial.com';
const strip = () => screen.queryByRole('navigation', { name: /^People in / });
const names = () => [...strip()!.querySelectorAll('.dept-person-name')].map((n) => n.textContent);

describe('the department strip', () => {
  it('Asha sees Meera’s Sales colleagues on her page and can jump to Karan', () => {
    renderApp(DIRECTOR, MEERAS_PAGE);
    expect(strip()?.getAttribute('aria-label')).toBe('People in Sales');
    expect(names()).toEqual(['Karan Shah', 'Meera Iyer', 'Neha Gupta']);
    const meera = within(strip()!).getByRole('link', { name: /Meera Iyer/ });
    expect(meera.getAttribute('aria-current')).toBe('page');
    expect(within(strip()!).getByRole('link', { name: /Karan Shah/ }).getAttribute('href')).toBe('#/person/member2%40btm-financial.com');
  });

  it('a team leader’s strip holds only people they can see', async () => {
    const { store } = renderApp(OWNER, '#/people');
    await act(async () => { await store.updatePerson(DIRECTOR, { department: 'Sales' }); });
    act(() => { store.viewAs(KARAN); });
    act(() => { window.location.hash = MEERAS_PAGE; window.dispatchEvent(new HashChangeEvent('hashchange')); });
    expect(names()).not.toContain('Asha Rao');
    act(() => { store.viewAs(RAVI); });
    expect(names()).toContain('Asha Rao');
  });

  it('nothing for members on their own page, or for someone without a department', () => {
    renderApp(MEMBER, '#/summary');
    expect(strip()).toBeNull();
    cleanup();
    renderApp(DIRECTOR, '#/person/admin%40btm-financial.com');
    expect(strip()).toBeNull();
  });

  it('shows the department on the person’s profile card', () => {
    renderApp(DIRECTOR, MEERAS_PAGE);
    expect(within(screen.getByRole('region', { name: 'Profile' })).getByText('Sales')).toBeTruthy();
  });
});
