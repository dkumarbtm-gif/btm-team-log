// The Task overview through the real Supabase store and the real database rules.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Task } from '../../src/store/types';
import { createSupabaseStore } from '../../src/store/supabase';
import { newDb, type Db } from './harness';
import { createPgApi } from './pgapi';
import { taskCases } from '../fixtures/task-cases';
import { MEERA, NEHA, NOW, RAVI, TASK_TEAM } from '../fixtures/task-team';

let db: Db;
let stores: Array<ReturnType<typeof createSupabaseStore>> = [];
beforeAll(async () => { db = await newDb(); });
beforeEach(async () => {
  await db.reset();
  const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());
  for (const p of TASK_TEAM) {
    await db.seedPerson(p.email, {
      name: p.name, admin: p.admin, director: p.director, active: p.active, department: p.department, manages: p.manages, has_history: false,
      added_at: iso(p.addedAt), last_sign_in_at: iso(p.lastSignInAt), lead: p.lead, lead_name: p.leadName, lead_since: iso(p.leadSince),
    });
  }
  await db.setNow(new Date(NOW).toISOString());
});
afterEach(() => { stores.forEach((s) => s._close()); stores = []; });

describe('tasks in the live store', () => {
  let tick = 0;
  const signIn = async (email: string, o: { deaf?: boolean } = {}) => {
    await db.setNow(new Date(NOW + ++tick * 1000).toISOString());
    const api = createPgApi(db, o);
    api.signInAs(email);
    const store = createSupabaseStore(api, { now: () => new Date(NOW), debounceMs: 0 });
    stores.push(store);
    await new Promise<void>((resolve) => { store.onSession((s) => { if (s.status !== 'loading') resolve(); }); });
    return { store, api };
  };
  taskCases(async (email) => (await signIn(email)).store);

  it('a manager reopens a task completed long ago', async () => {
    const { store } = await signIn(RAVI);
    await store.assignTask({ to: MEERA, text: 'Prepare the joining kit', project: null, target: null });
    const [{ id }] = await db.root('select id from public.items');
    await db.root(`update public.items set status = 'done', date = '2026-10-01', done_date = '2026-10-02'`);
    const boards: Task[][] = [];
    const stop = store.watchTasks('2026-11-18', (t) => boards.push(t), String(id));
    await vi.waitFor(() => expect(boards.at(-1)?.map((t) => t.id)).toEqual([id]));
    stop();
    await store.updateTask(String(id), { status: 'progress' });
    expect((await db.root('select status from public.items'))[0].status).toBe('progress');
  });

  // Supabase tells you about a change only if you can still see the row afterwards, so a task given to
  // someone else goes quiet. Coming back to the window, or acting on such a task, reads everything again.
  it('reads again when you come back to the window, and when a task turns out to be gone', async () => {
    const ravi = (await signIn(RAVI)).store;
    await ravi.assignTask({ to: MEERA, text: 'Prepare the joining kit', project: null, target: null });
    const [{ id }] = await db.root('select id from public.items');
    const meera = await signIn(MEERA, { deaf: true });
    const boards: Task[][] = [];
    const stop = meera.store.watchTasks('2026-11-18', (t) => boards.push(t));
    await vi.waitFor(() => expect(boards.at(-1)).toHaveLength(1));
    await ravi.updateTask(String(id), { owner: NEHA });
    await new Promise((r) => setTimeout(r, 30));
    expect(boards.at(-1)).toHaveLength(1);
    meera.api.wake();
    await vi.waitFor(() => expect(boards.at(-1)).toHaveLength(0));
    await ravi.updateTask(String(id), { owner: MEERA });
    meera.api.wake();
    await vi.waitFor(() => expect(boards.at(-1)).toHaveLength(1));
    await ravi.updateTask(String(id), { owner: NEHA });
    await expect(meera.store.updateTask(String(id), { status: 'progress' })).rejects.toThrow('That task no longer exists.');
    await vi.waitFor(() => expect(boards.at(-1)).toHaveLength(0));
    stop();
  });
});
