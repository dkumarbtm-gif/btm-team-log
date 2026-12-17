// @vitest-environment jsdom
// Assigning tasks from a person's page, and what the person and their leader can then do with them.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { MEMBER, DIRECTOR, renderApp } from './helpers';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const KARAN = 'member2@btm-financial.com';
const RAVI = 'admin@btm-financial.com';
const MEERAS_PAGE = '#/person/member1%40btm-financial.com';

const go = (hash: string) => act(() => {
  window.location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
});
/** The list item showing this line (not the sticky note on the summary board). */
const lineItem = (text: string) => screen.getAllByText(text).map((el) => el.closest('li.line')).find(Boolean) as HTMLElement;

async function assignAs(who: string, text: string) {
  const r = renderApp(who, MEERAS_PAGE);
  await act(async () => { await r.store.assignTask({ to: MEMBER, text, project: null, target: null }); });
  return r;
}

describe('assigning a task', () => {
  it('an admin assigns from Meera’s page, and it lands in her day marked From Ravi Menon', async () => {
    const { store } = renderApp(RAVI, MEERAS_PAGE);
    const form = screen.getByRole('region', { name: 'Assign a task to Meera Iyer' });
    fireEvent.input(within(form).getByRole('textbox', { name: 'Task for Meera Iyer' }), { target: { value: 'Review the Q4 numbers' } });
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Assign task' })); });
    expect(within(form).getByText(/Assigned to Meera/)).toBeTruthy();
    act(() => { store.viewAs(MEMBER); });
    go('#/today');
    const line = lineItem('Review the Q4 numbers');
    expect(within(line).getByText('From Ravi Menon')).toBeTruthy();
    expect(within(line).getByText('Planned')).toBeTruthy();
  });

  it('shows the form only to admins and the person’s leader, never on your own page', () => {
    renderApp(KARAN, MEERAS_PAGE);
    expect(screen.getByRole('region', { name: 'Assign a task to Meera Iyer' })).toBeTruthy();
    cleanup();
    renderApp(RAVI, '#/person/director%40btm-financial.com');
    expect(screen.getByRole('region', { name: 'Assign a task to Asha Rao' })).toBeTruthy();
    cleanup();
    renderApp(DIRECTOR, MEERAS_PAGE);
    expect(screen.queryByRole('region', { name: /Assign a task/ })).toBeNull();
    cleanup();
    renderApp(MEMBER, '#/summary');
    expect(screen.queryByRole('region', { name: /Assign a task/ })).toBeNull();
  });

  it('shows why an assignment was refused', async () => {
    renderApp(RAVI, MEERAS_PAGE);
    const form = screen.getByRole('region', { name: 'Assign a task to Meera Iyer' });
    fireEvent.input(within(form).getByRole('textbox', { name: 'Task for Meera Iyer' }), { target: { value: 'ab' } });
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Assign task' })); });
    expect(within(form).getByRole('alert').textContent).toBe('Write at least 3 characters.');
  });
});

describe('an assigned task', () => {
  it('Meera can mark it done, but not reword or delete it', async () => {
    const { store } = await assignAs(KARAN, 'Book the venue for January');
    act(() => { store.viewAs(MEMBER); });
    go('#/today');
    const line = lineItem('Book the venue for January');
    expect(within(line).queryByRole('button', { name: 'Delete' })).toBeNull();
    fireEvent.click(within(line).getByRole('button', { name: 'Edit' }));
    const editing = lineItem('Book the venue for January');
    expect(within(editing).queryByRole('textbox', { name: 'Line text' })).toBeNull();
    expect(within(editing).queryByLabelText('Target date')).toBeNull();
    fireEvent.click(within(editing).getByRole('button', { name: 'Cancel' }));
    await act(async () => { fireEvent.click(within(lineItem('Book the venue for January')).getByRole('button', { name: 'Mark done' })); });
    expect(within(lineItem('Book the venue for January')).getByText('Done')).toBeTruthy();
  });

  it('Karan rewords and then withdraws it from Meera’s page', async () => {
    await assignAs(KARAN, 'Book the venue for January');
    fireEvent.click(within(lineItem('Book the venue for January')).getByRole('button', { name: 'Edit' }));
    const box = screen.getByRole('textbox', { name: 'Line text' });
    const editing = box.closest('li.line') as HTMLElement;
    expect(within(editing).queryByRole('combobox', { name: 'Status' })).toBeNull();
    fireEvent.input(box, { target: { value: 'Book the venue for the January offsite' } });
    await act(async () => { fireEvent.click(within(editing).getByRole('button', { name: 'Save' })); });
    const line = lineItem('Book the venue for the January offsite');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await act(async () => { fireEvent.click(within(line).getByRole('button', { name: 'Withdraw' })); });
    expect(screen.queryAllByText('Book the venue for the January offsite')).toEqual([]);
  });

  it('Neha and Asha see the task on the team pages without any buttons for it', async () => {
    const { store } = await assignAs(RAVI, 'Prepare the client deck');
    act(() => { store.viewAs(DIRECTOR); });
    go(MEERAS_PAGE);
    const line = lineItem('Prepare the client deck');
    expect(within(line).getByText('From Ravi Menon')).toBeTruthy();
    expect(within(line).queryByRole('button')).toBeNull();
  });
});
