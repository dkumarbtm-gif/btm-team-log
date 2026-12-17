// The real Supabase migration, loaded into PGlite (Postgres running inside the test), with a stand-in
// for what Supabase provides (tests/db/stub.sql). Queries run as Supabase's `authenticated` role with
// the given person's token claims, so row-level security and grants apply exactly as they would live.
import { readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

export const OWNER = 'dkumar@btm-financial.com';
/** 11:30 in India on Friday 18 Dec 2026. */
export const NOW = '2026-12-18T06:00:00Z';
export const TODAY = '2026-12-18';
const HOUR = 3600_000;

const root = join(import.meta.dirname, '..', '..');

export type Row = Record<string, any>;

export interface Db {
  pg: PGlite;
  /** Run SQL as a signed-in person (provider azure unless given). Returns the rows. */
  as(email: string | null, sql: string, params?: unknown[]): Promise<Row[]>;
  asProvider(email: string, provider: string, sql: string, params?: unknown[]): Promise<Row[]>;
  /** Run SQL with exactly these token claims. */
  asClaims(claims: Row, sql: string, params?: unknown[]): Promise<Row[]>;
  /**
   * The token claims Supabase would give this person. For a Microsoft (azure) sign-in it also records
   * their Microsoft identity, as Supabase does on sign-in.
   */
  claimsFor(email: string, provider?: string, name?: string): Promise<Row>;
  /** Run SQL as the database owner (no row-level security), for setting up and checking. */
  root(sql: string, params?: unknown[]): Promise<Row[]>;
  /** Fix the database clock (btm.now()); null goes back to the real clock. */
  setNow(iso: string | null): Promise<void>;
  /** Empty every table and set the clock back to NOW. */
  reset(): Promise<void>;
  seedPerson(email: string, o?: Row): Promise<void>;
  seedItem(owner: string, o?: Row): Promise<string>;
  seedComment(itemId: string, author: string, o?: Row): Promise<string>;
}

/**
 * A fresh database with every migration applied, or (with `before`) only the migrations whose file
 * name sorts before it; `migrateRest()` then applies the others, as happens on the live project.
 */
export async function newDb(opts: { before?: string } = {}): Promise<Db & { migrateRest(): Promise<void> }> {
  const pg = new PGlite();
  await pg.exec(readFileSync(join(root, 'tests/db/stub.sql'), 'utf8'));
  const dir = join(root, 'supabase/migrations');
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const now = opts.before ? files.filter((f) => f < opts.before!) : files;
  for (const f of now) await pg.exec(readFileSync(join(dir, f), 'utf8'));
  const migrateRest = async () => {
    for (const f of files.filter((f) => !now.includes(f))) await pg.exec(readFileSync(join(dir, f), 'utf8'));
  };

  async function run(claims: Row, sql: string, params: unknown[] = []): Promise<Row[]> {
    await pg.exec('reset role');
    await pg.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify(claims)]);
    await pg.exec('set role authenticated');
    try {
      return (await pg.query<Row>(sql, params)).rows;
    } finally {
      await pg.exec('reset role');
    }
  }

  const db: Db = {
    pg,
    as: async (email, sql, params) => run(email ? await db.claimsFor(email) : {}, sql, params),
    asProvider: async (email, provider, sql, params) => run(await db.claimsFor(email, provider), sql, params),
    asClaims: (claims, sql, params) => run(claims, sql, params),
    async claimsFor(email, provider = 'azure', name = 'Deepak Kumar') {
      const sub = userId(email);
      if (provider === 'azure') {
        await db.root(
          `insert into auth.identities (user_id, provider, email) select $1, 'azure', $2
           where not exists (select 1 from auth.identities where user_id = $1 and provider = 'azure')`,
          [sub, email.toLowerCase()],
        );
      }
      return { sub, email, app_metadata: { provider }, user_metadata: { full_name: name } };
    },
    async root(sql, params = []) {
      await pg.exec('reset role');
      return (await pg.query<Row>(sql, params)).rows;
    },
    async setNow(iso) {
      await pg.exec('reset role');
      await pg.query(`select set_config('btm.now', $1, false)`, [iso ?? '']);
    },
    async reset() {
      await db.root('truncate public.comments, public.items, public.people, public.projects, auth.identities cascade');
      await db.setNow(NOW);
    },
    async seedPerson(email, o = {}) {
      const now = Date.parse(NOW);
      const p: Row = {
        email, name: email.split('@')[0], admin: false, director: false, active: true,
        added_at: new Date(now - 48 * HOUR).toISOString(), added_by: OWNER, invited_at: null,
        last_sign_in_at: new Date(now - HOUR).toISOString(), has_history: true, lead: null, lead_name: null,
        lead_since: null, title: null, phone: null, photo: null, inbox_seen_at: null, ...o,
      };
      const cols = Object.keys(p);
      await db.root(
        `insert into public.people (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})`,
        cols.map((c) => p[c]),
      );
    },
    async seedItem(owner, o = {}) {
      const it: Row = {
        owner, text: 'Website review with the vendor', status: 'done', project: null, date: TODAY,
        target: null, done_date: TODAY, assigned_by: null, assigned_by_name: null, ...o,
      };
      const cols = Object.keys(it);
      const rows = await db.root(
        `insert into public.items (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning id`,
        cols.map((c) => it[c]),
      );
      return rows[0].id as string;
    },
    async seedComment(itemId, author, o = {}) {
      const c: Row = { item_id: itemId, author, author_name: author.split('@')[0], body: 'Looks good', ...o };
      const cols = Object.keys(c);
      const rows = await db.root(
        `insert into public.comments (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning id`,
        cols.map((k) => c[k]),
      );
      await db.root('update public.items set comment_count = comment_count + 1 where id = $1', [itemId]);
      return rows[0].id as string;
    },
  };
  await db.setNow(NOW);
  return Object.assign(db, { migrateRest });
}

/** A fixed user id per email, as Supabase has one per account. */
function userId(email: string): string {
  const h = createHash('md5').update(email.toLowerCase()).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

/**
 * The promise is refused by the database. Returns the error message. A call to a function that
 * doesn't exist (or a typo in the test's SQL) is not a refusal: it fails the test.
 */
export async function refused(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const message = (e as Error).message;
    if (/does not exist|syntax error/.test(message)) throw e;
    return message;
  }
  throw new Error('Expected the database to refuse this, but it was allowed.');
}
