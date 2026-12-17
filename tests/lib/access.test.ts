import { describe, expect, it } from 'vitest';
import { normEmail, OWNER, resolveAccess } from '../../src/lib/access';
import type { Person } from '../../src/store/types';

const person = (o: Partial<Person> = {}): Person => ({ email: 'arun@btm-financial.com', name: 'Arun', admin: false, director: false, active: true, addedAt: 0, addedBy: OWNER, invitedAt: null, lastSignInAt: null, hasHistory: false, lead: null, leadName: null, leadSince: null, title: null, phone: null, photo: null, inboxSeenAt: null, department: null, ...o });
const ms = (email: string | null) => ({ email, provider: 'microsoft.com' });

describe('who gets in', () => {
  it('explains a Microsoft account with no email', () => {
    expect(resolveAccess(ms(null), null)).toEqual({ kind: 'out', reason: 'no-email' });
  });
  it('turns away other domains', () => {
    expect(resolveAccess(ms('x@gmail.com'), null)).toEqual({ kind: 'out', reason: 'wrong-domain' });
    expect(resolveAccess(ms('x@btm-financial.com.evil.com'), null)).toEqual({ kind: 'out', reason: 'wrong-domain' });
  });
  it('turns away any provider but Microsoft', () => {
    expect(resolveAccess({ email: 'arun@btm-financial.com', provider: 'password' }, person())).toEqual({ kind: 'out', reason: 'wrong-provider' });
  });
  it('turns away BTM people who are not on the team or switched off', () => {
    expect(resolveAccess(ms('arun@btm-financial.com'), null)).toEqual({ kind: 'out', reason: 'not-on-team' });
    expect(resolveAccess(ms('arun@btm-financial.com'), person({ active: false }))).toEqual({ kind: 'out', reason: 'switched-off' });
  });
  it('lets members in, matching email case-insensitively', () => {
    expect(resolveAccess(ms('Arun@BTM-Financial.com'), person())).toEqual({ kind: 'in', email: 'arun@btm-financial.com', isOwner: false, admin: false, seesAll: false });
  });
  it('gives Directors and admins the whole team', () => {
    expect(resolveAccess(ms('arun@btm-financial.com'), person({ director: true }))).toEqual({ kind: 'in', email: 'arun@btm-financial.com', isOwner: false, admin: false, seesAll: true });
    expect(resolveAccess(ms('arun@btm-financial.com'), person({ admin: true }))).toEqual({ kind: 'in', email: 'arun@btm-financial.com', isOwner: false, admin: true, seesAll: true });
  });
  it('always lets the owner in as admin, even before a person record exists', () => {
    expect(resolveAccess(ms(OWNER), null)).toEqual({ kind: 'in', email: OWNER, isOwner: true, admin: true, seesAll: true });
    expect(resolveAccess(ms(OWNER), person({ email: OWNER, active: false, admin: false }))).toEqual({ kind: 'in', email: OWNER, isOwner: true, admin: true, seesAll: true });
  });
  it('normalises emails', () => {
    expect(normEmail('  Arun.M@BTM-Financial.com ')).toBe('arun.m@btm-financial.com');
  });
});
