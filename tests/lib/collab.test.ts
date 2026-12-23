// Who may assign, comment and manage assigned tasks, as the screens and the local store see it.
// Sample team: Ravi (admin), Asha (Director), Karan leads Meera and Neha, Vikram is switched off.
import { describe, expect, it } from 'vitest';
import { canAssign, canComment, canManageAssigned, isAssigned } from '../../src/lib/collab';
import { resolveAccess } from '../../src/lib/access';
import { teamOf } from '../../src/store/checks';
import type { InAccess, Item } from '../../src/store/types';
import { demoData } from '../fixtures/sample';

const data = demoData('2026-12-18', Date.parse('2026-12-18T06:00:00Z'));
const RAVI = 'admin@btm-financial.com';
const ASHA = 'director@btm-financial.com';
const MEERA = 'member1@btm-financial.com';
const KARAN = 'member2@btm-financial.com';
const NEHA = 'member3@btm-financial.com';
const VIKRAM = 'off@btm-financial.com';

const person = (e: string) => data.people.find((p) => p.email === e)!;
const as = (e: string) => {
  const me = person(e);
  return { access: resolveAccess({ email: e, provider: 'microsoft.com' }, me) as InAccess, team: teamOf(me, data.people) };
};
const task = (o: Partial<Item> = {}): Item => ({
  id: 't1', owner: MEERA, text: 'Review the Q4 numbers', status: 'planned', project: null, date: '2026-12-18', target: null,
  doneDate: null, createdAt: 0, updatedAt: 0, assignedBy: KARAN, assignedByName: 'Karan Shah', commentCount: 0, details: null, ...o,
});

describe('canAssign', () => {
  const can = (who: string, to: string) => { const { access, team } = as(who); return canAssign(access, team, person(to)); };
  it('admins assign to anyone switched on; leaders to their team; nobody else', () => {
    expect(can(RAVI, MEERA)).toBe(true);
    expect(can(RAVI, ASHA)).toBe(true);
    expect(can(KARAN, MEERA)).toBe(true);
    expect(can(KARAN, NEHA)).toBe(true);
    expect(can(KARAN, ASHA)).toBe(false);
    expect(can(MEERA, NEHA)).toBe(false);
    expect(can(ASHA, MEERA)).toBe(false);
  });
  it('to yourself only as an admin, and never to someone switched off', () => {
    expect(can(RAVI, RAVI)).toBe(true);
    expect(can(KARAN, KARAN)).toBe(false);
    expect(can(RAVI, VIKRAM)).toBe(false);
  });
});

describe('canComment', () => {
  const can = (who: string, owner: string) => { const { access, team } = as(who); return canComment(access, team, owner); };
  it('the line’s owner, their leader and admins; Directors only on their own lines', () => {
    expect(can(MEERA, MEERA)).toBe(true);
    expect(can(KARAN, MEERA)).toBe(true);
    expect(can(RAVI, MEERA)).toBe(true);
    expect(can(ASHA, MEERA)).toBe(false);
    expect(can(ASHA, ASHA)).toBe(true);
    expect(can(NEHA, MEERA)).toBe(false);
  });
});

describe('canManageAssigned', () => {
  const can = (who: string, item: Item) => { const { access, team } = as(who); return canManageAssigned(access, team, item); };
  it('admins and the current leader manage someone else’s open assigned task', () => {
    expect(can(KARAN, task())).toBe(true);
    expect(can(RAVI, task())).toBe(true);
    expect(can(MEERA, task())).toBe(false);
    expect(can(ASHA, task())).toBe(false);
    expect(can(NEHA, task())).toBe(false);
  });
  it('not once it is done, and not for lines nobody assigned', () => {
    expect(can(KARAN, task({ status: 'done', doneDate: '2026-12-18' }))).toBe(false);
    expect(can(KARAN, task({ assignedBy: null, assignedByName: null }))).toBe(false);
    expect(isAssigned(task())).toBe(true);
    expect(isAssigned(task({ assignedBy: null, assignedByName: null }))).toBe(false);
  });
});
