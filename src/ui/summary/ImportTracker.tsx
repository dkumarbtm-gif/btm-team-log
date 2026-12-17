import { useState } from 'preact/hooks';
import { parseTracker, TRACKER_URL, trackerLines } from '../../lib/tracker';
import { plural, useStore, useToday } from '../context';

/** Owner only: bring in (or top up) the Daily Tracker history as their own lines. */
export function ImportTracker() {
  const store = useStore();
  const today = useToday();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const run = async () => {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const res = await fetch(TRACKER_URL, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Couldn’t read the Daily Tracker (${res.status}). Try again in a moment.`);
      const data = parseTracker(await res.text());
      const projects = data.projects.map((p, i) => ({ id: p.id, name: String(p.name).slice(0, 40), active: true, order: i + 1 }));
      const { added, closed } = await store.importHistory({ projects, lines: trackerLines(data, today) });
      const done = closed ? ` Marked ${plural(closed, 'Up next item')} done that left your tracker’s Up next.` : '';
      setMessage(added ? `Brought in ${plural(added, 'line')} from your Daily Tracker.${done}` : `Nothing new: everything in your Daily Tracker is already here.${done}`);
    } catch (e) {
      const m = (e as Error).message;
      setError(/fetch|network/i.test(m) ? 'Couldn’t reach the Daily Tracker. Check your internet connection and try again.' : m);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section class="card import-card" aria-label="Daily Tracker">
      <div>
        <h2 class="person-name" style={{ fontSize: '14px' }}>Your Daily Tracker</h2>
        <p class="muted small" style={{ margin: '4px 0 0' }}>
          Brings your tracker’s days in as your lines, on their dates, with the tracker’s projects. Run it again any time to add new days; nothing is brought in twice.
        </p>
        {message && <p class="small" role="status" style={{ margin: '6px 0 0', color: '#15803d' }}>{message}</p>}
        {error && <p class="form-error" role="alert">{error}</p>}
      </div>
      <button class="btn btn-primary" onClick={run} disabled={busy}>{busy ? 'Bringing in…' : 'Bring in my Daily Tracker history'}</button>
    </section>
  );
}
