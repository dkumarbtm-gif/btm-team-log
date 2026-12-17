import { useState } from 'preact/hooks';
import { useStore, useToday } from '../context';
import { syncMessage, syncTracker } from './tracker-sync';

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
      setMessage(syncMessage(await syncTracker(store, today)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section class="card import-card" aria-label="Daily Tracker">
      <div>
        <h2 class="person-name" style={{ fontSize: '14px' }}>Your Daily Tracker</h2>
        <p class="muted small" style={{ margin: '4px 0 0' }}>
          Your tracker’s days come in as your tasks, on their dates, with its projects. This also happens by itself once a day when you open the app; nothing is brought in twice.
        </p>
        {message && <p class="small" role="status" style={{ margin: '6px 0 0', color: '#15803d' }}>{message}</p>}
        {error && <p class="form-error" role="alert">{error}</p>}
      </div>
      <button class="btn btn-primary" onClick={run} disabled={busy}>{busy ? 'Bringing in…' : 'Bring in my Daily Tracker history'}</button>
    </section>
  );
}
