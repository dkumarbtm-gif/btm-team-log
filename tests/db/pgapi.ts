// The app's Api (src/store/api.ts) on PGlite instead of Supabase: selects become SQL run as the
// signed-in person, rpc calls the real database functions, and every successful call announces a
// change (as Supabase's live updates would). Row shapes match what Supabase returns (to_jsonb).
import { ApiError, type Api, type AuthUser, type Filter, type Table } from '../../src/store/api';
import type { Db, Row } from './harness';

const TABLES: Table[] = ['people', 'items', 'projects', 'comments', 'task_changes'];
/** Database functions that return a set of rows (Supabase returns them as an array). */
const SET_RETURNING = new Set(['inbox', 'task_board', 'task_people']);

const ident = (s: string) => {
  if (!/^[a-z_]+$/.test(s)) throw new Error(`Not a plain name: ${s}`);
  return s;
};

export type PgApi = Api & {
  signInAs(email: string, o?: { provider?: string; name?: string }): void;
  /** Microsoft's token as Supabase would hand it over (null: none). */
  setProviderToken(token: string | null): void;
  /** The scopes each sign-in asked Microsoft for. */
  signInCalls: string[][];
  /** The person comes back to the window. */
  wake(): void;
};

/** `deaf`: this window never hears about changes, as when Supabase leaves someone out. */
export function createPgApi(db: Db, o: { deaf?: boolean } = {}): PgApi {
  let user: AuthUser | null = null;
  let token: string | null = null;
  const userListeners = new Set<(u: AuthUser | null, error?: string) => void>();
  const changeListeners = new Set<(t: Table) => void>();
  const wakeListeners = new Set<() => void>();
  const signInCalls: string[][] = [];

  const claims = async (): Promise<Row> =>
    (user?.email ? await db.claimsFor(user.email, user.provider, user.name ?? undefined) : {});
  const run = async (sql: string, params: unknown[]) => {
    try {
      return await db.asClaims(await claims(), sql, params);
    } catch (e) {
      throw new ApiError((e as { code?: string }).code ?? 'unknown', (e as Error).message);
    }
  };
  const announce = () => o.deaf ? undefined : setTimeout(() => TABLES.forEach((t) => [...changeListeners].forEach((l) => l(t))), 0);
  const cond = (f: Filter, params: unknown[]) => {
    params.push(f.value);
    const col = `t.${ident(f.col)}`;
    if (f.op === 'in') return `${col} = any($${params.length})`;
    return `${col} ${{ eq: '=', neq: '<>', gte: '>=', lte: '<=' }[f.op]} $${params.length}`;
  };

  return {
    async select(q) {
      const params: unknown[] = [];
      const where = (q.where ?? []).map((f) => cond(f, params));
      if (q.anyOf?.length) where.push(`(${q.anyOf.map((g) => `(${g.map((f) => cond(f, params)).join(' and ')})`).join(' or ')})`);
      let sql = `select to_jsonb(t) as r from public.${ident(q.table)} t`;
      if (where.length) sql += ` where ${where.join(' and ')}`;
      if (q.order) sql += ` order by t.${ident(q.order.col)} ${q.order.asc ? 'asc' : 'desc'}`;
      if (q.limit !== undefined) sql += ` limit ${Number(q.limit)}`;
      return (await run(sql, params)).map((row) => row.r) as any[];
    },
    async rpc(fn, args = {}) {
      const names = Object.keys(args);
      const params = names.map((n) => {
        const v = args[n];
        return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
      });
      const call = `public.${ident(fn)}(${names.map((n, i) => `${ident(n)} => $${i + 1}`).join(', ')})`;
      const sql = SET_RETURNING.has(fn)
        ? `select coalesce(jsonb_agg(x.e), '[]'::jsonb) as r from ${call} as x(e)`
        : `select ${call} as r`;
      const rows = await run(sql, params);
      announce();
      return (rows[0]?.r ?? null) as any;
    },
    onChange(cb) {
      changeListeners.add(cb);
      return () => { changeListeners.delete(cb); };
    },
    onWake(cb) {
      wakeListeners.add(cb);
      return () => { wakeListeners.delete(cb); };
    },
    auth: {
      onUser(cb) {
        userListeners.add(cb);
        setTimeout(() => cb(user), 0);
        return () => { userListeners.delete(cb); };
      },
      async signIn(scopes) { signInCalls.push(scopes); },
      async signOut() {
        user = null;
        token = null;
        [...userListeners].forEach((l) => l(null));
      },
      providerToken: () => token,
    },
    signInAs(email, o = {}) {
      user = { id: email, email, provider: o.provider ?? 'azure', name: o.name ?? null };
      [...userListeners].forEach((l) => l(user));
    },
    setProviderToken(t) { token = t; },
    signInCalls,
    wake() { [...wakeListeners].forEach((l) => l()); },
  };
}
