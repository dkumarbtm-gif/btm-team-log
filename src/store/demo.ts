// Local preview store: data held in memory (and in this browser's localStorage), for trying the app
// on this Mac before Supabase is set up. It applies the same rules as the database.
import { normEmail, OWNER, resolveAccess } from '../lib/access';
import { istToday } from '../lib/dates';
import { canComment, canManageAssigned, isAssigned } from '../lib/collab';
import { isOpen } from '../lib/items';
import {
  checkAssign, checkComment, checkDepartment, checkLead, checkProjectFor, checkNewItem, checkOwnDelete, checkProfile, checkNewPerson, checkPersonUpdate, checkRemove, cleanProjectName, MSG,
  planAssignedOwnUpdate, planItemUpdate, planManagedUpdate, scopeFor, teamOf, type Scope,
  checkLinks, checkProjectDescription, fillFromTracker,
} from './checks';
import type { Comment, InAccess, InboxEntry, Item, ItemPatch, NewItem, Person, Project, Session, Store, Unsub } from './types';

const KEY = 'btm-team-log-local';

type Seed = (today: string, now: number) => { people: Person[]; items: Item[]; projects: Project[] };

/** On this Mac, before Supabase is set up: just the owner, with an empty log. */
export const ownerOnly: Seed = (_today, now) => ({
  people: [{
    email: OWNER, name: 'Deepak Kumar', admin: true, director: false, active: true, addedAt: now, addedBy: OWNER,
    invitedAt: null, lastSignInAt: now, hasHistory: false, lead: null, leadName: null, leadSince: null,
    title: null, phone: null, photo: null, inboxSeenAt: null, department: null,
  }],
  items: [],
  projects: [],
});
type State = { people: Person[]; items: Item[]; projects: Project[]; comments: Comment[]; viewing: string | null };

export function createDemoStore(opts: { now?: () => Date; storage?: Storage | null; seed?: Seed } = {}): Store & { viewAs(email: string): void; listPeople(): Person[] } {
  const now = opts.now ?? (() => new Date());
  const storage = opts.storage === undefined ? safeLocalStorage() : opts.storage;
  const today = () => istToday(now());
  const state: State = load() ?? { comments: [], ...(opts.seed ?? ownerOnly)(today(), now().getTime()), viewing: OWNER };
  const listeners = new Set<() => void>();
  let counter = state.items.length + state.comments.length;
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
      s.items = s.items.map((i) => ({ ...i, assignedBy: i.assignedBy ?? null, assignedByName: i.assignedByName ?? null, commentCount: i.commentCount ?? 0, details: i.details ?? null }));
      s.people = s.people.map((p) => ({ ...p, inboxSeenAt: p.inboxSeenAt ?? null, department: p.department ?? null }));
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
    scope({ owner: item.owner });
    return item;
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
      let changes: Partial<Item>;
      if (item.owner === access.email) changes = isAssigned(item) ? planAssignedOwnUpdate(item, p, today()) : planItemUpdate(item, p, today());
      else if (canManageAssigned(access, team, { ...item, status: 'planned' })) changes = planManagedUpdate(item, p);
      else throw new Error(MSG.notMine);
      if (changes.project !== undefined) checkProjectFor(item.owner, changes.project, state.projects);
      Object.assign(item, changes, { updatedAt: now().getTime() });
      changed();
    },
    async deleteItem(id: string) {
      const { access, team } = inSession();
      const item = line(id);
      if (item.owner === access.email) checkOwnDelete(item, today());
      else if (canManageAssigned(access, team, { ...item, status: 'planned' })) { if (item.status === 'done') throw new Error(MSG.assignedDone); }
      else throw new Error(MSG.notMine);
      state.items = state.items.filter((i) => i.id !== id);
      state.comments = state.comments.filter((c) => c.itemId !== id);
      changed();
    },

    async assignTask(t) {
      const { me, access, team } = inSession();
      const to = state.people.find((p) => p.email === normEmail(t.to)) ?? null;
      const fields = checkAssign(access, team, to, t);
      checkProjectFor(to!.email, fields.project, state.projects);
      const at = stamp();
      state.items.push({
        id: `n${++counter}`, owner: to!.email, ...fields, status: 'planned', date: today(), doneDate: null, createdAt: at, updatedAt: at,
        assignedBy: me.email, assignedByName: me.name, commentCount: 0,
      });
      to!.hasHistory = true;
      changed();
    },
    watchComments(itemId, cb) {
      visibleLine(itemId);
      return watch(() => cb(state.comments.filter((c) => c.itemId === itemId).sort((a, b) => a.createdAt - b.createdAt)));
    },
    async addComment(itemId, body) {
      const { me, access, team } = inSession();
      const item = visibleLine(itemId);
      if (!canComment(access, team, item.owner)) throw new Error(MSG.commentWho);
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
          .filter((i) => i.owner === me && i.assignedBy !== null && i.assignedBy !== me && i.createdAt > seen)
          .map((item) => ({ kind: 'task', at: item.createdAt, item }));
        const talk: InboxEntry[] = state.comments
          .filter((c) => c.author !== me && c.createdAt > seen)
          .flatMap((comment) => {
            const item = state.items.find((i) => i.id === comment.itemId);
            if (!item || !covers(sc, item.owner) || !(item.owner === me || mineToo(item.id))) return [];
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
        title: null, phone: null, photo: null, inboxSeenAt: null, department,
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
