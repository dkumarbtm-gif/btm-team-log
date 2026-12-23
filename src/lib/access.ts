import type { Person } from '../store/types';

// These two values are repeated in firestore.rules; change both together.
export const DOMAIN = 'btm-financial.com';
export const OWNER = 'dkumar@btm-financial.com';

export type Access =
  | { kind: 'in'; email: string; isOwner: boolean; admin: boolean; seesAll: boolean; /** Project Manager of these departments. */ manages?: string[] }
  | { kind: 'out'; reason: 'no-email' | 'wrong-domain' | 'wrong-provider' | 'not-on-team' | 'switched-off' };

export type AccessOutReason = Extract<Access, { kind: 'out' }>['reason'];

export function normEmail(s: string): string {
  return s.trim().toLowerCase();
}

export function isBtmEmail(email: string): boolean {
  return normEmail(email).endsWith('@' + DOMAIN);
}

/** Who may use the app, mirroring the Firestore rules. */
export function resolveAccess(a: { email: string | null; provider: string }, person: Person | null): Access {
  if (!a.email) return { kind: 'out', reason: 'no-email' };
  const email = normEmail(a.email);
  if (!isBtmEmail(email)) return { kind: 'out', reason: 'wrong-domain' };
  if (a.provider !== 'microsoft.com') return { kind: 'out', reason: 'wrong-provider' };
  const manages = person?.manages?.length ? { manages: person.manages } : {};
  if (email === OWNER) return { kind: 'in', email, isOwner: true, admin: true, seesAll: true, ...manages };
  if (!person) return { kind: 'out', reason: 'not-on-team' };
  if (!person.active) return { kind: 'out', reason: 'switched-off' };
  return { kind: 'in', email, isOwner: false, admin: person.admin, seesAll: person.admin || person.director, ...manages };
}
