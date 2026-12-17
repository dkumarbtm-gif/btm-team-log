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
  /** When they last opened their Inbox. */
  inboxSeenAt: number | null;
  /** Their department (1–40 characters), or null. */
  department: string | null;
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
  /** Set when an admin or team leader assigned this line to its owner. */
  assignedBy: string | null;
  assignedByName: string | null;
  commentCount: number;
  /** Optional details under the line (up to 1,000 characters, several lines). */
  details: string | null;
}

/** A comment on a line. Anyone who can see the line reads it; its owner, their leader and admins write. */
export interface Comment {
  id: string;
  itemId: string;
  author: string;
  authorName: string;
  body: string;
  createdAt: number;
}

/** New since the person last opened their Inbox: a task assigned to them, or a comment by someone else. */
export type InboxEntry =
  | { kind: 'task'; at: number; item: Item }
  | { kind: 'comment'; at: number; item: Item; comment: Comment };

/** One person's project; each person keeps their own list. */
export interface ProjectLink {
  label: string;
  url: string;
}

export interface Project {
  id: string;
  name: string;
  active: boolean;
  order: number;
  owner: string;
  /** A short description (up to 300 characters), or none. */
  description: string | null;
  /** Up to 5 links, each a label and an http(s) address. */
  links: ProjectLink[];
  /** Local preview only: the owner has saved details, so the tracker import leaves them alone. */
  detailsEdited?: boolean;
}

/** A project as the Daily Tracker import sends it: its "about" and "link" fill empty details. */
export type ImportProject = Pick<Project, 'id' | 'name' | 'active' | 'order'> & { about?: string; link?: string };

export type InAccess = Extract<Access, { kind: 'in' }>;

export type Session =
  | { status: 'loading' }
  | { status: 'signed-out'; error?: string }
  | { status: 'out'; reason: AccessOutReason; email: string | null }
  | { status: 'in'; me: Person; access: InAccess; team: Person[] };

export type NewItem = { text: string; status: Status; project: string | null; date: string; target: string | null; details?: string | null };

/** The store sets doneDate itself: the day it's marked done, null when it leaves done. */
export type ItemPatch = Partial<Pick<Item, 'text' | 'status' | 'project' | 'date' | 'target' | 'details'>>;

export type Unsub = () => void;

/**
 * Everything the screens need. Two implementations: the demo store (this Mac only) and the Supabase
 * store. Every rejected action throws an Error whose message is shown as is.
 */
export interface Store {
  mode: 'demo' | 'supabase';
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
  /** Your own line; or, for admins and the person's current leader, the words, project and due date of an open assigned task. */
  updateItem(id: string, p: ItemPatch): Promise<void>;
  /** Your own line; or withdraw an open assigned task (admins and the person's current leader). */
  deleteItem(id: string): Promise<void>;
  /** Admins (anyone switched on) and team leaders (their team): a planned line in that person's log, dated today. */
  assignTask(t: { to: string; text: string; project: string | null; target: string | null; details?: string | null }): Promise<void>;
  /** A line's comments, oldest first. Only for lines you can see. */
  watchComments(itemId: string, cb: (comments: Comment[]) => void): Unsub;
  addComment(itemId: string, body: string): Promise<void>;
  /** Your own comments only. */
  deleteComment(id: string): Promise<void>;
  /** New tasks for you and others' comments on your lines or lines you commented on, newest first. */
  watchInbox(cb: (entries: InboxEntry[]) => void): Unsub;
  markInboxSeen(): Promise<void>;
  /** The signed-in person's own profile. */
  updateProfile(p: Partial<Pick<Person, 'name' | 'title' | 'phone' | 'photo'>>): Promise<void>;
  /** `lead` (optional) must be switched on and have signed in once. */
  addPerson(p: { email: string; name: string; admin: boolean; director: boolean; department?: string | null; lead?: string | null }): Promise<void>;
  /** `lead` sets or clears the person's team leader; the store fills in `leadName`. */
  updatePerson(email: string, p: Partial<Pick<Person, 'name' | 'admin' | 'director' | 'active' | 'lead' | 'department'>>): Promise<void>;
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
  importHistory(input: { projects: ImportProject[]; lines: ImportLine[] }): Promise<{ added: number; skipped: number; closed: number }>;
  /** Adds to your own projects (or reuses one you have with that name); returns its id. */
  addProject(name: string): Promise<string>;
  updateProject(id: string, p: Partial<Pick<Project, 'name' | 'active' | 'order' | 'description' | 'links'>>): Promise<void>;
}
