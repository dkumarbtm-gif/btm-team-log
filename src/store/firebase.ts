// The real store: Microsoft sign-in through Firebase Authentication, data in Cloud Firestore.
// firestore.rules is the real gatekeeper; the checks here only turn refusals into plain words.
import { deleteApp, initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  connectAuthEmulator, getAuth, OAuthProvider, onAuthStateChanged, reauthenticateWithPopup, signInWithCredential, signInWithPopup, signOut,
  type User,
} from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, limit, onSnapshot, orderBy,
  query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
  type DocumentSnapshot, type Query, type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { normEmail, OWNER, resolveAccess } from '../lib/access';
import { istToday } from '../lib/dates';
import { joinLatest } from './join';
import { MailError, sendMail } from './graph';
import { TokenCache } from './mailtoken';
import { checkDelete, checkLead, checkNewItem, checkProfile, checkNewPerson, checkPersonUpdate, checkRemove, cleanProjectName, MSG, planItemUpdate, scopeFor, teamOf, type Scope } from './checks';
import type { InAccess, Item, Person, Project, Session, Store, Unsub } from './types';

let appCount = 0;
const OPEN = ['progress', 'planned', 'waiting'];

const ms = (v: unknown): number | null => (v instanceof Timestamp ? v.toMillis() : v == null ? null : Number(v));
const data = (s: DocumentSnapshot) => s.data({ serverTimestamps: 'estimate' }) as Record<string, any>;

function toPerson(s: DocumentSnapshot): Person {
  const d = data(s);
  return {
    email: d.email, name: d.name, admin: !!d.admin, director: !!d.director, active: !!d.active,
    addedAt: ms(d.addedAt) ?? 0, addedBy: d.addedBy, invitedAt: ms(d.invitedAt), lastSignInAt: ms(d.lastSignInAt),
    hasHistory: !!d.hasHistory, lead: d.lead ?? null, leadName: d.leadName ?? null, leadSince: ms(d.leadSince),
    title: d.title ?? null, phone: d.phone ?? null, photo: d.photo ?? null,
  };
}
function toItem(s: QueryDocumentSnapshot | DocumentSnapshot): Item {
  const d = data(s);
  return {
    id: s.id, owner: d.owner, text: d.text, status: d.status, project: d.project ?? null, date: d.date,
    target: d.target ?? null, doneDate: d.doneDate ?? null, createdAt: ms(d.createdAt) ?? 0, updatedAt: ms(d.updatedAt) ?? 0,
  };
}
function toProject(s: QueryDocumentSnapshot): Project {
  const d = data(s);
  return { id: s.id, name: d.name, active: !!d.active, order: Number(d.order) || 0 };
}

async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') throw new Error(MSG.denied);
    throw e;
  }
}

export function createFirebaseStore(
  cfg: { firebase: FirebaseOptions; tenantId: string },
  opts: { emulator?: boolean; now?: () => Date } = {},
): Store & { _signInWithCredentialForTest?: (email: string, name: string) => Promise<void>; _close?: () => Promise<void> } {
  const app = initializeApp(cfg.firebase, `btm-team-log-${++appCount}`);
  const auth = getAuth(app);
  const db = getFirestore(app);
  if (opts.emulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  const now = opts.now ?? (() => new Date());
  const today = () => istToday(now());

  // ---- session ----------------------------------------------------------------------------
  let current: Session = { status: 'loading' };
  const sessionListeners = new Set<(s: Session) => void>();
  const setSession = (s: Session) => { current = s; [...sessionListeners].forEach((l) => l(s)); };
  let stopPerson: Unsub | null = null;
  let stopTeam: Unsub | null = null;
  let stampedFor: string | null = null;

  async function ensureOwnerRecord(user: User) {
    const ref = doc(db, 'people', OWNER);
    if ((await getDoc(ref)).exists()) return;
    await setDoc(ref, {
      email: OWNER, name: user.displayName?.trim() || 'Owner', admin: true, director: false, active: true,
      addedAt: serverTimestamp(), addedBy: OWNER, invitedAt: null, lastSignInAt: null, hasHistory: false, lead: null, leadName: null, leadSince: null,
      title: null, phone: null, photo: null,
    });
  }

  const stopAuth = onAuthStateChanged(auth, async (user) => {
    mailTokens.clear();
    stopPerson?.();
    stopTeam?.();
    stopPerson = null;
    stopTeam = null;
    if (!user) { stampedFor = null; setSession({ status: 'signed-out' }); return; }
    setSession({ status: 'loading' });
    const token = await user.getIdTokenResult();
    const email = user.email ?? user.providerData.find((p) => p.email)?.email ?? null;
    const provider = token.signInProvider ?? 'unknown';
    const first = resolveAccess({ email, provider }, null);
    if (first.kind === 'out' && first.reason !== 'not-on-team') { setSession({ status: 'out', reason: first.reason, email }); return; }
    const me = normEmail(email!);
    try {
      if (me === OWNER) await ensureOwnerRecord(user);
    } catch (e) {
      console.error('Could not create the owner record', e);
    }
    // The session is ready once both the person's own record and, for someone on the team, their team
    // (people who name them as team leader) have answered. The team listener is (re)started whenever
    // the person is on the team and none is running, e.g. after being added or switched back on.
    let person: Person | null | undefined;
    let team: Person[] | undefined;
    const startTeam = () => {
      if (stopTeam) return;
      stopTeam = onSnapshot(query(collection(db, 'people'), where('lead', '==', me)), (snap) => {
        team = snap.docs.map(toPerson);
        emit();
      }, () => {
        // Refused while not on the team; it starts again once they are.
        stopTeam = null;
        team = undefined;
      });
    };
    const emit = () => {
      if (person === undefined) return;
      const access = resolveAccess({ email, provider }, person);
      if (access.kind === 'out') { setSession({ status: 'out', reason: access.reason, email: me }); return; }
      if (!person) return; // the owner's record is still being written
      startTeam();
      if (team === undefined) return;
      setSession({ status: 'in', me: person, access, team: teamOf(person, team) });
      if (stampedFor !== me) {
        stampedFor = me;
        updateDoc(doc(db, 'people', me), { lastSignInAt: serverTimestamp() }).catch((e) => console.warn('Could not record sign-in time', e));
      }
    };
    stopPerson = onSnapshot(doc(db, 'people', me), (snap) => {
      person = snap.exists() ? toPerson(snap) : null;
      emit();
    }, (e) => {
      console.error('Could not read your team record', e);
      setSession({ status: 'out', reason: 'not-on-team', email: me });
    });
  });

  function inSession(): { me: Person; access: InAccess; team: Person[] } {
    if (current.status !== 'in') throw new Error(MSG.signIn);
    return current;
  }
  function scope(q: { owner?: string }): Scope {
    const { access, team } = inSession();
    return scopeFor(access, team, q.owner);
  }
  function requireAdmin() { if (!inSession().access.admin) throw new Error(MSG.admins); }
  const microsoft = (scopes: string[]) => {
    const provider = new OAuthProvider('microsoft.com');
    provider.setCustomParameters({ tenant: cfg.tenantId, prompt: 'select_account' });
    scopes.forEach((s) => provider.addScope(s));
    return provider;
  };
  // A Microsoft token that may send mail as the admin: asked for only when they send, kept for that
  // person only (see mailtoken.ts).
  const mailTokens = new TokenCache();
  async function getMailToken(): Promise<string> {
    const user = auth.currentUser;
    if (!user) throw new Error(MSG.signIn);
    return mailTokens.get(user.uid, async () => {
      let result;
      try {
        result = await reauthenticateWithPopup(user, microsoft(['openid', 'email', 'profile', 'Mail.Send']));
      } catch (e) {
        const code = (e as { code?: string }).code ?? '';
        if (code === 'auth/user-mismatch') throw new Error(MSG.mailOtherUser);
        throw new Error(/popup|cancel/.test(code) ? MSG.mailPopup : MSG.mailNoToken);
      }
      const token = OAuthProvider.credentialFromResult(result)?.accessToken;
      if (!token) throw new Error(MSG.mailNoToken);
      return token;
    });
  }
  async function myLine(id: string): Promise<Item> {
    const snap = await getDoc(doc(db, 'items', id));
    if (!snap.exists()) throw new Error(MSG.gone);
    const item = toItem(snap);
    if (item.owner !== inSession().access.email) throw new Error(MSG.notMine);
    return item;
  }
  const errorListeners = new Set<(m: string) => void>();
  /** A live query. On failure the screen keeps saying Loading and the app shows MSG.loadFailed. */
  function listen<T>(q: Query, map: (s: QueryDocumentSnapshot) => T, cb: (v: T[], size: number) => void): Unsub {
    return onSnapshot(q, (snap) => cb(snap.docs.map(map), snap.size), (e) => {
      console.error('A live update stopped', e);
      [...errorListeners].forEach((l) => l(MSG.loadFailed));
    });
  }
  const items = collection(db, 'items');
  const withOwner = (owner: string | undefined, ...rest: Parameters<typeof query>[1][]) =>
    query(items, ...(owner ? [where('owner', '==', owner)] : []), ...rest);
  /**
   * Runs the queries for everyone, or one set per person in the scope (the rules only allow a team
   * leader's queries one team member at a time), and answers once all of them have.
   */
  function scoped(sc: Scope, make: (owner?: string) => Query[], cb: (items: Item[]) => void): Unsub {
    const queries = (sc.all ? [undefined] : sc.owners).flatMap((o) => make(o));
    const parts = joinLatest<Item>(queries.length, (all) => cb([...new Map(all.flat().map((i) => [i.id, i])).values()]));
    const stops = queries.map((q, i) => listen(q, toItem, (v) => parts[i](v)));
    return () => stops.forEach((s) => s());
  }

  return {
    mode: 'firebase',
    today,

    onSession(cb) {
      sessionListeners.add(cb);
      cb(current);
      return () => { sessionListeners.delete(cb); };
    },
    onError(cb) {
      errorListeners.add(cb);
      return () => { errorListeners.delete(cb); };
    },
    async signIn() {
      await signInWithPopup(auth, microsoft(['openid', 'email', 'profile']));
    },
    async signOut() { mailTokens.clear(); await signOut(auth); },

    watchDays(q, cb) {
      // Two queries per person (by date, by doneDate); answer only once all have arrived.
      return scoped(scope(q), (o) => [
        withOwner(o, where('date', '>=', q.from), where('date', '<=', q.to)),
        withOwner(o, where('doneDate', '>=', q.from), where('doneDate', '<=', q.to)),
      ], cb);
    },
    watchOpen(q, cb) {
      return scoped(scope(q), (o) => [withOwner(o, where('status', 'in', OPEN))], cb);
    },
    watchLog(owner, max, cb) {
      scope({ owner });
      return listen(withOwner(owner, orderBy('date', 'desc'), limit(max + 1)), toItem, (v) => cb(v.slice(0, max), v.length > max));
    },
    watchEarliest(owner, cb) {
      scope({ owner });
      return listen(withOwner(owner, orderBy('date', 'asc'), limit(1)), toItem, (v) => cb(v[0]?.date ?? null));
    },
    watchPeople(cb) {
      const { access, team } = inSession();
      if (access.seesAll) return listen(query(collection(db, 'people')), toPerson, (v) => cb(v));
      if (team.length === 0) throw new Error(MSG.team);
      // A team leader's people: themselves and their team, kept current from the session.
      const send = (s: Session) => { if (s.status === 'in') cb([s.me, ...s.team]); };
      sessionListeners.add(send);
      send(current);
      return () => { sessionListeners.delete(send); };
    },
    watchProjects(cb) {
      inSession();
      return listen(query(collection(db, 'projects')), toProject, (v) => cb(v.sort((x, y) => x.order - y.order)));
    },

    addItem: (n) => guard(async () => {
      const { me } = inSession();
      const fields = checkNewItem(n, today());
      const batch = writeBatch(db);
      batch.set(doc(items), { owner: me.email, ...fields, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      if (!me.hasHistory) batch.update(doc(db, 'people', me.email), { hasHistory: true });
      await batch.commit();
    }),
    updateItem: (id, p) => guard(async () => {
      const item = await myLine(id);
      const changes = planItemUpdate(item, p, today());
      if (Object.keys(changes).length === 0) return;
      await updateDoc(doc(db, 'items', id), { ...changes, updatedAt: serverTimestamp() });
    }),
    deleteItem: (id) => guard(async () => {
      checkDelete(await myLine(id), today());
      await deleteDoc(doc(db, 'items', id));
    }),

    updateProfile: (p) => guard(async () => {
      const { me } = inSession();
      const changes = checkProfile(p);
      if (Object.keys(changes).length) await updateDoc(doc(db, 'people', me.email), changes);
    }),
    addPerson: (p) => guard(async () => {
      requireAdmin();
      const taken = (await getDoc(doc(db, 'people', normEmail(p.email)))).exists();
      const byOwner = inSession().access.isOwner;
      const { email, name } = checkNewPerson(p, () => taken, byOwner);
      await setDoc(doc(db, 'people', email), {
        email, name, admin: byOwner && p.admin, director: byOwner && p.director, active: true, addedAt: serverTimestamp(),
        addedBy: inSession().access.email, invitedAt: null, lastSignInAt: null, hasHistory: false, lead: null, leadName: null, leadSince: null,
        title: null, phone: null, photo: null,
      });
    }),
    updatePerson: (email, p) => guard(async () => {
      requireAdmin();
      const snap = await getDoc(doc(db, 'people', email));
      if (!snap.exists()) throw new Error(MSG.noPerson);
      const target = toPerson(snap);
      const { lead, ...rest } = p;
      const changes: Record<string, unknown> = { ...checkPersonUpdate(target, rest, inSession().access.isOwner) };
      if (lead === null) Object.assign(changes, { lead: null, leadName: null, leadSince: null });
      else if (lead !== undefined) {
        const ls = await getDoc(doc(db, 'people', normEmail(lead)));
        const leader = ls.exists() ? toPerson(ls) : null;
        checkLead(target, leader);
        if (leader!.email !== target.lead) Object.assign(changes, { lead: leader!.email, leadName: leader!.name, leadSince: serverTimestamp() });
      }
      await updateDoc(snap.ref, changes);
    }),
    removePerson: (email) => guard(async () => {
      requireAdmin();
      const snap = await getDoc(doc(db, 'people', email));
      if (!snap.exists()) throw new Error(MSG.noPerson);
      checkRemove(toPerson(snap));
      // Remove them and, in the same write, clear them as leader of anyone who names them.
      const team = await getDocs(query(collection(db, 'people'), where('lead', '==', email)));
      const batch = writeBatch(db);
      team.docs.forEach((d) => batch.update(d.ref, { lead: null, leadName: null, leadSince: null }));
      batch.delete(snap.ref);
      await batch.commit();
    }),
    sendInvite: (to, mail) => guard(async () => {
      requireAdmin();
      const token = await getMailToken();
      try {
        await sendMail(token, { to: { name: to.name, email: to.email }, ...mail });
      } catch (e) {
        if (e instanceof MailError && (e.status === 401 || e.status === 403)) mailTokens.clear();
        throw e;
      }
      try {
        await updateDoc(doc(db, 'people', to.email), { invitedAt: serverTimestamp() });
      } catch {
        throw new Error(MSG.mailNotStamped);
      }
    }),
    sendTestEmail: (mail) => guard(async () => {
      requireAdmin();
      const { me } = inSession();
      const token = await getMailToken();
      try {
        await sendMail(token, { to: { name: me.name, email: me.email }, ...mail });
      } catch (e) {
        if (e instanceof MailError && (e.status === 401 || e.status === 403)) mailTokens.clear();
        throw e;
      }
    }),
    markInvited: (email) => guard(async () => {
      requireAdmin();
      await updateDoc(doc(db, 'people', email), { invitedAt: serverTimestamp() });
    }),

    importHistory: ({ projects, lines }) => guard(async () => {
      const { me, access } = inSession();
      if (!access.isOwner) throw new Error(MSG.ownerOnly);
      for (const p of projects) {
        const ref = doc(db, 'projects', p.id);
        if (!(await getDoc(ref)).exists()) await setDoc(ref, { name: p.name, active: p.active, order: p.order });
      }
      const mine = (await getDocs(query(items, where('owner', '==', me.email)))).docs;
      const have = new Set(mine.map((d) => d.id));
      const fresh = lines.filter((l) => !have.has(l.id));
      const nextNow = new Set(lines.filter((l) => l.id.startsWith('tracker-next-')).map((l) => l.id));
      const finished = mine.filter((d) => d.id.startsWith('tracker-next-') && d.data().status !== 'done' && !nextNow.has(d.id));
      // Batches of 400; the first also marks the owner as having history.
      for (let i = 0; i < fresh.length; i += 400) {
        const batch = writeBatch(db);
        fresh.slice(i, i + 400).forEach((l) => {
          const { id, ...line } = l;
          batch.set(doc(db, 'items', id), { owner: me.email, ...line, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        });
        if (i === 0 && !me.hasHistory) batch.update(doc(db, 'people', me.email), { hasHistory: true });
        await batch.commit();
      }
      // Up next items that left the tracker's list were finished: mark them done today.
      for (let i = 0; i < finished.length; i += 400) {
        const batch = writeBatch(db);
        finished.slice(i, i + 400).forEach((d) => batch.update(d.ref, { status: 'done', doneDate: today(), updatedAt: serverTimestamp() }));
        await batch.commit();
      }
      return { added: fresh.length, skipped: lines.length - fresh.length, closed: finished.length };
    }),
    addProject: (name) => guard(async () => {
      requireAdmin();
      const n = cleanProjectName(name);
      const all = await getDocs(collection(db, 'projects'));
      const order = Math.max(0, ...all.docs.map((d) => Number(d.data().order) || 0)) + 1;
      await setDoc(doc(collection(db, 'projects')), { name: n, active: true, order });
    }),
    updateProject: (id, p) => guard(async () => {
      requireAdmin();
      await updateDoc(doc(db, 'projects', id), p.name !== undefined ? { ...p, name: cleanProjectName(p.name) } : p);
    }),

    ...(opts.emulator ? {
      async _signInWithCredentialForTest(email: string, name: string) {
        const cred = new OAuthProvider('microsoft.com').credential({ idToken: JSON.stringify({ sub: email, email, name, email_verified: true }) });
        await signInWithCredential(auth, cred);
      },
      async _close() { stopPerson?.(); stopTeam?.(); stopAuth(); await deleteApp(app); },
    } : {}),
  };
}
