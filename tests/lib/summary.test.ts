import { describe, expect, it } from 'vitest';
import { summarize } from '../../src/lib/summary';
import { monthDays, weekDays } from '../../src/lib/dates';
import type { Item } from '../../src/store/types';

const line = (id: string, o: Partial<Item>): Item => ({ id, owner: 'a@btm-financial.com', text: `line ${id}`, status: 'done', project: null, date: '2026-12-14', target: null, doneDate: null, createdAt: 0, updatedAt: 0, assignedBy: null, assignedByName: null, commentCount: 0, details: null, ...o });
const days = weekDays('2026-12-16'); // Mon 14 to Sun 20 Dec
const today = '2026-12-18';

describe('summarize', () => {
  const a = line('a', { date: '2026-12-14', doneDate: '2026-12-14', project: 'p1' });
  const b = line('b', { date: '2026-12-15', doneDate: '2026-12-15', project: 'p1' });
  const c = line('c', { date: '2026-12-10', doneDate: '2026-12-16', project: 'p2' });
  const d = line('d', { date: '2026-12-15', status: 'progress' });
  const e = line('e', { date: '2026-12-12', status: 'planned', target: '2026-12-20' });
  const f = line('f', { date: '2026-12-12', status: 'waiting', target: '2026-12-17' });
  const g = line('g', { date: '2026-12-11', status: 'planned' });
  const s = summarize([a, b, c, d], [d, e, f, g], days, today);

  it('counts the week', () => {
    expect([s.doneCount, s.daysLogged, s.openCount, s.overdueCount]).toEqual([3, 2, 4, 1]);
  });
  it('sorts lines into sections without repeating overdue ones', () => {
    expect(s.done.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(s.progress.map((i) => i.id)).toEqual(['d']);
    expect(s.waiting.map((i) => i.id)).toEqual([]);
    expect(s.overdue.map((i) => i.id)).toEqual(['f']);
    expect(s.upNext.map((i) => i.id)).toEqual(['e', 'g']);
  });
  it('counts projects for the week, biggest first, no project last', () => {
    expect(s.projects).toEqual([{ project: 'p1', count: 2 }, { project: 'p2', count: 1 }, { project: null, count: 1 }]);
  });
  it('counts working days out of the period', () => {
    expect(s.workDays).toBe(5);
    const m = summarize([a, b, c, d], [d, e, f, g], monthDays('2026-12-18'), today);
    // In the month, line c (dated 10 Dec) also counts as a day logged.
    expect([m.workDays, m.daysLogged, m.doneCount]).toEqual([23, 3, 3]);
    expect(summarize([line('x', { date: '2026-11-30', doneDate: '2026-11-30' })], [], monthDays('2026-12-18'), today).doneCount).toBe(0);
  });
  it('handles an empty week', () => {
    const z = summarize([], [], days, today);
    expect([z.doneCount, z.daysLogged, z.openCount, z.overdueCount]).toEqual([0, 0, 0, 0]);
    expect([z.done, z.progress, z.waiting, z.upNext, z.overdue, z.projects].every((x) => x.length === 0)).toBe(true);
  });
});
