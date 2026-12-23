// The checks both stores run before writing, so people get the same plain-English messages
// whichever store is in use. firestore.rules enforces the same things on the server.
import { isBtmEmail, normEmail, OWNER } from '../lib/access';
import { inWindow } from '../lib/dates';
import { canAssign, isAssigned } from '../lib/collab';
import { PRIORITIES } from '../lib/tasks';
import { canChangeStatus, canDelete, canEditFully, cleanText, STATUSES, textError } from '../lib/items';
import type { InAccess, Item, ItemPatch, NewItem, NewTask, Person, Priority, Project, ProjectLink } from './types';

export const MSG = {
  window: 'You can add lines for the last 7 days only.',
  oldLine: 'This line is more than 7 days old, so only its status and target date can change.',
  oldDone: 'This line is more than 7 days old and finished, so it can’t change.',
  oldDoneDelete: 'This line is more than 7 days old and finished, so it can’t be deleted.',
  notMine: 'You can only change your own lines.',
  gone: 'That line no longer exists.',
  status: 'Pick a status.',
  ownLog: 'You can only see your own log.',
  teamLog: 'You can only see your own log and your team’s.',
  leadSelf: 'Someone can’t be their own team leader.',
  leadNotYet: 'Pick someone who is switched on and has signed in at least once.',
  team: 'Only Directors and admins can see the team.',
  admins: 'Only admins can manage people.',
  domain: 'Only @btm-financial.com addresses can be added.',
  exists: 'That person is already on the team.',
  name: 'Add their name.',
  owner: 'The owner can’t be switched off or lose admin.',
  ownerRemove: 'The owner can’t be removed.',
  history: 'This person has log lines. Switch them off instead, so their history is kept.',
  noPerson: 'That person is not on the team.',
  project: 'Give the project a name (40 characters at most).',
  noProject: 'That project no longer exists.',
  projectDescription: 'Keep the description to 300 characters.',
  link: 'Each link needs a label (up to 40 characters) and a web address starting with https:// or http://.',
  links: 'Up to 5 links per project.',
  signIn: 'Please sign in first.',
  ownerOnly: 'Only the owner can bring in the Daily Tracker history.',
  localNoSend: 'Sending works on the live site, where you sign in with Microsoft.',
  mailPopup: 'The Microsoft window was blocked or closed before you allowed sending. Nothing was sent. Try again, and allow pop-ups for this site.',
  mailNoToken: 'Microsoft didn’t give permission to send. Nothing was sent. See “Sending invites” in the README.',
  mailOtherUser: 'Pick the same Microsoft account you’re signed in with. Nothing was sent.',
  mailNotStamped: 'The invite was sent, but it couldn’t be marked as invited here. Don’t send it again.',
  nameLong: 'Keep the name to 80 characters.',
  titleLong: 'Keep the job title to 80 characters.',
  phone: 'Use digits, spaces and + ( ) - only for the phone number.',
  photoBad: 'That photo couldn’t be used. Try a different picture.',
  photoBig: 'That photo is too large. Try a smaller picture.',
  notYet: 'They need to sign in once before they can be made admin, Director or Project Manager.',
  startAsMember: 'New people start as members. Only the owner can add someone as admin or Director straight away.',
  denied: 'You don’t have permission to do that. If you think you should, ask an admin.',
  assignWho: 'You can assign tasks only to your own team or department.',
  assignSelf: 'Add it to your own day instead.',
  assignOff: 'That person is switched off.',
  assignedOnly: 'This task was assigned to you, so only its status can change.',
  assignedNoDelete: 'This task was assigned to you, so it can’t be deleted. Ask whoever assigned it.',
  assignedDone: 'This task is done, so it can’t be changed or withdrawn.',
  commentWho: 'Only the person, their team leader and admins can comment here.',
  commentLength: 'Write a comment of up to 500 characters.',
  commentNotYours: 'You can delete only your own comments.',
  commentGone: 'That comment no longer exists.',
  mailAllow: 'Microsoft will ask you to allow sending from your Outlook. Then open the invite again and click Send.',
  offline: 'Couldn’t reach the database. Check your internet connection and try again.',
  department: 'Keep the department name to 40 characters.',
  detailsLong: 'Keep the details to 1,000 characters.',
  projectNotYours: 'That project isn’t on this person’s list.',
  taskManagers: 'Only admins, their team leader and their Project Manager can change the task, its priority, ETA or person.',
  taskNotYours: 'You can only change your own tasks and tasks you manage.',
  taskGone: 'That task no longer exists.',
  taskDone: 'This task is completed. Change its status first to change anything else.',
  taskDoneOld: 'This task was completed more than 7 days ago. Ask whoever manages it to reopen it.',
  taskLoop: 'These tasks would be waiting for each other. Remove one of the links.',
  taskLinks: 'Link up to 10 tasks.',
  taskLinkWho: 'You can link only tasks you can see.',
  chooseWho: 'Choose who it’s for.',
  priority: 'Pick a priority.',
  etaReason: 'Say why the ETA is changing.',
  approvalFrom: 'Add who needs to approve it.',
  updateLong: 'Keep the latest update to 500 characters.',
  blockerLong: 'Keep the blocker to 300 characters.',
  dependencyLong: 'Keep the other dependency to 300 characters.',
  etaReasonLong: 'Keep the reason to 300 characters.',
  waitingOnLong: 'Keep “Waiting on” to 120 characters.',
  approvalFromLong: 'Keep the approver’s name to 80 characters.',
  manages: 'Someone can be Project Manager of up to 10 departments.',
  loadFailed: 'Some of the team log couldn’t load. Check your internet connection and reload the page. If the app was only just set up, the database can need a few minutes to get ready.',
} as const;

const fail = (m: string): never => { throw new Error(m); };

/** A new line, cleaned, with its doneDate. */
export function checkNewItem(n: NewItem, today: string): Pick<Item, 'text' | 'status' | 'project' | 'date' | 'target' | 'doneDate' | 'details'> {
  const err = textError(n.text);
  if (err) fail(err);
  if (!STATUSES.includes(n.status)) fail(MSG.status);
  if (!inWindow(n.date, today)) fail(MSG.window);
  return {
    text: cleanText(n.text), status: n.status, project: n.project, date: n.date, target: n.target,
    doneDate: n.status === 'done' ? n.date : null, details: checkDetails(n.details),
  };
}

/** Only the fields that actually change (including doneDate), or an error. */
export function planItemUpdate(item: Item, p: ItemPatch, today: string): Partial<Item> {
  const next: Partial<Item> = {};
  if (p.text !== undefined && cleanText(p.text) !== item.text) { const err = textError(p.text); if (err) fail(err); }
  const wanted: Partial<Item> = {
    ...p, ...(p.text !== undefined ? { text: cleanText(p.text) } : {}), ...(p.details !== undefined ? { details: checkDetails(p.details) } : {}),
  };
  for (const k of ['text', 'status', 'project', 'date', 'target', 'details'] as const) {
    if (k in wanted && wanted[k] !== item[k]) (next as Record<string, unknown>)[k] = wanted[k];
  }
  if (!canEditFully(item, today)) {
    if (!canChangeStatus(item, today)) fail(MSG.oldDone);
    if ('text' in next || 'project' in next || 'date' in next || 'details' in next) fail(MSG.oldLine);
  }
  if (next.status !== undefined && !STATUSES.includes(next.status)) fail(MSG.status);
  if (next.date !== undefined && !inWindow(next.date, today)) fail(MSG.window);
  const status = next.status ?? item.status;
  if (status === 'done' && item.status !== 'done') next.doneDate = today;
  if (status !== 'done' && item.doneDate !== null) next.doneDate = null;
  return next;
}

export function checkDelete(item: Item, today: string): void {
  if (!canDelete(item, today)) fail(MSG.oldDoneDelete);
}

export function checkNewPerson(p: { email: string; name: string; admin?: boolean; director?: boolean }, alreadyThere: (email: string) => boolean, byOwner = false): { email: string; name: string } {
  if ((p.admin || p.director) && !byOwner) fail(MSG.startAsMember);
  const email = normEmail(p.email);
  if (!isBtmEmail(email)) fail(MSG.domain);
  if (alreadyThere(email)) fail(MSG.exists);
  const name = cleanText(p.name);
  if (!name) fail(MSG.name);
  return { email, name };
}

export function checkPersonUpdate<T extends Partial<Pick<Person, 'name' | 'admin' | 'director' | 'active' | 'department' | 'manages'>>>(current: Person, p: T, byOwner = false): T {
  const email = current.email;
  if (email === OWNER && (p.active === false || p.admin === false)) fail(MSG.owner);
  if (p.manages !== undefined) p = { ...p, manages: checkManages(p.manages) };
  const grants = (p.admin === true && !current.admin) || (p.director === true && !current.director)
    || !!p.manages?.some((d) => !current.manages?.includes(d));
  if (grants && current.lastSignInAt === null && email !== OWNER && !byOwner) fail(MSG.notYet);
  if (p.department !== undefined) p = { ...p, department: checkDepartment(p.department) };
  if (p.name !== undefined) {
    const name = cleanText(p.name);
    if (!name) fail(MSG.name);
    return { ...p, name };
  }
  return p;
}

export function checkRemove(person: Person): void {
  if (person.email === OWNER) fail(MSG.ownerRemove);
  if (person.hasHistory) fail(MSG.history);
}

export const PROJECT_DESCRIPTION_MAX = 300;
export const LINKS_MAX = 5;

/** An http(s) web address of up to 500 characters: the only kind shown as a link. */
export function isWebAddress(url: string): boolean {
  return url.length <= 500 && /^https?:\/\/[^\s/]+/i.test(url);
}

export function checkProjectDescription(d: string | null): string | null {
  const n = (d ?? '').trim();
  if (n.length > PROJECT_DESCRIPTION_MAX) fail(MSG.projectDescription);
  return n || null;
}

export function checkLinks(links: ProjectLink[]): ProjectLink[] {
  if (!Array.isArray(links)) fail(MSG.link);
  if (links.length > LINKS_MAX) fail(MSG.links);
  return links.map((l) => {
    const label = String(l?.label ?? '').trim();
    const url = String(l?.url ?? '').trim();
    if (!label || label.length > 40 || !isWebAddress(url)) fail(MSG.link);
    return { label, url };
  });
}

/** Fills a project's empty description and links from the Daily Tracker's "about" and "link". */
export function fillFromTracker(p: Project, about: string | undefined, link: string | undefined): void {
  if (!p.description && about?.trim()) p.description = about.trim().slice(0, PROJECT_DESCRIPTION_MAX);
  const url = link?.trim() ?? '';
  const host = /^https?:\/\/([^/?#]+)/i.exec(url)?.[1] ?? '';
  if (p.links.length === 0 && host && isWebAddress(url)) p.links = [{ label: host.slice(0, 40), url }];
}

export function cleanProjectName(name: string): string {
  const n = cleanText(name);
  if (!n || n.length > 40) fail(MSG.project);
  return n;
}

/** Whose lines a query may cover: everyone (Directors and admins), or a list of people. */
export type Scope = { all: true } | { all: false; owners: string[] };

/**
 * Directors and admins see everyone; a team leader sees themselves and their team; a member sees
 * only themselves. Asking for anyone else is refused with a plain message.
 */
export function scopeFor(access: InAccess, team: Person[], owner?: string): Scope {
  if (access.seesAll) return owner ? { all: false, owners: [owner] } : { all: true };
  const mine = [access.email, ...team.map((p) => p.email)];
  if (owner) {
    if (!mine.includes(owner)) fail(team.length ? MSG.teamLog : MSG.ownLog);
    return { all: false, owners: [owner] };
  }
  return { all: false, owners: mine };
}

/** A team leader must be someone else, switched on, who has signed in at least once. */
export function checkLead(target: Person, lead: Person | null): void {
  if (lead && lead.email === target.email) fail(MSG.leadSelf);
  if (!lead || !lead.active || lead.lastSignInAt === null) fail(MSG.leadNotYet);
}

/** People who name `me` as their leader, set after `me`'s record was created (mirrors the rules). */
export function teamOf(me: Person, people: Person[]): Person[] {
  return people.filter((p) => p.lead === me.email && p.leadSince !== null && p.leadSince > me.addedAt);
}

export const PHOTO_MAX = 40000;

/** The signed-in person's profile edits, cleaned; empty title or phone become null. */
export function checkProfile(p: Partial<Pick<Person, 'name' | 'title' | 'phone' | 'photo'>>): Partial<Pick<Person, 'name' | 'title' | 'phone' | 'photo'>> {
  const out: Partial<Pick<Person, 'name' | 'title' | 'phone' | 'photo'>> = {};
  if (p.name !== undefined) {
    const name = cleanText(p.name);
    if (!name) fail(MSG.name);
    if (name.length > 80) fail(MSG.nameLong);
    out.name = name;
  }
  if (p.title !== undefined) {
    const title = cleanText(p.title ?? '');
    if (title.length > 80) fail(MSG.titleLong);
    out.title = title || null;
  }
  if (p.phone !== undefined) {
    const phone = (p.phone ?? '').trim().replace(/\s+/g, ' ');
    if (phone.length > 30 || !/^[0-9+() .-]*$/.test(phone)) fail(MSG.phone);
    out.phone = phone || null;
  }
  if (p.photo !== undefined) {
    if (p.photo !== null) {
      if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.photo)) fail(MSG.photoBad);
      if (p.photo.length >= PHOTO_MAX) fail(MSG.photoBig);
    }
    out.photo = p.photo;
  }
  return out;
}

/** Refuses with the reason when this person can't give tasks to `to` (null: nobody they can see). */
export function checkRecipient(access: InAccess, team: Person[], to: Person | null): void {
  if (!to) fail(access.admin ? MSG.noPerson : MSG.assignWho);
  if (!canAssign(access, team, to!)) {
    fail(to!.email === access.email ? MSG.assignSelf : !to!.active && canAssign(access, team, { ...to!, active: true }) ? MSG.assignOff : MSG.assignWho);
  }
}

export function checkPriority(p: Priority): Priority {
  if (!PRIORITIES.includes(p)) fail(MSG.priority);
  return p;
}

/** A new assigned task, cleaned. */
export function checkNewTask(t: NewTask): Required<Omit<NewTask, 'to'>> {
  const err = textError(t.text);
  if (err) fail(err);
  const status = t.status ?? 'planned';
  if (!STATUSES.includes(status)) fail(MSG.status);
  return { text: cleanText(t.text), project: t.project, target: t.target, details: checkDetails(t.details), priority: checkPriority(t.priority ?? 'P3'), status };
}

/** The person an assigned task was given to may change its status only (with the usual old-line rules). */
export function planAssignedOwnUpdate(item: Item, p: ItemPatch, today: string): Partial<Item> {
  const changes = planItemUpdate(item, p, today);
  if ('text' in changes || 'project' in changes || 'date' in changes || 'target' in changes || 'details' in changes) fail(MSG.assignedOnly);
  return changes;
}

/** Admins and the person's leader change an open assigned task's words, project and due date only. Moving a due date needs a reason. */
export function planManagedUpdate(item: Item, p: ItemPatch): Partial<Item> & { etaReason?: string } {
  if (item.status === 'done') fail(MSG.assignedDone);
  const next: Partial<Item> & { etaReason?: string } = {};
  if (p.text !== undefined && cleanText(p.text) !== item.text) {
    const err = textError(p.text);
    if (err) fail(err);
    next.text = cleanText(p.text);
  }
  if (p.project !== undefined && p.project !== item.project) next.project = p.project;
  if (p.details !== undefined && checkDetails(p.details) !== item.details) next.details = checkDetails(p.details);
  if (p.target !== undefined && p.target !== item.target) {
    next.target = p.target;
    const reason = checkEtaReason(item.target ?? item.task?.originalEta ?? null, p.etaReason);
    if (reason) next.etaReason = reason;
  }
  if ((p.status !== undefined && p.status !== item.status) || (p.date !== undefined && p.date !== item.date)) fail(MSG.denied);
  return next;
}

/** Deleting: your own line (never a task assigned to you), or withdrawing an open task you manage. */
export function checkOwnDelete(item: Item, today: string): void {
  if (isAssigned(item)) fail(MSG.assignedNoDelete);
  checkDelete(item, today);
}

export const COMMENT_MAX = 500;

/** A comment, trimmed: 1 to 500 characters. */
export function checkComment(body: string): string {
  const b = body.trim();
  if (!b || b.length > COMMENT_MAX) fail(MSG.commentLength);
  return b;
}

export const DETAILS_MAX = 1000;
export const DEPARTMENT_MAX = 40;

/** Details under a line: kept as written (several lines), trimmed; empty becomes null. */
export function checkDetails(d: string | null | undefined): string | null {
  const v = (d ?? '').trim();
  if (v.length > DETAILS_MAX) fail(MSG.detailsLong);
  return v || null;
}

export const ETA_REASON_MAX = 300;

/** Why an ETA moves: needed whenever there is one, or was one before it was taken away. */
export function checkEtaReason(before: string | null, reason: string | null | undefined): string | null {
  const r = (reason ?? '').trim();
  if (before !== null && !r) fail(MSG.etaReason);
  if (r.length > ETA_REASON_MAX) fail(MSG.etaReasonLong);
  return r || null;
}

/** The departments someone is Project Manager of: cleaned, without blanks and repeats. */
export function checkManages(list: string[]): string[] {
  const out: string[] = [];
  for (const d of list) {
    const name = checkDepartment(d);
    if (name && !out.some((x) => x.toLowerCase() === name.toLowerCase())) out.push(name);
  }
  if (out.length > 10) fail(MSG.manages);
  return out;
}

/** A department name, cleaned; empty becomes null. */
export function checkDepartment(d: string | null | undefined): string | null {
  const v = cleanText(d ?? '');
  if (v.length > DEPARTMENT_MAX) fail(MSG.department);
  return v || null;
}

/** A line's project: none, the old "Other", or one of the line owner's own projects. */
export function checkProjectFor(owner: string, project: string | null, projects: Project[]): void {
  if (project === null || project === 'other') return;
  if (!projects.some((p) => p.id === project && p.owner === owner)) fail(MSG.projectNotYours);
}
