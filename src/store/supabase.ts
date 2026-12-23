// The real store: Microsoft sign-in through Supabase, data in Supabase's Postgres. The database
// (supabase/migrations) is the gatekeeper; the checks here only turn refusals into plain words.
import { normEmail, resolveAccess } from '../lib/access';
import { canComment, canManageAssigned, isAssigned, runsDepartment } from '../lib/collab';
import { addDays, istToday } from '../lib/dates';
import { isOpen } from '../lib/items';
import { COMPLETED_DAYS } from '../lib/tasks';
import { ApiError, type Api, type AuthUser, type Filter, type Select, type Table } from './api';
import { MailError, sendMail, type OutgoingMail } from './graph';
import {
  checkComment, checkDepartment, checkLead, checkProjectFor, checkNewItem, checkNewPerson, checkOwnDelete, checkPersonUpdate, checkProfile, checkRemove,
  cleanProjectName, MSG, planAssignedOwnUpdate, planItemUpdate, planManagedUpdate, scopeFor, teamOf, type Scope,
  checkLinks, checkNewTask, checkProjectDescription, checkRecipient,
} from './checks';
import { planTaskUpdate } from './task-checks';
import type { Comment, InAccess, InboxEntry, Item, Person, Project, Session, Store, Task, TaskChange, TaskFields, TaskPatch, TaskPerson, Unsub } from './types';

type Row = Record<string, any>;
const OPEN = ['progress', 'planned', 'waiting'];
const ms = (v: unknown): number | null => (v == null ? null : Date.parse(String(v)));

export function toPerson(r: Row): Person {
  return {
    email: r.email, name: r.name, admin: !!r.admin, director: !!r.director, active: !!r.active,
    addedAt: ms(r.added_at) ?? 0, addedBy: r.added_by, invitedAt: ms(r.invited_at), lastSignInAt: ms(r.last_sign_in_at),
    hasHistory: !!r.has_history, lead: r.lead ?? null, leadName: r.lead_name ?? null, leadSince: ms(r.lead_since),
    title: r.title ?? null, phone: r.phone ?? null, photo: r.photo ?? null, inboxSeenAt: ms(r.inbox_seen_at),
    department: r.department ?? null, manages: r.manages ?? [],
  };
}
const toFields = (r: Row): TaskFields => ({
  priority: r.priority ?? 'P3', latestUpdate: r.latest_update ?? null, blocker: r.blocker ?? null, dependsOn: r.depends_on ?? [],
  dependency: r.dependency ?? null, approvalFrom: r.approval_from ?? null, waitingOn: r.waiting_on ?? null, resolveBy: r.resolve_by ?? null,
  originalEta: r.original_eta ?? null, etaReason: r.eta_reason ?? null, assignedAt: ms(r.assigned_at),
});
export function toItem(r: Row): Item {
  return {
    id: r.id, owner: r.owner, text: r.text, status: r.status, project: r.project ?? null, date: r.date,
    target: r.target ?? null, doneDate: r.done_date ?? null, createdAt: ms(r.created_at) ?? 0, updatedAt: ms(r.updated_at) ?? 0,
    assignedBy: r.assigned_by ?? null, assignedByName: r.assigned_by_name ?? null, commentCount: Number(r.comment_count ?? 0),
    details: r.details ?? null, ...(r.assigned_by ? { task: toFields(r) } : {}),
  };
}
const toTask = (r: Row): Task => ({
  ...toItem(r), task: toFields(r), ownerName: r.owner_name, department: r.owner_department ?? null, canManage: !!r.can_manage,
  deps: (r.deps ?? []).map((d: Row) => ({ id: d.id, text: d.text, done: !!d.done, ownerName: d.owner_name })),
});
const toChange = (r: Row): TaskChange => ({
  id: String(r.id), itemId: r.item_id, at: ms(r.at) ?? 0, byName: r.by_name, field: r.field, from: r.from_value ?? null, to: r.to_value ?? null, note: r.note ?? null,
});
/** The names the database uses for the fields of a task. */
const COLUMN: Record<keyof TaskPatch, string> = {
  text: 'text', details: 'details', status: 'status', owner: 'owner', target: 'target', priority: 'priority', latestUpdate: 'latest_update',
  blocker: 'blocker', link: 'link', unlink: 'unlink', dependency: 'dependency', approvalFrom: 'approval_from', waitingOn: 'waiting_on',
  resolveBy: 'resolve_by', etaReason: 'eta_reason',
};
const toProject = (r: Row): Project => ({
  id: r.id, name: r.name, active: !!r.active, order: Number(r.sort_order) || 0, owner: r.owner,
  description: r.description ?? null, links: Array.isArray(r.links) ? r.links : [],
});
const toComment = (r: Row): Comment => ({
  id: r.id, itemId: r.item_id, author: r.author, authorName: r.author_name, body: r.body, createdAt: ms(r.created_at) ?? 0,
});
function toEntry(r: Row): InboxEntry {
  const at = ms(r.at) ?? 0;
  return r.kind === 'comment'
    ? { kind: 'comment', at, item: toItem(r.item), comment: toComment(r.comment) }
    : { kind: 'task', at, item: toItem(r.item) };
}

/** Database refusals become the app's plain message; a lost connection says so. */
async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ApiError) throw new Error(e.code === 'network' ? MSG.offline : e.code === 'BTM01' ? MSG.taskLoop : MSG.denied);
    throw e;
  }
}

export function createSupabaseStore(api: Api, opts: { now?: () => Date; debounceMs?: number } = {}): Store & { _close(): void } {
  const now = opts.now ?? (() => new Date());
  const today = () => istToday(now());
  const debounce = opts.debounceMs ?? 150;

  // ---- session ----------------------------------------------------------------------------
  let current: Session = { status: 'loading' };
  const sessionListeners = new Set<(s: Session) => void>();
  const setSession = (s: Session) => { current = s; [...sessionListeners].forEach((l) => l(s)); };
  const errorListeners = new Set<(m: string) => void>();
  const report = (m: string) => [...errorListeners].forEach((l) => l(m));
  let generation = 0;
  let stopPeople: Unsub | null = null;

  async function startSession(user: AuthUser, gen: number) {
    const email = user.email;
    const provider = user.provider === 'azure' ? 'microsoft.com' : user.provider;
    const first = resolveAccess({ email, provider }, null);
    if (first.kind === 'out' && first.reason !== 'not-on-team') { setSession({ status: 'out', reason: first.reason, email }); return; }
    const me = normEmail(email!);
    // Creates the owner's record on their first sign-in, and stamps everyone's sign-in time.
    try { await api.rpc('ensure_me'); } catch (e) { console.warn('Could not record the sign-in', e); }
    // The person's own record and, for someone on the team, the people who name them as leader.
    const refresh = async () => {
      const [mine] = await api.select({ table: 'people', where: [{ col: 'email', op: 'eq', value: me }] });
      if (gen !== generation) return;
      const person = mine ? toPerson(mine) : null;
      const access = resolveAccess({ email, provider }, person);
      if (access.kind === 'out' || !person) { setSession({ status: 'out', reason: access.kind === 'out' ? access.reason : 'not-on-team', email: me }); return; }
      const team = (await api.select({ table: 'people', where: [{ col: 'lead', op: 'eq', value: me }] })).map(toPerson);
      if (gen !== generation) return;
      setSession({ status: 'in', me: person, access, team: teamOf(person, team) });
    };
    if (gen !== generation) return;
    try {
      await refresh();
    } catch (e) {
      console.error('Could not read your team record', e);
      setSession({ status: 'out', reason: 'not-on-team', email: me });
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = api.onChange((t) => {
      if (t !== 'people') return;
      clearTimeout(timer);
      timer = setTimeout(() => { refresh().catch((e) => console.error('Could not refresh your team record', e)); }, debounce);
    });
    stopPeople = () => { clearTimeout(timer); off(); };
  }

  // Supabase reports the same person again when the tab comes back into view, on its hourly token
  // refresh, and once more on every page load. Only a different person (or none) starts over.
  let who: string | null | undefined;
  const stopUser = api.auth.onUser((user, error) => {
    const next = user ? `${user.id}|${user.email ?? ''}` : null;
    if (next !== null && next === who) return;
    who = next;
    generation++;
    stopPeople?.();
    stopPeople = null;
    if (!user) { setSession(error ? { status: 'signed-out', error } : { status: 'signed-out' }); return; }
    setSession({ status: 'loading' });
    void startSession(user, generation);
  });

  function inSession(): { me: Person; access: InAccess; team: Person[] } {
    if (current.status !== 'in') throw new Error(MSG.signIn);
    return current;
  }
  const scope = (q: { owner?: string }): Scope => { const { access, team } = inSession(); return scopeFor(access, team, q.owner); };
  const requireAdmin = () => { if (!inSession().access.admin) throw new Error(MSG.admins); };

  // ---- reading ----------------------------------------------------------------------------
  // Supabase announces a change only to people who can still see the row afterwards: a task given to
  // someone else, or a department someone joined, can go unannounced. Coming back to the window reads
  // everything on the page again, and so does finding out that a task is gone.
  const reads = new Set<() => void>();
  const readAgain = () => [...reads].forEach((read) => read());
  const stopWake = api.onWake(readAgain);

  /** Runs `load` now and again (debounced) whenever one of `tables` changes. Failures show MSG.loadFailed. */
  function live<T>(tables: Table[], load: () => Promise<T>, cb: (v: T) => void): Unsub {
    let stopped = false;
    let running = false;
    let again = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async (quiet = false) => {
      if (running) { again = true; return; }
      running = true;
      try {
        const v = await load();
        if (!stopped) cb(v);
      } catch (e) {
        // Coming back while the connection isn't up yet: what's on the page stays, and it isn't worth a warning.
        if (!stopped) { console.error('A live update stopped', e); if (!quiet) report(MSG.loadFailed); }
      } finally {
        running = false;
        if (again && !stopped) { again = false; void run(); }
      }
    };
    void run();
    const off = api.onChange((t) => {
      if (!tables.includes(t)) return;
      clearTimeout(timer);
      timer = setTimeout(() => void run(), debounce);
    });
    const catchUp = () => void run(true);
    reads.add(catchUp);
    return () => { stopped = true; clearTimeout(timer); off(); reads.delete(catchUp); };
  }
  const owners = (sc: Scope): Filter[] => (sc.all ? [] : [{ col: 'owner', op: 'in', value: sc.owners }]);
  const items = async (q: Omit<Select, 'table'>) => (await api.select({ table: 'items', ...q })).map(toItem);
  const lineById = async (id: string): Promise<Item> => {
    const [r] = await api.select({ table: 'items', where: [{ col: 'id', op: 'eq', value: id }] });
    if (!r) throw new Error(MSG.gone);
    return toItem(r);
  };
  /** A line's project must be one of its owner's (or none, or the old "Other"). */
  const checkProject = async (owner: string, project: string | null) => {
    if (project === null || project === 'other') return;
    const mine = (await api.select({ table: 'projects', where: [{ col: 'owner', op: 'eq', value: owner }] })).map(toProject);
    checkProjectFor(owner, project, mine);
  };
  const personByEmail = async (email: string): Promise<Person | null> => {
    const [r] = await api.select({ table: 'people', where: [{ col: 'email', op: 'eq', value: normEmail(email) }] });
    return r ? toPerson(r) : null;
  };

  // ---- assigned tasks (the Task overview) ----------------------------------------------------
  const board = async (doneFrom: string, also: string | null = null): Promise<Task[]> =>
    ((await api.rpc<Row[]>('task_board', { p_done_from: doneFrom, p_also: also })) ?? []).map(toTask);
  const taskPeople = async (): Promise<TaskPerson[]> => (await api.rpc<TaskPerson[]>('task_people')) ?? [];
  const boardWith = async (id: string): Promise<{ task: Task; all: Task[] }> => {
    const all = await board(addDays(today(), -COMPLETED_DAYS), id);
    const task = all.find((t) => t.id === id);
    if (!task) { readAgain(); throw new Error(MSG.taskGone); }
    return { task, all };
  };
  /** Someone you may give tasks to, or the reason why not. (Only the database knows a Project Manager's people.) */
  const checkGiveTo = async (email: string): Promise<string> => {
    const { access, team } = inSession();
    const to = normEmail(email);
    if ((await taskPeople()).some((p) => p.email === to)) return to;
    checkRecipient(access, team, await personByEmail(to));
    throw new Error(MSG.assignWho);
  };

  // ---- sending mail from the admin's Outlook ------------------------------------------------
  async function askToSend(): Promise<never> {
    await api.auth.signIn(['email', 'Mail.Send']);
    throw new Error(MSG.mailAllow);
  }
  async function send(m: OutgoingMail): Promise<void> {
    const token = api.auth.providerToken();
    if (!token) await askToSend();
    try {
      await sendMail(token!, m);
    } catch (e) {
      if (e instanceof MailError && (e.status === 401 || e.status === 403)) await askToSend();
      throw e;
    }
  }

  return {
    mode: 'supabase',
    today,
    _close() { generation++; stopPeople?.(); stopUser(); stopWake(); },

    onSession(cb) {
      sessionListeners.add(cb);
      cb(current);
      return () => { sessionListeners.delete(cb); };
    },
    onError(cb) {
      errorListeners.add(cb);
      return () => { errorListeners.delete(cb); };
    },
    signIn: () => api.auth.signIn(['email']),
    signOut: () => api.auth.signOut(),

    watchDays(q, cb) {
      const sc = scope(q);
      return live(['items'], () => items({
        where: owners(sc),
        anyOf: [
          [{ col: 'date', op: 'gte', value: q.from }, { col: 'date', op: 'lte', value: q.to }],
          [{ col: 'done_date', op: 'gte', value: q.from }, { col: 'done_date', op: 'lte', value: q.to }],
        ],
      }), cb);
    },
    watchOpen(q, cb) {
      const sc = scope(q);
      return live(['items'], () => items({ where: [...owners(sc), { col: 'status', op: 'in', value: OPEN }] }), cb);
    },
    watchLog(owner, max, cb) {
      scope({ owner });
      return live(['items'], () => items({ where: [{ col: 'owner', op: 'eq', value: owner }], order: { col: 'date', asc: false }, limit: max + 1 }),
        (v) => cb(v.slice(0, max), v.length > max));
    },
    watchEarliest(owner, cb) {
      scope({ owner });
      return live(['items'], () => items({ where: [{ col: 'owner', op: 'eq', value: owner }], order: { col: 'date', asc: true }, limit: 1 }),
        (v) => cb(v[0]?.date ?? null));
    },
    watchPeople(cb) {
      const { access, team } = inSession();
      if (access.seesAll) return live(['people'], async () => (await api.select({ table: 'people' })).map(toPerson), cb);
      if (team.length === 0) throw new Error(MSG.team);
      // A team leader's people: themselves and their team, kept current from the session.
      const sendPeople = (s: Session) => { if (s.status === 'in') cb([s.me, ...s.team]); };
      sessionListeners.add(sendPeople);
      sendPeople(current);
      return () => { sessionListeners.delete(sendPeople); };
    },
    watchProjects(cb) {
      inSession();
      return live(['projects'], async () => (await api.select({ table: 'projects' })).map(toProject).sort((a, b) => a.order - b.order), cb);
    },
    watchComments(itemId, cb) {
      inSession();
      return live(['comments'], async () => (await api.select({
        table: 'comments', where: [{ col: 'item_id', op: 'eq', value: itemId }], order: { col: 'created_at', asc: true },
      })).map(toComment), cb);
    },
    watchTasks(doneFrom, cb, also) {
      inSession();
      return live(['items', 'people'], () => board(doneFrom, also), cb);
    },
    watchTaskPeople(cb) {
      inSession();
      return live(['people'], taskPeople, cb);
    },
    watchTaskChanges(itemId, cb) {
      inSession();
      return live(['task_changes'], async () => (await api.select({
        table: 'task_changes', where: [{ col: 'item_id', op: 'eq', value: itemId }], order: { col: 'id', asc: true },
      })).map(toChange), cb);
    },
    watchInbox(cb) {
      inSession();
      return live(['items', 'comments', 'people'], async () => ((await api.rpc<Row[]>('inbox')) ?? []).map(toEntry), cb);
    },

    addItem: (n) => guard(async () => {
      inSession();
      const { me } = inSession();
      const f = checkNewItem(n, today());
      await checkProject(me.email, f.project);
      await api.rpc('add_item', { p_text: f.text, p_status: f.status, p_project: f.project, p_date: f.date, p_target: f.target, p_details: f.details });
    }),
    updateItem: (id, p) => guard(async () => {
      const { access, team } = inSession();
      const item = await lineById(id);
      let changes: Partial<Item> & { etaReason?: string };
      if (item.owner === access.email) changes = isAssigned(item) ? planAssignedOwnUpdate(item, p, today()) : planItemUpdate(item, p, today());
      else if (canManageAssigned(access, team, { ...item, status: 'planned' })) changes = planManagedUpdate(item, p);
      else throw new Error(MSG.notMine);
      const { doneDate: _server, etaReason, ...patch } = changes;
      if (Object.keys(patch).length === 0) return;
      if (patch.project !== undefined) await checkProject(item.owner, patch.project);
      await api.rpc('update_item', { p_id: id, p_patch: { ...patch, ...(etaReason ? { eta_reason: etaReason } : {}) } });
    }),
    deleteItem: (id) => guard(async () => {
      const { access, team } = inSession();
      const item = await lineById(id);
      if (item.owner === access.email) checkOwnDelete(item, today());
      else if (canManageAssigned(access, team, { ...item, status: 'planned' })) { if (item.status === 'done') throw new Error(MSG.assignedDone); }
      else throw new Error(MSG.notMine);
      await api.rpc('delete_item', { p_id: id });
    }),

    assignTask: (t) => guard(async () => {
      inSession();
      const to = await checkGiveTo(t.to);
      const f = checkNewTask(t);
      await checkProject(to, f.project);
      await api.rpc('assign_task', {
        p_to: to, p_text: f.text, p_project: f.project, p_target: f.target, p_details: f.details, p_priority: f.priority, p_status: f.status,
      });
    }),
    updateTask: (id, p) => guard(async () => {
      const { access } = inSession();
      const { task, all } = await boardWith(id);
      const next = planTaskUpdate(task, access.email, p, today(), all);
      if (next.owner !== undefined) next.owner = await checkGiveTo(next.owner);
      const patch = Object.fromEntries(Object.entries(next).map(([k, v]) => [COLUMN[k as keyof TaskPatch], v]));
      if (Object.keys(patch).length) await api.rpc('update_task', { p_id: id, p_patch: patch });
    }),
    withdrawTask: (id) => guard(async () => {
      inSession();
      const { task } = await boardWith(id);
      if (!task.canManage) throw new Error(MSG.taskNotYours);
      if (!isOpen(task)) throw new Error(MSG.assignedDone);
      await api.rpc('delete_item', { p_id: id });
    }),
    addComment: (itemId, body) => guard(async () => {
      const { access, team } = inSession();
      const item = await lineById(itemId);
      // Outside their own log and team, a Project Manager reads only the assigned tasks of their departments,
      // and comments on those. One who sees everyone (a Director too) can look the department up.
      const runs = isAssigned(item) && !!access.manages?.length && !team.some((p) => p.email === item.owner)
        && (!access.seesAll || runsDepartment(access, (await personByEmail(item.owner))?.department ?? null));
      if (!canComment(access, team, item.owner) && !runs) throw new Error(MSG.commentWho);
      await api.rpc('add_comment', { p_item: itemId, p_body: checkComment(body) });
    }),
    deleteComment: (id) => guard(async () => {
      const { access } = inSession();
      const [c] = await api.select({ table: 'comments', where: [{ col: 'id', op: 'eq', value: id }] });
      if (!c) throw new Error(MSG.commentGone);
      if (c.author !== access.email) throw new Error(MSG.commentNotYours);
      await api.rpc('delete_comment', { p_id: id });
    }),
    markInboxSeen: () => guard(async () => {
      inSession();
      await api.rpc('mark_inbox_seen');
    }),

    updateProfile: (p) => guard(async () => {
      inSession();
      const changes = checkProfile(p);
      if (Object.keys(changes).length) await api.rpc('update_profile', { p_patch: changes });
    }),
    addPerson: (p) => guard(async () => {
      requireAdmin();
      const byOwner = inSession().access.isOwner;
      const taken = (await personByEmail(p.email)) !== null;
      const { email, name } = checkNewPerson(p, () => taken, byOwner);
      const department = checkDepartment(p.department);
      if (p.lead) checkLead({ email } as Person, await personByEmail(p.lead));
      await api.rpc('add_person', {
        p_email: email, p_name: name, p_admin: byOwner && p.admin, p_director: byOwner && p.director,
        p_department: department, p_lead: p.lead ? normEmail(p.lead) : null,
      });
    }),
    updatePerson: (email, p) => guard(async () => {
      requireAdmin();
      const target = await personByEmail(email);
      if (!target) throw new Error(MSG.noPerson);
      const { lead, ...rest } = p;
      const patch: Record<string, unknown> = { ...checkPersonUpdate(target, rest, inSession().access.isOwner) };
      if (lead === null) patch.lead = null;
      else if (lead !== undefined) {
        const leader = await personByEmail(lead);
        checkLead(target, leader);
        if (leader!.email !== target.lead) patch.lead = leader!.email;
      }
      if (Object.keys(patch).length) await api.rpc('update_person', { p_email: target.email, p_patch: patch });
    }),
    removePerson: (email) => guard(async () => {
      requireAdmin();
      const target = await personByEmail(email);
      if (!target) throw new Error(MSG.noPerson);
      checkRemove(target);
      await api.rpc('remove_person', { p_email: target.email });
    }),
    markInvited: (email) => guard(async () => {
      requireAdmin();
      await api.rpc('mark_invited', { p_email: email });
    }),
    sendInvite: async (to, mail) => {
      requireAdmin();
      await send({ to: { name: to.name, email: to.email }, ...mail });
      try {
        await api.rpc('mark_invited', { p_email: to.email });
      } catch {
        throw new Error(MSG.mailNotStamped);
      }
    },
    sendTestEmail: async (mail) => {
      requireAdmin();
      const { me } = inSession();
      await send({ to: { name: me.name, email: me.email }, ...mail });
    },

    importHistory: ({ projects, lines }) => guard(async () => {
      if (!inSession().access.isOwner) throw new Error(MSG.ownerOnly);
      return await api.rpc<{ added: number; skipped: number; closed: number }>('import_history', { p_projects: projects, p_lines: lines });
    }),
    addProject: (name) => guard(async () => {
      inSession();
      return await api.rpc<string>('add_project', { p_name: cleanProjectName(name) });
    }),
    updateProject: (id, p) => guard(async () => {
      const { me } = inSession();
      const [row] = await api.select({ table: 'projects', where: [{ col: 'id', op: 'eq', value: id }] });
      if (!row) throw new Error(MSG.noProject);
      if (row.owner !== me.email) throw new Error(MSG.projectNotYours);
      const patch: Record<string, unknown> = {};
      if (p.name !== undefined) patch.name = cleanProjectName(p.name);
      if (p.active !== undefined) patch.active = p.active;
      if (p.order !== undefined) patch.sort_order = p.order;
      if (p.description !== undefined) patch.description = checkProjectDescription(p.description);
      if (p.links !== undefined) patch.links = checkLinks(p.links);
      await api.rpc('update_project', { p_id: id, p_patch: patch });
    }),
  };
}

