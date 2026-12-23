import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoStore } from '../../src/store/demo';
import type { Item, Task } from '../../src/store/types';
import { taskCases } from '../fixtures/task-cases';
import { MEERA, NOW, RAVI, TASK_TEAM, TODAY } from '../fixtures/task-team';

const seed = () => ({ people: structuredClone(TASK_TEAM), items: [], projects: [] });
let s: ReturnType<typeof createDemoStore>;
beforeEach(() => { s = createDemoStore({ now: () => new Date(NOW), storage: null, seed }); });

describe('tasks in the local preview', () => {
  taskCases(async (email) => { s.viewAs(email); return s; });

  it('opens what an earlier version saved: assigned lines become P3 tasks', () => {
    const old = { id: 'a1', owner: MEERA, text: 'Saved before', status: 'planned', project: null, date: TODAY, target: null, doneDate: null, createdAt: NOW, updatedAt: NOW, assignedBy: RAVI, assignedByName: 'Ravi Menon', commentCount: 0, details: null };
    const saved = JSON.stringify({ people: TASK_TEAM.map(({ manages: _m, ...p }) => p), items: [old, { ...old, id: 'a2', assignedBy: null, assignedByName: null }] as Item[], projects: [], comments: [], viewing: RAVI });
    const storage = { getItem: () => saved, setItem: () => {} } as unknown as Storage;
    const store = createDemoStore({ now: () => new Date(NOW), storage });
    let board: Task[] = [];
    store.watchTasks('2026-11-18', (t) => { board = t; })();
    expect(board.map((t) => [t.id, t.task.priority])).toEqual([['a1', 'P3']]);
  });
});
