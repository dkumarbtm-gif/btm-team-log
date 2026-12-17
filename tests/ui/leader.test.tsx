// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, screen, within } from '@testing-library/preact';
import { OWNER } from '../../src/lib/access';
import { MEMBER, renderApp } from './helpers';

afterEach(cleanup);
const KARAN = 'member2@btm-financial.com';

describe('team leaders', () => {
  it('get a My team section in the menu', () => {
    renderApp(KARAN);
    const group = screen.getByRole('group', { name: 'My team' });
    expect(within(group).getByRole('link', { name: 'Team today' })).toBeTruthy();
    expect(within(group).getByRole('link', { name: 'Overdue' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Admin' })).toBeNull();
  });

  it('see only their team on Team today', () => {
    renderApp(KARAN, '#/team');
    expect(screen.getByRole('region', { name: 'Meera Iyer' })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Not logged yet' })).getByText('Neha Gupta')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Asha Rao' })).toBeNull();
    expect(screen.queryByText('Ravi Menon')).toBeNull();
    expect(screen.getByText(/Your team/)).toBeTruthy();
  });

  it('can open a team member\'s page, but not anyone else\'s', () => {
    renderApp(KARAN, '#/person/member1%40btm-financial.com');
    expect(screen.getByRole('heading', { name: 'Meera Iyer' })).toBeTruthy();
    cleanup();
    renderApp(KARAN, '#/person/director%40btm-financial.com');
    expect(screen.queryByRole('heading', { name: 'Asha Rao' })).toBeNull();
    expect(screen.getByText('Your log is visible to you, Directors and admins.')).toBeTruthy();
  });

  it('is shown to someone as soon as they become a leader', () => {
    const { store } = renderApp(MEMBER);
    expect(screen.queryByRole('group', { name: 'My team' })).toBeNull();
    act(() => { store.viewAs(OWNER); });
    act(() => { void store.updatePerson('member3@btm-financial.com', { lead: MEMBER }); });
    act(() => { store.viewAs(MEMBER); });
    expect(screen.getByRole('group', { name: 'My team' })).toBeTruthy();
  });

  it('members without a team keep the simple menu', () => {
    renderApp('director@btm-financial.com');
    expect(screen.getByRole('group', { name: 'Team' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'My team' })).toBeNull();
  });
});

describe('the Team leader picker on People', () => {
  it('offers switched-on people who have signed in, other than the person', () => {
    renderApp(OWNER, '#/people');
    const picker = screen.getByRole('combobox', { name: 'Team leader: Meera Iyer' }) as HTMLSelectElement;
    const names = [...picker.options].map((o) => o.textContent);
    expect(names).toContain('Karan Shah');
    expect(names).not.toContain('Neha Gupta');
    expect(names).not.toContain('Meera Iyer');
    expect(names).not.toContain('Vikram Das');
    expect(picker.value).toBe('member2@btm-financial.com');
  });

  it('changes a person\'s team leader', async () => {
    renderApp(OWNER, '#/people');
    const picker = () => screen.getByRole('combobox', { name: 'Team leader: Meera Iyer' }) as HTMLSelectElement;
    await act(async () => { picker().value = 'director@btm-financial.com'; picker().dispatchEvent(new Event('change', { bubbles: true })); });
    expect(picker().value).toBe('director@btm-financial.com');
  });
});
