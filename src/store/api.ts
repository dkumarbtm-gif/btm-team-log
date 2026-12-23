// The narrow door between the app and Supabase: reading rows, calling the database functions,
// hearing about changes, and Microsoft sign-in. The Supabase store uses only this, so the tests can
// run the same store against the real database rules on PGlite (tests/db/pgapi.ts).
import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';
import { onWake } from '../lib/wake';
import type { Unsub } from './types';

export type Table = 'people' | 'items' | 'projects' | 'comments' | 'task_changes';
export type Filter = { col: string; op: 'eq' | 'neq' | 'in' | 'gte' | 'lte'; value: unknown };
export type Select = {
  table: Table;
  /** All must hold. */
  where?: Filter[];
  /** At least one group must hold (each group's filters all hold). */
  anyOf?: Filter[][];
  order?: { col: string; asc: boolean };
  limit?: number;
};
export type AuthUser = { id: string; email: string | null; provider: string; name: string | null };

export interface Api {
  /** Rows as the database returns them (snake_case; dates as YYYY-MM-DD, times as ISO strings). */
  select<T = Record<string, any>>(q: Select): Promise<T[]>;
  /** Calls a database function by name with named arguments. */
  rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T>;
  /** Some row in `table` changed (live updates). */
  onChange(cb: (table: Table) => void): Unsub;
  /** The person came back to this window: time to catch up on anything live updates didn't mention. */
  onWake(cb: () => void): Unsub;
  auth: {
    /** The signed-in user now and after every change; `error` is a sign-in error code from Microsoft's return trip. */
    onUser(cb: (user: AuthUser | null, error?: string) => void): Unsub;
    /** Sends the browser to Microsoft and back. */
    signIn(scopes: string[]): Promise<void>;
    signOut(): Promise<void>;
    /** Microsoft's token for the signed-in person (for sending mail from their Outlook), if Supabase has one. */
    providerToken(): string | null;
  };
}

/** A refused or failed call. `code` is the database's SQLSTATE, or 'network' when it couldn't be reached. */
export class ApiError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

const TABLES: Table[] = ['people', 'items', 'projects', 'comments', 'task_changes'];

function toAuthUser(u: User): AuthUser {
  const meta = u.user_metadata ?? {};
  return {
    id: u.id,
    email: u.email ?? null,
    provider: String(u.app_metadata?.provider ?? 'unknown'),
    name: (meta.full_name || meta.name || null) as string | null,
  };
}

const literal = (v: unknown) => (v === null ? 'null' : String(v));

export function createSupabaseApi(url: string, key: string): Api {
  const client: SupabaseClient = createClient(url, key, {
    auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
  });
  const fail = (e: { code?: string; message?: string } | null): never => {
    throw new ApiError(e?.code || 'network', e?.message || 'The database couldn’t be reached.');
  };

  // A sign-in that Microsoft or Supabase turned down comes back as ?error=…&error_description=… .
  const params = new URLSearchParams(window.location.search);
  const returnedError = params.get('error_code') || params.get('error');
  if (returnedError) {
    window.history.replaceState(null, '', window.location.pathname + window.location.hash);
  }

  let providerToken: string | null = null;
  let userId: string | null = null;
  const remember = (s: Session | null) => {
    if (!s || s.user.id !== userId) providerToken = null;
    userId = s?.user.id ?? null;
    // Supabase hands over Microsoft's token right after sign-in only; keep it until the user changes.
    if (s?.provider_token) providerToken = s.provider_token;
  };

  const changeListeners = new Set<(t: Table) => void>();
  let channelOpen = false;
  const openChannel = () => {
    if (channelOpen) return;
    channelOpen = true;
    let ch = client.channel('btm-team-log');
    for (const table of TABLES) {
      ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
        [...changeListeners].forEach((l) => l(table));
      });
    }
    ch.subscribe();
  };

  return {
    async select(q) {
      let b: any = client.from(q.table).select('*');
      for (const f of q.where ?? []) b = b[f.op](f.col, f.value);
      if (q.anyOf?.length) {
        b = b.or(q.anyOf.map((g) => `and(${g.map((f) => `${f.col}.${f.op}.${literal(f.value)}`).join(',')})`).join(','));
      }
      if (q.order) b = b.order(q.order.col, { ascending: q.order.asc });
      if (q.limit !== undefined) b = b.limit(q.limit);
      const { data, error } = await b;
      if (error) fail(error);
      return data ?? [];
    },
    async rpc(fn, args = {}) {
      const { data, error } = await client.rpc(fn, args);
      if (error) fail(error);
      return data as any;
    },
    onChange(cb) {
      changeListeners.add(cb);
      openChannel();
      return () => { changeListeners.delete(cb); };
    },
    onWake: (cb) => onWake(cb),
    auth: {
      onUser(cb) {
        let first = true;
        const { data } = client.auth.onAuthStateChange((_event, session) => {
          remember(session);
          const error = first && !session ? returnedError ?? undefined : undefined;
          first = false;
          // Supabase asks that no Supabase call is awaited inside this callback.
          setTimeout(() => cb(session ? toAuthUser(session.user) : null, error), 0);
        });
        return () => data.subscription.unsubscribe();
      },
      async signIn(scopes) {
        const { error } = await client.auth.signInWithOAuth({
          provider: 'azure',
          options: {
            scopes: scopes.join(' '),
            redirectTo: window.location.origin + window.location.pathname,
            queryParams: { prompt: 'select_account' },
          },
        });
        if (error) fail({ code: 'network', message: error.message });
      },
      async signOut() {
        providerToken = null;
        await client.auth.signOut();
      },
      providerToken: () => providerToken,
    },
  };
}
