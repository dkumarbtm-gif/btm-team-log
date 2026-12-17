import type { Access, AccessOutReason } from '../lib/access';
import type { Status } from '../lib/items';
import type { ImportLine } from '../lib/tracker';
import type { OutgoingMail } from './graph';

export type { Status };

/** A team member. The document id is the lowercase email. */
export interface Person {
  email: string;
  name: string;
  admin: boolean;
  director: boolean;
  active: boolean;
  addedAt: number;
  addedBy: string;
  invitedAt: number | null;
  lastSignInAt: number | null;
  /** True once the person has written any line; people with history can't be removed. */
  hasHistory: boolean;
  /** Their team leader's email (one leader per person), and name, or null. */
  lead: string | null;
  leadName: string | null;
  /** When the current leader was set; a leader only counts if set after their own record was created. */
  leadSince: number | null;
  /** Profile, edited by the person themself. Photo is a small JPEG data URL. */
  title: string | null;
  phone: string | null;
  photo: string | null;
}

/** One line in someone's log. Dates are India-time `YYYY-MM-DD`. */
export interface Item {
  id: string;
  owner: string;
  text: string;
  status: Status;
  project: string | null;
  date: string;
  target: string | null;
  doneDate: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface Project {
  id: string;
  name: string;
  active: boolean;
  order: number;
}

export type InAccess = Extract<Access, { kind: 'in' }>;

export type Session =
  | { status: 'loading' }
  | { status: 'signed-out'; error?: string }
  | { status: 'out'; reason: AccessOutReason; email: string | null }
  | { status: 'in'; me: Person; access: InAccess; team: Person[] };

export type NewItem = { text: string; status: Status; project: string | null; date: string; target: string | null };

/** The store sets doneDate itself: the day it's marked done, null when it leaves done. */
export type ItemPatch = Partial<Pick<Item, 'text' | 'status' | 'project' | 'date' | 'target'>>;

export type Unsub = () => void;

/**
 * Everything the screens need. Two implementations: the demo store (sample data, this Mac only)
 * and the Firebase store. Every rejected action throws an Error whose message is shown as is.
 */
export interface Store {
  mode: 'demo' | 'firebase';
  /** Today's India date, from the store's clock. */
  today(): string;
  onSession(cb: (s: Session) => void): Unsub;
  /** Live queries that fail report here (never as an empty list). */
  onError(cb: (message: string) => void): Unsub;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** Lines whose date or doneDate falls in [from, to]. Members may only ask for their own. */
  watchDays(q: { owner?: string; from: string; to: string }, cb: (items: Item[]) => void): Unsub;
  /** Lines that aren't done. */
  watchOpen(q: { owner?: string }, cb: (items: Item[]) => void): Unsub;
  /** A person's log, newest date first. */
  watchLog(owner: string, limit: number, cb: (items: Item[], more: boolean) => void): Unsub;
  /** The date of a person's earliest line, or null. */
  watchEarliest(owner: string, cb: (date: string | null) => void): Unsub;
  watchPeople(cb: (people: Person[]) => void): Unsub;
  watchProjects(cb: (projects: Project[]) => void): Unsub;
  addItem(n: NewItem): Promise<void>;
  updateItem(id: string, p: ItemPatch): Promise<void>;
  deleteItem(id: string): Promise<void>;
  /** The signed-in person's own profile. */
  updateProfile(p: Partial<Pick<Person, 'name' | 'title' | 'phone' | 'photo'>>): Promise<void>;
  addPerson(p: { email: string; name: string; admin: boolean; director: boolean }): Promise<void>;
  /** `lead` sets or clears the person's team leader; the store fills in `leadName`. */
  updatePerson(email: string, p: Partial<Pick<Person, 'name' | 'admin' | 'director' | 'active' | 'lead'>>): Promise<void>;
  removePerson(email: string): Promise<void>;
  markInvited(email: string): Promise<void>;
  /** Admins: send a branded invite from their own Outlook (Microsoft Graph), then mark them invited. */
  sendInvite(to: Person, mail: Omit<OutgoingMail, 'to'>): Promise<void>;
  /** Admins: send an email to themselves (a test of the invite); nothing is marked. */
  sendTestEmail(mail: Omit<OutgoingMail, 'to'>): Promise<void>;
  /**
   * Owner only: bring in lines (fixed ids) and projects; lines already here are skipped, and earlier
   * Up next lines (tracker-next-…) no longer in `lines` and still open are marked done today.
   */
  importHistory(input: { projects: Project[]; lines: ImportLine[] }): Promise<{ added: number; skipped: number; closed: number }>;
  addProject(name: string): Promise<void>;
  updateProject(id: string, p: Partial<Pick<Project, 'name' | 'active' | 'order'>>): Promise<void>;
}
