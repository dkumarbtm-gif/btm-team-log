// Who may assign tasks, comment, and manage assigned tasks. The screens use these to show or hide
// buttons and both stores check them before writing; the database enforces the same rules.
import type { InAccess, Item, Person } from '../store/types';
import { sameDepartment } from './tasks';

/** `team` is the session's team: the people who name me as leader, set after my record was created. */
const leads = (team: Person[], email: string) => team.some((p) => p.email === email);

export const isAssigned = (item: Item): boolean => item.assignedBy !== null;

export const runsDepartment = (access: InAccess, department: string | null): boolean =>
  !!access.manages?.some((d) => sameDepartment(d, department));

/** Who gives someone tasks and manages them: admins, their team leader, their department's Project Manager. */
export function canManagePerson(access: InAccess, team: Person[], p: Pick<Person, 'email' | 'department'>): boolean {
  return access.admin || leads(team, p.email) || runsDepartment(access, p.department);
}

export function canAssign(access: InAccess, team: Person[], to: Person): boolean {
  return to.active && canManagePerson(access, team, to);
}

/** The line's owner, their team leader and admins write comments. Directors read only. */
export function canComment(access: InAccess, team: Person[], owner: string): boolean {
  return owner === access.email || access.admin || leads(team, owner);
}

/** Admins and the person's current team leader edit or withdraw someone else's open assigned task. */
export function canManageAssigned(access: InAccess, team: Person[], item: Item): boolean {
  return isAssigned(item) && item.owner !== access.email && item.status !== 'done' && (access.admin || leads(team, item.owner));
}
