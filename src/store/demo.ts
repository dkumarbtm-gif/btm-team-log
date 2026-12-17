// Demo store: sample data held in memory (and in this browser's localStorage), for trying the app
// on this Mac before Firebase is set up. It applies the same rules as firestore.rules.
import { normEmail, OWNER, resolveAccess } from '../lib/access';
import { istToday } from '../lib/dates';
import { isOpen } from '../lib/items';
import { checkDelete, checkLead, checkNewItem, checkProfile, checkNewPerson, checkPersonUpdate, checkRemove, cleanProjectName, MSG, planItemUpdate, scopeFor, teamOf, type Scope } from './checks';
import type { InAccess, Item, ItemPatch, NewItem, Person, Project, Session, Store, Unsub } from './types';

const KEY = 'btm-team-log-local';

type Seed = (today: string, now: number) => { people: Person[]; items: Item[]; projects: Project[] };

/** On this Mac, before Firebase is set up: just the owner, with an empty log. */
export const ownerOnly: Seed = (_today, now) => ({
  people: [{
    email: OWNER, name: 'Deepak Kumar', admin: true, director: false, active: true, addedAt: now, addedBy: OWNER,
    invitedAt: null, lastSignInAt: now, hasHistory: false, lead: null, leadName: null, leadSince: null,
    title: null, phone: null, photo: null,
  }],
  items: [],
  projects: [],
});
type State = { people: Person[]; items: Item[]; projects: Project[]; viewing: string | null };

export function createDemoStore(opts: { now?: () => Date; storage?: Storage | null; seed?: Seed } = {}): Store & { viewAs(email: string): void; listPeople(): Person[] } {
  const now = opts.now ?? (() => new Date());
  const storage = opts.storage === undefined ? safeLocalStorage() : opts.storage;
  const today = () => istToday(now());
  const state: State = load() ?? { ...(opts.seed ?? ownerOnly)(today(), now().getTime()), viewing: OWNER };
  const listeners = new Set<() => void>();
  let counter = state.items.length;

  function load(): State | null {
    try { const raw = storage?.getItem(KEY); return raw ? (JSON.parse(raw) as State) : null; } catch { return null; }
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
  function myLine(id: string): Item {
    const item = state.items.find((i) => i.id === id);
    if (!item) throw new Error(MSG.gone);
    if (item.owner !== inSession().access.email) throw new Error(MSG.notMine);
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
      inSession();
      return watch(() => cb([...state.projects].sort((a, b) => a.order - b.order)));
    },

    async addItem(n: NewItem) {
      const { me } = inSession();
      const fields = checkNewItem(n, today());
      const t = now().getTime();
      state.items.push({ id: `n${++counter}`, owner: me.email, ...fields, createdAt: t, updatedAt: t });
      me.hasHistory = true;
      changed();
    },
    async updateItem(id: string, p: ItemPatch) {
      const item = myLine(id);
      Object.assign(item, planItemUpdate(item, p, today()), { updatedAt: now().getTime() });
      changed();
    },
    async deleteItem(id: string) {
      checkDelete(myLine(id), today());
      state.items = state.items.filter((i) => i.id !== id);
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
      state.people.push({
        email, name, admin: byOwner && p.admin, director: byOwner && p.director, active: true, addedAt: now().getTime(),
        addedBy: inSession().access.email, invitedAt: null, lastSignInAt: null, hasHistory: false, lead: null, leadName: null, leadSince: null,
        title: null, phone: null, photo: null,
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
      projects.forEach((p) => { if (!state.projects.some((x) => x.id === p.id)) state.projects.push({ ...p }); });
      const have = new Set(state.items.map((i) => i.id));
      const fresh = lines.filter((l) => !have.has(l.id));
      const t = now().getTime();
      fresh.forEach((l) => state.items.push({ ...l, owner: me.email, createdAt: t, updatedAt: t }));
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
      requireAdmin();
      const n = cleanProjectName(name);
      const order = Math.max(0, ...state.projects.map((p) => p.order)) + 1;
      state.projects.push({ id: `p${now().getTime().toString(36)}${order}`, name: n, active: true, order });
      changed();
    },
    async updateProject(id, p) {
      requireAdmin();
      const proj = state.projects.find((x) => x.id === id);
      if (!proj) throw new Error(MSG.noProject);
      Object.assign(proj, p, p.name !== undefined ? { name: cleanProjectName(p.name) } : {});
      changed();
    },
  };
}

function safeLocalStorage(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}
