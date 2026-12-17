// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { linesForDay, isOpen } from '../../src/lib/items';
import type { Item } from '../../src/store/types';
import { DIRECTOR, MEMBER, renderApp } from './helpers';

afterEach(cleanup);

const today = () => screen.getByRole('region', { name: 'Today' });
const open = () => screen.getByRole('region', { name: 'Open' });
const addLine = (text: string) => {
  const input = screen.getByRole('textbox', { name: 'New task' });
  fireEvent.input(input, { target: { value: text } });
  fireEvent.submit(input.closest('form')!);
};

describe('My day', () => {
  it('adds a typed line as Done under today', async () => {
    renderApp('member3@btm-financial.com');
    expect(within(today()).getByText('Nothing logged yet today.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Log task' })).toBeTruthy();
    addLine('Client emails: RBCC follow-up');
    expect(await within(today()).findByText('Client emails: RBCC follow-up')).toBeTruthy();
    expect(within(today()).getByText('Done')).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'New task' }) as HTMLInputElement).value).toBe('');
  });

  it('asks for a target date only when the line is not done', () => {
    renderApp(MEMBER);
    expect(screen.queryByLabelText('Target date')).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value: 'planned' } });
    expect(screen.getByLabelText('Target date')).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value: 'done' } });
    expect(screen.queryByLabelText('Target date')).toBeNull();
  });

  it('moves an open line into today when it is marked done', async () => {
    renderApp(MEMBER);
    const first = within(open()).getAllByRole('listitem')[0];
    const text = first.querySelector('.line-text')!.textContent!;
    fireEvent.click(within(first).getByRole('button', { name: 'Mark done' }));
    const row = (await within(today()).findByText(text)).closest('li')!;
    expect(within(row).getByText('Done')).toBeTruthy();
    expect(within(open()).queryByText(text)).toBeNull();
  });

  it('explains text that is too short and adds nothing', async () => {
    renderApp('member3@btm-financial.com');
    addLine('ab');
    expect((await screen.findByRole('alert')).textContent).toBe('Write at least 3 characters.');
    expect(within(today()).getByText('Nothing logged yet today.')).toBeTruthy();
  });

  it('tells people who can see their log, naming their team leader', () => {
    renderApp(MEMBER);
    expect(screen.getByText('Your log is visible to you, Karan Shah (your team leader), Directors and admins.')).toBeTruthy();
    cleanup();
    renderApp('director@btm-financial.com');
    expect(screen.getByText('Your log is visible to you, Directors and admins.')).toBeTruthy();
  });
});

describe('My pages for people who see the whole team', () => {
  it('show a Director only their own lines', () => {
    const { store } = renderApp(DIRECTOR);
    let day: Item[] = [];
    let openLines: Item[] = [];
    store.watchDays({ owner: DIRECTOR, from: '2026-12-18', to: '2026-12-18' }, (v) => { day = v; })();
    store.watchOpen({ owner: DIRECTOR }, (v) => { openLines = v; })();
    const todays = linesForDay(day, '2026-12-18');
    expect(within(today()).queryAllByRole('listitem').length).toBe(todays.length);
    const rest = openLines.filter((i) => isOpen(i) && !todays.some((t) => t.id === i.id));
    const shown = within(open()).queryAllByRole('listitem').length + within(screen.getByRole('region', { name: 'Up next' })).queryAllByRole('listitem').length;
    expect(shown).toBe(rest.length);
  });
});

describe('My week', () => {
  it('shows Monday to Sunday of this week', () => {
    renderApp(MEMBER, '#/week');
    const days = ['Mon 14 Dec', 'Tue 15 Dec', 'Wed 16 Dec', 'Thu 17 Dec', 'Fri 18 Dec', 'Sat 19 Dec', 'Sun 20 Dec'];
    days.forEach((d) => expect(screen.getByRole('heading', { name: d })).toBeTruthy());
  });

  it('logs a task for a day of this week', async () => {
    renderApp('member3@btm-financial.com', '#/week');
    fireEvent.change(screen.getByRole('combobox', { name: 'Day' }), { target: { value: '2026-12-16' } });
    const input = screen.getByRole('textbox', { name: 'New task' });
    fireEvent.input(input, { target: { value: 'Client onboarding call notes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log task' }));
    expect(await within(screen.getByRole('region', { name: 'Wed 16 Dec' })).findByText('Client onboarding call notes')).toBeTruthy();
  });

  it('offers only days that can still be filled in', () => {
    renderApp(MEMBER, '#/week');
    const days = [...(screen.getByRole('combobox', { name: 'Day' }) as HTMLSelectElement).options].map((o) => o.value);
    expect(days).toEqual(['2026-12-18', '2026-12-17', '2026-12-16', '2026-12-15', '2026-12-14']);
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    expect(screen.queryByRole('textbox', { name: 'New task' })).toBeNull();
  });

  it('offers no edit or delete on finished lines older than 7 days', () => {
    renderApp(MEMBER, '#/week');
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    const day = screen.getByRole('region', { name: 'Tue 8 Dec' });
    expect(within(day).getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(within(day).queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(within(day).queryByRole('button', { name: 'Delete' })).toBeNull();
  });
});
