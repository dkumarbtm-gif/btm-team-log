// One made-up team for the task tests, the same for the local store and the real database.
import { OWNER } from '../../src/lib/access';
import type { Person } from '../../src/store/types';

export const RAVI = 'ravi@btm-financial.com'; // admin
export const ASHA = 'asha@btm-financial.com'; // Director
export const KARAN = 'karan@btm-financial.com'; // leads Meera
export const PRIYA = 'priya@btm-financial.com'; // Project Manager of HR
export const MEERA = 'meera@btm-financial.com'; // HR
export const NEHA = 'neha@btm-financial.com'; // HR
export const SUNIL = 'sunil@btm-financial.com'; // Sales
export const VIKRAM = 'vikram@btm-financial.com'; // HR, switched off

export const NOW = Date.parse('2026-12-18T06:00:00Z'); // Fri 18 Dec 2026, 11:30 in India
export const TODAY = '2026-12-18';
const HOUR = 3600_000;

const person = (email: string, name: string, o: Partial<Person> = {}): Person => ({
  email, name, admin: false, director: false, active: true, addedAt: NOW - 48 * HOUR, addedBy: OWNER, invitedAt: null,
  lastSignInAt: NOW - HOUR, hasHistory: false, lead: null, leadName: null, leadSince: null, title: null, phone: null, photo: null,
  inboxSeenAt: null, department: null, manages: [], ...o,
});

export const TASK_TEAM: Person[] = [
  person(OWNER, 'Deepak Kumar', { admin: true }),
  person(RAVI, 'Ravi Menon', { admin: true }),
  person(ASHA, 'Asha Rao', { director: true }),
  person(KARAN, 'Karan Shah'),
  person(PRIYA, 'Priya Nair', { department: 'HR', manages: ['HR'] }),
  person(MEERA, 'Meera Iyer', { department: 'HR', lead: KARAN, leadName: 'Karan Shah', leadSince: NOW - 24 * HOUR }),
  person(NEHA, 'Neha Gupta', { department: 'HR' }),
  person(SUNIL, 'Sunil Verma', { department: 'Sales' }),
  person(VIKRAM, 'Vikram Das', { department: 'HR', active: false }),
];
