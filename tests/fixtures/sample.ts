// Made-up sample data for the tests only. The app itself starts with just the owner.
import { OWNER } from '../../src/lib/access';
import { addDays, addMonths, isWeekday, monthDays, weekDays } from '../../src/lib/dates';
import type { Item, Person, Project, Status } from '../../src/store/types';

export const DEMO_PEOPLE: Array<Pick<Person, 'email' | 'name' | 'admin' | 'director' | 'active'>> = [
  { email: OWNER, name: 'Deepak Kumar', admin: true, director: false, active: true },
  { email: 'director@btm-financial.com', name: 'Asha Rao', admin: false, director: true, active: true },
  { email: 'admin@btm-financial.com', name: 'Ravi Menon', admin: true, director: false, active: true },
  { email: 'member1@btm-financial.com', name: 'Meera Iyer', admin: false, director: false, active: true },
  { email: 'member2@btm-financial.com', name: 'Karan Shah', admin: false, director: false, active: true },
  { email: 'member3@btm-financial.com', name: 'Neha Gupta', admin: false, director: false, active: true },
  { email: 'off@btm-financial.com', name: 'Vikram Das', admin: false, director: false, active: false },
];

/** The sample projects; every sample person keeps their own copy (ids like p4-member1). */
export const DEMO_PROJECTS: Array<Omit<Project, 'owner'>> = [
  'Growth Desk', 'Client outreach', 'Email Studio', 'BTM Website', 'Outsourcing site', 'LinkedIn Studio', 'HR system', 'Films', 'IT setup',
].map((name, i) => ({ id: `p${i + 1}`, name, active: true, order: i + 1, description: null, links: [] }));

const WORK: Array<[string, string]> = [
  ['p1', 'Growth Desk: bank list review'], ['p2', 'Client emails: follow-ups'], ['p4', 'Website review with the vendor'],
  ['p6', 'LinkedIn post drafts for the week'], ['p7', 'HR system: interview flow test'], ['p9', 'Laptop and tools setup'],
  ['p3', 'Festival email template'], ['p5', 'Outsourcing site copy check'], ['p2', 'Prospect call prep'],
  ['p8', 'Explainer film script notes'], ['p1', 'Pipeline notes for the Director'], ['p4', 'Website: contact page fixes'],
];

/** About two weeks of weekday lines for everyone except member3 (who hasn't logged yet). */
export function demoData(today: string, now: number): { people: Person[]; items: Item[]; projects: Project[] } {
  const loggers = DEMO_PEOPLE.filter((p) => p.email !== 'member3@btm-financial.com').map((p) => p.email);
  const people: Person[] = DEMO_PEOPLE.map((p) => ({
    ...p, title: null, phone: null, photo: null, inboxSeenAt: null,
    department: ['member1@btm-financial.com', 'member2@btm-financial.com', 'member3@btm-financial.com'].includes(p.email) ? 'Sales' : null,
    addedAt: now - 75 * 86400000, addedBy: OWNER, invitedAt: null,
    lastSignInAt: loggers.includes(p.email) ? now - 86400000 : null, hasHistory: loggers.includes(p.email),
    // Karan Shah leads Meera Iyer and Neha Gupta.
    ...(p.email === 'member1@btm-financial.com' || p.email === 'member3@btm-financial.com'
      ? { lead: 'member2@btm-financial.com', leadName: 'Karan Shah', leadSince: now - 86400000 } : { lead: null, leadName: null, leadSince: null }),
  }));
  const items: Item[] = [];
  let n = 0;
  const add = (owner: string, date: string, status: Status, o: Partial<Item> = {}) => {
    const [project, text] = WORK[n % WORK.length];
    n++;
    items.push({
      id: `d${n}`, owner, text, status, project: `${project}-${owner.split('@')[0]}`, date, target: null,
      doneDate: status === 'done' ? date : null, createdAt: now - (1000 - n) * 60000, updatedAt: now,
      assignedBy: null, assignedByName: null, commentCount: 0, details: null, ...o,
    });
  };
  const days = [...weekDays(addDays(today, -7)), ...weekDays(today)].filter((d) => d <= today && !isWeekend(d));
  loggers.forEach((owner, who) => {
    days.forEach((day, i) => {
      if ((i + who) % 4 === 3) return; // not everyone logs every day
      add(owner, day, 'done');
      if ((i + who) % 3 === 0) add(owner, day, 'done');
    });
  });
  // Open work, carried over: one old in-progress line, planned lines with targets, some overdue.
  loggers.forEach((owner, who) => {
    add(owner, addDays(today, -10 + who), 'progress');
    add(owner, addDays(today, -2), 'planned', { target: addDays(today, -3 + who) });
    add(owner, addDays(today, -1), 'waiting', { target: addDays(today, 4) });
  });
  // Finished work from the two months before, so History has collapsed months to open.
  [1, 2].forEach((back) => {
    const days = monthDays(addMonths(today, -back)).filter(isWeekday);
    loggers.forEach((owner, who) => {
      [2, 7, 12, 17].forEach((k) => add(owner, days[(k + who) % days.length], 'done'));
    });
  });
  // The switched-off person left an overdue line behind; it must not show on the team screens.
  add('off@btm-financial.com', addDays(today, -5), 'progress', { target: addDays(today, -4) });
  const projects: Project[] = DEMO_PEOPLE.flatMap((person) =>
    DEMO_PROJECTS.map((p) => ({ ...p, id: `${p.id}-${person.email.split('@')[0]}`, owner: person.email })));
  return { people, items, projects };
}

function isWeekend(day: string): boolean {
  const wd = new Date(day + 'T00:00:00Z').getUTCDay();
  return wd === 0 || wd === 6;
}
