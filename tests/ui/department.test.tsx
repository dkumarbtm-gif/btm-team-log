// @vitest-environment jsdom
// A department's summary: the icons that open it, only what matters, and what you can click.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { introSeenKey } from '../../src/lib/intro-video';
import { NEW_TASK } from '../../src/lib/tasks';
import { createDemoStore } from '../../src/store/demo';
import type { Item, TaskFields } from '../../src/store/types';
import { App } from '../../src/ui/App';
import { href, parseRoute } from '../../src/ui/route';
import { ASHA, KARAN, MEERA, NEHA, NOW, PRIYA, RAVI, SUNIL, TASK_TEAM, VIKRAM } from '../fixtures/task-team';

beforeEach(() => { for (const p of TASK_TEAM) localStorage.setItem(introSeenKey(p.email), '1'); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const line = (id: string, owner: string, text: string, o: Partial<Item> = {}): Item => ({
  id, owner, text, status: 'planned', project: null, date: '2026-12-10', target: null, doneDate: null, createdAt: NOW - 1000, updatedAt: NOW - 1000,
  assignedBy: null, assignedByName: null, commentCount: 0, details: null, ...o,
} as Item);
const task = (id: string, owner: string, text: string, o: Partial<Item> = {}, f: Partial<TaskFields> = {}): Item =>
  line(id, owner, text, { assignedBy: RAVI, assignedByName: 'Ravi Menon', task: { ...NEW_TASK, ...f }, ...o });
const seed = () => ({
  people: structuredClone(TASK_TEAM), projects: [],
  items: [
    task('t1', MEERA, 'Prepare the joining kits', { target: '2026-12-13', status: 'progress' }, { priority: 'P1', latestUpdate: 'Bags have arrived' }),
    task('t2', NEHA, 'Update the leave policy', { target: '2026-12-31' }, { priority: 'P2', approvalFrom: 'Head of HR' }),
    task('t3', MEERA, 'Print the badges', {}, { blocker: 'Printer is broken' }),
    task('t4', SUNIL, 'Order the badge printer', { target: '2026-12-20' }),
    task('t5', SUNIL, 'Send the price list', { status: 'done', doneDate: '2026-12-16' }),
    line('n1', MEERA, 'Tidy the shared drive', { status: 'progress' }),
    line('n2', NEHA, 'Chase the vendor', { status: 'waiting', details: 'Second reminder sent' }),
    line('n3', VIKRAM, 'Left behind', { target: '2026-12-01' }),
    line('n4', RAVI, 'Renew the licence', { target: '2026-12-11' }),
    line('n5', NEHA, 'Sort the old files', { status: 'done', doneDate: '2026-12-15' }),
    line('n6', NEHA, 'Finished last week', { status: 'done', doneDate: '2026-12-11' }),
  ],
});
function open(who: string, hash: string) {
  window.location.hash = hash;
  const store = createDemoStore({ now: () => new Date(NOW), storage: null, seed });
  store.viewAs(who);
  const view = render(<App store={store} appUrl="https://example.test/" autoTracker={false} />);
  return { store, ...view };
}
const go = (hash: string) => act(() => { window.location.hash = hash; window.dispatchEvent(new HashChangeEvent('hashchange')); });
const icons = () => within(screen.getByRole('navigation', { name: 'Team summaries' })).getAllByRole('link');
const section = (name: string) => screen.getByRole('region', { name });
const listed = (name: string) => [...section(name).querySelectorAll('.why-text')].map((e) => e.textContent);
const number = (label: string) => within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: new RegExp(`^${label}, \\d+$`) });
const count = (label: string) => Number(number(label).getAttribute('aria-label')!.match(/\d+$/)![0]);
const rowOf = (text: string) => screen.getByText(text, { selector: '.why-text' }).closest('li') as HTMLElement;
const HR = '#/department/HR';

describe('the icons', () => {
  it('on the Dashboard: everyone, then each department, with how much needs attention', () => {
    open(ASHA, '#/dashboard');
    expect(icons().map((a) => a.getAttribute('aria-label'))).toEqual(['Everyone, 6 need attention', 'HR, 4 need attention', 'Sales, 1 needs attention']);
    expect(icons().map((a) => a.getAttribute('href'))).toEqual(['#/department', '#/department/HR', '#/department/Sales']);
  });

  it('first in the row on a person’s page, opening their whole team', () => {
    open(ASHA, `#/person/${encodeURIComponent(MEERA)}`);
    const strip = screen.getByRole('navigation', { name: 'People in HR' });
    const first = within(strip).getAllByRole('link')[0];
    expect(first.textContent).toContain('HR');
    expect(first.textContent).toContain('Whole team');
    expect(first.getAttribute('href')).toBe(HR);
  });

  it('there even when someone is alone in their department', () => {
    open(ASHA, `#/person/${encodeURIComponent(SUNIL)}`);
    expect(within(screen.getByRole('navigation', { name: 'People in Sales' })).getAllByRole('link')).toHaveLength(2);
  });

  it('addresses with spaces and symbols work', () => {
    for (const department of ['Client Services', 'R&D / Films', 'HR']) expect(parseRoute(href({ name: 'department', department }))).toEqual({ name: 'department', department });
    expect(parseRoute('#/department')).toEqual({ name: 'department' });
    expect(href({ name: 'department' })).toBe('#/department');
  });
});

describe('one department', () => {
  it('shows only what matters, the most pressing first, and why', () => {
    open(ASHA, HR);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('HR');
    expect(listed('HR')).toEqual(['Prepare the joining kits', 'Print the badges', 'Chase the vendor', 'Update the leave policy']);
    for (const words of ['Meera Iyer', '5 days late', 'P1 Critical']) expect(rowOf('Prepare the joining kits').textContent).toContain(words);
    expect(rowOf('Print the badges').textContent).toContain('Blocked: Printer is broken');
    expect(rowOf('Chase the vendor').textContent).toContain('On hold');
    expect(rowOf('Update the leave policy').textContent).toContain('Waiting for approval by Head of HR');
    expect(document.body.textContent).not.toContain('Left behind'); // switched off
    expect(icons().find((a) => a.getAttribute('aria-current') === 'page')?.getAttribute('href')).toBe(HR);
  });

  it('a number shows just those, and again shows everything', () => {
    open(ASHA, HR);
    expect(['Needs attention', 'Overdue', 'Critical', 'Held up', 'Waiting for approval', 'Due in 3 days', 'Done this week'].map(count)).toEqual([4, 1, 1, 2, 1, 0, 1]);
    fireEvent.click(number('Held up'));
    expect(number('Held up').getAttribute('aria-pressed')).toBe('true');
    expect(listed('HR')).toEqual(['Print the badges', 'Chase the vendor']);
    fireEvent.click(number('Held up'));
    expect(listed('HR')).toHaveLength(4);
    fireEvent.click(number('Done this week'));
    expect(listed('HR')).toEqual(['Sort the old files']);
    expect(rowOf('Sort the old files').textContent).toContain('Done Tue 15 Dec');
    fireEvent.click(number('Due in 3 days'));
    expect(screen.getByText('Nothing is due in the next 3 days.')).toBeTruthy();
  });

  it('a line opens to show more, with the way to the task or the person', () => {
    open(ASHA, HR);
    const kits = within(rowOf('Prepare the joining kits')).getByRole('button', { expanded: false });
    expect(screen.queryByText('Bags have arrived')).toBeNull();
    fireEvent.click(kits);
    expect(kits.getAttribute('aria-expanded')).toBe('true');
    expect(within(rowOf('Prepare the joining kits')).getByText('Bags have arrived')).toBeTruthy();
    expect(within(rowOf('Prepare the joining kits')).getByRole('link', { name: 'Open task' }).getAttribute('href')).toBe('#/tasks/t1');
    fireEvent.click(within(rowOf('Chase the vendor')).getByRole('button'));
    const vendor = within(rowOf('Chase the vendor'));
    expect(vendor.getByText('Second reminder sent')).toBeTruthy();
    expect(vendor.queryByRole('link', { name: 'Open task' })).toBeNull();
    expect(vendor.getByRole('link', { name: 'Open Neha Gupta’s page' }).getAttribute('href')).toBe(`#/person/${encodeURIComponent(NEHA)}`);
    fireEvent.click(kits);
    expect(screen.queryByText('Bags have arrived')).toBeNull();
  });

  it('the people in it, what each is on, and their page one click away', () => {
    open(ASHA, HR);
    const cards = within(section('People in HR')).getAllByRole('link');
    expect(cards.map((c) => c.querySelector('.dash-card-name')?.textContent)).toEqual(['Meera Iyer', 'Neha Gupta', 'Priya Nair']);
    expect(cards[0].getAttribute('href')).toBe(`#/person/${encodeURIComponent(MEERA)}`);
    expect(cards[0].textContent).toContain('2 need attention');
    expect(cards[0].textContent).toContain('Prepare the joining kits');
    expect(cards[1].textContent).toContain('Done this week: 1');
    expect(cards[2].textContent).toContain('On track');
    expect(cards[2].textContent).toContain('Nothing in progress');
  });

  it('keeps up as the team works', async () => {
    const { store } = open(RAVI, HR);
    await act(async () => { await store.updateTask('t3', { blocker: '' }); });
    expect(listed('HR')).not.toContain('Print the badges');
    expect(count('Held up')).toBe(1);
  });

  it('a long list starts short', () => {
    window.location.hash = '#/department/Sales';
    const store = createDemoStore({ now: () => new Date(NOW), storage: null, seed: () => ({
      ...seed(), items: Array.from({ length: 14 }, (_, i) => line(`x${i}`, SUNIL, `Late line ${i + 1}`, { target: '2026-12-01' })),
    }) });
    store.viewAs(ASHA);
    render(<App store={store} appUrl="https://example.test/" autoTracker={false} />);
    expect(listed('Sales')).toHaveLength(8);
    fireEvent.click(screen.getByRole('button', { name: 'Show all 14' }));
    expect(listed('Sales')).toHaveLength(14);
  });

  it('says so when all is well, or there is no such department', () => {
    const { store } = open(ASHA, '#/department/Nowhere');
    expect(screen.getByText('Nobody is in that department.')).toBeTruthy();
    expect(store).toBeTruthy();
    cleanup();
    window.location.hash = '#/department/Sales';
    const calm = createDemoStore({ now: () => new Date(NOW), storage: null, seed: () => ({ ...seed(), items: [] }) });
    calm.viewAs(ASHA);
    render(<App store={calm} appUrl="https://example.test/" autoTracker={false} />);
    expect(screen.getByText('Nothing needs attention. All on track.')).toBeTruthy();
  });
});

describe('everyone', () => {
  it('one summary, department by department, people without one last', () => {
    open(ASHA, '#/department');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Everyone');
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['HR', 'Sales', 'No department']);
    expect(listed('Sales')).toEqual(['Order the badge printer']);
    expect(listed('No department')).toEqual(['Renew the licence']);
    fireEvent.click(number('Done this week'));
    expect(listed('Sales')).toEqual(['Send the price list']);
    go(HR);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('HR');
    expect(count('Done this week')).toBe(1);
    expect(number('Needs attention').getAttribute('aria-pressed')).toBe('true'); // a fresh page starts from everything
  });
});

describe('who can open it', () => {
  it('a team leader sees only their own people', () => {
    open(KARAN, '#/department');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('My team');
    expect(listed('HR')).toEqual(['Prepare the joining kits', 'Print the badges']);
    expect(screen.getByRole('main').textContent).not.toContain('Neha Gupta'); // the page, not the preview's “View as” list
  });

  it('members and Project Managers who lead nobody go to their own day', () => {
    for (const who of [NEHA, PRIYA]) {
      open(who, HR);
      expect(screen.queryByRole('navigation', { name: 'Team summaries' })).toBeNull();
      expect(document.body.textContent).not.toContain('Prepare the joining kits');
      cleanup();
    }
  });
});
