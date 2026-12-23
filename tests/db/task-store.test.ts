// The Task overview through the real Supabase store and the real database rules.
import { afterEach, beforeAll, beforeEach, describe } from 'vitest';
import { createSupabaseStore } from '../../src/store/supabase';
import { newDb, type Db } from './harness';
import { createPgApi } from './pgapi';
import { taskCases } from '../fixtures/task-cases';
import { NOW, TASK_TEAM } from '../fixtures/task-team';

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
  taskCases(async (email) => {
    await db.setNow(new Date(NOW + ++tick * 1000).toISOString());
    const api = createPgApi(db);
    api.signInAs(email);
    const store = createSupabaseStore(api, { now: () => new Date(NOW), debounceMs: 0 });
    stores.push(store);
    await new Promise<void>((resolve) => { store.onSession((s) => { if (s.status !== 'loading') resolve(); }); });
    return store;
  });
});
