// Local preview store: data held in memory (and in this browser's localStorage), for trying the app
// on this Mac before Supabase is set up. It applies the same rules as the database.
import { normEmail, OWNER, resolveAccess } from '../lib/access';
import { istToday } from '../lib/dates';
import { canComment, canManageAssigned, canManagePerson, isAssigned, runsDepartment } from '../lib/collab';
import { isOpen } from '../lib/items';
import { NEW_TASK } from '../lib/tasks';
import {
  checkComment, checkDepartment, checkLead, checkProjectFor, checkNewItem, checkOwnDelete, checkProfile, checkNewPerson, checkPersonUpdate, checkRemove, cleanProjectName, MSG,
  planAssignedOwnUpdate, planItemUpdate, planManagedUpdate, scopeFor, teamOf, type Scope,
  checkLinks, checkNewTask, checkProjectDescription, checkRecipient, fillFromTracker,
} from './checks';
import { loops, planTaskUpdate } from './task-checks';
import type { Comment, InAccess, InboxEntry, Item, ItemPatch, NewItem, Person, Project, Session, Store, Task, TaskChange, Unsub } from './types';

const KEY = 'btm-team-log-local';

type Seed = (today: string, now: number) => { people: Person[]; items: Item[]; projects: Project[] };

/** On this Mac, before Supabase is set up: just the owner, with an empty log. */
export const ownerOnly: Seed = (_today, now) => ({
  people: [{
    email: OWNER, name: 'Deepak Kumar', admin: true, director: false, active: true, addedAt: now, addedBy: OWNER,
    invitedAt: null, lastSignInAt: now, hasHistory: false, lead: null, leadName: null, leadSince: null,
    title: null, phone: null, photo: null, inboxSeenAt: null, department: null, manages: [],
  }],
  items: [],
  projects: [],
});
type State = { people: Person[]; items: Item[]; projects: Project[]; comments: Comment[]; changes: TaskChange[]; viewing: string | null };

/** When a task was last given to someone. */
const givenAt = (i: Item): number => i.task?.assignedAt ?? i.createdAt;

export function createDemoStore(opts: { now?: () => Date; storage?: Storage | null; seed?: Seed } = {}): Store & { viewAs(email: string): void; listPeople(): Person[] } {
  const now = opts.now ?? (() => new Date());
  const storage = opts.storage === undefined ? safeLocalStorage() : opts.storage;
  const today = () => istToday(now());
  const state: State = load() ?? { comments: [], changes: [], ...(opts.seed ?? ownerOnly)(today(), now().getTime()), viewing: OWNER };
  const listeners = new Set<() => void>();
  // New ids carry on after the highest one in use, so a line added after deleting another never shares its id.
  let counter = [...state.items, ...state.comments, ...state.changes].reduce((n, x) => Math.max(n, Number(/\d+$/.exec(x.id)?.[0] ?? 0)), 0);
  // Times that always move forward, so a comment made "after" opening the Inbox counts as new even
  // when the clock is fixed (as in tests).
  let last = 0;
  const stamp = () => (last = Math.max(now().getTime(), last + 1));

  function load(): State | null {
    try {
      const raw = storage?.getItem(KEY);
      if (!raw) return null;
      // Saved before assigned tasks and comments existed: fill in the new fields.
      const s = JSON.parse(raw) as State;
      s.comments ??= [];
      s.changes ??= [];
      s.items = s.items.map((i) => ({ ...i, assignedBy: i.assignedBy ?? null, assignedByName: i.assignedByName ?? null, commentCount: i.commentCount ?? 0, details: i.details ?? null, ...(i.assignedBy ? { task: { ...NEW_TASK, ...i.task } } : {}) }));
      s.people = s.people.map((p) => ({ ...p, inboxSeenAt: p.inboxSeenAt ?? null, department: p.department ?? null, manages: p.manages ?? [] }));
      // Projects were shared before; the ones already here are the owner's.
      s.projects = s.projects.map((p) => ({ ...p, owner: p.owner ?? OWNER, description: p.description ?? null, links: p.links ?? [] }));
      // A line someone else logged on one keeps it: they get their own copy, as in the database update.
      const copies = new Map<string, Project>();
      s.items = s.items.map((i) => {
        const p = i.project ? s.projects.find((x) => x.id === i.project) : undefined;
        if (!p || p.owner === i.owner) return i;
        const key = `${i.owner}|${p.id}`;
        if (!copies.has(key)) copies.set(key, { ...p, id: `${p.id}~${i.owner}`, owner: i.owner });
        return { ...i, project: copies.get(key)!.id };
      });
      s.projects.push(...copies.values());
      return s;
    } catch { return null; }
  }
  function changed() {
    try { storage?.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked: keep going in memory */ }
    [...listeners].forEach((l) => l());
  }
  function watch(run: () => void): Unsub {
    run();
    listeners.add(run);
    return () => { listeners.delete(run); };
  }

  function session(): Session {
    if (!state.viewing) return { status: 'signed-out' };
    const person = state.people.find((p) => p.email === state.viewing) ?? null;
    const access = resolveAccess({ email: state.viewing, provider: 'microsoft.com' }, person);
    if (access.kind === 'out') return { status: 'out', reason: access.reason, email: state.viewing };
    const team = teamOf(person!, state.people).map((p) => ({ ...p }));
    return { status: 'in', me: person!, access, team };
  }
  function inSession(): { me: Person; access: InAccess; team: Person[] } {
    const s = session();
    if (s.status !== 'in') throw new Error(MSG.signIn);
    return s;
  }
  function scope(q: { owner?: string }): Scope {
    const { access, team } = inSession();
    return scopeFor(access, team, q.owner);
  }
  const covers = (sc: Scope, owner: string) => sc.all || sc.owners.includes(owner);
  function requireAdmin() {
    if (!inSession().access.admin) throw new Error(MSG.admins);
  }
  function line(id: string): Item {
    const item = state.items.find((i) => i.id === id);
    if (!item) throw new Error(MSG.gone);
    return item;
  }
  /** A line you can see (refused like the reading rules otherwise). */
  function visibleLine(id: string): Item {
    const item = line(id);
    if (!runsTask(inSession().access, item)) scope({ owner: item.owner });
    return item;
  }

  // ---- assigned tasks (the Task overview) ----
  const ownerOf = (i: Item) => state.people.find((p) => p.email === i.owner) ?? null;
  const nameOf = (email: string) => state.people.find((p) => p.email === email)?.name ?? email;
  /** An assigned task in a department this person is Project Manager of. */
  const runsTask = (access: InAccess, i: Item) => isAssigned(i) && runsDepartment(access, ownerOf(i)?.department ?? null);
  function toTask(i: Item, access: InAccess, team: Person[]): Task {
    const owner = ownerOf(i);
    const task = i.task ?? NEW_TASK;
    return {
      ...i, task, ownerName: nameOf(i.owner), department: owner?.department ?? null,
      canManage: canManagePerson(access, team, owner ?? { email: i.owner, department: null }),
      deps: task.dependsOn.flatMap((id) => state.items.filter((x) => x.id === id))
        .map((x) => ({ id: x.id, text: x.text, done: !isOpen(x), ownerName: nameOf(x.owner) })),
    };
  }
  function board(access: InAccess, team: Person[]): Task[] {
    const sc = scopeFor(access, team);
    return state.items.filter((i) => isAssigned(i) && (covers(sc, i.owner) || runsTask(access, i))).map((i) => toTask(i, access, team));
  }
  const taskById = (id: string): Task => {
    const { access, team } = inSession();
    const t = board(access, team).find((x) => x.id === id);
    if (!t) throw new Error(MSG.taskGone);
    return t;
  };
  /** What the history keeps for each field: people and linked tasks by name. */
  const historyOf = (i: Item): Array<[TaskChange['field'], string | null]> => {
    const f = i.task ?? NEW_TASK;
    return [
      ['text', i.text], ['details', i.details], ['priority', f.priority], ['owner', i.owner], ['target', i.target], ['status', i.status],
      ['latest_update', f.latestUpdate], ['blocker', f.blocker],
      ['depends_on', f.dependsOn.flatMap((id) => state.items.filter((x) => x.id === id).map((x) => x.text)).join('; ') || null],
      ['dependency', f.dependency], ['approval', f.approvalFrom], ['waiting_on', f.waitingOn], ['resolve_by', f.resolveBy],
    ];
  };
  const remember = (i: Item, field: TaskChange['field'], from: string | null, to: string | null, note: string | null = null) => {
    state.changes.push({ id: `h${++counter}`, itemId: i.id, at: stamp(), byName: inSession().me.name, field, from, to, note });
  };
  /** Changes a line; an assigned task also keeps its first ETA and its history, as the database does. */
  function change(i: Item, line: Partial<Item>, fields: Partial<Task['task']> = {}) {
    const before = historyOf(i);
    const target = i.target;
    Object.assign(i, line, { updatedAt: now().getTime() });
    if (!isAssigned(i)) return;
    const task = { ...NEW_TASK, ...i.task, ...fields };
    if (i.target !== target) {
      task.originalEta ??= target;
      if (task.originalEta === i.target) task.originalEta = null;
      task.etaReason = fields.etaReason ?? null;
    }
    i.task = task;
    historyOf(i).forEach(([field, to], n) => {
      const from = before[n][1];
      if (from === to) return;
      if (field === 'owner') remember(i, field, nameOf(from!), nameOf(to!));
      else remember(i, field, from, to, field === 'target' ? task.etaReason : null);
    });
  }
  /** Removes a line; tasks that were waiting for it stop waiting. */
  function remove(i: Item) {
    state.items.filter((x) => x.task?.dependsOn.includes(i.id)).forEach((x) => change(x, {}, { dependsOn: x.task!.dependsOn.filter((id) => id !== i.id) }));
    state.items = state.items.filter((x) => x.id !== i.id);
    state.comments = state.comments.filter((c) => c.itemId !== i.id);
    state.changes = state.changes.filter((c) => c.itemId !== i.id);
  }
  const person = (email: string) => {
    const p = state.people.find((x) => x.email === email);
    if (!p) throw new Error(MSG.noPerson);
    return p;
  };

  return {
    mode: 'demo',
    today,
    listPeople() { return state.people.map((p) => ({ ...p })); },
    viewAs(email: string) {
      state.viewing = normEmail(email);
      const p = state.people.find((x) => x.email === state.viewing);
      if (p?.active) p.lastSignInAt = now().getTime(); // viewing as someone counts as their sign-in
      changed();
    },

    onSession(cb) { return watch(() => cb(session())); },
    onError() { return () => {}; }, // sample data never fails to load
    async signIn() { state.viewing = OWNER; changed(); },
    async signOut() { state.viewing = null; changed(); },

    watchDays(q, cb) {
      const sc = scope(q);
      const inRange = (d: string | null) => d !== null && d >= q.from && d <= q.to;
      return watch(() => cb(state.items.filter((i) => covers(sc, i.owner) && (inRange(i.date) || inRange(i.doneDate)))));
    },
    watchOpen(q, cb) {
      const sc = scope(q);
      return watch(() => cb(state.items.filter((i) => covers(sc, i.owner) && isOpen(i))));
    },
    watchLog(owner, limit, cb) {
      scope({ owner });
      const who = owner;
      return watch(() => {
        const all = state.items.filter((i) => i.owner === who).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
        cb(all.slice(0, limit), all.length > limit);
      });
    },
    watchEarliest(owner, cb) {
      scope({ owner });
      return watch(() => cb(state.items.filter((i) => i.owner === owner).map((i) => i.date).sort()[0] ?? null));
    },
    watchPeople(cb) {
      const { access, team } = inSession();
      if (!access.seesAll && team.length === 0) throw new Error(MSG.team);
      return watch(() => {
        const s = session();
        if (s.status !== 'in') return;
        cb(s.access.seesAll ? state.people.map((p) => ({ ...p })) : [{ ...s.me }, ...s.team]);
      });
    },
    watchProjects(cb) {
      // A person's project names are seen by whoever can see their lines.
      const sc = scope({});
      return watch(() => cb(state.projects.filter((p) => covers(sc, p.owner)).sort((a, b) => a.order - b.order)));
    },

    async addItem(n: NewItem) {
      const { me } = inSession();
      const fields = checkNewItem(n, today());
      checkProjectFor(me.email, fields.project, state.projects);
      const t = now().getTime();
      state.items.push({ id: `n${++counter}`, owner: me.email, ...fields, createdAt: t, updatedAt: t, assignedBy: null, assignedByName: null, commentCount: 0 });
      me.hasHistory = true;
      changed();
    },
    async updateItem(id: string, p: ItemPatch) {
      const { access, team } = inSession();
      const item = line(id);
      let changes: Partial<Item> & { etaReason?: string };
      if (item.owner === access.email) changes = isAssigned(item) ? planAssignedOwnUpdate(item, p, today()) : planItemUpdate(item, p, today());
      else if (canManageAssigned(access, team, { ...item, status: 'planned' })) changes = planManagedUpdate(item, p);
      else throw new Error(MSG.notMine);
      if (changes.project !== undefined) checkProjectFor(item.owner, changes.project, state.projects);
      const { etaReason, ...rest } = changes;
      change(item, rest, { etaReason: etaReason ?? item.task?.etaReason ?? null });
      changed();
    },
    async deleteItem(id: string) {
      const { access, team } = inSession();
      const item = line(id);
      if (item.owner === access.email) checkOwnDelete(item, today());
      else if (canManageAssigned(access, team, { ...item, status: 'planned' })) { if (item.status === 'done') throw new Error(MSG.assignedDone); }
      else throw new Error(MSG.notMine);
      remove(item);
      changed();
    },

    async assignTask(t) {
      const { me, access, team } = inSession();
      const to = state.people.find((p) => p.email === normEmail(t.to)) ?? null;
      checkRecipient(access, team, to);
      const { priority, ...fields } = checkNewTask(t);
      checkProjectFor(to!.email, fields.project, state.projects);
      const at = stamp();
      const item: Item = {
        id: `n${++counter}`, owner: to!.email, ...fields, date: today(), doneDate: fields.status === 'done' ? today() : null, createdAt: at, updatedAt: at,
        assignedBy: me.email, assignedByName: me.name, commentCount: 0, task: { ...NEW_TASK, priority },
      };
      state.items.push(item);
      remember(item, 'created', null, to!.name);
      to!.hasHistory = true;
      changed();
    },
    watchTasks(doneFrom, cb, also) {
      inSession();
      return watch(() => {
        const s = session();
        if (s.status === 'in') cb(board(s.access, s.team).filter((t) => isOpen(t) || (t.doneDate ?? '') >= doneFrom || t.id === also));
      });
    },
    watchTaskPeople(cb) {
      inSession();
      return watch(() => {
        const s = session();
        if (s.status !== 'in') return;
        cb(state.people.filter((p) => p.active && canManagePerson(s.access, s.team, p)).map(({ email, name, department }) => ({ email, name, department })));
      });
    },
    watchTaskChanges(itemId, cb) {
      visibleLine(itemId);
      return watch(() => cb(state.changes.filter((c) => c.itemId === itemId)));
    },
    async updateTask(id, p) {
      const { me, access, team } = inSession();
      const t = taskById(id);
      const next = planTaskUpdate(t, access.email, p, today(), board(access, team));
      if (Object.keys(next).length === 0) return;
      const { text, details, status, owner, target, link = [], unlink = [], ...rest } = next;
      // Like the database, also through tasks this person can't see.
      if (link.length && loops(id, link, state.items)) throw new Error(MSG.taskLoop);
      const fields: Partial<Task['task']> = { ...rest, dependsOn: [...t.task.dependsOn.filter((x) => !unlink.includes(x)), ...link] };
      const line: Partial<Item> = {};
      if (text !== undefined) line.text = text;
      if (details !== undefined) line.details = details;
      if (target !== undefined) line.target = target;
      if (status !== undefined) Object.assign(line, { status, doneDate: status === 'done' ? today() : null });
      if (owner !== undefined) {
        const to = state.people.find((x) => x.email === normEmail(owner)) ?? null;
        checkRecipient(access, team, to);
        Object.assign(line, { owner: to!.email, project: null, date: today(), assignedBy: me.email, assignedByName: me.name });
        Object.assign(fields, { assignedAt: stamp() });
        to!.hasHistory = true;
      }
      change(state.items.find((i) => i.id === id)!, line, fields);
      changed();
    },
    async withdrawTask(id) {
      const t = taskById(id);
      if (!t.canManage) throw new Error(MSG.taskNotYours);
      if (!isOpen(t)) throw new Error(MSG.assignedDone);
      remove(line(id));
      changed();
    },
    watchComments(itemId, cb) {
      visibleLine(itemId);
      return watch(() => cb(state.comments.filter((c) => c.itemId === itemId).sort((a, b) => a.createdAt - b.createdAt)));
    },
    async addComment(itemId, body) {
      const { me, access, team } = inSession();
      const item = visibleLine(itemId);
      if (!canComment(access, team, item.owner) && !runsTask(access, item)) throw new Error(MSG.commentWho);
      state.comments.push({ id: `c${++counter}`, itemId, author: me.email, authorName: me.name, body: checkComment(body), createdAt: stamp() });
      item.commentCount++;
      changed();
    },
    async deleteComment(id) {
      const { access } = inSession();
      const c = state.comments.find((x) => x.id === id);
      if (!c) throw new Error(MSG.commentGone);
      if (c.author !== access.email) throw new Error(MSG.commentNotYours);
      state.comments = state.comments.filter((x) => x.id !== id);
      const item = state.items.find((i) => i.id === c.itemId);
      if (item) item.commentCount = Math.max(0, item.commentCount - 1);
      changed();
    },
    watchInbox(cb) {
      return watch(() => {
        const s = session();
        if (s.status !== 'in') return;
        const me = s.access.email;
        const seen = s.me.inboxSeenAt ?? -Infinity;
        const sc = scopeFor(s.access, s.team);
        const mineToo = (itemId: string) => state.comments.some((c) => c.itemId === itemId && c.author === me);
        const tasks: InboxEntry[] = state.items
          .filter((i) => i.owner === me && i.assignedBy !== null && i.assignedBy !== me && givenAt(i) > seen)
          .map((item) => ({ kind: 'task', at: givenAt(item), item }));
        const talk: InboxEntry[] = state.comments
          .filter((c) => c.author !== me && c.createdAt > seen)
          .flatMap((comment) => {
            const item = state.items.find((i) => i.id === comment.itemId);
            if (!item || !(covers(sc, item.owner) || runsTask(s.access, item)) || !((item.owner === me && comment.createdAt > (item.task?.assignedAt ?? -Infinity)) || mineToo(item.id))) return [];
            return [{ kind: 'comment' as const, at: comment.createdAt, item, comment }];
          });
        cb([...tasks, ...talk].sort((a, b) => b.at - a.at).slice(0, 50));
      });
    },
    async markInboxSeen() {
      inSession().me.inboxSeenAt = stamp();
      changed();
    },

    async updateProfile(p) {
      const { me } = inSession();
      Object.assign(me, checkProfile(p));
      changed();
    },
    async addPerson(p) {
      requireAdmin();
      const byOwner = inSession().access.isOwner;
      const { email, name } = checkNewPerson(p, (e) => state.people.some((x) => x.email === e), byOwner);
      const department = checkDepartment(p.department);
      const leader = p.lead ? state.people.find((x) => x.email === normEmail(p.lead!)) ?? null : null;
      if (p.lead) checkLead({ email } as Person, leader);
      const at = now().getTime();
      state.people.push({
        email, name, admin: byOwner && p.admin, director: byOwner && p.director, active: true, addedAt: at,
        addedBy: inSession().access.email, invitedAt: null, lastSignInAt: null, hasHistory: false,
        lead: leader?.email ?? null, leadName: leader?.name ?? null, leadSince: leader ? at + 1 : null,
        title: null, phone: null, photo: null, inboxSeenAt: null, department, manages: [],
      });
      changed();
    },
    async updatePerson(email, p) {
      requireAdmin();
      const target = person(email);
      const { lead, ...rest } = p;
      const changes: Partial<Person> = checkPersonUpdate(target, rest, inSession().access.isOwner);
      if (lead !== undefined) {
        if (lead === null) Object.assign(changes, { lead: null, leadName: null, leadSince: null });
        else {
          const leader = state.people.find((x) => x.email === normEmail(lead)) ?? null;
          checkLead(target, leader);
          if (leader!.email !== target.lead) Object.assign(changes, { lead: leader!.email, leadName: leader!.name, leadSince: now().getTime() });
        }
      }
      Object.assign(target, changes);
      changed();
    },
    async removePerson(email) {
      requireAdmin();
      checkRemove(person(email));
      state.people = state.people.filter((x) => x.email !== email);
      // Their team no longer points at them.
      state.people.filter((x) => x.lead === email).forEach((x) => Object.assign(x, { lead: null, leadName: null, leadSince: null }));
      changed();
    },
    async markInvited(email) {
      requireAdmin();
      person(email).invitedAt = now().getTime();
      changed();
    },

    async importHistory({ projects, lines }) {
      const { me, access } = inSession();
      if (!access.isOwner) throw new Error(MSG.ownerOnly);
      projects.forEach(({ about: _a, link: _l, ...p }) => {
        if (!state.projects.some((x) => x.id === p.id)) state.projects.push({ ...p, owner: me.email, description: null, links: [] });
      });
      projects.forEach((t) => state.projects
        .filter((p) => p.owner === me.email && !p.detailsEdited && (p.id === t.id || p.name.toLowerCase() === t.name.trim().toLowerCase()))
        .forEach((p) => fillFromTracker(p, t.about, t.link)));
      const have = new Set(state.items.map((i) => i.id));
      const fresh = lines.filter((l) => !have.has(l.id));
      const t = now().getTime();
      fresh.forEach((l) => state.items.push({ ...l, owner: me.email, createdAt: t, updatedAt: t, assignedBy: null, assignedByName: null, commentCount: 0, details: null }));
      if (fresh.length) me.hasHistory = true;
      const nextNow = new Set(lines.filter((l) => l.id.startsWith('tracker-next-')).map((l) => l.id));
      const finished = state.items.filter((i) => i.owner === me.email && i.id.startsWith('tracker-next-') && i.status !== 'done' && !nextNow.has(i.id));
      finished.forEach((i) => Object.assign(i, { status: 'done', doneDate: today(), updatedAt: t }));
      changed();
      return { added: fresh.length, skipped: lines.length - fresh.length, closed: finished.length };
    },
    async sendInvite() {
      requireAdmin();
      throw new Error(MSG.localNoSend);
    },
    async sendTestEmail() {
      requireAdmin();
      throw new Error(MSG.localNoSend);
    },
    async addProject(name) {
      const { me } = inSession();
      const n = cleanProjectName(name);
      const mine = state.projects.filter((p) => p.owner === me.email);
      const existing = mine.find((p) => p.name.toLowerCase() === n.toLowerCase());
      if (existing) { existing.active = true; changed(); return existing.id; }
      const order = Math.max(0, ...mine.map((p) => p.order)) + 1;
      const id = `p${now().getTime().toString(36)}${++counter}`;
      state.projects.push({ id, name: n, active: true, order, owner: me.email, description: null, links: [] });
      changed();
      return id;
    },
    async updateProject(id, p) {
      const { me } = inSession();
      const proj = state.projects.find((x) => x.id === id);
      if (!proj) throw new Error(MSG.noProject);
      if (proj.owner !== me.email) throw new Error(MSG.projectNotYours);
      const clean: Partial<Project> = { ...p };
      if (p.name !== undefined) clean.name = cleanProjectName(p.name);
      if (p.description !== undefined) clean.description = checkProjectDescription(p.description);
      if (p.links !== undefined) clean.links = checkLinks(p.links);
      if (p.description !== undefined || p.links !== undefined) clean.detailsEdited = true;
      Object.assign(proj, clean);
      changed();
    },
  };
}

function safeLocalStorage(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}
