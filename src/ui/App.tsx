import { useEffect, useState } from 'preact/hooks';
import type { Person, Session, Store } from '../store/types';
import { OWNER } from '../lib/access';
import { AppUrlContext, SessionContext, StoreContext, useStore, useToday } from './context';
import { claimDailyRun, syncMessage, syncTracker } from './summary/tracker-sync';
import { Loading, Out, SignIn } from './Gate';
import { IntroProvider } from './Intro';
import { Nav } from './Nav';
import { useRoute, type Route } from './route';
import { screenFor } from './screens';

type DemoStore = Store & { viewAs?: (email: string) => void; listPeople?: () => Person[] };

type InSession = Extract<Session, { status: 'in' }>;

/** Directors and admins see everyone; team leaders see their team; everyone sees themselves. */
export const canSeeTeam = (s: InSession) => s.access.seesAll || s.team.length > 0;
export const canSeePerson = (s: InSession, email: string) =>
  s.access.seesAll || email === s.me.email || s.team.some((p) => p.email === email);

/** Pages someone may not open send them to their own day instead of showing an error. */
function allowedRoute(route: Route, s: InSession): Route {
  const teamPage = ['dashboard', 'department', 'team', 'team-week', 'overdue'].includes(route.name);
  const adminPage = route.name === 'people';
  if (teamPage && !canSeeTeam(s)) return { name: 'today' };
  if (adminPage && !s.access.admin) return { name: 'today' };
  if (route.name === 'person' && !canSeePerson(s, route.email)) return { name: 'today' };
  return route;
}

/** `autoTracker`: bring in new Daily Tracker days by itself when the owner opens the app (off in tests). */
export function App({ store, appUrl, autoTracker = true }: { store: DemoStore; appUrl: string; autoTracker?: boolean }) {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [loadError, setLoadError] = useState('');
  useEffect(() => store.onSession(setSession), [store]);
  useEffect(() => store.onError(setLoadError), [store]);
  // Directors, admins and the owner (everyone who sees everyone) land on the Dashboard; everyone else on My day.
  const route = useRoute(session.status === 'in' && session.access.seesAll ? { name: 'dashboard' } : { name: 'today' });

  return (
    <StoreContext.Provider value={store}>
      <AppUrlContext.Provider value={appUrl}>
        {store.mode === 'demo' && <DemoBanner store={store} session={session} />}
        {loadError && <div class="error-banner" role="alert">{loadError} <button class="btn-link" onClick={() => window.location.reload()}>Reload</button></div>}
        {session.status === 'loading' && <Loading />}
        {session.status === 'signed-out' && <SignIn onSignIn={() => store.signIn()} error={session.error} />}
        {session.status === 'out' && <Out reason={session.reason} email={session.email} onSignOut={() => void store.signOut()} />}
        {session.status === 'in' && (
          <SessionContext.Provider value={session}>
            <IntroProvider>
              <Shell route={allowedRoute(route, session)} autoTracker={autoTracker && session.access.isOwner} />
            </IntroProvider>
          </SessionContext.Provider>
        )}
      </AppUrlContext.Provider>
    </StoreContext.Provider>
  );
}

function Shell({ route, autoTracker }: { route: Route; autoTracker: boolean }) {
  return (
    <div class="shell">
      <Nav current={route.name} />
      <main class={`main${['summary', 'person', 'tasks', 'department'].includes(route.name) ? ' main-wide' : ''}`} key={route.name === 'person' ? `person-${route.email}` : route.name === 'today' ? `today-${route.day ?? ''}` : route.name === 'tasks' ? `tasks-${route.id ?? ''}` : route.name === 'department' ? `department-${route.department ?? ''}` : route.name}>
        {autoTracker && <TrackerAutoSync />}
        {screenFor(route)}
      </main>
    </div>
  );
}

function DemoBanner({ store, session }: { store: DemoStore; session: Session }) {
  const viewing = session.status === 'in' ? session.me.email : session.status === 'out' ? session.email ?? '' : '';
  const people = store.listPeople?.() ?? [];
  return (
    <div class="demo-banner" role="note">
      <strong>On this Mac only: not connected to the live database</strong>
      {store.viewAs && people.length > 1 && (
        <label>
          View as{' '}
          <select value={viewing} onChange={(e) => store.viewAs!((e.target as HTMLSelectElement).value)}>
            {people.map((p) => (
              <option key={p.email} value={p.email}>
                {p.name}{p.email === OWNER ? ' (owner)' : p.director ? ' (Director)' : p.admin ? ' (admin)' : p.manages?.length ? ` (Project Manager, ${p.manages.join(', ')})` : ''}{p.active ? '' : ' (switched off)'}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

/** Owner only: once a day, quietly bring in new Daily Tracker days, and say so if anything came in. */
function TrackerAutoSync() {
  const store = useStore();
  const today = useToday();
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!claimDailyRun(today)) return;
    syncTracker(store, today)
      .then((r) => { if (r.added || r.closed) setNote(syncMessage(r)); })
      .catch((e) => console.warn('Daily Tracker sync', e));
  }, [store, today]);
  if (!note) return null;
  return (
    <div class="sync-note" role="status">
      {note} <button class="btn-link" onClick={() => setNote('')}>Dismiss</button>
    </div>
  );
}
